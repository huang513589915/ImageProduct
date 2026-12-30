import { decodeImageFile, validateImageFile } from "./image-utils.mjs";
import { preserveCaptureMetadata } from "./image-metadata.mjs";
import { drawComposition } from "./photo-composition.mjs";
import { createBlankDualBatchWorkbook, parseDualBatchWorkbook } from "./dual-batch-workbook.mjs";
import { createDualCellImageWorkbook } from "./batch-cell-image-workbook.mjs";
import { validateDualWorkbookRows } from "./batch-dual-workbook-validation.mjs";
import { drawFixedWatermark } from "./template-render.mjs";

const $ = (selector) => document.querySelector(selector);
const input = $("#dual-workbook-input");
const watermarkCanvas = $("#dual-watermark-render-canvas");
const state = { rows: [], issues: [], template: null, selected: null, previews: [null, null], preflighting: false, processing: false, generation: 0 };

function downloadBlob(blob, name) { const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
function settings() { return { widthPercent: Number($("#dual-size-range").value), opacity: Number($("#dual-opacity-range").value) / 100 }; }
function photoLabel(slot) { return slot === 0 ? "施工前" : "施工后"; }
function rowIssues(row) { return state.issues.filter((entry) => entry.worksheetRow === row.worksheetRow); }
function setControls(disabled) { for (const selector of ["#dual-workbook-input", "#dual-size-range", "#dual-opacity-range", "#dual-output-format", "#dual-accuracy-confirm", "#dual-reset-button"]) $(selector).disabled = disabled; }
function renderIssues() { const box = $("#dual-validation"); box.replaceChildren(); box.hidden = !state.issues.length; if (!state.issues.length) return; const title = document.createElement("strong"); title.textContent = "请修复以下问题后再导出："; const list = document.createElement("ul"); for (const entry of state.issues) { const item = document.createElement("li"); item.textContent = entry.message; list.append(item); } box.append(title, list); }
function renderList() { const list = $("#dual-record-list"); list.replaceChildren(); if (!state.rows.length) { list.innerHTML = '<div class="empty-state"><strong>上传填写好的双批量 Excel</strong><span>每行包含两张照片和两套水印信息</span></div>'; return; } for (const row of state.rows) { const button = document.createElement("button"); button.type = "button"; button.className = "batch-record-button"; if (rowIssues(row).length) button.classList.add("error"); if (row === state.selected) button.setAttribute("aria-current", "true"); const title = document.createElement("strong"); title.textContent = "Excel 第 " + row.worksheetRow + " 行"; const detail = document.createElement("span"); detail.textContent = rowIssues(row).length ? rowIssues(row).map((entry) => entry.message).join("；") : "施工前 / 施工后均已匹配"; button.append(title, detail); button.addEventListener("click", () => selectRow(row)); list.append(button); } }
function releasePreviews() { for (const preview of state.previews) preview?.dispose?.(); state.previews = [null, null]; }
function drawPreview(slot) { const canvas = $("#dual-preview-canvas-" + slot); const preview = state.previews[slot]; const photo = state.selected?.photos?.[slot]; if (!preview || !photo || !state.template) { canvas.hidden = true; return; } canvas.width = preview.width; canvas.height = preview.height; watermarkCanvas.width = state.template.width; watermarkCanvas.height = state.template.height; drawFixedWatermark(watermarkCanvas.getContext("2d"), state.template.image, watermarkCanvas.width, watermarkCanvas.height, photo.values); drawComposition(canvas.getContext("2d"), preview.image, watermarkCanvas, canvas.width, canvas.height, settings()); canvas.hidden = false; $("#dual-preview-dimensions-" + slot).textContent = photoLabel(slot) + " · " + preview.width + " × " + preview.height + " px"; }
function renderPreviews() { for (let slot = 0; slot < 2; slot++) drawPreview(slot); const hasPreview = state.previews.some(Boolean); $("#dual-preview-empty").hidden = hasPreview; $("#dual-preview-grid").hidden = !hasPreview; }
async function selectRow(row) { state.selected = row; releasePreviews(); renderList(); $("#dual-preview-status").textContent = "正在生成双图预览…"; for (let slot = 0; slot < 2; slot++) { const file = row.photos[slot]?.file; if (!file) continue; try { state.previews[slot] = await decodeImageFile(file); } catch { state.issues.push({ type: "unreadable-image", worksheetRow: row.worksheetRow, slot, message: "第 " + row.worksheetRow + " 行「" + photoLabel(slot) + "照片」无法读取。" }); } } renderPreviews(); renderIssues(); renderList(); $("#dual-preview-status").textContent = "水印固定在左下角"; renderStatus(); }
function renderStatus() { const valid = state.rows.filter((row) => !rowIssues(row).length); $("#dual-summary").textContent = state.issues.length ? "发现 " + state.issues.length + " 项问题" : valid.length ? valid.length + " 行双照片已通过检查" : "等待上传双批量 Excel"; $("#dual-export-button").disabled = Boolean(state.issues.length || !valid.length || !state.template || state.preflighting || !$("#dual-accuracy-confirm").checked || state.processing); }
function progress(value, text) { $("#dual-progress").hidden = false; $("#dual-progress").value = value; $("#dual-progress-label").textContent = text; }
function blobFromCanvas(canvas, type) { return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("无法编码合成照片")), type, 0.94)); }
async function exportDual() { if ($("#dual-export-button").disabled) return; state.processing = true; setControls(true); renderStatus(); const outputRows = []; const format = $("#dual-output-format").value; const all = [...state.rows]; try { for (let rowIndex = 0; rowIndex < all.length; rowIndex++) { const row = all[rowIndex]; const pair = []; for (let slot = 0; slot < 2; slot++) { progress(Math.round((rowIndex * 2 + slot) / (all.length * 2) * 100), "正在处理 Excel 第 " + row.worksheetRow + " 行「" + photoLabel(slot) + "」"); await new Promise((resolve) => requestAnimationFrame(resolve)); const photo = row.photos[slot]; let decoded; let canvas; try { decoded = await decodeImageFile(photo.file); canvas = document.createElement("canvas"); canvas.width = decoded.width; canvas.height = decoded.height; watermarkCanvas.width = state.template.width; watermarkCanvas.height = state.template.height; drawFixedWatermark(watermarkCanvas.getContext("2d"), state.template.image, watermarkCanvas.width, watermarkCanvas.height, photo.values); drawComposition(canvas.getContext("2d"), decoded.image, watermarkCanvas, canvas.width, canvas.height, settings()); const sourceMime = validateImageFile(photo.file).mime; const mime = format === "source" ? sourceMime : format; const blob = await blobFromCanvas(canvas, mime); if (blob.type !== mime) throw new Error("输出格式与所选格式不一致"); const bytes = preserveCaptureMetadata(new Uint8Array(await blob.arrayBuffer()), photo.image.bytes, mime, sourceMime); pair.push({ bytes, mime, width: decoded.width, height: decoded.height }); } catch (error) { throw new Error("Excel 第 " + row.worksheetRow + " 行「" + photoLabel(slot) + "照片」：" + (error?.message || "无法读取或合成")); } finally { decoded?.dispose?.(); if (canvas) { canvas.width = 0; canvas.height = 0; } } } outputRows.push(pair); } progress(100, "照片已全部合成，正在生成双列 Excel…"); const workbook = createDualCellImageWorkbook(outputRows); downloadBlob(new Blob([workbook], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "watermarked-photo-pairs.xlsx"); $("#dual-progress-label").textContent = "完成：" + all.length + " 行双照片已嵌入 Excel 下载。"; } catch (error) { const box = $("#dual-validation"); box.hidden = false; box.textContent = "批量处理失败，未生成 Excel：" + (error?.message || "未知错误"); $("#dual-progress-label").textContent = "处理未完成，未下载 Excel。"; } finally { state.processing = false; setControls(false); renderStatus(); } }
async function loadWorkbook(file) {
  const generation = ++state.generation;
  state.rows = []; state.issues = []; state.selected = null; state.preflighting = Boolean(file); releasePreviews();
  $("#dual-accuracy-confirm").checked = false;
  $("#dual-progress").hidden = !file; $("#dual-progress").value = 0;
  renderIssues(); renderList();
  $("#dual-workbook-name").textContent = file?.name ?? "尚未选择 Excel 工作簿";
  if (!file) { state.preflighting = false; renderIssues(); renderList(); renderStatus(); return; }
  if (!file.name.toLowerCase().endsWith(".xlsx")) { state.preflighting = false; state.issues = [{ type: "unsupported-workbook", message: "仅支持 .xlsx 工作簿。" }]; renderIssues(); renderList(); renderStatus(); return; }
  $("#dual-workbook-status").textContent = "正在读取并检查照片…"; renderStatus();
  try {
    const parsed = parseDualBatchWorkbook(new Uint8Array(await file.arrayBuffer()));
    const validated = validateDualWorkbookRows(parsed.rows, document.createElement("canvas").getContext("2d"));
    state.rows = validated.records.map((row) => ({ ...row, photos: row.photos.map((photo) => ({ ...photo, file: photo.image ? new File([photo.image.bytes], photo.image.name, { type: photo.image.mime }) : null })) }));
    state.issues = [...parsed.errors, ...validated.issues];
    for (let rowIndex = 0; rowIndex < state.rows.length; rowIndex++) {
      const row = state.rows[rowIndex];
      for (let slot = 0; slot < 2; slot++) {
        if (generation !== state.generation) return;
        const photo = row.photos[slot]; if (!photo.file) continue;
        $("#dual-progress").value = Math.round((rowIndex * 2 + slot) / (state.rows.length * 2) * 100);
        $("#dual-progress-label").textContent = "正在读取 Excel 第 " + row.worksheetRow + " 行「" + photoLabel(slot) + "」照片";
        try { const decoded = await decodeImageFile(photo.file); if (!decoded.width || !decoded.height) throw new Error("invalid image"); decoded.dispose?.(); }
        catch { const entry = { type: "unreadable-image", worksheetRow: row.worksheetRow, slot, message: "第 " + row.worksheetRow + " 行「" + photoLabel(slot) + "照片」无法读取。" }; photo.issues.push(entry); row.issues.push(entry); state.issues.push(entry); }
      }
    }
    $("#dual-workbook-status").textContent = "已读取 " + state.rows.length + " 行，请检查两张照片及对应水印信息。";
  } catch (error) { state.issues = [{ type: "workbook-read-error", message: error?.message || "无法读取 Excel 工作簿。" }]; }
  if (generation !== state.generation) return;
  state.preflighting = false; $("#dual-progress").hidden = true; $("#dual-progress-label").textContent = ""; renderIssues(); renderList(); renderStatus();
}
input.addEventListener("change", () => loadWorkbook(input.files[0]));
for (const [range, output] of [["#dual-size-range", "#dual-size-output"], ["#dual-opacity-range", "#dual-opacity-output"]]) $(range).addEventListener("input", () => { $(output).value = $(range).value + "%"; renderPreviews(); });
$("#dual-accuracy-confirm").addEventListener("change", renderStatus); $("#dual-output-format").addEventListener("change", renderPreviews); $("#dual-export-button").addEventListener("click", exportDual);
$("#download-dual-template").addEventListener("click", () => downloadBlob(new Blob([createBlankDualBatchWorkbook()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "dual-photo-watermark-template.xlsx"));
$("#dual-reset-button").addEventListener("click", () => { state.generation++; input.value = ""; state.rows = []; state.issues = []; state.selected = null; releasePreviews(); $("#dual-workbook-name").textContent = "尚未选择 Excel 工作簿"; $("#dual-workbook-status").textContent = "四列依次为施工前照片、施工后照片、施工前水印信息、施工后水印信息。"; $("#dual-accuracy-confirm").checked = false; $("#dual-size-range").value = "46"; $("#dual-size-output").value = "46%"; $("#dual-opacity-range").value = "100"; $("#dual-opacity-output").value = "100%"; $("#dual-output-format").value = "source"; $("#dual-progress").hidden = true; $("#dual-progress").value = 0; $("#dual-progress-label").textContent = ""; renderIssues(); renderList(); renderPreviews(); renderStatus(); });
const templateImage = new Image(); templateImage.addEventListener("load", () => { state.template = { image: templateImage, width: templateImage.naturalWidth, height: templateImage.naturalHeight }; renderStatus(); }); templateImage.src = "assets/watermark-template.png";
renderStatus();
