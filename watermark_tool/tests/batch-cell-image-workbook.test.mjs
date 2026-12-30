import test from "node:test";
import assert from "node:assert/strict";
import { createCellImageWorkbook } from "../batch-cell-image-workbook.mjs";
import { unzipSync } from "../assets/vendor/fflate.browser.js";

const PNG_BYTES = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
const JPEG_BYTES = new Uint8Array([255, 216, 255, 217]);

test("creates a WPS cell-image workbook with the first photo in A1", () => {
  const bytes = createCellImageWorkbook([{ bytes: PNG_BYTES, mime: "image/png", width: 320, height: 240 }]);
  const files = unzipSync(bytes);
  const worksheet = new TextDecoder().decode(files["xl/worksheets/sheet1.xml"]);
  const cellImages = new TextDecoder().decode(files["xl/cellimages.xml"]);
  const cellImageRels = new TextDecoder().decode(files["xl/_rels/cellimages.xml.rels"]);

  assert.match(worksheet, /<c r="A1" t="str"><f>_xlfn\.DISPIMG\(&quot;ID_[A-F0-9]+_1&quot;,1\)<\/f>/);
  assert.doesNotMatch(worksheet, /<c r="B1"|<t>/);
  const identifier = worksheet.match(/<c r="A1"[^>]*><f>_xlfn\.DISPIMG\(&quot;(ID_[A-F0-9]+_1)&quot;,1\)<\/f>/)?.[1];
  assert.ok(identifier);
  assert.match(cellImages, new RegExp(`<xdr:cNvPr id="2" name="${identifier}"`));
  assert.match(cellImageRels, /Type="http:\/\/schemas\.openxmlformats\.org\/officeDocument\/2006\/relationships\/image" Target="media\/image1\.png"/);
  assert.deepEqual(files["xl/media/image1.png"], PNG_BYTES);
  assert.ok(!files["xl/worksheets/_rels/sheet1.xml.rels"], "Cell images should not use floating worksheet drawing relationships.");

  assert.match(cellImages, new RegExp(`<a:blip r:embed="rIdImage1"`));
});

test("keeps mixed PNG and JPEG rows in order with unique ids and original pixel dimensions", () => {
  const photos = [
    { bytes: PNG_BYTES, mime: "image/png", width: 320, height: 240 },
    { bytes: JPEG_BYTES, mime: "image/jpeg", width: 1200, height: 1800 },
  ];
  const files = unzipSync(createCellImageWorkbook(photos));
  const worksheet = new TextDecoder().decode(files["xl/worksheets/sheet1.xml"]);
  const cellImages = new TextDecoder().decode(files["xl/cellimages.xml"]);
  const relationships = new TextDecoder().decode(files["xl/_rels/cellimages.xml.rels"]);
  const formulas = [...worksheet.matchAll(/<c r="(A\d+)" t="str"><f>_xlfn\.DISPIMG\(&quot;(ID_[A-F0-9]+_\d+)&quot;,1\)<\/f>/g)];
  const ids = [...cellImages.matchAll(/<xdr:cNvPr id="\d+" name="([^"]+)"/g)].map((match) => match[1]);

  assert.deepEqual(formulas.map((match) => [match[1], match[2]]), [["A1", ids[0]], ["A2", ids[1]]]);
  assert.equal(new Set(ids).size, 2);
  assert.match(relationships, /Id="rIdImage1"[^>]+Target="media\/image1\.png"/);
  assert.match(relationships, /Id="rIdImage2"[^>]+Target="media\/image2\.jpg"/);
  assert.deepEqual(files["xl/media/image1.png"], PNG_BYTES);
  assert.deepEqual(files["xl/media/image2.jpg"], JPEG_BYTES);
  assert.match(cellImages, /cx="2400300" cy="1800225"/);
  assert.match(cellImages, /cx="2286000" cy="3429000"/);
  assert.equal((worksheet.match(/<row /g) ?? []).length, 2);
});

test("rejects empty, unsupported, mismatched, or dimensionless output photos", () => {
  assert.throws(() => createCellImageWorkbook([]), /At least one photo/);
  assert.throws(() => createCellImageWorkbook([{ bytes: PNG_BYTES, mime: "image/jpeg", width: 1, height: 1 }]), /matching PNG or JPEG/);
  assert.throws(() => createCellImageWorkbook([{ bytes: JPEG_BYTES, mime: "image/gif", width: 1, height: 1 }]), /matching PNG or JPEG/);
  assert.throws(() => createCellImageWorkbook([{ bytes: PNG_BYTES, mime: "image/png", width: 0, height: 1 }]), /positive pixel dimensions/);
});
