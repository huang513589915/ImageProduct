import test from "node:test";
import assert from "node:assert/strict";
import { BATCH_CSV_COLUMNS, createBlankBatchCsv, parseBatchManifestCsv } from "../batch-csv.mjs";

test("creates a UTF-8 BOM CSV template with the exact eight Chinese headers", () => {
  const bytes = new TextEncoder().encode(createBlankBatchCsv());
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.equal(new TextDecoder().decode(bytes), "文件名,施工内容,拍摄时间,天气,地点,经度,纬度,海拔\r\n");
  assert.deepEqual(BATCH_CSV_COLUMNS.map(({ label }) => label), ["文件名", "施工内容", "拍摄时间", "天气", "地点", "经度", "纬度", "海拔"]);
});

const HEADER = "文件名,施工内容,拍摄时间,天气,地点,经度,纬度,海拔";

test("parses UTF-8 BOM and CRLF records while preserving spaces and punctuation", () => {
  const result = parseBatchManifestCsv("\uFEFF" + HEADER + "\r\nphoto 1.jpg,示例测试村 GF01,2026.10.18 06:10,晴 20℃,示例县・示例测试村,110.000000°E,30.000000°N,77.1 米\r\n");
  assert.deepEqual(result.errors, []);
  assert.equal(result.records.length, 1);
  assert.deepEqual(result.records[0], {
    csvRow: 2,
    values: {
      filename: "photo 1.jpg",
      construction: "示例测试村 GF01",
      "capture-time": "2026.10.18 06:10",
      weather: "晴 20℃",
      location: "示例县・示例测试村",
      longitude: "110.000000°E",
      latitude: "30.000000°N",
      altitude: "77.1 米",
    },
  });
});

test("parses quoted commas, escaped quotes, and embedded line breaks", () => {
  const result = parseBatchManifestCsv(HEADER + "\nphoto.jpg,\"示例测试村, GF01 \"\"A\"\"\",\"2026.10.18\n06:10\",晴,示例县・示例测试村,110E,30N,77.1米");
  assert.deepEqual(result.errors, []);
  assert.equal(result.records[0].values.construction, "示例测试村, GF01 \"A\"");
  assert.equal(result.records[0].values["capture-time"], "2026.10.18\n06:10");
});

test("reports missing or duplicate headers and uneven rows", () => {
  const missing = parseBatchManifestCsv("文件名,施工内容\nphoto.jpg,内容");
  assert.ok(missing.errors.some((error) => error.message.includes("缺少表头")));
  const duplicate = parseBatchManifestCsv(HEADER + ",海拔\nphoto.jpg,a,b,c,d,e,f,g,h");
  assert.ok(duplicate.errors.some((error) => error.message.includes("重复")));
  const uneven = parseBatchManifestCsv(HEADER + "\nphoto.jpg,only-two");
  assert.deepEqual(uneven.errors, [{ recordNumber: 2, message: "该行有 2 列，表头有 8 列" }]);
});

test("reports malformed quotes and blank CSV files", () => {
  const unclosed = parseBatchManifestCsv(HEADER + "\nphoto.jpg,\"unterminated");
  assert.ok(unclosed.errors.some((error) => error.message.includes("未闭合")));
  const trailingText = parseBatchManifestCsv(HEADER + "\nphoto.jpg,\"value\"oops,c,d,e,f,g,h");
  assert.ok(trailingText.errors.some((error) => error.message.includes("引号结束后")));
  assert.match(parseBatchManifestCsv("").errors[0].message, /为空/);
  assert.match(parseBatchManifestCsv(HEADER + "\n").errors[0].message, /至少需要一行/);
});
