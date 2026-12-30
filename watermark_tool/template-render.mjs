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

export function textFitIssues(measureContext, values, fields = WATERMARK_FIELDS) {
  const issues = [];
  measureContext.font = WATERMARK_FONT;
  for (const field of fields) {
    const value = String(values[field.id] ?? "");
    if (!value) continue;
    if (measureContext.measureText(value).width > field.maxWidth) {
      issues.push(field.label + "文字超出可用宽度");
    }
  }
  return issues;
}

export function drawFixedWatermark(context, templateImage, width, height, values, options = {}) {
  const previewValues = options.previewValues ?? values;
  context.clearRect(0, 0, width, height);
  context.drawImage(templateImage, 0, 0, width, height);
  context.save();
  context.fillStyle = WATERMARK_COLOR;
  context.font = WATERMARK_FONT;
  context.letterSpacing = WATERMARK_LETTER_SPACING;
  context.textAlign = "left";
  context.textBaseline = "middle";
  for (const field of WATERMARK_FIELDS) {
    const value = String(previewValues[field.id] ?? "");
    if (value) context.fillText(value, field.x, field.y + 8);
  }
  context.restore();
}
