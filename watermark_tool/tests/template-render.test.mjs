import test from "node:test";
import assert from "node:assert/strict";
import {
  drawFixedWatermark,
  textFitIssues,
  WATERMARK_FIELDS,
  WATERMARK_FONT,
} from "../template-render.mjs";

function recordingContext() {
  const calls = [];
  return {
    calls,
    fillStyle: "",
    font: "",
    textAlign: "",
    textBaseline: "",
    save() { calls.push(["save"]); },
    restore() { calls.push(["restore"]); },
    clearRect(...args) { calls.push(["clearRect", ...args]); },
    drawImage(...args) { calls.push(["drawImage", ...args]); },
    fillText(...args) { calls.push(["fillText", ...args]); },
    measureText(text) { return { width: text.length * 42 }; },
  };
}

test("draws the untouched template first and overlays only the entered text at fixed positions", () => {
  const context = recordingContext();
  const template = { id: "fixed-template" };
  const values = {
    construction: "示例测试村 GF01",
    "capture-time": "2026.10.18 06:10",
    weather: "晴 20℃",
    location: "示例县・示例测试村",
    longitude: "110.000000°E",
    latitude: "30.000000°N",
    altitude: "77.1米",
  };

  drawFixedWatermark(context, template, 1728, 1472, values);

  assert.deepEqual(context.calls[1], ["drawImage", template, 0, 0, 1728, 1472]);
  assert.equal(context.calls.some((call) => call[0] === "fillRect"), false);
  const textCalls = context.calls.filter((call) => call[0] === "fillText");
  assert.equal(textCalls.length, WATERMARK_FIELDS.length);
  assert.deepEqual(textCalls.map((call) => call.slice(1)), WATERMARK_FIELDS.map((field) => [
    values[field.id], field.x, field.y + 8,
  ]));
  assert.equal(context.font, WATERMARK_FONT);
  assert.equal(context.textAlign, "left");
  assert.equal(context.textBaseline, "middle");
});

test("draws only supplied values while keeping their fixed field positions", () => {
  const context = recordingContext();
  drawFixedWatermark(context, { id: "template" }, 1728, 1472, { weather: "晴 20℃" });

  assert.deepEqual(context.calls.filter((call) => call[0] === "fillText"), [
    ["fillText", "晴 20℃", 580, 800],
  ]);
});

test("reports only values wider than the corresponding blank field", () => {
  const context = recordingContext();
  const issues = textFitIssues(context, {
    construction: "内容".repeat(30),
    weather: "晴 20℃",
  });

  assert.deepEqual(issues, ["施工内容文字超出可用宽度"]);
  assert.equal(context.font, WATERMARK_FONT);
});
