import { localSample } from "./workbook-fixtures.mjs";

// Executed in Edge, independent of the workspace controls. Use real source
// pixels to catch a clipped label, a hidden row fragment or an extra rule.
async function checkPixels(referenceUrl) {
  const { WATERMARK_FIELDS, renderWatermark, textFitIssues } = await import("./template-render.mjs");
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const pixels = () => ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const width = 1728;
  const edges = [408, 585, 763, 940, 1117, 1295, 1472];
  const values = Object.fromEntries(WATERMARK_FIELDS.map((field, i) => [field.id, "示例" + i]));
  const template = new Image();
  template.src = "./assets/watermark-template.png";
  await template.decode();
  canvas.width = width;
  canvas.height = 1472;
  ctx.drawImage(template, 0, 0);
  const blank = pixels();
  renderWatermark(canvas, template, values);
  const original = pixels();

  function check(condition, message) {
    if (!condition) throw new Error(message);
  }
  function compareRows(actual, start, source, sourceStart, count, columns = width) {
    for (let y = 0; y < count; y++) {
      const a = (start + y) * width * 4;
      const b = (sourceStart + y) * width * 4;
      for (let x = 0; x < columns * 4; x++) {
        if (actual[a + x] !== source[b + x]) {
          throw new Error("Unexpected pixel at " + Math.floor(x / 4) + ", " + (start + y));
        }
      }
    }
  }

  function labelCenter(data, i, left, right) {
    let first, last;
    for (let y = edges[i] + 10; y < edges[i + 1] - 10; y++) {
      let ink = 0;
      for (let x = left; x < right; x++) {
        if (data[(y * width + x) * 4] < 90) ink++;
      }
      if (ink > 10) {
        first ??= y;
        last = y;
      }
    }
    check(last - first > 70, "Missing or clipped text in row " + (i + 1));
    return (first + last) / 2;
  }

  function ruleCenters(data) {
    const runs = [];
    for (let y = 410; y < canvas.height; y++) {
      let brightness = 0;
      for (let x = 1100; x < 1700; x += 4) brightness += data[(y * width + x) * 4];
      if (brightness / 150 > 220) continue;
      if (runs.at(-1)?.end === y - 1) runs.at(-1).end = y;
      else runs.push({ start: y, end: y });
    }
    return runs.map(({ start, end }) => {
      check(end - start < 5, "Double rule at y=" + start);
      return (start + end) / 2;
    });
  }

  compareRows(original, 0, blank, 0, 408);
  compareRows(original, 408, blank, 408, 1064, 560);
  check(textFitIssues(ctx, { weather: "晴".repeat(12) }).length === 1, "Letter spacing must count toward the width limit");
  const without = id => WATERMARK_FIELDS.filter(field => field.id !== id);
  const withoutWeather = without("weather");
  let noWeather;
  const cases = [
    without("construction"), withoutWeather, without("altitude"),
    ...[5, 4, 3, 2, 1].map(count => withoutWeather.slice(-count)),
  ];
  for (const fields of cases) {
    renderWatermark(canvas, template, values, fields);
    const data = pixels();
    const selection = fields.map(field => field.id).join(", ");
    check(canvas.width === width && canvas.height === edges[fields.length], "Wrong dimensions for " + selection);
    compareRows(data, 0, blank, 0, 408);
    const rules = ruleCenters(data);
    check(rules.length === fields.length - 1, "Unexpected rule count for " + selection);
    const centers = [];
    for (const [i, field] of fields.entries()) {
      if (i) check(Math.abs(rules[i - 1] - edges[i]) <= 1, "Misplaced rule in row " + (i + 1));
      const y = Math.round((edges[i] + edges[i + 1]) / 2);
      compareRows(data, y - 54, original, field.y - 54, 108);
      const label = labelCenter(data, i, 0, 560);
      const value = labelCenter(data, i, 560, 1100);
      check(Math.abs(label - value) <= 12, "Misaligned text in " + field.label);
      centers.push(label);
      for (let line = edges[i]; line < edges[i + 1]; line++) {
        if (line >= y - 54 && line < y + 54) continue;
        for (let p = line * width * 4; p < (line + 1) * width * 4; p += 4) {
          if (data[p + 3] !== 255 || data[p] < 90) throw new Error("Missing texture or stray ink at y=" + line);
        }
      }
    }
    if (fields === withoutWeather) noWeather = { centers, rules };
  }
  renderWatermark(canvas, template, values);
  compareRows(pixels(), 0, original, 0, 1472);

  if (referenceUrl) {
    const reference = new Image();
    reference.src = referenceUrl;
    await reference.decode();
    ctx.drawImage(reference, 0, 0, width, width * reference.height / reference.width);
    const data = pixels();
    const rules = ruleCenters(data);
    check(rules.length === 5, "Expected five rules in the six-row reference");
    rules.forEach((y, i) => check(Math.abs(y - noWeather.rules[i]) <= 5, "Rule differs from reference at " + y));
    noWeather.centers.forEach((y, i) => {
      check(Math.abs(y - labelCenter(data, i, 0, 560)) <= 16, "Label differs from reference in row " + (i + 1));
    });
  }
}

export async function runLayoutChecks(cdp) {
  const reference = await localSample("中国移动水印模板 3无天气版本.png");
  const url = reference ? "data:image/png;base64," + reference.toString("base64") : null;
  await cdp.evaluate("(" + checkPixels.toString() + ")(" + JSON.stringify(url) + ")");
  console.log("PASS: original pixels, compact rows, text alignment, rules and restoration" +
    (reference ? ", including the six-row reference." : " without local samples."));
}
