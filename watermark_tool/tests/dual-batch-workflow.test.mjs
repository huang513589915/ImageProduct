import test from "node:test";
import assert from "node:assert/strict";
import { localSample, makeWpsSample } from "./workbook-fixtures.mjs";
import { parseDualBatchWorkbook, createBlankDualBatchWorkbook } from "../dual-batch-workbook.mjs";
import { validateDualWorkbookRows } from "../batch-dual-workbook-validation.mjs";
import { createDualCellImageWorkbook } from "../batch-cell-image-workbook.mjs";
import { unzipSync } from "../assets/vendor/fflate.browser.js";
import { zipSync, strToU8 } from "../assets/vendor/fflate.browser.js";

const text = (name) => `施工内容：${name}\n拍摄时间：2026.11.01 07:11\n天气：晴 20℃\n地点：示例县・${name}\n经度：110.000000°E\n纬度：30.000000°N\n海拔：77.1 米`;
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);

test("creates a four-column dual template", () => {
  const files = unzipSync(createBlankDualBatchWorkbook());
  const worksheet = new TextDecoder().decode(files["xl/worksheets/sheet1.xml"]);
  assert.match(worksheet, /<t>施工前照片<\/t>.*<t>施工后照片<\/t>.*<t>施工前水印信息<\/t>.*<t>施工后水印信息<\/t>/s);
  assert.match(worksheet, /<c r="D21"/);
  const wrongHeaders = files["xl/worksheets/sheet1.xml"].slice();
  const xml = new TextDecoder().decode(wrongHeaders).replace("施工前照片", "图片1");
  files["xl/worksheets/sheet1.xml"] = new TextEncoder().encode(xml);
  const invalid = parseDualBatchWorkbook(zipSync(files, { level: 0 }));
  assert.match(invalid.errors[0].message, /表头必须依次/);
});

test("rejects repeated WPS image IDs and retains slot-specific watermarks", () => {
  const bytes = makeWpsSample(png, { dual: true });
  const result = parseDualBatchWorkbook(bytes);
  assert.deepEqual(result.errors, []);
  assert.equal(result.rows.length, 3);
  assert.equal(result.rows[0].photoSlots[0].cellImageId, result.rows[0].photoSlots[1].cellImageId);
  assert.notEqual(result.rows[0].informationTexts[0], result.rows[0].informationTexts[1]);
  const validation = validateDualWorkbookRows(result.rows, { font: "", measureText: (value) => ({ width: value.length }) });
  assert.equal(validation.valid, false);
  assert.equal(validation.issues.filter((issue) => issue.type === "duplicate-photo").length, 3);
});

const localPairs = await localSample("doublephoto-watermark-template.xlsx");
if (localPairs) {
  test("maps both photo and watermark columns from the local WPS sample", () => {
    const result = parseDualBatchWorkbook(localPairs);
    assert.deepEqual(result.errors, []);
    assert.equal(result.rows.length, 3);
    for (const row of result.rows) {
      assert.deepEqual(row.photoSlots.map(slot => slot.images.length), [1, 1]);
      assert.notEqual(row.informationTexts[0], row.informationTexts[1]);
    }
  });
}

test("parses distinct ordinary drawing images in photo columns A and B", () => {
  const headers = ["施工前照片", "施工后照片", "施工前水印信息", "施工后水印信息"];
  const headerRow = headers.map((value, index) => `<c r="${String.fromCharCode(65 + index)}1" t="inlineStr"><is><t>${value}</t></is></c>`).join("");
  const infoRow = `<c r="C2" t="inlineStr"><is><t>${text("前")}</t></is></c><c r="D2" t="inlineStr"><is><t>${text("后")}</t></is></c>`;
  const anchor = (column, relationship) => `<xdr:twoCellAnchor><xdr:from><xdr:col>${column}</xdr:col><xdr:row>1</xdr:row></xdr:from><xdr:to><xdr:col>${column}</xdr:col><xdr:row>2</xdr:row></xdr:to><xdr:pic><xdr:blipFill><a:blip r:embed="${relationship}"/></xdr:blipFill></xdr:pic><xdr:clientData/></xdr:twoCellAnchor>`;
  const files = {
    "[Content_Types].xml": strToU8(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/></Types>`),
    "_rels/.rels": strToU8(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Pair" sheetId="1" r:id="rIdSheet"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdSheet" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData><row r="1">${headerRow}</row><row r="2">${infoRow}</row></sheetData><drawing r:id="rIdDrawing"/></worksheet>`),
    "xl/worksheets/_rels/sheet1.xml.rels": strToU8(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdDrawing" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>`),
    "xl/drawings/drawing1.xml": strToU8(`<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${anchor(0, "rIdBefore")}${anchor(1, "rIdAfter")}</xdr:wsDr>`),
    "xl/drawings/_rels/drawing1.xml.rels": strToU8(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdBefore" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/before.png"/><Relationship Id="rIdAfter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/after.jpg"/></Relationships>`),
    "xl/media/before.png": png,
    "xl/media/after.jpg": new Uint8Array([255, 216, 255, 217]),
  };
  const result = parseDualBatchWorkbook(zipSync(files, { level: 0 }));
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rows[0].photoSlots.map((slot) => slot.images[0]?.mime), ["image/png", "image/jpeg"]);
  assert.deepEqual(result.rows[0].informationTexts, [text("前"), text("后")]);
});

test("rejects a missing slot and duplicate bytes before export", () => {
  const rows = [{ worksheetRow: 8, photoSlots: [{ images: [{ name: "a.png", mime: "image/png", bytes: png }], issues: [] }, { images: [], issues: [] }], informationTexts: [text("A"), text("B")], issues: [] }];
  const validation = validateDualWorkbookRows(rows, { font: "", measureText: (value) => ({ width: value.length }) });
  assert.ok(validation.issues.some((issue) => issue.type === "missing-image" && issue.slot === 1));
  assert.equal(validation.valid, false);
  rows[0].photoSlots[1].images = [{ name: "b.png", mime: "image/png", bytes: png }];
  const duplicate = validateDualWorkbookRows(rows, { font: "", measureText: (value) => ({ width: value.length }) });
  assert.ok(duplicate.issues.some((issue) => issue.type === "duplicate-photo"));
});

test("reports missing information fields and values that do not fit the template", () => {
  const rows = [{ worksheetRow: 9, photoSlots: [0, 1].map((slot) => ({ images: [{ name: slot + ".png", mime: "image/png", bytes: new Uint8Array([...png, slot]) }], issues: [] })), informationTexts: [text("A").replace("天气：晴 20℃\n", ""), text("B").replace("施工内容：B", "施工内容：" + "特别长".repeat(100))], issues: [] }];
  const validation = validateDualWorkbookRows(rows, { font: "", measureText: (value) => ({ width: value.length * 20 }) });
  assert.ok(validation.issues.some((entry) => entry.type === "missing-field" && entry.slot === 0 && entry.field === "weather"));
  assert.ok(validation.issues.some((entry) => entry.type === "text-overflow" && entry.slot === 1 && entry.field === "construction"));
  assert.ok(validation.issues.every((entry) => entry.message.includes("第 9 行")));
});

test("writes each pair to A/B rows with independent identifiers", () => {
  const jpeg = new Uint8Array([255, 216, 255, 217]);
  const bytes = createDualCellImageWorkbook([
    [{ bytes: png, mime: "image/png", width: 100, height: 80 }, { bytes: jpeg, mime: "image/jpeg", width: 200, height: 160 }],
    [{ bytes: jpeg, mime: "image/jpeg", width: 300, height: 200 }, { bytes: png, mime: "image/png", width: 400, height: 300 }],
  ]);
  const files = unzipSync(bytes);
  const worksheet = new TextDecoder().decode(files["xl/worksheets/sheet1.xml"]);
  const cells = [...worksheet.matchAll(/<c r="([AB]\d+)"[^>]*><f>_xlfn\.DISPIMG\(&quot;([^&]+)&quot;/gu)];
  assert.deepEqual(cells.map((match) => match[1]), ["A1", "B1", "A2", "B2"]);
  assert.equal(new Set(cells.map((match) => match[2])).size, 4);
  assert.equal((worksheet.match(/<row /g) ?? []).length, 2);
});
