import { parseBulkWatermarkText } from "./bulk-text-parser.mjs";
import { textFitIssues, WATERMARK_FIELDS } from "./template-render.mjs";

const SLOT_LABELS = ["施工前照片", "施工后照片"];

function issue(row, slotIndex, type, message, extra = {}) {
  return {
    type,
    worksheetRow: row.worksheetRow,
    slot: slotIndex,
    message: "第 " + row.worksheetRow + " 行「" + SLOT_LABELS[slotIndex] + "」：" + message,
    ...extra,
  };
}

function sameBytes(left, right) {
  if (!left || !right || left.length !== right.length) return false;
  for (let index = 0; index < left.length; index++) if (left[index] !== right[index]) return false;
  return true;
}

function validatePhotoInfo(row, slotIndex, sourceSlot, informationText, measureContext) {
  const issues = [...(sourceSlot.issues ?? []).map((entry) => ({ ...entry, slot: slotIndex }))];
  const images = sourceSlot.images ?? [];
  if (!images.length) issues.push(issue(row, slotIndex, "missing-image", "没有找到嵌入照片。"));
  else if (images.length > 1) issues.push(issue(row, slotIndex, "multiple-images", "这个照片单元格中有多张图片，请保留一张。"));

  const parsed = parseBulkWatermarkText(informationText ?? "");
  if (parsed.mode === "empty" || parsed.mode === "unrecognized") {
    issues.push(issue(row, slotIndex, "unrecognized-information", "无法识别水印信息，请填写带字段名的完整七项内容。", { unrecognized: parsed.unrecognized }));
  }
  for (const fieldId of parsed.missing) {
    const field = WATERMARK_FIELDS.find((candidate) => candidate.id === fieldId);
    issues.push(issue(row, slotIndex, "missing-field", "缺少「" + (field?.label ?? fieldId) + "」。", { field: fieldId }));
  }
  for (const line of parsed.unrecognized) {
    issues.push(issue(row, slotIndex, "unrecognized-line", "无法识别文字：「" + line + "」。", { value: line }));
  }
  for (const message of textFitIssues(measureContext, parsed.values)) {
    const field = WATERMARK_FIELDS.find((candidate) => message.startsWith(candidate.label));
    issues.push(issue(row, slotIndex, "text-overflow", message, { field: field?.id }));
  }
  return {
    image: images.length === 1 ? images[0] : null,
    informationText: informationText ?? "",
    values: parsed.values,
    issues,
  };
}

export function validateDualWorkbookRows(rows, measureContext) {
  const records = [];
  const issues = [];
  for (const row of rows) {
    const photoSlots = row.photoSlots ?? [];
    const photos = [0, 1].map((slotIndex) => validatePhotoInfo(
      row,
      slotIndex,
      photoSlots[slotIndex] ?? { images: [], issues: [] },
      row.informationTexts?.[slotIndex] ?? "",
      measureContext,
    ));

    const first = photoSlots[0]?.images?.[0];
    const second = photoSlots[1]?.images?.[0];
    const firstId = photoSlots[0]?.cellImageId;
    const secondId = photoSlots[1]?.cellImageId;
    if (first && second && ((firstId && secondId && firstId === secondId) || sameBytes(first.bytes, second.bytes))) {
      const duplicate = issue(row, 1, "duplicate-photo", "与施工前照片重复，请为两个照片槽提供不同照片。", { duplicateOfSlot: 0 });
      photos[1].issues.push(duplicate);
    }
    for (const photo of photos) issues.push(...photo.issues);
    records.push({ worksheetRow: row.worksheetRow, photos, issues: photos.flatMap((photo) => photo.issues) });
  }
  return { records, issues, valid: issues.length === 0 && records.length > 0 };
}
