import { decodeImageFile, validateImageFile } from "./image-utils.mjs";
import { preserveCaptureMetadata } from "./image-metadata.mjs";
import { drawComposition } from "./photo-composition.mjs";
import { parseBatchWorkbook, createBlankBatchWorkbook } from "./batch-workbook.mjs";
import { createCellImageWorkbook } from "./batch-cell-image-workbook.mjs";
import { validateWorkbookRows } from "./batch-workbook-validation.mjs";
import { drawFixedWatermark } from "./template-render.mjs";

const $ = (selector) => document.querySelector(selector);
const workbookInput = $("#batch-workbook-input");
const previewCanvas = $("#batch-preview-canvas");
const watermarkCanvas = $("#batch-watermark-render-canvas");
const state = {
  records: [],
  workbookIssues: [],
  dataIssues: [],
  issues: [],
  template: null,
  preview: null,
  selectedRecord: null,
  preflightGeneration: 0,
  preflighting: false,
  processing: false,
};

function setBatchControlsDisabled(disabled) {
  for (const selector of [
    "#batch-workbook-input",
    "#batch-size-range",
    "#batch-opacity-range",
    "#batch-output-format",
    "#batch-accuracy-confirm",
    "#batch-reset-button",
  ]) $(selector).disabled = disabled;
}

function releasePreview() {
  if (state.preview?.dispose) state.preview.dispose();
  state.preview = null;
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
  if (!state.preview || !state.selectedRecord || !state.template) {
    previewCanvas.hidden = true;
    $("#batch-preview-empty").hidden = false;
    $("#batch-preview-dimensions").textContent = "照片原图尺寸将在这里显示";
    $("#batch-preview-status").textContent = "水印位于左下角";
    return;
  }
  const { width, height, image } = state.preview;
  previewCanvas.width = width;
  previewCanvas.height = height;
  watermarkCanvas.width = state.template.width;
  watermarkCanvas.height = state.template.height;
  drawFixedWatermark(
    watermarkCanvas.getContext("2d"),
    state.template.image,
    watermarkCanvas.width,
    watermarkCanvas.height,
    state.selectedRecord.values,
  );
  const rect = drawComposition(previewCanvas.getContext("2d"), image, watermarkCanvas, width, height, readSettings());
  previewCanvas.hidden = false;
  $("#batch-preview-empty").hidden = true;
  $("#batch-preview-dimensions").textContent = width + " × " + height + " px · Excel 第 " + state.selectedRecord.worksheetRow + " 行";
  $("#batch-preview-status").textContent = "左边距 " + rect.marginX + "px · 底边距 " + rect.marginY + "px";
}

async function selectRecord(record) {
  state.selectedRecord = record;
  releasePreview();
  renderRecordList();
  $("#batch-preview-status").textContent = "正在生成预览…";
  try {
    state.preview = await decodeImageFile(record.file);
    renderPreview();
  } catch {
    state.selectedRecord = null;
    state.issues.push({ type: "unreadable-image", worksheetRow: record.worksheetRow, message: "第 " + record.worksheetRow + " 行：嵌入图片无法读取。" });
    renderIssues();
    renderRecordList();
    renderBatchStatus();
  }
}

function renderBatchStatus() {
  const summary = $("#batch-summary");
  const exportButton = $("#batch-export-button");
  const validRecords = state.records.filter((record) => record.file && !recordIssues(record).length);
  if (state.issues.length) {
    summary.textContent = "发现 " + state.issues.length + " 项问题";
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
  state.processing = true;
  setBatchControlsDisabled(true);
  $("#batch-validation").hidden = true;
  $("#batch-export-button").textContent = "正在处理照片…";
  renderBatchStatus();
  const outputs = [];
  const outputFormat = $("#batch-output-format").value;
  const settings = readSettings();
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
        watermarkCanvas.width = state.template.width;
        watermarkCanvas.height = state.template.height;
        drawFixedWatermark(
          watermarkCanvas.getContext("2d"),
          state.template.image,
          watermarkCanvas.width,
          watermarkCanvas.height,
          record.values,
        );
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
    state.processing = false;
    setBatchControlsDisabled(false);
    $("#batch-export-button").textContent = "检查并导出 Excel";
    renderBatchStatus();
  }
}

async function runPreflight() {
  const generation = ++state.preflightGeneration;
  state.preflighting = true;
  state.selectedRecord = null;
  releasePreview();
  state.issues = [...state.workbookIssues, ...state.dataIssues];
  renderIssues();
  renderRecordList();
  renderBatchStatus();
  if (state.template && state.records.length) {
    for (let index = 0; index < state.records.length; index++) {
      if (generation !== state.preflightGeneration) return;
      const record = state.records[index];
      if (!record.file) continue;
      $("#batch-progress-label").textContent = "正在检查工作簿第 " + record.worksheetRow + " 行（" + (index + 1) + "/" + state.records.length + "）";
      try {
        const decoded = await decodeImageFile(record.file);
        if (generation !== state.preflightGeneration) {
          decoded.dispose?.();
          return;
        }
        if (!decoded.width || !decoded.height) throw new Error("invalid image");
        decoded.dispose?.();
      } catch {
        const issue = { type: "unreadable-image", worksheetRow: record.worksheetRow, message: "第 " + record.worksheetRow + " 行：嵌入图片无法读取。" };
        record.issues.push(issue);
        state.issues.push(issue);
      }
    }
  }
  if (generation !== state.preflightGeneration) return;
  state.preflighting = false;
  $("#batch-progress-label").textContent = "";
  renderIssues();
  renderRecordList();
  renderBatchStatus();
}

function invalidateAccuracyConfirmation() {
  $("#batch-accuracy-confirm").checked = false;
  renderBatchStatus();
}

async function loadWorkbook(file) {
  const status = $("#batch-workbook-status");
  status.classList.remove("warning");
  state.records = [];
  state.dataIssues = [];
  state.workbookIssues = [];
  $("#batch-workbook-name").textContent = file?.name ?? "尚未选择 Excel 工作簿";
  if (!file) {
    status.textContent = "第一列放该行照片，第二列粘贴带字段名的完整水印信息。";
    await runPreflight();
    return;
  }
  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    state.workbookIssues = [{ type: "unsupported-workbook", message: "只支持 .xlsx 工作簿，请下载并使用空白 Excel 模板。" }];
    status.classList.add("warning");
    status.textContent = "文件格式不支持。";
    await runPreflight();
    return;
  }
  status.textContent = "正在读取工作簿…";
  try {
    const parsed = parseBatchWorkbook(new Uint8Array(await file.arrayBuffer()));
    const validated = validateWorkbookRows(parsed.rows, document.createElement("canvas").getContext("2d"));
    state.records = validated.records.map((record) => {
      const image = record.image;
      const imageFile = image ? new File([image.bytes], image.name, { type: image.mime }) : null;
      return { ...record, file: imageFile };
    });
    state.workbookIssues = parsed.errors;
    state.dataIssues = validated.issues;
    status.textContent = state.records.length
      ? "已读取 " + state.records.length + " 行。请在预览区核对图片与水印信息。"
      : parsed.errors[0]?.message ?? "工作簿中没有可处理的数据行。";
  } catch {
    state.workbookIssues = [{ type: "workbook-read-error", message: "无法读取工作簿，请确认文件完整并使用提供的 .xlsx 模板。" }];
    status.classList.add("warning");
    status.textContent = "工作簿读取失败。";
  }
  invalidateAccuracyConfirmation();
  await runPreflight();
  if (state.issues.length) {
    status.classList.add("warning");
    status.textContent = "已读取 " + state.records.length + " 行，发现 " + state.issues.length + " 项问题；详情见下方。";
  }
}

workbookInput.addEventListener("change", async () => {
  invalidateAccuracyConfirmation();
  await loadWorkbook(workbookInput.files[0]);
});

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

$("#batch-reset-button").addEventListener("click", () => {
  state.preflightGeneration++;
  state.preflighting = false;
  releasePreview();
  state.records = [];
  state.workbookIssues = [];
  state.dataIssues = [];
  state.issues = [];
  state.selectedRecord = null;
  workbookInput.value = "";
  $("#batch-workbook-name").textContent = "尚未选择 Excel 工作簿";
  $("#batch-workbook-status").textContent = "第一列放该行照片，第二列粘贴带字段名的完整水印信息。";
  $("#batch-workbook-status").classList.remove("warning");
  $("#batch-accuracy-confirm").checked = false;
  $("#batch-size-range").value = "46";
  $("#batch-opacity-range").value = "100";
  $("#batch-output-format").value = "source";
  $("#batch-progress").hidden = true;
  $("#batch-progress").value = 0;
  $("#batch-progress-label").textContent = "";
  renderSettingsLabels();
  renderIssues();
  renderRecordList();
  renderPreview();
  renderBatchStatus();
});

$("#batch-output-format").addEventListener("change", renderPreview);
$("#batch-export-button").addEventListener("click", exportBatch);
$("#download-batch-template").addEventListener("click", () => {
  downloadBlob(new Blob([createBlankBatchWorkbook()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "photo-watermark-template.xlsx");
});

const templateImage = new Image();
templateImage.addEventListener("load", () => {
  state.template = { image: templateImage, width: templateImage.naturalWidth, height: templateImage.naturalHeight };
  renderPreview();
  runPreflight();
});
templateImage.addEventListener("error", () => {
  $("#batch-validation").hidden = false;
  $("#batch-validation").textContent = "无法加载固定水印模板，批量功能暂不可用。";
});
templateImage.src = "assets/watermark-template.png";

renderSettingsLabels();
renderBatchStatus();
