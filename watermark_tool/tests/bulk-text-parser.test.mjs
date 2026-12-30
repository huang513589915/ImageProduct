import test from "node:test";
import assert from "node:assert/strict";
import { parseBulkWatermarkText } from "../bulk-text-parser.mjs";
import { WATERMARK_FIELDS } from "../template-render.mjs";

const noWeather = WATERMARK_FIELDS.filter((field) => field.id !== "weather");

const expected = {
  construction: "示例测试村 GF01",
  "capture-time": "2026.10.18 06:10",
  weather: "晴 20℃",
  location: "示例县・示例测试村",
  longitude: "110.000000°E",
  latitude: "30.000000°N",
  altitude: "77.1 米",
};

test("recognizes labeled multi-line input and preserves punctuation and spacing", () => {
  const input = `施工内容： ${expected.construction}\n拍摄时间： ${expected["capture-time"]}\n天气：${expected.weather}\n地点：${expected.location}\n经度：${expected.longitude}\n纬度：${expected.latitude}\n海拔：${expected.altitude}`;
  const result = parseBulkWatermarkText(input);
  assert.equal(result.mode, "labeled");
  assert.deepEqual(result.values, expected);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.unrecognized, []);
});

test("recognizes seven ordered values from one pasted line", () => {
  const input = "示例测试村 GF01 2026.10.18 06:10 晴 20℃ 示例县・示例测试村 110.000000°E 30.000000°N 77.1 米";
  const result = parseBulkWatermarkText(input);
  assert.equal(result.mode, "ordered");
  assert.deepEqual(result.values, expected);
  assert.deepEqual(result.missing, []);
});

test("reports missing and unrecognized labeled lines without inventing values", () => {
  const result = parseBulkWatermarkText("施工内容：示例测试村 GF01\n临时备注：请复核");
  assert.equal(result.mode, "labeled");
  assert.deepEqual(result.values, { construction: "示例测试村 GF01" });
  assert.deepEqual(result.missing, ["capture-time", "weather", "location", "longitude", "latitude", "altitude"]);
  assert.deepEqual(result.unrecognized, ["临时备注：请复核"]);
});

test("does not guess when an unlabeled value sequence is ambiguous", () => {
  const result = parseBulkWatermarkText("示例测试村 GF01 晴天 示例县・示例测试村");
  assert.equal(result.mode, "unrecognized");
  assert.deepEqual(result.values, {});
  assert.equal(result.missing.length, 7);
});

test("always parses the full original field order even when a field is hidden", () => {
  const input = Object.values(expected).join("\n");
  const result = parseBulkWatermarkText(input, noWeather);
  assert.equal(result.mode, "ordered");
  assert.deepEqual(result.values, expected);
  assert.deepEqual(result.missing, []);
  const hyphenDate = Object.values(expected).join(" ").replace("2026.10.18", "2026-10-18");
  assert.deepEqual(parseBulkWatermarkText(hyphenDate, noWeather).values, { ...expected, "capture-time": "2026-10-18 06:10" });
});

test("accepts labeled subsets and keeps hidden, empty and unknown inputs distinct", () => {
  const selected = WATERMARK_FIELDS.filter((field) => ["location", "altitude"].includes(field.id));
  const partial = "高度: 77.1 米\r\n位置：示例县・示例测试村";
  const result = parseBulkWatermarkText(partial, selected);
  assert.deepEqual(result, {
    mode: "labeled", values: { location: expected.location, altitude: expected.altitude }, missing: [], unrecognized: [],
  });
  const extra = parseBulkWatermarkText(partial + "\n天气：  \t\n施工：测试\n备注：临时", selected);
  assert.deepEqual(extra.values, { ...result.values, weather: "", construction: "测试" });
  assert.deepEqual(extra.missing, []);
  assert.deepEqual(extra.unrecognized, ["备注：临时"]);
  const blankOnly = parseBulkWatermarkText("地点：  ", selected);
  assert.deepEqual(blankOnly, { mode: "labeled", values: { location: "" }, missing: ["location", "altitude"], unrecognized: [] });
  assert.deepEqual(parseBulkWatermarkText("", selected).missing, ["location", "altitude"]);
});

test("rejects unlabeled subsets and unknown labels instead of remapping values", () => {
  const shortened = noWeather.map((field) => expected[field.id]).join(" ");
  for (const input of [shortened, "备注：" + Object.values(expected).join(" ")]) {
    const result = parseBulkWatermarkText(input, noWeather);
    assert.equal(result.mode, "unrecognized");
    assert.deepEqual(result.values, {});
    assert.deepEqual(result.missing, noWeather.map((field) => field.id));
    assert.deepEqual(result.unrecognized, [input]);
  }
});
