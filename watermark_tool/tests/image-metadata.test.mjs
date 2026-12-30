import test from "node:test";
import assert from "node:assert/strict";
import {
  extractJpegExifSegment,
  extractPngExifData,
  inspectCaptureMetadata,
  isJpeg,
  isPng,
  preserveCaptureMetadata,
} from "../image-metadata.mjs";

function jpegWithExif(tiff = [0x49, 0x49, 0x2a, 0, 8, 0, 0, 0]) {
  const payload = new Uint8Array([69, 120, 105, 102, 0, 0, ...tiff]);
  const segment = new Uint8Array(payload.length + 4);
  segment.set([0xff, 0xe1, (payload.length + 2) >>> 8, (payload.length + 2) & 0xff]);
  segment.set(payload, 4);
  return new Uint8Array([0xff, 0xd8, ...segment, 0xff, 0xda, 0, 2, 1, 2, 0xff, 0xd9]);
}

const crcTable = Array.from({ length: 256 }, (_, index) => {
  let c = index;
  for (let n = 0; n < 8; n++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function pngCrc(data) {
  let crc = 0xffffffff;
  for (const value of data) crc = crcTable[(crc ^ value) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function uint32(value) { return [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]; }
function pngChunk(type, data = []) {
  const typeBytes = [...type].map((letter) => letter.charCodeAt(0));
  const content = [...typeBytes, ...data];
  return new Uint8Array([...uint32(data.length), ...content, ...uint32(pngCrc(content))]);
}
function pngWithExif(exif = [0x49, 0x49, 0x2a, 0, 8, 0, 0, 0]) {
  return new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10,
    ...pngChunk("IHDR", Array(13).fill(0)),
    ...pngChunk("eXIf", exif),
    ...pngChunk("IDAT", [1, 2, 3]),
    ...pngChunk("IEND"),
  ]);
}

test("recognizes image signatures and capture metadata", () => {
  const jpeg = jpegWithExif();
  const png = pngWithExif();
  assert.equal(isJpeg(jpeg), true);
  assert.equal(isPng(png), true);
  assert.equal(inspectCaptureMetadata(jpeg, "image/jpeg").hasCaptureMetadata, true);
  assert.equal(inspectCaptureMetadata(png, "image/png").hasCaptureMetadata, true);
  assert.equal(inspectCaptureMetadata(new Uint8Array([1, 2]), "image/jpeg").hasCaptureMetadata, false);
});

test("preserves EXIF metadata while changing between PNG and JPEG", () => {
  const jpeg = jpegWithExif();
  const jpegExif = extractJpegExifSegment(jpeg).slice(10);
  const jpegOutput = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 9, 8, 0xff, 0xd9]);
  const withJpegExif = preserveCaptureMetadata(jpegOutput, jpeg, "image/jpeg", "image/jpeg");
  assert.deepEqual([...extractJpegExifSegment(withJpegExif).slice(10)], [...jpegExif]);

  const png = pngWithExif();
  const pngExif = extractPngExifData(png);
  const pngOutput = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10,
    ...pngChunk("IHDR", Array(13).fill(0)),
    ...pngChunk("IDAT", [4, 5]),
    ...pngChunk("IEND"),
  ]);
  const withPngExif = preserveCaptureMetadata(pngOutput, jpeg, "image/png", "image/jpeg");
  assert.deepEqual([...extractPngExifData(withPngExif)], [...jpegExif]);
  const backToJpeg = preserveCaptureMetadata(jpegOutput, png, "image/jpeg", "image/png");
  assert.deepEqual([...extractJpegExifSegment(backToJpeg).slice(10)], [...pngExif]);
});
