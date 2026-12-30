import test from "node:test";
import assert from "node:assert/strict";
import { validateWorkbookRows } from "../batch-workbook-validation.mjs";
import { validateDualWorkbookRows } from "../batch-dual-workbook-validation.mjs";
import { WATERMARK_FIELDS } from "../template-render.mjs";

const noWeather = WATERMARK_FIELDS.filter((field) => field.id !== "weather");
const context = { measureText: (value) => ({ width: value.length * 20 }) };
const longWeather = "晴".repeat(100);
const before = { bytes: new Uint8Array([1]) };
const after = { bytes: new Uint8Array([2]) };

function information(weather, construction = "示例村") {
  return [
    "施工内容：" + construction,
    "拍摄时间：2026.10.18 06:10",
    weather === undefined ? "" : "天气：" + weather,
    "地点：示例县・示例村",
    "经度：110.000000°E",
    "纬度：30.000000°N",
    "海拔：77.1 米",
  ].filter(Boolean).join("\n");
}

test("batch checks only selected fields and restores each source row's missing or oversized values", () => {
  const rows = [undefined, "  ", longWeather, "晴"].map((weather, index) => ({
    worksheetRow: index + 3,
    images: [before],
    informationText: information(weather),
  }));
  const partial = validateWorkbookRows(rows, context, noWeather);
  assert.equal(partial.valid, true);
  assert.deepEqual(partial.records.map((record) => record.values.weather), [undefined, "", longWeather, "晴"]);
  const all = validateWorkbookRows(rows, context);
  assert.equal(all.valid, false);
  assert.deepEqual(all.issues.map(({ worksheetRow, type, field }) => [worksheetRow, type, field]), [
    [3, "missing-field", "weather"],
    [4, "missing-field", "weather"],
    [5, "text-overflow", "weather"],
  ]);
  assert.deepEqual(validateWorkbookRows(rows, context, noWeather), partial);
});

test("dual batch applies the same selection but reports only the affected row and photo", () => {
  const rows = [
    [information(undefined, "前"), information("晴", "后")],
    [information(longWeather, "前"), information(" ", "后")],
  ].map((informationTexts, index) => ({
    worksheetRow: index + 8,
    photoSlots: [{ images: [before] }, { images: [after] }],
    informationTexts,
  }));
  const partial = validateDualWorkbookRows(rows, context, noWeather);
  assert.equal(partial.valid, true);
  assert.deepEqual(partial.records[1].photos.map((photo) => [photo.values.construction, photo.values.weather]), [
    ["前", longWeather], ["后", ""],
  ]);
  const all = validateDualWorkbookRows(rows, context);
  assert.equal(all.valid, false);
  assert.deepEqual(all.issues.map(({ worksheetRow, slot, type, field }) => [worksheetRow, slot, type, field]), [
    [8, 0, "missing-field", "weather"],
    [9, 0, "text-overflow", "weather"],
    [9, 1, "missing-field", "weather"],
  ]);
  for (const issue of all.issues) {
    assert.ok(issue.message.includes(issue.slot === 0 ? "施工前照片" : "施工后照片"));
    assert.match(issue.message, /天气/);
  }
  assert.deepEqual(validateDualWorkbookRows(rows, context, noWeather), partial);
});

test("an ambiguous short sequence prompts for field names and reports only selected fields", () => {
  const fields = WATERMARK_FIELDS.filter((field) => field.id === "altitude");
  const row = { worksheetRow: 7, images: [before], informationText: "77.1 米" };
  const result = validateWorkbookRows([row], context, fields);
  assert.equal(result.valid, false);
  assert.match(result.issues.find((issue) => issue.type === "unrecognized-information").message, /字段名.*逐行/);
  assert.deepEqual(result.issues.filter((issue) => issue.type === "missing-field").map((issue) => issue.field), ["altitude"]);
  row.informationText = "海拔：77.1 米";
  assert.equal(validateWorkbookRows([row], context, fields).valid, true);
});

test("hiding overflow leaves unknown lines and each independent photo error blocking the batch", () => {
  const worksheetRow = 12;
  const knownText = information(longWeather);
  const unknownText = knownText + "\n备注：待核对";
  const validRow = { worksheetRow: 2, images: [before], informationText: information("晴") };
  for (const [type, images, issues = []] of [
    ["missing-image", []],
    ["multiple-images", [before, after]],
    ["unreadable-image", [after], [{ type: "unreadable-image", worksheetRow, message: "照片无法读取" }]],
    ["unsupported-image", [after], [{ type: "unsupported-image", worksheetRow, message: "图片格式不受支持" }]],
  ]) {
    const row = { worksheetRow, images, issues, informationText: unknownText };
    const all = validateWorkbookRows([validRow, row], context);
    assert.ok(all.issues.some((issue) => issue.type === "text-overflow" && issue.field === "weather"));
    const partial = validateWorkbookRows([validRow, row], context, noWeather);
    assert.equal(partial.valid, false);
    assert.deepEqual(partial.issues.map((issue) => [issue.worksheetRow, issue.type]), [
      [worksheetRow, type], [worksheetRow, "unrecognized-line"],
    ]);
    const photoOnly = validateWorkbookRows([validRow, { ...row, informationText: knownText }], context, noWeather);
    assert.equal(photoOnly.valid, false);
    assert.deepEqual(photoOnly.issues.map((issue) => issue.type), [type]);
  }
  const textOnly = validateWorkbookRows([validRow, { worksheetRow, images: [after], informationText: unknownText }], context, noWeather);
  assert.equal(textOnly.valid, false);
  assert.deepEqual(textOnly.issues.map((issue) => issue.type), ["unrecognized-line"]);
});

test("dual batch keeps duplicate and unreadable photos associated with the right slots after a field change", () => {
  const row = {
    worksheetRow: 6,
    photoSlots: [
      { images: [before], issues: [{ type: "unreadable-image", worksheetRow: 6, message: "照片无法读取" }] },
      { images: [before] },
    ],
    informationTexts: [information(longWeather), information(longWeather) + "\n备注：待核对"],
  };
  const all = validateDualWorkbookRows([row], context);
  assert.equal(all.issues.filter((issue) => issue.type === "text-overflow").length, 2);
  const partial = validateDualWorkbookRows([row], context, noWeather);
  assert.equal(partial.valid, false);
  assert.deepEqual(partial.issues.map(({ worksheetRow, slot, type }) => [worksheetRow, slot, type]), [
    [6, 0, "unreadable-image"],
    [6, 1, "unrecognized-line"],
    [6, 1, "duplicate-photo"],
  ]);
  const duplicateOnly = validateDualWorkbookRows([{
    ...row,
    photoSlots: [{ images: [before] }, { images: [before] }],
    informationTexts: [information(longWeather), information(longWeather)],
  }], context, noWeather);
  assert.equal(duplicateOnly.valid, false);
  assert.deepEqual(duplicateOnly.issues.map((issue) => issue.type), ["duplicate-photo"]);
});
