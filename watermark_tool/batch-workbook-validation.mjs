import { parseBulkWatermarkText } from "./bulk-text-parser.mjs";
import { textFitIssues, WATERMARK_FIELDS } from "./template-render.mjs";

function rowIssue(row, type, message, extra = {}) {
  return { type, worksheetRow: row.worksheetRow, message: "第 " + row.worksheetRow + " 行：" + message, ...extra };
}

export function validateWorkbookRows(rows, measureContext) {
  const records = [];
  const issues = [];
  for (const row of rows) {
    const rowIssues = [...(row.issues ?? [])];
    if (row.images.length === 0) {
      rowIssues.push(rowIssue(row, "missing-image", "照片列中没有嵌入图片。"));
    } else if (row.images.length > 1) {
      rowIssues.push(rowIssue(row, "multiple-images", "照片列中有多张图片，请每行只放一张。"));
    }

    const parsed = parseBulkWatermarkText(row.informationText ?? "");
    if (parsed.mode === "empty" || parsed.mode === "unrecognized") {
      rowIssues.push(rowIssue(row, "unrecognized-information", "无法识别水印信息，请按模板粘贴七项带字段名的内容。", { unrecognized: parsed.unrecognized }));
    }
    for (const fieldId of parsed.missing) {
      const field = WATERMARK_FIELDS.find((candidate) => candidate.id === fieldId);
      rowIssues.push(rowIssue(row, "missing-field", "缺少“" + (field?.label ?? fieldId) + "”。", { field: fieldId }));
    }
    for (const line of parsed.unrecognized) {
      rowIssues.push(rowIssue(row, "unrecognized-line", "无法识别文字：“" + line + "”。", { value: line }));
    }
    for (const message of textFitIssues(measureContext, parsed.values)) {
      const field = WATERMARK_FIELDS.find((candidate) => message.startsWith(candidate.label));
      rowIssues.push(rowIssue(row, "text-overflow", message, { field: field?.id }));
    }
    records.push({
      worksheetRow: row.worksheetRow,
      image: row.images.length === 1 ? row.images[0] : null,
      informationText: row.informationText ?? "",
      values: parsed.values,
      issues: rowIssues,
    });
    issues.push(...rowIssues);
  }
  return { records, issues, valid: issues.length === 0 && records.length > 0 };
}
