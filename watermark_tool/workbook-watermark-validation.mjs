import { parseBulkWatermarkText } from "./bulk-text-parser.mjs";
import { textFitIssues } from "./template-render.mjs";

export function validateWatermarkText(text, measureContext, fields, createIssue) {
  const parsed = parseBulkWatermarkText(text, fields);
  const issues = [];
  if (parsed.mode === "empty" || parsed.mode === "unrecognized") {
    issues.push(createIssue("unrecognized-information", "无法识别水印信息，请按“字段名：内容”逐行填写已选字段。", { unrecognized: parsed.unrecognized }));
  }
  for (const fieldId of parsed.missing) {
    const field = fields.find((candidate) => candidate.id === fieldId);
    issues.push(createIssue("missing-field", "缺少“" + field.label + "”。", { field: fieldId }));
  }
  for (const line of parsed.unrecognized) {
    issues.push(createIssue("unrecognized-line", "无法识别文字：“" + line + "”。请检查并按“字段名：内容”逐行填写。", { value: line }));
  }
  for (const message of textFitIssues(measureContext, parsed.values, fields)) {
    const field = fields.find((candidate) => message.startsWith(candidate.label));
    issues.push(createIssue("text-overflow", message, { field: field?.id }));
  }
  return { values: parsed.values, issues };
}
