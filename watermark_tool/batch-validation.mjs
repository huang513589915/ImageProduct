import { validateImageFile } from "./image-utils.mjs";
import { textFitIssues, WATERMARK_FIELDS } from "./template-render.mjs";

function groupByFilename(items, getFilename) {
  const groups = new Map();
  for (const item of items) {
    const filename = getFilename(item);
    if (!groups.has(filename)) groups.set(filename, []);
    groups.get(filename).push(item);
  }
  return groups;
}

export function matchBatchFiles(files, records) {
  const issues = [];
  const matches = [];
  const fileGroups = groupByFilename(files, (file) => file.name);
  const recordGroups = groupByFilename(records, (record) => record.values.filename);

  for (const [filename, duplicates] of fileGroups) {
    if (duplicates.length > 1) {
      issues.push({ type: "duplicate-photo", filename, message: "所选照片中存在重复文件名：" + filename });
    }
  }
  for (const [filename, duplicates] of recordGroups) {
    if (!filename) {
      for (const record of duplicates) issues.push({ type: "empty-filename", csvRow: record.csvRow, message: "CSV 第 " + record.csvRow + " 行缺少文件名" });
    } else if (duplicates.length > 1) {
      issues.push({ type: "duplicate-row", filename, csvRows: duplicates.map((record) => record.csvRow), message: "CSV 中存在重复文件名：" + filename });
    }
  }

  const usedRows = new Set();
  for (const [filename, fileItems] of fileGroups) {
    for (const file of fileItems) {
      const validation = validateImageFile(file);
      if (!validation.ok) {
        issues.push({ type: "unsupported-photo", filename, file, message: filename + "：" + validation.message });
      }
    }
    if (fileItems.length !== 1) continue;
    const candidates = recordGroups.get(filename) ?? [];
    if (candidates.length !== 1) {
      if (!candidates.length) issues.push({ type: "unmatched-photo", filename, file: fileItems[0], message: "照片未匹配到 CSV 行：" + filename });
      continue;
    }
    usedRows.add(candidates[0]);
    matches.push({ file: fileItems[0], record: candidates[0] });
  }

  for (const record of records) {
    if (!record.values.filename) continue;
    if (!usedRows.has(record) && !(fileGroups.get(record.values.filename)?.length > 1)) {
      issues.push({ type: "unmatched-row", filename: record.values.filename, csvRow: record.csvRow, message: "CSV 第 " + record.csvRow + " 行没有对应照片：" + record.values.filename });
    }
  }

  return { matches, issues, valid: issues.length === 0 };
}

export function validateBatchFields(records, measureContext) {
  const issues = [];
  for (const record of records) {
    for (const field of WATERMARK_FIELDS) {
      const value = String(record.values[field.id] ?? "");
      if (!value.trim()) {
        issues.push({
          type: "missing-field",
          filename: record.values.filename,
          csvRow: record.csvRow,
          field: field.id,
          message: "CSV 第 " + record.csvRow + " 行" + (record.values.filename ? "（" + record.values.filename + "）" : "") + "缺少“" + field.label + "”",
        });
      }
    }
    for (const message of textFitIssues(measureContext, record.values)) {
      const field = WATERMARK_FIELDS.find((candidate) => message.startsWith(candidate.label));
      issues.push({
        type: "text-overflow",
        filename: record.values.filename,
        csvRow: record.csvRow,
        field: field?.id,
        message: "CSV 第 " + record.csvRow + " 行" + (record.values.filename ? "（" + record.values.filename + "）" : "") + "：" + message,
      });
    }
  }
  return { issues, valid: issues.length === 0 };
}
