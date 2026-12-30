import test from "node:test";
import assert from "node:assert/strict";
import { localSample, makeWpsSample } from "./workbook-fixtures.mjs";
import { createBlankBatchWorkbook, parseBatchWorkbook } from "../batch-workbook.mjs";
import { zipSync, strToU8, unzipSync } from "../assets/vendor/fflate.browser.js";
import { validateWorkbookRows } from "../batch-workbook-validation.mjs";

const PNG_BYTES = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
const JPEG_BYTES = new Uint8Array([255, 216, 255, 217]);

function makeWorkbook({ drawing = "", drawingRels = "", cellImages = "", cellImagesRels = "", media = {}, worksheetRows = "", sharedStrings = "" } = {}) {
  const files = {
    "[Content_Types].xml": `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>${cellImages ? '<Relationship Id="rIdCellImages" Type="http://www.wps.cn/officeDocument/2020/cellImage" Target="cellimages.xml"/>' : ""}</Relationships>`,
    "xl/worksheets/sheet1.xml": `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>照片</t></is></c><c r="B1" t="inlineStr"><is><t>水印信息</t></is></c></row>${worksheetRows}</sheetData>${drawing ? "<drawing r:id=\"rIdDraw\"/>" : ""}</worksheet>`,
    ...media,
  };
  if (sharedStrings) files["xl/sharedStrings.xml"] = sharedStrings;
  if (cellImages) {
    files["xl/cellimages.xml"] = cellImages;
    if (cellImagesRels) files["xl/_rels/cellimages.xml.rels"] = cellImagesRels;
  }
  if (drawing) {
    files["xl/worksheets/_rels/sheet1.xml.rels"] = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdDraw" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>`;
    files["xl/drawings/drawing1.xml"] = drawing;
    if (drawingRels) files["xl/drawings/_rels/drawing1.xml.rels"] = drawingRels;
  }
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, value]) => [path, value instanceof Uint8Array ? value : strToU8(value)])), { level: 0 });
}

function pictureAnchor(row, column, id, anchorType = "twoCellAnchor") {
  const to = anchorType === "twoCellAnchor" ? `<xdr:to><xdr:col>${column}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row + 1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` : "";
  return `<xdr:${anchorType}><xdr:from><xdr:col>${column}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>${to}<xdr:pic><xdr:blipFill><a:blip r:embed="${id}"/></xdr:blipFill></xdr:pic><xdr:clientData/></xdr:${anchorType}>`;
}

const drawingRels = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdPng" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/><Relationship Id="rIdJpg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image2.jpg"/></Relationships>`;
const textBlock = "施工内容：示例测试村 GF01\n拍摄时间：2026.10.18 06:10\n天气：晴 20℃\n地点：示例县・示例测试村\n经度：110.000000°E\n纬度：30.000000°N\n海拔：77.1 米";

test("creates a readable two-column XLSX template with twenty blank photo rows", () => {
  const packageFiles = unzipSync(createBlankBatchWorkbook());
  const worksheet = new TextDecoder().decode(packageFiles["xl/worksheets/sheet1.xml"]);
  assert.match(worksheet, /<t>照片<\/t>/);
  assert.match(worksheet, /<t>水印信息<\/t>/);
  assert.match(worksheet, /<col min="1" max="1" width="28"/);
  assert.match(worksheet, /<row r="21" ht="120"/);
  assert.ok(!packageFiles["xl/worksheets/_rels/sheet1.xml.rels"]);
});

test("parses embedded PNG/JPEG pictures and shared/inline multiline text by row anchor", () => {
  const strings = `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="1" uniqueCount="1"><si><t xml:space="preserve">${textBlock.replaceAll("\n", "&#10;")}</t></si></sst>`;
  const rows = `<row r="2"><c r="B2" t="s"><v>0</v></c></row><row r="3"><c r="B3" t="inlineStr"><is><t xml:space="preserve">${textBlock.replaceAll("\n", "&#10;")}</t></is></c></row>`;
  const drawing = `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${pictureAnchor(1, 0, "rIdPng")}${pictureAnchor(2, 0, "rIdJpg", "oneCellAnchor")}</xdr:wsDr>`;
  const workbook = makeWorkbook({ drawing, drawingRels, worksheetRows: rows, sharedStrings: strings, media: {
    "xl/media/image1.png": PNG_BYTES,
    "xl/media/image2.jpg": JPEG_BYTES,
  } });

  const result = parseBatchWorkbook(workbook);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rows.map((row) => [row.worksheetRow, row.images[0].mime]), [[2, "image/png"], [3, "image/jpeg"]]);
  assert.equal(result.rows[0].informationText, textBlock);
  assert.equal(result.rows[1].informationText, textBlock);
  assert.deepEqual([...result.rows[0].images[0].bytes], [...PNG_BYTES]);
  assert.deepEqual([...result.rows[1].images[0].bytes], [...JPEG_BYTES]);
});

test("reports multiple pictures and pictures anchored outside the photo column", () => {
  const drawing = `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${pictureAnchor(1, 0, "rIdPng")}${pictureAnchor(1, 0, "rIdPng")}${pictureAnchor(2, 1, "rIdJpg")}</xdr:wsDr>`;
  const workbook = makeWorkbook({ drawing, drawingRels, media: { "xl/media/image1.png": PNG_BYTES, "xl/media/image2.jpg": JPEG_BYTES } });
  const result = parseBatchWorkbook(workbook);
  assert.equal(result.rows[0].images.length, 2);
  assert.equal(result.rows[1].images.length, 1);
  assert.ok(result.rows[1].issues.some((issue) => issue.type === "picture-column"));

  const validation = validateWorkbookRows(result.rows, { font: "", measureText: (value) => ({ width: value.length * 10 }) });
  assert.ok(validation.issues.some((issue) => issue.type === "multiple-images" && issue.worksheetRow === 2));
  assert.ok(validation.issues.some((issue) => issue.type === "picture-column" && issue.worksheetRow === 3));
});

test("rejects unsupported or missing embedded image media and malformed workbooks", () => {
  const unsupportedDrawing = `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${pictureAnchor(1, 0, "rIdBad")}</xdr:wsDr>`;
  const unsupportedRels = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdBad" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image.gif"/></Relationships>`;
  const unsupported = parseBatchWorkbook(makeWorkbook({ drawing: unsupportedDrawing, drawingRels: unsupportedRels, media: { "xl/media/image.gif": new Uint8Array([71, 73, 70, 56]) } }));
  assert.ok(unsupported.rows[0].issues.some((issue) => issue.type === "unsupported-image"));

  const externalRels = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdBad" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="https://example.invalid/photo.png" TargetMode="External"/></Relationships>`;
  const external = parseBatchWorkbook(makeWorkbook({ drawing: unsupportedDrawing, drawingRels: externalRels }));
  assert.ok(external.rows[0].issues.some((issue) => issue.type === "external-image"));

  const missingMediaRels = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdBad" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/missing.png"/></Relationships>`;
  const missingMedia = parseBatchWorkbook(makeWorkbook({ drawing: unsupportedDrawing, drawingRels: missingMediaRels }));
  assert.ok(missingMedia.rows[0].issues.some((issue) => issue.type === "missing-media" && issue.worksheetRow === 2));

  assert.ok(parseBatchWorkbook(new Uint8Array([1, 2, 3])).errors.length > 0);
});

test("parses WPS DISPIMG identifiers, including multiple identifiers sharing one media relationship", () => {
  const image1 = `<etc:cellImage><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="ID_FIRST"/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rIdShared"/></xdr:blipFill></xdr:pic></etc:cellImage>`;
  const image2 = `<etc:cellImage><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="3" name="ID_SECOND"/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rIdShared"/></xdr:blipFill></xdr:pic></etc:cellImage>`;
  const cellImages = `<etc:cellImages xmlns:etc="http://www.wps.cn/officeDocument/2017/etCustomData" xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${image1}${image2}</etc:cellImages>`;
  const cellImagesRels = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdShared" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/></Relationships>`;
  const rows = `<row r="2"><c r="A2" t="str"><f>_xlfn.DISPIMG(&quot;ID_FIRST&quot;,1)</f><v>=DISPIMG(&quot;ID_FIRST&quot;,1)</v></c><c r="B2" t="inlineStr"><is><t>${textBlock}</t></is></c></row><row r="3"><c r="A3" t="str"><f>DISPIMG('ID_SECOND',1)</f><v>=DISPIMG(&quot;ID_SECOND&quot;,1)</v></c><c r="B3" t="inlineStr"><is><t>${textBlock}</t></is></c></row>`;
  const workbook = makeWorkbook({
    cellImages,
    cellImagesRels,
    worksheetRows: rows,
    media: { "xl/media/image1.png": PNG_BYTES },
  });

  const result = parseBatchWorkbook(workbook);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rows.map((row) => [row.worksheetRow, row.cellImageId, row.images.length, row.images[0]?.mime]), [
    [2, "ID_FIRST", 1, "image/png"],
    [3, "ID_SECOND", 1, "image/png"],
  ]);
  assert.deepEqual(result.rows.map((row) => row.informationText), [textBlock, textBlock]);
});

test("reports WPS formulas without matching ids, media relationships, or supported media", () => {
  const makeWps = (formulaId, { cellImageId = "ID_MAPPED", imageRelationship = "rIdPhoto", relation = "<Relationship Id=\"rIdPhoto\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/image\" Target=\"media/photo.png\"/>", media = { "xl/media/photo.png": PNG_BYTES } } = {}) => {
    const cellImages = `<etc:cellImages xmlns:etc="http://www.wps.cn/officeDocument/2017/etCustomData" xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><etc:cellImage><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="${cellImageId}"/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="${imageRelationship}"/></xdr:blipFill></xdr:pic></etc:cellImage></etc:cellImages>`;
    const worksheetRows = `<row r="2"><c r="A2" t="str"><f>_xlfn.DISPIMG(&quot;${formulaId}&quot;,1)</f></c><c r="B2" t="inlineStr"><is><t>${textBlock}</t></is></c></row>`;
    const cellImagesRels = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relation}</Relationships>`;
    return parseBatchWorkbook(makeWorkbook({ cellImages, cellImagesRels, worksheetRows, media }));
  };

  assert.ok(makeWps("ID_MISSING").rows[0].issues.some((issue) => issue.type === "missing-cell-image" && issue.worksheetRow === 2));
  assert.ok(makeWps("ID_MAPPED", { relation: "", imageRelationship: "rIdMissing" }).rows[0].issues.some((issue) => issue.type === "invalid-cell-image-relationship" && issue.worksheetRow === 2));
  const malformedRelationships = makeWorkbook({
    cellImages: `<etc:cellImages xmlns:etc="http://www.wps.cn/officeDocument/2017/etCustomData"><etc:cellImage/></etc:cellImages>`,
    cellImagesRels: `<Relationships><Relationship`,
    worksheetRows: `<row r="2"><c r="A2" t="str"><f>_xlfn.DISPIMG(&quot;ID_MAPPED&quot;,1)</f></c><c r="B2" t="inlineStr"><is><t>${textBlock}</t></is></c></row>`,
  });
  assert.ok(parseBatchWorkbook(malformedRelationships).rows[0].issues.some((issue) => issue.type === "invalid-cell-image-relationships" && issue.worksheetRow === 2));
  assert.ok(makeWps("ID_MAPPED", { media: { "xl/media/photo.png": new Uint8Array([71, 73, 70, 56]) } }).rows[0].issues.some((issue) => issue.type === "unsupported-image" && issue.worksheetRow === 2));

  const unsupportedFormula = makeWorkbook({
    cellImages: `<etc:cellImages xmlns:etc="http://www.wps.cn/office/2017/etCustomData"/>`,
    worksheetRows: `<row r="2"><c r="A2" t="str"><f>_xlfn.IMAGE(&quot;https://example.invalid/photo.png&quot;)</f></c><c r="B2" t="inlineStr"><is><t>${textBlock}</t></is></c></row>`,
  });
  assert.ok(parseBatchWorkbook(unsupportedFormula).rows[0].issues.some((issue) => issue.type === "unsupported-picture-formula" && issue.worksheetRow === 2));
});

test("imports a WPS workbook, resolves its three DISPIMG photos, and retains unmatched data rows for validation", async () => {
  const sourceWorkbook = await localSample("photo-watermark-template.xlsx") ?? makeWpsSample(PNG_BYTES);
  const result = parseBatchWorkbook(sourceWorkbook);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rows.slice(0, 3).map((row) => [row.worksheetRow, row.images.length, row.images[0]?.mime]), [
    [2, 1, "image/png"],
    [3, 1, "image/png"],
    [4, 1, "image/png"],
  ]);
  assert.equal(result.rows.length, 8, "Non-empty rows without a photo must remain visible to preflight.");
  assert.ok(result.rows.slice(3).every((row) => row.images.length === 0));
  const validation = validateWorkbookRows(result.rows, { font: "", measureText: (value) => ({ width: value.length }) });
  assert.equal(validation.valid, false, "Unmatched rows in the workbook should block export.");
  assert.ok(validation.issues.some((issue) => issue.type === "missing-image" && issue.worksheetRow === 5));
});

test("validates all seven labeled fields and reports missing or oversized values by worksheet row", () => {
  const complete = textBlock;
  const invalid = complete.replace("天气：晴 20℃\n", "") + "\n额外文字";
  const values = [
    { worksheetRow: 4, informationText: invalid, images: [{ name: "row-4.png", mime: "image/png", bytes: PNG_BYTES }], issues: [] },
    { worksheetRow: 5, informationText: complete.replace("施工内容：示例测试村 GF01", "施工内容：" + "超长".repeat(100)), images: [{ name: "row-5.png", mime: "image/png", bytes: PNG_BYTES }], issues: [] },
  ];
  const validation = validateWorkbookRows(values, { font: "", measureText: (value) => ({ width: value.length * 20 }) });
  assert.ok(validation.issues.some((issue) => issue.type === "missing-field" && issue.worksheetRow === 4 && issue.field === "weather"));
  assert.ok(validation.issues.some((issue) => issue.type === "unrecognized-line" && issue.worksheetRow === 4));
  assert.ok(validation.issues.some((issue) => issue.type === "text-overflow" && issue.worksheetRow === 5 && issue.field === "construction"));
});

test("treats whitespace-only labeled values as missing and keeps worksheet row context", () => {
  const blankWeather = textBlock.replace("天气：晴 20℃", "天气：   \t");
  const result = validateWorkbookRows([{
    worksheetRow: 18,
    informationText: blankWeather,
    images: [{ name: "row-18.png", mime: "image/png", bytes: PNG_BYTES }],
    issues: [],
  }], { font: "", measureText: (value) => ({ width: value.length * 10 }) });
  const weatherIssue = result.issues.find((issue) => issue.type === "missing-field" && issue.field === "weather");
  assert.ok(weatherIssue);
  assert.match(weatherIssue.message, /第 18 行/);
  assert.match(weatherIssue.message, /天气/);
});
