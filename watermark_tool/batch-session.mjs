import { createFieldSelector } from "./field-selector.mjs";
import { decodeImageFile } from "./image-utils.mjs";

// Keep the source workbook separate from the current set of validation results.
// Rechecking text never reopens the workbook or decodes all its photos again.
export function createBatchSession({ prefix, parse, validate, render, imageError }) {
  const control = (name) => document.querySelector("#" + prefix + "-" + name);
  const input = control("workbook-input");
  const status = control("workbook-status");
  const initialStatus = status.textContent;
  const measure = document.createElement("canvas").getContext("2d");
  const files = new WeakMap();
  const imageErrors = new Map();
  const state = {
    records: [],
    issues: [],
    selectedRecord: null,
    previews: [],
    preflighting: false,
    processing: false,
    template: null,
  };
  let workbook = null;
  let importVersion = 0;
  let previewVersion = 0;
  const selector = createFieldSelector(control("fields"), changeFields);

  function photos(record) {
    return record.photos ?? [record];
  }

  function revalidate() {
    if (!workbook) return;
    const { records, issues } = validate(workbook.rows, measure, selector.fields);
    for (const record of records) {
      for (const photo of photos(record)) {
        if (!photo.image) continue;
        const { image } = photo;
        if (!files.has(image)) files.set(image, new File([image.bytes], image.name, { type: image.mime }));
        photo.file = files.get(image);
      }
    }
    state.records = records;
    state.selectedRecord = records.find(row => row.worksheetRow === state.selectedRecord?.worksheetRow) ?? null;
    state.issues = [...workbook.errors, ...issues, ...imageErrors.values()];
    if (!state.preflighting) {
      status.classList.toggle("warning", Boolean(state.issues.length));
      status.textContent = "已读取 " + records.length + " 行，" + (state.issues.length
        ? "发现 " + state.issues.length + " 项问题，详情见下方。"
        : "请在预览区核对照片与水印信息。");
    }
  }

  function clearProgress() {
    control("progress").hidden = true;
    control("progress").value = 0;
    control("progress-label").textContent = "";
  }

  function changeFields() {
    control("accuracy-confirm").checked = false;
    if (!state.preflighting) clearProgress();
    revalidate();
    if (state.selectedRecord && !state.previews.length) {
      // An earlier decode may still be pending. Only the new request may draw.
      selectRecord(state.selectedRecord);
    } else {
      render();
    }
  }

  function releasePreviews() {
    ++previewVersion;
    for (const photo of state.previews) photo?.dispose?.();
    state.previews = [];
  }

  async function selectRecord(record) {
    releasePreviews();
    state.selectedRecord = record;
    const version = previewVersion;
    render();
    control("preview-status").textContent = "正在生成预览…";
    const previews = [];
    for (const [slot, photo] of photos(record).entries()) {
      try {
        previews.push(photo.file ? await decodeImageFile(photo.file) : null);
      } catch {
        if (version === previewVersion) imageErrors.set(photo.file, imageError(record, slot));
        previews.push(null);
      }
      if (version !== previewVersion) {
        for (const preview of previews) preview?.dispose?.();
        return;
      }
    }
    state.previews = previews;
    if (imageErrors.size) revalidate();
    render();
  }

  async function checkImages(version) {
    for (const [index, record] of state.records.entries()) {
      for (const [slot, photo] of photos(record).entries()) {
        if (!photo.file) continue;
        control("progress-label").textContent = "正在检查工作簿第 " + record.worksheetRow + " 行（" + (index + 1) + "/" + state.records.length + "）";
        control("progress").value = Math.round(index / state.records.length * 100);
        let decoded;
        try {
          decoded = await decodeImageFile(photo.file);
          if (!decoded.width || !decoded.height) throw new Error("无效的照片尺寸");
        } catch {
          if (version === importVersion) imageErrors.set(photo.file, imageError(record, slot));
        } finally {
          decoded?.dispose?.();
        }
        if (version !== importVersion) return;
      }
    }
  }

  async function loadWorkbook(file) {
    const version = ++importVersion;
    releasePreviews();
    workbook = null;
    imageErrors.clear();
    state.records = [];
    state.selectedRecord = null;
    state.issues = [];
    state.preflighting = Boolean(file);
    control("accuracy-confirm").checked = false;
    control("workbook-name").textContent = file?.name ?? "尚未选择 Excel 工作簿";
    status.classList.remove("warning");
    status.textContent = file ? "正在读取并检查照片…" : initialStatus;
    clearProgress();
    render();
    if (!file) return;
    control("progress").hidden = false;
    try {
      if (!file.name.toLowerCase().endsWith(".xlsx")) {
        throw new Error("只支持 .xlsx 工作簿，请下载并使用空白 Excel 模板。");
      }
      const buffer = await file.arrayBuffer();
      if (version !== importVersion) return;
      workbook = parse(new Uint8Array(buffer));
      revalidate();
      render();
      await checkImages(version);
    } catch (error) {
      if (version !== importVersion) return;
      workbook = null;
      status.classList.add("warning");
      status.textContent = "工作簿读取失败。";
      state.issues = [{ type: "workbook-read-error", message: error?.message || "无法读取工作簿，请检查文件是否完整。" }];
    }
    if (version !== importVersion) return;
    state.preflighting = false;
    clearProgress();
    revalidate();
    render();
  }

  function setProcessing(disabled) {
    state.processing = disabled;
    selector.setDisabled(disabled);
    for (const name of ["workbook-input", "size-range", "opacity-range", "output-format", "accuracy-confirm", "reset-button"]) {
      control(name).disabled = disabled;
    }
  }

  input.addEventListener("change", () => loadWorkbook(input.files[0]));
  control("reset-button").addEventListener("click", () => {
    selector.reset();
    input.value = "";
    control("size-range").value = "46";
    control("size-output").value = "46%";
    control("opacity-range").value = "100";
    control("opacity-output").value = "100%";
    control("output-format").value = "source";
    loadWorkbook(null);
  });
  return { state, selector, selectRecord, setProcessing };
}
