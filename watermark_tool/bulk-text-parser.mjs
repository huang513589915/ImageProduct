import { WATERMARK_FIELDS } from "./template-render.mjs";

const LABELED_FIELD = /^(施工内容|施工|拍摄时间|拍摄日期时间|时间|天气|地点|位置|经度|纬度|海拔|高度)\s*[：:]\s*(.*)$/u;
const LABEL_TO_ID = new Map([
  ["施工内容", "construction"], ["施工", "construction"],
  ["拍摄时间", "capture-time"], ["拍摄日期时间", "capture-time"], ["时间", "capture-time"],
  ["天气", "weather"], ["地点", "location"], ["位置", "location"],
  ["经度", "longitude"], ["纬度", "latitude"], ["海拔", "altitude"], ["高度", "altitude"],
]);

function parseLabeledLines(text) {
  const values = {};
  const unrecognized = [];
  for (const rawLine of text.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(LABELED_FIELD);
    if (!match) {
      unrecognized.push(line);
      continue;
    }
    // Keep a known blank label separate from an omitted field or unknown line.
    values[LABEL_TO_ID.get(match[1])] = match[2].trim();
  }
  return { values, unrecognized };
}

function parseOrderedValues(text) {
  // An unknown label must not become part of the construction or location.
  if (/^\s*\p{L}[\p{L}\d_-]*[ \t]*[：:]/mu.test(text)) return null;
  const source = text.replace(/\s+/gu, " ").trim();
  const date = /20\d{2}[./-]\d{1,2}[./-]\d{1,2}\s+\d{1,2}:\d{2}/u.exec(source);
  const longitude = /\d{1,3}\.\d{3,}\s*°?\s*(?:[Ee]|东经)/u.exec(source);
  const latitude = /\d{1,2}\.\d{3,}\s*°?\s*(?:[Nn]|北纬)/u.exec(source);
  const altitude = /\d+(?:\.\d+)?\s*(?:米|m)\s*$/iu.exec(source);
  const weatherPattern = /(?:晴|多云|阴|小雨|中雨|大雨|暴雨|阵雨|雷雨|雷阵雨|雨夹雪|小雪|中雪|大雪|雾|霾|沙尘|风)\s*-?\d+(?:\.\d+)?\s*(?:℃|°C|度)/u;
  const weather = weatherPattern.exec(source);

  if (!date || !longitude || !latitude || !altitude || !weather) return null;
  if (!(date.index < weather.index && weather.index < longitude.index && longitude.index < latitude.index && latitude.index < altitude.index)) return null;

  const construction = source.slice(0, date.index).trim();
  const location = source.slice(weather.index + weather[0].length, longitude.index).trim();
  if (!construction || !location) return null;

  return {
    construction,
    "capture-time": date[0],
    weather: weather[0],
    location,
    longitude: longitude[0].trim(),
    latitude: latitude[0].trim(),
    altitude: altitude[0].trim(),
  };
}

export function parseBulkWatermarkText(text, fields = WATERMARK_FIELDS) {
  const input = String(text ?? "").trim();
  if (!input) return { mode: "empty", values: {}, missing: fields.map((field) => field.id), unrecognized: [] };

  const labeled = parseLabeledLines(input);
  if (Object.keys(labeled.values).length > 0) {
    const missing = fields.filter((field) => !labeled.values[field.id]).map((field) => field.id);
    return { mode: "labeled", values: labeled.values, missing, unrecognized: labeled.unrecognized };
  }

  const ordered = parseOrderedValues(input);
  if (ordered) return { mode: "ordered", values: ordered, missing: [], unrecognized: [] };
  return {
    mode: "unrecognized",
    values: {},
    missing: fields.map((field) => field.id),
    unrecognized: [input],
  };
}
