import { decodeImageFile, validateImageFile } from "./image-utils.mjs";
import { preserveCaptureMetadata } from "./image-metadata.mjs";
import { drawComposition } from "./photo-composition.mjs";
import { parseBatchWorkbook, createBlankBatchWorkbook } from "./batch-workbook.mjs";
import { createCellImageWorkbook } from "./batch-cell-image-workbook.mjs";
import { validateWorkbookRows } from "./batch-workbook-validation.mjs";
import { createBatchSession } from "./batch-session.mjs";
import { renderWatermark } from "./template-render.mjs";

const $ = (selector) => document.querySelector(selector);
const previewCanvas = $("#batch-preview-canvas");
const watermarkCanvas = $("#batch-watermark-render-canvas");
const { state, selector, selectRecord, setProcessing } = createBatchSession({
  prefix: "batch",
  parse: parseBatchWorkbook,
  validate: validateWorkbookRows,
  imageError: (record) => ({
    type: "unreadable-image",
    worksheetRow: record.worksheetRow,
    message: "第 " + record.worksheetRow + " 行：嵌入图片无法读取。",
  }),
  render() {
    renderIssues();
    renderRecordList();
    renderPreview();
    renderBatchStatus();
  },
});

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
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("无法编码合成照片")), type, quality);
  });
}

function readSettings() {
  return {
    widthPercent: Number($("#batch-size-range").value),
    opacity: Number($("#batch-opacity-range").value) / 100,
  };
}

function renderSettingsLabels() {
  $("#batch-size-output").value = $("#batch-size-range").value + "%";
  $("#batch-opacity-output").value = $("#batch-opacity-range").value + "%";
}

function recordIssues(record) {
  return state.issues.filter((issue) => !issue.worksheetRow || issue.worksheetRow === record.worksheetRow);
}

function renderIssues() {
  const container = $("#batch-validation");
  container.replaceChildren();
  container.hidden = state.issues.length === 0;
  if (!state.issues.length) return;
  const heading = document.createElement("strong");
  heading.textContent = "请修复以下工作簿问题后再导出：";
  const list = document.createElement("ul");
  for (const issue of state.issues) {
    const item = document.createElement("li");
    item.textContent = issue.message;
    list.append(item);
  }
  container.append(heading, list);
}

function renderRecordList() {
  const list = $("#batch-record-list");
  list.replaceChildren();
  if (!state.records.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const heading = document.createElement("strong");
    heading.textContent = "上传填写好的 Excel 工作簿";
    const detail = document.createElement("span");
    detail.textContent = "检查通过后可逐行查看照片和合成预览";
    empty.append(heading, detail);
    list.append(empty);
    return;
  }
  for (const record of state.records) {
    const issues = recordIssues(record);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "batch-record-button";
    if (issues.length) button.classList.add("error");
    if (record === state.selectedRecord) button.setAttribute("aria-current", "true");
    const title = document.createElement("strong");
    title.textContent = "第 " + record.worksheetRow + " 行";
    const status = document.createElement("span");
    status.textContent = issues.length
      ? issues.map((issue) => issue.message).join("；")
      : "信息完整 · 可预览";
    button.append(title, status);
    if (record.file) button.addEventListener("click", () => selectRecord(record));
    list.append(button);
  }
}

function renderPreview() {
  if (!state.previews[0] || !state.selectedRecord || !state.template) {
    previewCanvas.hidden = true;
    $("#batch-preview-empty").hidden = false;
    $("#batch-preview-dimensions").textContent = "照片原图尺寸将在这里显示";
    $("#batch-preview-status").textContent = "水印位于左下角";
    return;
  }
  const { width, height, image } = state.previews[0];
  previewCanvas.width = width;
  previewCanvas.height = height;
  renderWatermark(watermarkCanvas, state.template, state.selectedRecord.values, selector.fields);
  const rect = drawComposition(previewCanvas.getContext("2d"), image, watermarkCanvas, width, height, readSettings());
  previewCanvas.hidden = false;
  $("#batch-preview-empty").hidden = true;
  $("#batch-preview-dimensions").textContent = width + " × " + height + " px · Excel 第 " + state.selectedRecord.worksheetRow + " 行";
  $("#batch-preview-status").textContent = "左边距 " + rect.marginX + "px · 底边距 " + rect.marginY + "px";
}

function renderBatchStatus() {
  const summary = $("#batch-summary");
  const exportButton = $("#batch-export-button");
  const validRecords = state.records.filter((record) => record.file && !recordIssues(record).length);
  if (state.issues.length) {
    summary.textContent = "发现 " + state.issues.length + " 项问题";
  } else if (state.preflighting) {
    summary.textContent = "正在检查工作簿…";
  } else if (validRecords.length) {
    summary.textContent = validRecords.length + " 行照片信息全部检查通过";
  } else {
    summary.textContent = "等待上传 Excel 工作簿";
  }
  exportButton.disabled = state.issues.length > 0 || validRecords.length === 0 ||
    !state.template || state.preflighting || !$("#batch-accuracy-confirm").checked || state.processing;
}

function showBatchRunError(message) {
  const container = $("#batch-validation");
  container.replaceChildren();
  container.hidden = false;
  const heading = document.createElement("strong");
  heading.textContent = "批量处理失败，未生成 Excel：";
  const detail = document.createElement("div");
  detail.textContent = message;
  container.append(heading, detail);
}

function paintProgress(percent, label) {
  const progress = $("#batch-progress");
  progress.hidden = false;
  progress.value = percent;
  $("#batch-progress-label").textContent = label;
}

async function exportBatch() {
  if ($("#batch-export-button").disabled) return;
  setProcessing(true);
  $("#batch-validation").hidden = true;
  $("#batch-export-button").textContent = "正在处理照片…";
  renderBatchStatus();
  const outputs = [];
  const outputFormat = $("#batch-output-format").value;
  const settings = readSettings();
  const fields = selector.fields;
  const records = [...state.records];
  let currentRecord = null;
  try {
    for (let index = 0; index < records.length; index++) {
      const record = records[index];
      currentRecord = record;
      paintProgress(Math.round(index / records.length * 100), "正在处理 " + (index + 1) + "/" + records.length + " · Excel 第 " + record.worksheetRow + " 行");
      await new Promise((resolve) => requestAnimationFrame(resolve));
      let decoded;
      let canvas;
      try {
        decoded = await decodeImageFile(record.file);
        if (!decoded.width || !decoded.height) throw new Error("无效的照片尺寸");
        renderWatermark(watermarkCanvas, state.template, record.values, fields);
        canvas = document.createElement("canvas");
        canvas.width = decoded.width;
        canvas.height = decoded.height;
        drawComposition(canvas.getContext("2d"), decoded.image, watermarkCanvas, canvas.width, canvas.height, settings);
        const sourceMime = validateImageFile(record.file).mime;
        const mime = outputFormat === "source" ? sourceMime : outputFormat;
        const blob = await canvasToBlob(canvas, mime);
        if (blob.type !== mime) throw new Error("输出格式与要求不一致");
        const sourceBytes = record.image.bytes;
        const outputBytes = new Uint8Array(await blob.arrayBuffer());
        const preserved = preserveCaptureMetadata(outputBytes, sourceBytes, mime, sourceMime);
        outputs.push({ bytes: preserved, mime, width: decoded.width, height: decoded.height });
      } catch (error) {
        throw new Error("Excel 第 " + record.worksheetRow + " 行：" + (error?.message || "无法读取或合成"));
      } finally {
        if (decoded?.dispose) decoded.dispose();
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
      }
    }

    paintProgress(100, "照片已全部合成，正在生成 Excel 工作簿…");
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const workbook = createCellImageWorkbook(outputs);
    downloadBlob(new Blob([workbook], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "watermarked-photos.xlsx");
    $("#batch-progress-label").textContent = "完成：" + records.length + " 张照片已嵌入 Excel 下载。";
    $("#batch-progress").value = 100;
  } catch (error) {
    showBatchRunError(error?.message || ("Excel 工作簿生成失败，涉及工作表第 " + currentRecord?.worksheetRow + " 行"));
    $("#batch-progress-label").textContent = "处理未完成，未下载 Excel。";
  } finally {
    setProcessing(false);
    $("#batch-export-button").textContent = "检查并导出 Excel";
    renderBatchStatus();
  }
}

for (const [range, output] of [
  ["#batch-size-range", "#batch-size-output"],
  ["#batch-opacity-range", "#batch-opacity-output"],
]) {
  $(range).addEventListener("input", () => {
    $(output).value = $(range).value + "%";
    renderPreview();
  });
}

$("#batch-accuracy-confirm").addEventListener("change", renderBatchStatus);

$("#batch-output-format").addEventListener("change", renderPreview);
$("#batch-export-button").addEventListener("click", exportBatch);
$("#download-batch-template").addEventListener("click", () => {
  downloadBlob(new Blob([createBlankBatchWorkbook()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "photo-watermark-template.xlsx");
});

const templateImage = new Image();
templateImage.addEventListener("load", () => {
  state.template = templateImage;
  renderPreview();
  renderBatchStatus();
});
templateImage.addEventListener("error", () => {
  $("#batch-validation").hidden = false;
  $("#batch-validation").textContent = "无法加载固定水印模板，批量功能暂不可用。";
});
templateImage.src = "assets/watermark-template.png";

renderSettingsLabels();
renderBatchStatus();
