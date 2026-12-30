import test from "node:test";
import assert from "node:assert/strict";
import {
  drawFixedWatermark,
  renderWatermark,
  watermarkLayout,
  textFitIssues,
  WATERMARK_FIELDS,
  WATERMARK_FONT,
} from "../template-render.mjs";

test("lays out all 127 non-empty field sets in template order regardless of click order", () => {
  const heights = [0, 585, 763, 940, 1117, 1295, 1472, 1472];
  for (let mask = 1; mask < 128; mask++) {
    const expected = WATERMARK_FIELDS.filter((_, i) => mask & (1 << i));
    const { width, height, full, rows } = watermarkLayout([...expected].reverse());
    assert.equal(width, 1728);
    assert.equal(height, heights[expected.length]);
    assert.equal(full, mask === 127);
    assert.deepEqual(rows.map(row => row.field), expected);
    assert.equal(rows[0].top, 408);
    assert.equal(rows.at(-1).bottom, height);
    for (const [i, row] of rows.entries()) {
      if (i) assert.equal(row.top, rows[i - 1].bottom);
      if (full) {
        assert.equal(row.y, row.field.y);
      } else {
        assert.ok([177, 178].includes(row.bottom - row.top));
        assert.equal(row.bottom, heights[i + 1]);
        assert.ok(Math.abs(row.y - (row.top + row.bottom) / 2) <= 0.5);
      }
    }
  }
});

test("prevents a title-only watermark and ignores duplicate selections", () => {
  assert.throws(() => watermarkLayout([]), /至少选择一项/);
  const weather = WATERMARK_FIELDS[2];
  assert.deepEqual(watermarkLayout([weather, weather]), watermarkLayout([weather]));
});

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

test("keeps each selected label at native size, aligns its value and draws only internal rules", () => {
  const context = recordingContext();
  const canvas = { getContext: () => context };
  const template = {};
  const values = Object.fromEntries(WATERMARK_FIELDS.map(field => [field.id, field.label]));
  for (const omitted of WATERMARK_FIELDS) {
    context.calls.length = 0;
    const fields = WATERMARK_FIELDS.filter(field => field !== omitted);
    assert.equal(renderWatermark(canvas, template, values, fields), canvas);
    assert.deepEqual([canvas.width, canvas.height], [1728, 1472]);
    const strips = context.calls.filter(call => call[0] === "drawImage").map(call => call.slice(2));
    assert.deepEqual(strips[0], [0, 0, 1728, 408, 0, 0, 1728, 408]);
    const labels = strips.filter(([, , , h]) => h === 108);
    const text = context.calls.filter(call => call[0] === "fillText");
    assert.equal(labels.length, fields.length);
    assert.deepEqual(text.map(call => call[1]), fields.map(field => field.label));
    for (const [i, field] of fields.entries()) {
      const label = labels[i];
      const center = label[5] + 54;
      assert.deepEqual(label, [0, field.y - 54, 1728, 108, 0, center - 54, 1728, 108]);
      assert.deepEqual(text[i], ["fillText", field.label, field.x, center + 8]);
    }
    const rules = strips.filter(([, y]) => y === 553);
    assert.deepEqual(rules.map(strip => strip[5] + 3), [585, 763, 940, 1117, 1295]);
  }
});

test("shrinks to one row without a rule and returns to the original seven-field rendering", () => {
  const template = {};
  const context = recordingContext();
  const canvas = { getContext: () => context };
  const values = { construction: "示例村", altitude: "77.1 米" };
  const original = recordingContext();
  drawFixedWatermark(original, template, 1728, 1472, values);
  for (let n = 0; n < 3; n++) {
    context.calls.length = 0;
    renderWatermark(canvas, template, values, [WATERMARK_FIELDS.at(-1)]);
    assert.deepEqual([canvas.width, canvas.height], [1728, 585]);
    assert.equal(context.calls.filter(call => call[0] === "drawImage").length, 4);
    assert.deepEqual(context.calls.filter(call => call[0] === "fillText"), [
      ["fillText", values.altitude, 580, 505],
    ]);

    context.calls.length = 0;
    renderWatermark(canvas, template, values);
    assert.deepEqual([canvas.width, canvas.height], [1728, 1472]);
    assert.deepEqual(context.calls, original.calls);
  }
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

test("accounts for the rendered letter spacing when a visible value is near the width limit", () => {
  const context = recordingContext();
  context.measureText = function (text) {
    return { width: text.length * (90 + parseFloat(this.letterSpacing ?? "0")) };
  };
  const values = { construction: "村".repeat(11), weather: "晴".repeat(12) };
  assert.deepEqual(textFitIssues(context, values), ["天气文字超出可用宽度"]);
  assert.deepEqual(textFitIssues(context, values, WATERMARK_FIELDS.slice(0, 1)), []);
});
