import test from "node:test";
import assert from "node:assert/strict";
import { matchBatchFiles, validateBatchFields } from "../batch-validation.mjs";

function file(name, type = "image/jpeg") { return { name, type }; }
function record(filename, csvRow = 2) { return { csvRow, values: { filename } }; }
const validValues = {
  filename: "photo.jpg",
  construction: "示例测试村 GF01",
  "capture-time": "2026.10.18 06:10",
  weather: "晴 20℃",
  location: "示例县・示例测试村",
  longitude: "110.000000°E",
  latitude: "30.000000°N",
  altitude: "77.1 米",
};

function measureContext() {
  return { font: "", measureText: (value) => ({ width: Array.from(value).length * 10 }) };
}

test("matches selected files by exact full filename including extension", () => {
  const result = matchBatchFiles([file("photo.jpg"), file("inside.png", "image/png")], [
    record("photo.jpg", 2),
    record("inside.png", 3),
  ]);
  assert.equal(result.valid, true);
  assert.deepEqual(result.matches.map(({ file: photo, record: row }) => [photo.name, row.csvRow]), [
    ["photo.jpg", 2],
    ["inside.png", 3],
  ]);
});

test("reports a photo without an exact filename match and a CSV row without a photo", () => {
  const result = matchBatchFiles([file("photo.jpg")], [record("Photo.jpg", 2), record("extra.png", 3)]);
  assert.equal(result.valid, false);
  assert.deepEqual(result.issues.filter(({ type }) => type === "unmatched-photo").map(({ filename }) => filename), ["photo.jpg"]);
  assert.deepEqual(result.issues.filter(({ type }) => type === "unmatched-row").map(({ filename }) => filename), ["Photo.jpg", "extra.png"]);
});

test("rejects duplicate selected filenames and duplicate CSV filenames", () => {
  const result = matchBatchFiles([file("photo.jpg"), file("photo.jpg")], [record("photo.jpg", 2), record("photo.jpg", 3)]);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(({ type }) => type === "duplicate-photo"));
  assert.ok(result.issues.some(({ type }) => type === "duplicate-row"));
});

test("reports unsupported image files and rows without a filename", () => {
  const result = matchBatchFiles([file("photo.webp", "image/webp")], [record("")]);
  assert.ok(result.issues.some(({ type }) => type === "unsupported-photo"));
  assert.ok(result.issues.some(({ type }) => type === "empty-filename"));
});

test("requires every watermark field and reports the CSV row and field", () => {
  const values = { ...validValues, weather: "  ", latitude: "" };
  const result = validateBatchFields([{ csvRow: 4, values }], measureContext());
  assert.equal(result.valid, false);
  assert.deepEqual(result.issues.map(({ field }) => field), ["weather", "latitude"]);
  assert.ok(result.issues.every(({ message }) => message.includes("第 4 行") && message.includes("photo.jpg")));
});

test("reports values that exceed the fixed template field width", () => {
  const values = { ...validValues, construction: "超长".repeat(120) };
  const result = validateBatchFields([{ csvRow: 2, values }], measureContext());
  assert.equal(result.valid, false);
  assert.equal(result.issues.length, 1);
  assert.equal(result.issues[0].type, "text-overflow");
  assert.equal(result.issues[0].field, "construction");
  assert.match(result.issues[0].message, /第 2 行.*施工内容/);
});
