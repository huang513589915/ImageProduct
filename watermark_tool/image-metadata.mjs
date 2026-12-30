const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const EXIF_IDENTIFIER = [69, 120, 105, 102, 0, 0];
const PNG_METADATA_CHUNKS = new Set(["eXIf", "tEXt", "zTXt", "iTXt"]);

function bytesEqual(bytes, offset, expected) {
  return expected.every((value, index) => bytes[offset + index] === value);
}

function readUint32(bytes, offset) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, false);
}

function writeUint32(target, offset, value) {
  new DataView(target.buffer, target.byteOffset, target.byteLength).setUint32(offset, value >>> 0, false);
}

function concatBytes(...parts) {
  const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

export function isJpeg(bytes) {
  return bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

export function isPng(bytes) {
  return bytes.length >= PNG_SIGNATURE.length && bytesEqual(bytes, 0, PNG_SIGNATURE);
}

export function extractJpegExifSegment(bytes) {
  if (!isJpeg(bytes)) return null;
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) break;
    const marker = bytes[offset++];
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) break;
    const segmentLength = (bytes[offset] << 8) | bytes[offset + 1];
    if (segmentLength < 2 || offset + segmentLength > bytes.length) break;
    const segmentStart = offset - 2;
    const payloadStart = offset + 2;
    const payloadEnd = offset + segmentLength;
    if (marker === 0xe1 && bytesEqual(bytes, payloadStart, EXIF_IDENTIFIER)) {
      return bytes.slice(segmentStart, payloadEnd);
    }
    offset += segmentLength;
  }
  return null;
}

export function extractPngExifData(bytes) {
  if (!isPng(bytes)) return null;
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = readUint32(bytes, offset);
    const typeStart = offset + 4;
    const type = String.fromCharCode(...bytes.subarray(typeStart, typeStart + 4));
    const dataStart = offset + 8;
    const next = dataStart + length + 4;
    if (next > bytes.length) return null;
    if (type === "eXIf") return bytes.slice(dataStart, dataStart + length);
    if (type === "IEND") break;
    offset = next;
  }
  return null;
}

export function inspectCaptureMetadata(bytes, mime) {
  if (mime === "image/jpeg") {
    const segment = extractJpegExifSegment(bytes);
    return { hasCaptureMetadata: Boolean(segment), type: segment ? "exif" : null };
  }
  if (mime === "image/png") {
    const exif = extractPngExifData(bytes);
    return { hasCaptureMetadata: Boolean(exif), type: exif ? "exif" : null };
  }
  return { hasCaptureMetadata: false, type: null };
}

function makeCrcTable() {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index++) {
    let crc = index;
    for (let bit = 0; bit < 8; bit++) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
    table[index] = crc >>> 0;
  }
  return table;
}

const CRC_TABLE = makeCrcTable();

function pngCrc(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBytes = new TextEncoder().encode(type);
  const content = concatBytes(typeBytes, data);
  const chunk = new Uint8Array(data.length + 12);
  writeUint32(chunk, 0, data.length);
  chunk.set(content, 4);
  writeUint32(chunk, chunk.length - 4, pngCrc(content));
  return chunk;
}

export function injectExifIntoJpeg(jpegBytes, exifSegment) {
  if (!isJpeg(jpegBytes) || !exifSegment) return jpegBytes;
  const existing = extractJpegExifSegment(jpegBytes);
  if (!existing) return concatBytes(jpegBytes.subarray(0, 2), exifSegment, jpegBytes.subarray(2));
  const parts = [jpegBytes.subarray(0, 2)];
  let offset = 2;
  while (offset + 4 <= jpegBytes.length) {
    const markerStart = offset;
    if (jpegBytes[offset] !== 0xff) break;
    while (offset < jpegBytes.length && jpegBytes[offset] === 0xff) offset++;
    const marker = jpegBytes[offset++];
    if (marker === 0xda || marker === 0xd9) {
      parts.push(jpegBytes.subarray(markerStart));
      return concatBytes(...parts);
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(jpegBytes.subarray(markerStart, offset));
      continue;
    }
    const length = (jpegBytes[offset] << 8) | jpegBytes[offset + 1];
    const end = offset + length;
    if (marker === 0xe1 && bytesEqual(jpegBytes, offset + 2, EXIF_IDENTIFIER)) {
      parts.push(exifSegment);
    } else {
      parts.push(jpegBytes.subarray(markerStart, end));
    }
    offset = end;
  }
  return jpegBytes;
}

export function injectExifIntoPng(pngBytes, exifData) {
  if (!isPng(pngBytes) || !exifData || extractPngExifData(pngBytes)) return pngBytes;
  const exifChunk = makePngChunk("eXIf", exifData);
  const idatStart = findPngChunkOffset(pngBytes, "IDAT");
  if (idatStart < 0) return pngBytes;
  return concatBytes(pngBytes.subarray(0, idatStart), exifChunk, pngBytes.subarray(idatStart));
}

function findPngChunkOffset(bytes, desiredType) {
  if (!isPng(bytes)) return -1;
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = readUint32(bytes, offset);
    const typeStart = offset + 4;
    const type = String.fromCharCode(...bytes.subarray(typeStart, typeStart + 4));
    if (type === desiredType) return offset;
    const next = offset + length + 12;
    if (next > bytes.length) return -1;
    if (type === "IEND") return -1;
    offset = next;
  }
  return -1;
}

export function preserveCaptureMetadata(outputBytes, sourceBytes, outputMime, sourceMime) {
  let exif = null;
  if (sourceMime === "image/jpeg") {
    const segment = extractJpegExifSegment(sourceBytes);
    if (segment) exif = segment.subarray(10);
  } else if (sourceMime === "image/png") {
    exif = extractPngExifData(sourceBytes);
  }
  if (!exif) return outputBytes;

  if (outputMime === "image/jpeg") {
    const payload = concatBytes(new Uint8Array(EXIF_IDENTIFIER), exif);
    if (payload.length + 2 >= 65536) return outputBytes;
    const segment = new Uint8Array(payload.length + 4);
    segment[0] = 0xff;
    segment[1] = 0xe1;
    segment[2] = ((payload.length + 2) >>> 8) & 0xff;
    segment[3] = (payload.length + 2) & 0xff;
    segment.set(payload, 4);
    return injectExifIntoJpeg(outputBytes, segment);
  }
  if (outputMime === "image/png") return injectExifIntoPng(outputBytes, exif);
  return outputBytes;
}
