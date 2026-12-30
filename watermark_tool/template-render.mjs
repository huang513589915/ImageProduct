export const WATERMARK_FIELDS = Object.freeze([
  { id: "construction", label: "施工内容", placeholder: "例如：示例新村 GF01", x: 580, y: 483, maxWidth: 1100 },
  { id: "capture-time", label: "拍摄时间", placeholder: "例如：2026.10.18 06:10", x: 580, y: 635, maxWidth: 1100 },
  { id: "weather", label: "天气", placeholder: "例如：晴 20℃", x: 580, y: 792, maxWidth: 1100 },
  { id: "location", label: "地点", placeholder: "例如：示例县・示例新村", x: 580, y: 944, maxWidth: 1100 },
  { id: "longitude", label: "经度", placeholder: "例如：110.000000°E", x: 580, y: 1100, maxWidth: 1100 },
  { id: "latitude", label: "纬度", placeholder: "例如：30.000000°N", x: 580, y: 1253, maxWidth: 1100 },
  { id: "altitude", label: "海拔", placeholder: "例如：77.1米", x: 580, y: 1405, maxWidth: 1100 },
]);

export const WATERMARK_FONT = "700 90px 'Microsoft YaHei', 'SimHei', sans-serif";
export const WATERMARK_COLOR = "#080808";
export const WATERMARK_LETTER_SPACING = "6px";

const WIDTH = 1728;
const HEIGHT = 1472;
const HEADER_HEIGHT = 408;
const LABEL_HALF_HEIGHT = 54;
// In the clear template the rules are not evenly spaced. Each source band
// includes the whole label and some blank texture, but neither adjacent rule.
const SOURCE_BANDS = {
  construction: [416, 548],
  "capture-time": [564, 705],
  weather: [721, 860],
  location: [881, 1016],
  longitude: [1033, 1173],
  latitude: [1190, 1324],
  altitude: [1342, 1472],
};

export function watermarkLayout(fields = WATERMARK_FIELDS) {
  const selected = new Set(fields.map(field => field.id));
  const visible = WATERMARK_FIELDS.filter(field => selected.has(field.id));
  if (!visible.length) throw new RangeError("请至少选择一项水印内容");

  const full = visible.length === WATERMARK_FIELDS.length;
  const originalEdges = [HEADER_HEIGHT, 556, 713, 870, 1024, 1181, 1333, HEIGHT];
  const edge = i => full ? originalEdges[i] : HEADER_HEIGHT + Math.round(i * (HEIGHT - HEADER_HEIGHT) / 6);
  const rows = visible.map((field, i) => {
    const top = edge(i);
    const bottom = edge(i + 1);
    const y = full ? field.y : Math.round((top + bottom) / 2);
    return { field, top, bottom, y };
  });
  return { width: WIDTH, height: edge(rows.length), full, rows };
}

function setTextStyle(context) {
  context.font = WATERMARK_FONT;
  context.letterSpacing = WATERMARK_LETTER_SPACING;
}

export function textFitIssues(measureContext, values, fields = WATERMARK_FIELDS) {
  const issues = [];
  setTextStyle(measureContext);
  for (const field of fields) {
    const value = String(values[field.id] ?? "");
    if (!value) continue;
    if (measureContext.measureText(value).width > field.maxWidth) {
      issues.push(field.label + "文字超出可用宽度");
    }
  }
  return issues;
}

function drawValues(context, values, rows) {
  context.save();
  context.fillStyle = WATERMARK_COLOR;
  setTextStyle(context);
  context.textAlign = "left";
  context.textBaseline = "middle";
  for (const { field, y } of rows) {
    const value = String(values[field.id] ?? "");
    if (value) context.fillText(value, field.x, y + 8);
  }
  context.restore();
}

export function drawFixedWatermark(context, templateImage, width, height, values, options = {}) {
  context.clearRect(0, 0, width, height);
  context.drawImage(templateImage, 0, 0, width, height);
  drawValues(context, options.previewValues ?? values, watermarkLayout().rows);
}

export function renderWatermark(canvas, templateImage, values, fields = WATERMARK_FIELDS) {
  const { width, height, full, rows } = watermarkLayout(fields);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const context = canvas.getContext("2d");
  if (full) {
    drawFixedWatermark(context, templateImage, width, height, values);
    return canvas;
  }

  context.clearRect(0, 0, width, height);
  function strip(sourceY, sourceHeight, destY, destHeight = sourceHeight) {
    context.drawImage(templateImage, 0, sourceY, width, sourceHeight, 0, destY, width, destHeight);
  }
  strip(0, HEADER_HEIGHT, 0);
  for (const { field, top, bottom, y } of rows) {
    const [sourceTop, sourceBottom] = SOURCE_BANDS[field.id];
    const half = LABEL_HALF_HEIGHT;
    // Keep both the label and colon at native resolution. Only stretch the
    // empty texture on either side of this band to fill the new row.
    strip(sourceTop, field.y - half - sourceTop, top, y - half - top);
    strip(field.y - half, 2 * half, y - half);
    strip(field.y + half, sourceBottom - field.y - half, y + half, bottom - y - half);
  }
  // Overlay the first original rule once at each internal boundary.
  for (const { top } of rows.slice(1)) strip(553, 7, top - 3);
  drawValues(context, values, rows);
  return canvas;
}
