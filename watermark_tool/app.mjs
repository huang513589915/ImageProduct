import { decodeImageFile, validateImageFile } from "./image-utils.mjs";
import { inspectCaptureMetadata, preserveCaptureMetadata } from "./image-metadata.mjs";
import { drawComposition } from "./photo-composition.mjs";
import { parseBulkWatermarkText } from "./bulk-text-parser.mjs";
import { createFieldSelector } from "./field-selector.mjs";
import { renderWatermark, textFitIssues, WATERMARK_FIELDS } from "./template-render.mjs";

const $ = (selector) => document.querySelector(selector);
const photoInput = $("#photo-input");
const compositionCanvas = $("#composition-canvas");
const watermarkCanvas = $("#watermark-render-canvas");
const state = {
  template: null,
  photo: null,
  photoMetadata: null,
  previewActive: false,
  unrecognized: false,
};
const selection = createFieldSelector($("#single-fields"), () => {
  syncManualFields();
  updateContent();
});

function showError(message) { window.alert(message); }
function disposeImage(loaded) { if (loaded && loaded.dispose) loaded.dispose(); }
function updateFileLabel(selector, text) { $(selector).textContent = text; }

function getValues() {
  const values = {};
  for (const field of WATERMARK_FIELDS) values[field.id] = $("#field-" + field.id).value;
  return values;
}

function syncManualFields() {
  const fields = selection.fields;
  for (const field of WATERMARK_FIELDS) {
    $("#field-" + field.id).closest(".watermark-field").hidden = !fields.includes(field);
  }
}

function renderFitWarning(issues) {
  const warning = $("#fit-warning");
  warning.hidden = issues.length === 0;
  warning.replaceChildren();
  if (issues.length) {
    const heading = document.createElement("strong");
    heading.textContent = "请缩短以下内容后再导出。";
    const list = document.createElement("ul");
    for (const issue of issues) {
      const item = document.createElement("li");
      item.textContent = issue;
      list.append(item);
    }
    warning.append(heading, list);
  }
}

function refreshWatermark({ parsed = false } = {}) {
  const values = getValues();
  const fields = selection.fields;
  const missing = fields.filter(field => !values[field.id].trim());
  const hasValues = missing.length < fields.length;
  const issues = textFitIssues(watermarkCanvas.getContext("2d"), values, fields);
  renderFitWarning(issues);
  $("#download-watermark").disabled = !state.template || !hasValues || issues.length > 0;

  const messages = [];
  if (state.unrecognized) messages.push("有文字无法识别，请按“字段名：内容”逐行填写。");
  if (!hasValues) {
    messages.push("请至少填写一个已选字段后再下载。");
  } else if (missing.length) {
    messages.push("尚未填写 " + missing.map(field => field.label).join("、") + "。");
  }
  const status = $("#parse-status");
  status.classList.toggle("warning", state.previewActive && messages.length > 0);
  if (parsed && hasValues) {
    const count = fields.length - missing.length;
    messages.unshift("已识别" + (count === 7 ? "七" : count) + "项信息并填入。");
  }
  status.textContent = state.previewActive ? messages.join("") : "";
  if (state.template) renderWatermark(watermarkCanvas, state.template, values, fields);
  renderComposition();
}

function updateExportEnabled() {
  const metadataWarningNeedsAck = !$("#metadata-confirm-wrap").hidden && !$("#metadata-confirm").checked;
  $("#export-photo").disabled = $("#download-watermark").disabled || !state.photo || !$("#accuracy-confirm").checked || metadataWarningNeedsAck;
}

function renderComposition() {
  const canvas = compositionCanvas;
  const empty = $("#composition-empty");
  if (!state.template || (!state.photo && !state.previewActive)) {
    $("#composition-dimensions").textContent = "照片原图尺寸将在这里显示";
    $("#composition-status").textContent = "预览在本机生成";
    canvas.hidden = true;
    empty.hidden = false;
    updateExportEnabled();
    return;
  }

  if (state.photo) {
    canvas.width = state.photo.width;
    canvas.height = state.photo.height;
    const context = canvas.getContext("2d");
    const rect = drawComposition(context, state.photo.image, watermarkCanvas, canvas.width, canvas.height, {
      widthPercent: Number($("#size-range").value),
      opacity: Number($("#opacity-range").value) / 100,
    });
    $("#composition-dimensions").textContent = canvas.width + " × " + canvas.height + " px";
    $("#composition-status").textContent = "左边距 " + rect.marginX + "px · 底边距 " + rect.marginY + "px";
  } else {
    canvas.width = watermarkCanvas.width;
    canvas.height = watermarkCanvas.height;
    const context = canvas.getContext("2d");
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(watermarkCanvas, 0, 0);
    $("#composition-dimensions").textContent = canvas.width + " × " + canvas.height + " px · 水印预览";
    $("#composition-status").textContent = "上传照片后显示最终合成效果";
  }
  canvas.hidden = false;
  empty.hidden = true;
  updateExportEnabled();
}

function updateRangeLabels() {
  $("#size-output").value = $("#size-range").value + "%";
  $("#opacity-output").value = $("#opacity-range").value + "%";
}

function selectedOutputMime() {
  const selected = $("#output-format").value;
  return selected === "source" ? state.photo && state.photo.mime : selected;
}

async function updateMetadataNotice() {
  const photo = state.photo;
  const notice = $("#metadata-notice");
  const confirmationWrap = $("#metadata-confirm-wrap");
  confirmationWrap.hidden = true;
  $("#metadata-confirm").checked = false;
  if (!photo) {
    notice.textContent = "选中照片后会检查原图拍摄信息。";
    notice.className = "metadata-notice";
    state.photoMetadata = null;
    updateExportEnabled();
    return;
  }
  try {
    const bytes = new Uint8Array(await photo.file.arrayBuffer());
    if (state.photo !== photo) return;
    state.photoMetadata = inspectCaptureMetadata(bytes, photo.mime);
    if (state.photoMetadata.hasCaptureMetadata) {
      notice.textContent = "检测到原图 EXIF 拍摄信息；导出时会保留原值。";
      notice.className = "metadata-notice";
    } else {
      notice.textContent = "原图没有可识别的 EXIF 拍摄时间/位置数据。";
      notice.className = "metadata-notice";
    }
  } catch {
    if (state.photo !== photo) return;
    state.photoMetadata = { hasCaptureMetadata: false, type: null };
    notice.textContent = "无法读取原图 EXIF 信息；图像仍可继续合成。";
    notice.className = "metadata-notice warning";
  }
  updateExportEnabled();
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function canvasToBlob(canvas, type, quality = 0.94) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("无法生成图片")), type, quality);
  });
}

async function downloadWatermark() {
  if ($("#download-watermark").disabled) return;
  try {
    const blob = await canvasToBlob(watermarkCanvas, "image/png");
    downloadBlob(blob, "updated-watermark.png");
  } catch {
    showError("水印 PNG 导出失败，请重新加载工具后重试。");
  }
}

async function exportPhoto() {
  const photo = state.photo;
  if ($("#export-photo").disabled || !photo) return;
  const outputMime = selectedOutputMime() || "image/jpeg";
  try {
    // toBlob snapshots the same full-resolution pixels shown in the preview.
    let blob = await canvasToBlob(compositionCanvas, outputMime, 0.94);
    if (blob.type !== outputMime) throw new Error("输出格式不可用");
    const sourceBytes = new Uint8Array(await photo.file.arrayBuffer());
    const renderedBytes = new Uint8Array(await blob.arrayBuffer());
    const preservedBytes = preserveCaptureMetadata(renderedBytes, sourceBytes, outputMime, photo.mime);
    if (preservedBytes !== renderedBytes) blob = new Blob([preservedBytes], { type: outputMime });
    const extension = outputMime === "image/png" ? "png" : "jpg";
    const baseName = photo.file.name.replace(/\.[^.]+$/, "") || "photo";
    downloadBlob(blob, baseName + "-watermarked." + extension);
  } catch {
    showError("照片导出失败，请检查图片尺寸或重新加载后重试。原图没有被修改。");
  }
}

async function loadPhoto(file) {
  if (!file) return;
  const check = validateImageFile(file);
  if (!check.ok) {
    showError(check.message);
    photoInput.value = "";
    return;
  }
  try {
    const decoded = await decodeImageFile(file);
    if (photoInput.files[0] !== file) {
      disposeImage(decoded);
      return;
    }
    if (!decoded.width || !decoded.height) throw new Error("无效图片尺寸");
    disposeImage(state.photo);
    state.photo = { ...decoded, file, mime: check.mime };
    $("#accuracy-confirm").checked = false;
    updateFileLabel("#photo-file-name", file.name + " · " + decoded.width + " × " + decoded.height + " px");
    renderComposition();
    await updateMetadataNotice();
  } catch {
    if (photoInput.files[0] !== file) return;
    showError("无法读取这张图片。请确认文件未损坏，并选择 PNG、JPG 或 JPEG 图片。");
    photoInput.value = "";
  }
}

function updateContent({ parsed = false } = {}) {
  state.previewActive = true;
  $("#accuracy-confirm").checked = false;
  refreshWatermark({ parsed });
}

function parseBulkInput() {
  const result = parseBulkWatermarkText($("#bulk-text").value, selection.fields);
  // A paste starts a new record, including fields that are currently hidden.
  for (const { id } of WATERMARK_FIELDS) {
    $("#field-" + id).value = result.values[id] ?? "";
  }
  state.unrecognized = result.unrecognized.length > 0;
  updateContent({ parsed: true });
}

function resetAll() {
  selection.reset();
  syncManualFields();
  state.previewActive = false;
  state.unrecognized = false;
  disposeImage(state.photo);
  state.photo = null;
  state.photoMetadata = null;
  photoInput.value = "";
  for (const field of WATERMARK_FIELDS) $("#field-" + field.id).value = "";
  $("#bulk-text").value = "";
  updateFileLabel("#photo-file-name", "尚未选择照片");
  $("#accuracy-confirm").checked = false;
  $("#metadata-confirm").checked = false;
  $("#metadata-confirm-wrap").hidden = true;
  $("#metadata-notice").textContent = "选中照片后会检查原图拍摄信息。";
  $("#metadata-notice").className = "metadata-notice";
  $("#size-range").value = "46";
  $("#opacity-range").value = "100";
  $("#output-format").value = "source";
  updateRangeLabels();
  refreshWatermark();
}

function initializeTemplate() {
  const image = new Image();
  image.addEventListener("load", () => {
    state.template = image;
    refreshWatermark();
  });
  image.addEventListener("error", () => {
    showError("无法加载固定水印模板。请确认应用资源文件存在后重启工具。");
  });
  image.src = "assets/watermark-template.png";
}

for (const field of WATERMARK_FIELDS) {
  $("#field-" + field.id).addEventListener("input", () => updateContent());
}
$("#parse-bulk").addEventListener("click", parseBulkInput);
$("#bulk-text").addEventListener("paste", () => setTimeout(parseBulkInput, 0));
photoInput.addEventListener("change", () => loadPhoto(photoInput.files[0]));
$("#size-range").addEventListener("input", () => {
  updateRangeLabels();
  renderComposition();
});
$("#opacity-range").addEventListener("input", () => {
  updateRangeLabels();
  renderComposition();
});
$("#output-format").addEventListener("change", () => {
  updateMetadataNotice();
  renderComposition();
});
$("#accuracy-confirm").addEventListener("change", updateExportEnabled);
$("#metadata-confirm").addEventListener("change", updateExportEnabled);
$("#export-photo").addEventListener("click", exportPhoto);
$("#download-watermark").addEventListener("click", downloadWatermark);
$("#reset-button").addEventListener("click", resetAll);
updateRangeLabels();
initializeTemplate();
