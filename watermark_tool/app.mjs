import { decodeImageFile, validateImageFile } from "./image-utils.mjs";
import { inspectCaptureMetadata, preserveCaptureMetadata } from "./image-metadata.mjs";
import { drawComposition } from "./photo-composition.mjs";
import { parseBulkWatermarkText } from "./bulk-text-parser.mjs";
import { drawFixedWatermark, textFitIssues, WATERMARK_FIELDS } from "./template-render.mjs";

const $ = (selector) => document.querySelector(selector);
const photoInput = $("#photo-input");
const compositionCanvas = $("#composition-canvas");
const watermarkCanvas = $("#watermark-render-canvas");
const state = {
  template: null,
  photo: null,
  photoMetadata: null,
};

function showError(message) { window.alert(message); }
function disposeImage(loaded) { if (loaded && loaded.dispose) loaded.dispose(); }
function updateFileLabel(selector, text) { $(selector).textContent = text; }

function getValues() {
  const values = {};
  for (const field of WATERMARK_FIELDS) values[field.id] = $("#field-" + field.id).value;
  return values;
}

function hasWatermarkValues() {
  return Object.values(getValues()).some((value) => value.trim().length > 0);
}

function getFitIssues() {
  if (!state.template) return [];
  const measureContext = document.createElement("canvas").getContext("2d");
  return textFitIssues(measureContext, getValues());
}

function renderFitWarning() {
  const warning = $("#fit-warning");
  const issues = getFitIssues();
  warning.hidden = issues.length === 0;
  warning.replaceChildren();
  if (issues.length) {
    const heading = document.createElement("strong");
    heading.textContent = "以下内容超出模板可用宽度，请缩短后再导出：";
    const list = document.createElement("ul");
    for (const issue of issues) {
      const item = document.createElement("li");
      item.textContent = issue;
      list.append(item);
    }
    warning.append(heading, list);
  }
  $("#download-watermark").disabled = !state.template || !hasWatermarkValues() || issues.length > 0;
  updateExportEnabled();
  return issues;
}

function renderWatermark() {
  if (!state.template) return false;
  watermarkCanvas.width = state.template.width;
  watermarkCanvas.height = state.template.height;
  drawFixedWatermark(
    watermarkCanvas.getContext("2d"),
    state.template.image,
    watermarkCanvas.width,
    watermarkCanvas.height,
    getValues(),
  );
  return true;
}

function updateExportEnabled() {
  const metadataWarningNeedsAck = !$("#metadata-confirm-wrap").hidden && !$("#metadata-confirm").checked;
  const canRender = state.template && hasWatermarkValues() && getFitIssues().length === 0;
  $("#export-photo").disabled = !canRender || !state.photo || !$("#accuracy-confirm").checked || metadataWarningNeedsAck;
}

function renderComposition() {
  const canvas = compositionCanvas;
  const empty = $("#composition-empty");
  if (!renderWatermark() || (!state.photo && !hasWatermarkValues())) {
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
  const notice = $("#metadata-notice");
  const confirmationWrap = $("#metadata-confirm-wrap");
  confirmationWrap.hidden = true;
  $("#metadata-confirm").checked = false;
  if (!state.photo) {
    notice.textContent = "选中照片后会检查原图拍摄信息。";
    notice.className = "metadata-notice";
    state.photoMetadata = null;
    updateExportEnabled();
    return;
  }
  try {
    const bytes = new Uint8Array(await state.photo.file.arrayBuffer());
    state.photoMetadata = inspectCaptureMetadata(bytes, state.photo.mime);
    if (state.photoMetadata.hasCaptureMetadata) {
      notice.textContent = "检测到原图 EXIF 拍摄信息；导出时会保留原值。";
      notice.className = "metadata-notice";
    } else {
      notice.textContent = "原图没有可识别的 EXIF 拍摄时间/位置数据。";
      notice.className = "metadata-notice";
    }
  } catch {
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
  if ($("#download-watermark").disabled || !renderWatermark()) return;
  try {
    const blob = await canvasToBlob(watermarkCanvas, "image/png");
    downloadBlob(blob, "updated-watermark.png");
  } catch {
    showError("水印 PNG 导出失败，请重新加载工具后重试。");
  }
}

async function exportPhoto() {
  if ($("#export-photo").disabled || !state.photo || !renderWatermark()) return;
  const outputMime = selectedOutputMime() || "image/jpeg";
  const output = document.createElement("canvas");
  output.width = state.photo.width;
  output.height = state.photo.height;
  drawComposition(output.getContext("2d"), state.photo.image, watermarkCanvas, output.width, output.height, {
    widthPercent: Number($("#size-range").value),
    opacity: Number($("#opacity-range").value) / 100,
  });
  try {
    let blob = await canvasToBlob(output, outputMime, 0.94);
    if (blob.type !== outputMime) throw new Error("输出格式不可用");
    const sourceBytes = new Uint8Array(await state.photo.file.arrayBuffer());
    const renderedBytes = new Uint8Array(await blob.arrayBuffer());
    const preservedBytes = preserveCaptureMetadata(renderedBytes, sourceBytes, outputMime, state.photo.mime);
    if (preservedBytes !== renderedBytes) blob = new Blob([preservedBytes], { type: outputMime });
    const extension = outputMime === "image/png" ? "png" : "jpg";
    const baseName = state.photo.file.name.replace(/\.[^.]+$/, "") || "photo";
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
    if (!decoded.width || !decoded.height) throw new Error("无效图片尺寸");
    disposeImage(state.photo);
    state.photo = { ...decoded, file, mime: check.mime };
    $("#accuracy-confirm").checked = false;
    updateFileLabel("#photo-file-name", file.name + " · " + decoded.width + " × " + decoded.height + " px");
    await updateMetadataNotice();
    renderComposition();
  } catch {
    showError("无法读取这张图片。请确认文件未损坏，并选择 PNG、JPG 或 JPEG 图片。");
    photoInput.value = "";
  }
}

function setFieldValue() {
  $("#accuracy-confirm").checked = false;
  renderFitWarning();
  renderComposition();
}

function parseBulkInput() {
  const result = parseBulkWatermarkText($("#bulk-text").value);
  const recognized = Object.keys(result.values);
  const status = $("#parse-status");
  status.classList.remove("warning");

  if (!recognized.length) {
    status.textContent = "未能可靠识别。请按“字段名：内容”逐行粘贴，或使用提示中的七项顺序。";
    status.classList.add("warning");
    return;
  }

  for (const [id, value] of Object.entries(result.values)) {
    $("#field-" + id).value = value;
  }
  $("#accuracy-confirm").checked = false;
  const fitIssues = renderFitWarning();
  renderComposition();
  const labelsById = new Map(WATERMARK_FIELDS.map((field) => [field.id, field.label]));
  const recognizedLabels = recognized.map((id) => labelsById.get(id));
  const missingLabels = result.missing.map((id) => labelsById.get(id));
  if (missingLabels.length || result.unrecognized.length || fitIssues.length) {
    const parts = ["已识别并填入：" + recognizedLabels.join("、")];
    if (missingLabels.length) parts.push("尚未识别：" + missingLabels.join("、"));
    if (result.unrecognized.length) parts.push("另有未识别内容，请检查粘贴文本");
    if (fitIssues.length) parts.push("部分文字过长，请按提示缩短");
    status.textContent = parts.join("；");
    status.classList.add("warning");
  } else {
    status.textContent = "已识别七项信息并填入，请核对内容和预览后生成。";
  }
}

function resetAll() {
  disposeImage(state.photo);
  state.photo = null;
  state.photoMetadata = null;
  photoInput.value = "";
  for (const field of WATERMARK_FIELDS) $("#field-" + field.id).value = "";
  $("#bulk-text").value = "";
  $("#parse-status").textContent = "";
  $("#parse-status").classList.remove("warning");
  updateFileLabel("#photo-file-name", "尚未选择照片");
  $("#fit-warning").hidden = true;
  $("#accuracy-confirm").checked = false;
  $("#metadata-confirm").checked = false;
  $("#metadata-confirm-wrap").hidden = true;
  $("#metadata-notice").textContent = "选中照片后会检查原图拍摄信息。";
  $("#metadata-notice").className = "metadata-notice";
  $("#size-range").value = "46";
  $("#opacity-range").value = "100";
  $("#output-format").value = "source";
  updateRangeLabels();
  renderFitWarning();
  renderComposition();
}

function initializeTemplate() {
  const image = new Image();
  image.addEventListener("load", () => {
    state.template = { image, width: image.naturalWidth, height: image.naturalHeight };
    renderFitWarning();
    renderComposition();
  });
  image.addEventListener("error", () => {
    showError("无法加载固定水印模板。请确认应用资源文件存在后重启工具。");
  });
  image.src = "assets/watermark-template.png";
}

for (const field of WATERMARK_FIELDS) {
  $("#field-" + field.id).addEventListener("input", setFieldValue);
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
