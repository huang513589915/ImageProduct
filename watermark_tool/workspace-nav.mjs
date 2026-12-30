const tabs = [
  { button: document.querySelector("#single-workspace-tab"), panel: document.querySelector("#single-workspace") },
  { button: document.querySelector("#batch-workspace-tab"), panel: document.querySelector("#batch-workspace") },
  { button: document.querySelector("#dual-workspace-tab"), panel: document.querySelector("#dual-workspace") },
];

function selectWorkspace(selected) {
  document.querySelector("#reset-button").hidden = selected !== tabs[0];
  for (const item of tabs) {
    const active = item === selected;
    item.button.classList.toggle("active", active);
    item.button.setAttribute("aria-selected", String(active));
    item.panel.hidden = !active;
  }
}

for (const item of tabs) item.button.addEventListener("click", () => selectWorkspace(item));
