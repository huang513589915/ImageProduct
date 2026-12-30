import { validateWatermarkText } from "./workbook-watermark-validation.mjs";
import { WATERMARK_FIELDS } from "./template-render.mjs";

function rowIssue(row, type, message, extra = {}) {
  return { type, worksheetRow: row.worksheetRow, message: "第 " + row.worksheetRow + " 行：" + message, ...extra };
}

export function validateWorkbookRows(rows, measureContext, fields = WATERMARK_FIELDS) {
  const records = [];
  const issues = [];
  for (const row of rows) {
    const rowIssues = [...(row.issues ?? [])];
    if (row.images.length === 0) {
      rowIssues.push(rowIssue(row, "missing-image", "照片列中没有嵌入图片。"));
    } else if (row.images.length > 1) {
      rowIssues.push(rowIssue(row, "multiple-images", "照片列中有多张图片，请每行只放一张。"));
    }

    const parsed = validateWatermarkText(row.informationText, measureContext, fields, rowIssue.bind(null, row));
    rowIssues.push(...parsed.issues);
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
