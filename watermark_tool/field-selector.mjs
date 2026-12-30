import { WATERMARK_FIELDS } from "./template-render.mjs";

export function createFieldSelector(root, onChange) {
  root.innerHTML = `
    <legend>水印显示内容 <span class="field-count" aria-live="polite"></span></legend>
    <div class="field-actions">
      <button type="button" data-action="all">全部显示</button>
      <button type="button" data-action="no-weather">不显示天气</button>
    </div>
    <div class="field-options"></div>
    <p class="parse-status warning" role="status"></p>`;
  const options = root.querySelector(".field-options");
  const count = root.querySelector(".field-count");
  const warning = root.querySelector('[role="status"]');
  const boxes = WATERMARK_FIELDS.map(({ id, label }) => {
    const item = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = id;
    box.checked = true;
    item.append(box, label);
    options.append(item);
    return box;
  });

  function selected() {
    return WATERMARK_FIELDS.filter((_, i) => boxes[i].checked);
  }

  function refresh() {
    count.textContent = selected().length + " / " + WATERMARK_FIELDS.length;
    warning.textContent = "";
  }

  function showAll() {
    for (const box of boxes) box.checked = true;
    refresh();
  }

  options.addEventListener("change", (event) => {
    if (!selected().length) {
      event.target.checked = true;
      warning.textContent = "请至少选择一项水印内容。";
      return;
    }
    refresh();
    onChange();
  });
  root.querySelector('[data-action="all"]').addEventListener("click", () => {
    if (boxes.every(box => box.checked)) return;
    showAll();
    onChange();
  });
  root.querySelector('[data-action="no-weather"]').addEventListener("click", () => {
    const weather = boxes.find(box => box.value === "weather");
    if (weather.checked) weather.click();
  });
  refresh();
  return {
    get fields() { return selected(); },
    reset: showAll,
    setDisabled(disabled) { root.disabled = disabled; },
  };
}
