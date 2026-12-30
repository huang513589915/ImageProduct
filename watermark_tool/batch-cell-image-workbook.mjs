import { isJpeg, isPng } from "./image-metadata.mjs";
import { strToU8, zipSync } from "./assets/vendor/fflate.browser.js";

const XML_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const DOCUMENT_REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const CELL_IMAGE_NS = "http://www.wps.cn/officeDocument/2017/etCustomData";
const CELL_IMAGE_REL = "http://www.wps.cn/officeDocument/2020/cellImage";
const IMAGE_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image";
const EMU_PER_PIXEL = 9525;
const DISPLAY_MAX_WIDTH = 252;
const DISPLAY_MAX_HEIGHT = 360;

function xmlEscape(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function randomImageId(index) {
  const random = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(random);
  } else {
    for (let byte = 0; byte < random.length; byte++) random[byte] = Math.floor(Math.random() * 256);
  }
  return "ID_" + Array.from(random, (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase() + "_" + index;
}

function normalizeImage(image, index) {
  const bytes = image?.bytes instanceof Uint8Array ? image.bytes : new Uint8Array(image?.bytes ?? []);
  const mime = image?.mime;
  if (!bytes.length || !(mime === "image/png" && isPng(bytes)) && !(mime === "image/jpeg" && isJpeg(bytes))) {
    throw new Error("Image " + (index + 1) + " must contain matching PNG or JPEG image data.");
  }
  const width = Number(image.width);
  const height = Number(image.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error("Image " + (index + 1) + " must have positive pixel dimensions.");
  }
  const scale = Math.min(1, DISPLAY_MAX_WIDTH / width, DISPLAY_MAX_HEIGHT / height);
  const displayWidth = Math.max(1, Math.round(width * scale));
  const displayHeight = Math.max(1, Math.round(height * scale));
  const extension = mime === "image/png" ? "png" : "jpg";
  return {
    bytes,
    mime,
    width,
    height,
    displayWidth,
    displayHeight,
    rowHeight: Math.max(15, Math.ceil(displayHeight * 0.75)),
    extension,
    mediaPath: "xl/media/image" + (index + 1) + "." + extension,
    identifier: randomImageId(index + 1),
    relationshipId: "rIdImage" + (index + 1),
  };
}

function createWorksheetXml(images) {
  const rows = images.map((image, index) => {
    const rowNumber = index + 1;
    const formula = "_xlfn.DISPIMG(\"" + image.identifier + "\",1)";
    return `<row r="${rowNumber}" ht="${image.rowHeight}" customHeight="1"><c r="A${rowNumber}" t="str"><f>${xmlEscape(formula)}</f><v>${xmlEscape("=" + formula.replace("_xlfn.", ""))}</v></c></row>`;
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${XML_NS}" xmlns:r="${DOCUMENT_REL_NS}"><dimension ref="A1:A${images.length}"/><sheetViews><sheetView workbookViewId="0" showGridLines="1"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="1" width="36" customWidth="1"/></cols><sheetData>${rows.join("")}</sheetData><pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/></worksheet>`;
}

function createDualWorksheetXml(rows) {
  const sheetRows = rows.map((pair, index) => {
    const rowNumber = index + 1;
    const cells = pair.map((image, slot) => {
      const column = slot === 0 ? "A" : "B";
      const formula = "_xlfn.DISPIMG(\"" + image.identifier + "\",1)";
      return `<c r="${column}${rowNumber}" t="str"><f>${xmlEscape(formula)}</f><v>${xmlEscape("=" + formula.replace("_xlfn.", ""))}</v></c>`;
    }).join("");
    return `<row r="${rowNumber}" ht="${Math.max(...pair.map((image) => image.rowHeight))}" customHeight="1">${cells}</row>`;
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${XML_NS}" xmlns:r="${DOCUMENT_REL_NS}"><dimension ref="A1:B${rows.length}"/><sheetViews><sheetView workbookViewId="0" showGridLines="1"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="2" width="36" customWidth="1"/></cols><sheetData>${sheetRows.join("")}</sheetData><pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/></worksheet>`;
}

function createCellImagesXml(images) {
  const entries = images.map((image, index) => {
    const pictureId = index + 2;
    const widthEmu = Math.round(image.displayWidth * EMU_PER_PIXEL);
    const heightEmu = Math.round(image.displayHeight * EMU_PER_PIXEL);
    return `<etc:cellImage><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${pictureId}" name="${image.identifier}" descr="watermarked photo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="${image.relationshipId}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${widthEmu}" cy="${heightEmu}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic></etc:cellImage>`;
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><etc:cellImages xmlns:etc="${CELL_IMAGE_NS}" xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${DOCUMENT_REL_NS}">${entries.join("")}</etc:cellImages>`;
}

function createCellImageRelationshipsXml(images) {
  const relationships = images.map((image) =>
    `<Relationship Id="${image.relationshipId}" Type="${IMAGE_REL}" Target="media/${image.mediaPath.split("/").at(-1)}"/>`,
  );
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PACKAGE_REL_NS}">${relationships.join("")}</Relationships>`;
}

function createContentTypesXml(images) {
  const imageDefaults = [...new Set(images.map((image) => image.extension))]
    .map((extension) => `<Default Extension="${extension}" ContentType="${extension === "png" ? "image/png" : "image/jpeg"}"/>`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${imageDefaults}<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/cellimages.xml" ContentType="application/vnd.wps-officedocument.cellimage+xml"/></Types>`;
}

const STATIC_FILES = Object.freeze({
  "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PACKAGE_REL_NS}"><Relationship Id="rIdOfficeDocument" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${XML_NS}" xmlns:r="${DOCUMENT_REL_NS}"><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="合成照片" sheetId="1" r:id="rIdSheet"/></sheets><calcPr calcId="191029"/></workbook>`,
  "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PACKAGE_REL_NS}"><Relationship Id="rIdSheet" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rIdCellImages" Type="${CELL_IMAGE_REL}" Target="cellimages.xml"/></Relationships>`,
});

/**
 * Create an image-only XLSX workbook using WPS cell-image parts and DISPIMG formulas.
 * @param {{bytes: Uint8Array, mime: "image/png" | "image/jpeg", width: number, height: number}[]} sourceImages
 * @returns {Uint8Array}
 */
export function createCellImageWorkbook(sourceImages) {
  if (!Array.isArray(sourceImages) || sourceImages.length === 0) {
    throw new Error("At least one photo is required to create an output workbook.");
  }
  const images = sourceImages.map(normalizeImage);
  const files = Object.fromEntries(Object.entries(STATIC_FILES).map(([path, xml]) => [path, strToU8(xml)]));
  files["[Content_Types].xml"] = strToU8(createContentTypesXml(images));
  files["xl/worksheets/sheet1.xml"] = strToU8(createWorksheetXml(images));
  files["xl/cellimages.xml"] = strToU8(createCellImagesXml(images));
  files["xl/_rels/cellimages.xml.rels"] = strToU8(createCellImageRelationshipsXml(images));
  for (const image of images) files[image.mediaPath] = image.bytes;
  return zipSync(files, { level: 0 });
}

/** Create a no-header two-column WPS cell-image workbook from ordered photo pairs. */
export function createDualCellImageWorkbook(sourceRows) {
  if (!Array.isArray(sourceRows) || sourceRows.length === 0) {
    throw new Error("At least one photo pair is required to create an output workbook.");
  }
  if (sourceRows.some((row) => !Array.isArray(row) || row.length !== 2)) {
    throw new Error("Every output row must contain exactly two photos.");
  }
  const rows = sourceRows.map((row, rowIndex) => row.map((image, slotIndex) => normalizeImage(image, rowIndex * 2 + slotIndex)));
  const images = rows.flat();
  const files = Object.fromEntries(Object.entries(STATIC_FILES).map(([path, xml]) => [path, strToU8(xml)]));
  files["[Content_Types].xml"] = strToU8(createContentTypesXml(images));
  files["xl/worksheets/sheet1.xml"] = strToU8(createDualWorksheetXml(rows));
  files["xl/cellimages.xml"] = strToU8(createCellImagesXml(images));
  files["xl/_rels/cellimages.xml.rels"] = strToU8(createCellImageRelationshipsXml(images));
  for (const image of images) files[image.mediaPath] = image.bytes;
  return zipSync(files, { level: 0 });
}
