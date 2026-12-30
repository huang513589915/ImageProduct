export const BATCH_CSV_COLUMNS = Object.freeze([
  { key: "filename", label: "文件名" },
  { key: "construction", label: "施工内容" },
  { key: "capture-time", label: "拍摄时间" },
  { key: "weather", label: "天气" },
  { key: "location", label: "地点" },
  { key: "longitude", label: "经度" },
  { key: "latitude", label: "纬度" },
  { key: "altitude", label: "海拔" },
]);

export function createBlankBatchCsv() {
  return "\uFEFF" + BATCH_CSV_COLUMNS.map((column) => column.label).join(",") + "\r\n";
}

function parseCsvRecords(source) {
  const text = String(source ?? "").replace(/^\uFEFF/, "");
  const records = [];
  const errors = [];
  let row = [];
  let field = "";
  let state = "plain";
  let recordNumber = 1;

  function pushField() {
    row.push(field);
    field = "";
    state = "plain";
  }

  function pushRecord() {
    pushField();
    if (row.some((value) => value.length > 0)) records.push({ recordNumber, values: row });
    row = [];
    recordNumber++;
  }

  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    const next = text[index + 1];
    if (state === "quoted") {
      if (char === '"' && next === '"') {
        field += '"';
        index++;
      } else if (char === '"') {
        state = "closed";
      } else if (char === "\r" && next === "\n") {
        field += "\r\n";
        index++;
      } else {
        field += char;
      }
      continue;
    }

    if (state === "closed") {
      if (char === ",") {
        pushField();
      } else if (char === "\r" || char === "\n") {
        if (char === "\r" && next === "\n") index++;
        pushRecord();
      } else {
        errors.push({ recordNumber, message: "引号结束后只能出现逗号或换行" });
        state = "plain";
        field += char;
      }
      continue;
    }

    if (char === '"') {
      if (field.length === 0) state = "quoted";
      else errors.push({ recordNumber, message: "未加引号的字段中出现引号" });
    } else if (char === ",") {
      pushField();
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && next === "\n") index++;
      pushRecord();
    } else {
      field += char;
    }
  }

  if (state === "quoted") errors.push({ recordNumber, message: "字段引号未闭合" });
  if (row.length || field.length || state === "closed") pushRecord();
  return { records, errors };
}

export function parseBatchManifestCsv(source) {
  const parsed = parseCsvRecords(source);
  if (parsed.errors.length) return { records: [], errors: parsed.errors };
  if (!parsed.records.length) return { records: [], errors: [{ recordNumber: 1, message: "CSV 文件为空" }] };

  const headerRecord = parsed.records[0];
  const headers = headerRecord.values.map((value) => value.trim());
  const errors = [];
  const indices = new Map();
  for (let index = 0; index < headers.length; index++) {
    const header = headers[index];
    if (indices.has(header)) errors.push({ recordNumber: 1, message: "表头“" + header + "”重复" });
    else indices.set(header, index);
    if (!BATCH_CSV_COLUMNS.some((column) => column.label === header)) {
      errors.push({ recordNumber: 1, message: "表头“" + (header || "(空)") + "”不受支持" });
    }
  }
  for (const column of BATCH_CSV_COLUMNS) {
    if (!indices.has(column.label)) errors.push({ recordNumber: 1, message: "缺少表头“" + column.label + "”" });
  }
  if (errors.length) return { records: [], errors };

  const records = [];
  for (const record of parsed.records.slice(1)) {
    if (record.values.length !== headers.length) {
      errors.push({ recordNumber: record.recordNumber, message: "该行有 " + record.values.length + " 列，表头有 " + headers.length + " 列" });
      continue;
    }
    const values = {};
    for (const column of BATCH_CSV_COLUMNS) values[column.key] = record.values[indices.get(column.label)];
    records.push({ csvRow: record.recordNumber, values });
  }
  if (!errors.length && records.length === 0) {
    errors.push({ recordNumber: 2, message: "CSV 至少需要一行照片信息" });
  }
  return { records: errors.length ? [] : records, errors };
}
