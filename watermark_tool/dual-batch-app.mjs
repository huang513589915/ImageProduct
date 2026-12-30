import { decodeImageFile, validateImageFile } from "./image-utils.mjs";
import { preserveCaptureMetadata } from "./image-metadata.mjs";
import { drawComposition } from "./photo-composition.mjs";
import { createBlankDualBatchWorkbook, parseDualBatchWorkbook } from "./dual-batch-workbook.mjs";
import { createDualCellImageWorkbook } from "./batch-cell-image-workbook.mjs";
import { validateDualWorkbookRows } from "./batch-dual-workbook-validation.mjs";
import { createBatchSession } from "./batch-session.mjs";
import { renderWatermark } from "./template-render.mjs";

const $ = (selector) => document.querySelector(selector);
const watermarkCanvas = $("#dual-watermark-render-canvas");
const { state, selector, selectRecord, setProcessing } = createBatchSession({
  prefix: "dual",
  parse: parseDualBatchWorkbook,
  validate: validateDualWorkbookRows,
  imageError: (row, slot) => ({
    type: "unreadable-image",
    worksheetRow: row.worksheetRow,
    slot,
    message: "第 " + row.worksheetRow + " 行「" + photoLabel(slot) + "照片」无法读取。",
  }),
  render() {
    renderIssues();
    renderList();
    renderPreviews();
    renderStatus();
  },
});

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function settings() {
  return {
    widthPercent: Number($("#dual-size-range").value),
    opacity: Number($("#dual-opacity-range").value) / 100,
  };
}

function photoLabel(slot) {
  return slot === 0 ? "施工前" : "施工后";
}

function renderIssues() {
  const box = $("#dual-validation");
  box.replaceChildren();
  box.hidden = !state.issues.length;
  if (!state.issues.length) return;
  const title = document.createElement("strong");
  title.textContent = "请修复以下问题后再导出：";
  const list = document.createElement("ul");
  for (const entry of state.issues) {
    const item = document.createElement("li");
    item.textContent = entry.message;
    list.append(item);
  }
  box.append(title, list);
}

function renderList() {
  const list = $("#dual-record-list");
  list.replaceChildren();
  if (!state.records.length) {
    list.innerHTML = '<div class="empty-state"><strong>上传填写好的双批量 Excel</strong><span>每行包含两张照片和两套水印信息</span></div>';
    return;
  }
  for (const row of state.records) {
    const issues = state.issues.filter(entry => !entry.worksheetRow || entry.worksheetRow === row.worksheetRow);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "batch-record-button";
    if (issues.length) button.classList.add("error");
    if (row === state.selectedRecord) button.setAttribute("aria-current", "true");
    const title = document.createElement("strong");
    title.textContent = "Excel 第 " + row.worksheetRow + " 行";
    const detail = document.createElement("span");
    detail.textContent = issues.length
      ? issues.map(entry => entry.message).join("；")
      : "施工前 / 施工后均已匹配";
    button.append(title, detail);
    button.addEventListener("click", () => selectRecord(row));
    list.append(button);
  }
}

function renderPreviews() {
  const fields = selector.fields;
  let hasPreview = false;
  for (let slot = 0; slot < 2; slot++) {
    const canvas = $("#dual-preview-canvas-" + slot);
    const dimensions = $("#dual-preview-dimensions-" + slot);
    const preview = state.previews[slot];
    const photo = state.selectedRecord?.photos[slot];
    if (!preview || !photo || !state.template) {
      canvas.hidden = true;
      dimensions.textContent = "暂无预览";
      continue;
    }
    canvas.width = preview.width;
    canvas.height = preview.height;
    renderWatermark(watermarkCanvas, state.template, photo.values, fields);
    drawComposition(canvas.getContext("2d"), preview.image, watermarkCanvas, canvas.width, canvas.height, settings());
    canvas.hidden = false;
    hasPreview = true;
    dimensions.textContent = photoLabel(slot) + " · " + preview.width + " × " + preview.height + " px";
  }
  $("#dual-preview-empty").hidden = hasPreview;
  $("#dual-preview-grid").hidden = !hasPreview;
  $("#dual-preview-status").textContent = "水印固定在左下角";
}

function renderStatus() {
  const summary = $("#dual-summary");
  if (state.issues.length) {
    summary.textContent = "发现 " + state.issues.length + " 项问题";
  } else if (state.preflighting) {
    summary.textContent = "正在检查工作簿…";
  } else if (state.records.length) {
    summary.textContent = state.records.length + " 行双照片已通过检查";
  } else {
    summary.textContent = "等待上传双批量 Excel";
  }
  $("#dual-export-button").disabled = Boolean(state.issues.length || !state.records.length ||
    !state.template || state.preflighting || !$("#dual-accuracy-confirm").checked || state.processing);
}

function progress(value, text) {
  $("#dual-progress").hidden = false;
  $("#dual-progress").value = value;
  $("#dual-progress-label").textContent = text;
}

function blobFromCanvas(canvas, type) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("无法编码合成照片")), type, 0.94);
  });
}

async function exportDual() {
  if ($("#dual-export-button").disabled) return;
  setProcessing(true);
  $("#dual-validation").hidden = true;
  renderStatus();
  const outputRows = [];
  const format = $("#dual-output-format").value;
  const composition = settings();
  const fields = selector.fields;
  const all = [...state.records];
  try {
    for (const [rowIndex, row] of all.entries()) {
      const pair = [];
      for (const [slot, photo] of row.photos.entries()) {
        progress(Math.round((rowIndex * 2 + slot) / (all.length * 2) * 100),
          "正在处理 Excel 第 " + row.worksheetRow + " 行「" + photoLabel(slot) + "」");
        await new Promise(resolve => requestAnimationFrame(resolve));
        let decoded;
        let canvas;
        try {
          decoded = await decodeImageFile(photo.file);
          canvas = document.createElement("canvas");
          canvas.width = decoded.width;
          canvas.height = decoded.height;
          renderWatermark(watermarkCanvas, state.template, photo.values, fields);
          drawComposition(canvas.getContext("2d"), decoded.image, watermarkCanvas, canvas.width, canvas.height, composition);
          const sourceMime = validateImageFile(photo.file).mime;
          const mime = format === "source" ? sourceMime : format;
          const blob = await blobFromCanvas(canvas, mime);
          if (blob.type !== mime) throw new Error("输出格式与所选格式不一致");
          const bytes = preserveCaptureMetadata(new Uint8Array(await blob.arrayBuffer()), photo.image.bytes, mime, sourceMime);
          pair.push({ bytes, mime, width: decoded.width, height: decoded.height });
        } catch (error) {
          throw new Error("Excel 第 " + row.worksheetRow + " 行「" + photoLabel(slot) + "照片」：" + (error?.message || "无法读取或合成"));
        } finally {
          decoded?.dispose?.();
          if (canvas) {
            canvas.width = 0;
            canvas.height = 0;
          }
        }
      }
      outputRows.push(pair);
    }
    progress(100, "照片已全部合成，正在生成双列 Excel…");
    const workbook = createDualCellImageWorkbook(outputRows);
    downloadBlob(new Blob([workbook], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "watermarked-photo-pairs.xlsx");
    $("#dual-progress-label").textContent = "完成：" + all.length + " 行双照片已嵌入 Excel 下载。";
  } catch (error) {
    const box = $("#dual-validation");
    box.hidden = false;
    box.textContent = "批量处理失败，未生成 Excel：" + (error?.message || "未知错误");
    $("#dual-progress-label").textContent = "处理未完成，未下载 Excel。";
  } finally {
    setProcessing(false);
    renderStatus();
  }
}

for (const [range, output] of [["#dual-size-range", "#dual-size-output"], ["#dual-opacity-range", "#dual-opacity-output"]]) {
  $(range).addEventListener("input", () => {
    $(output).value = $(range).value + "%";
    renderPreviews();
  });
}

$("#dual-accuracy-confirm").addEventListener("change", renderStatus);
$("#dual-output-format").addEventListener("change", renderPreviews);
$("#dual-export-button").addEventListener("click", exportDual);
$("#download-dual-template").addEventListener("click", () => {
  downloadBlob(new Blob([createBlankDualBatchWorkbook()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "dual-photo-watermark-template.xlsx");
});

const templateImage = new Image();
templateImage.addEventListener("load", () => {
  state.template = templateImage;
  renderPreviews();
  renderStatus();
});
templateImage.src = "assets/watermark-template.png";
renderStatus();
