// Evaluate in the app so the assertions compare decoded pixels without moving
// full canvases through DevTools. Both fixtures contain two distinct rows.
async function checkBatchFields(prefix) {
  const dual = prefix === "dual";
  const control = name => document.getElementById(prefix + "-" + name);
  const input = control("workbook-input");
  const button = control("export-button");
  const confirm = control("accuracy-confirm");
  const fields = control("fields");
  const weather = fields.querySelector("input[value=weather]");
  const altitude = fields.querySelector("input[value=altitude]");
  const canvases = dual ? [control("preview-canvas-0"), control("preview-canvas-1")] : [control("preview-canvas")];
  const outputKey = dual ? "__dualOutput" : "__batchWorkbookOutput";
  const { zipSync, unzipSync, strToU8 } = await import("./assets/vendor/fflate.browser.js");
  const original = new Uint8Array(await input.files[0].arrayBuffer());
  const worksheet = "xl/worksheets/sheet1.xml";
  const decode = bytes => new TextDecoder().decode(bytes);
  const select = index => control("record-list").querySelectorAll("button")[index].click();
  const previewReady = () => canvases.every(canvas => !canvas.hidden);
  const previews = () => canvases.map(canvas => canvas.toDataURL());
  const same = (left, right) => left.length === right.length && left.every((item, i) => item === right[i]);

  function check(condition, message) {
    if (!condition) throw new Error(prefix + ": " + message);
  }
  async function until(test, message) {
    const start = Date.now();
    while (!test()) {
      check(Date.now() - start < 10000, message + " " + control("validation").textContent);
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }

  async function upload(edit) {
    // Rewrite text cells only, always retaining the exact original photo bytes.
    const files = unzipSync(original);
    const doc = new DOMParser().parseFromString(decode(files[worksheet]), "application/xml");
    for (const cell of doc.querySelectorAll("c[r]")) {
      const text = cell.querySelector("t");
      if (text && text.textContent.includes("施工内容：")) {
        text.textContent = edit(cell.getAttribute("r"), text.textContent);
      }
    }
    files[worksheet] = strToU8(new XMLSerializer().serializeToString(doc));
    const transfer = new DataTransfer();
    transfer.items.add(new File([zipSync(files)], "adaptive.xlsx"));
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await until(() => control("summary").textContent.includes("通过检查") ||
      control("summary").textContent.includes("检查通过"), "Updated workbook failed preflight.");
  }

  async function exportPixels() {
    const file = input.files[0];
    const before = new Uint8Array(await file.arrayBuffer());
    if (!confirm.checked) confirm.click();
    check(!button.disabled, "Valid workbook should be exportable after review.");
    window[outputKey] = null;
    button.click();
    check(weather.matches(":disabled") && fields.querySelector("button").matches(":disabled"),
      "Field controls must be locked while exporting.");
    fields.querySelector("[data-action=all]").click();
    check(!weather.checked && !altitude.checked, "A click changed the active export layout.");
    await until(() => window[outputKey], "No workbook download.");
    check(!weather.matches(":disabled"), "Field controls stayed locked after export.");
    check(input.files[0] === file && same(before, new Uint8Array(await file.arrayBuffer())), "Source workbook changed.");
    const files = unzipSync(new Uint8Array(await (await window[outputKey]).arrayBuffer()));
    const xml = path => new DOMParser().parseFromString(decode(files[path]), "application/xml");
    const catalogue = xml("xl/cellimages.xml");
    const links = xml("xl/_rels/cellimages.xml.rels");
    const cells = [...xml(worksheet).querySelectorAll("c[r]")];
    check(same(cells.map(c => c.getAttribute("r")), dual ? ["A1", "B1", "A2", "B2"] : ["A1", "A2"]),
      "Headerless cell order changed.");
    const result = [];
    for (const cell of cells) {
      const id = cell.querySelector("f").textContent.split('"')[1];
      const pic = catalogue.querySelector('[name="' + id + '"]').closest("pic");
      const link = pic.querySelector("blip").getAttribute("r:embed");
      const target = links.querySelector('[Id="' + link + '"]').getAttribute("Target");
      const bitmap = await createImageBitmap(new Blob([files["xl/" + target]], { type: "image/png" }));
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d").drawImage(bitmap, 0, 0);
      result.push(canvas.toDataURL());
      bitmap.close();
    }
    return result;
  }

  control("output-format").value = "image/png";
  select(1);
  await until(previewReady, "No second row preview.");
  const full = previews();
  if (!confirm.checked) confirm.click();
  fields.querySelector("[data-action=no-weather]").click();
  check(!confirm.checked && button.disabled, "A field change retained the old confirmation.");
  check(previews().every((value, i) => value !== full[i]), "Weather remained in a preview.");
  altitude.click();
  const compact = previews();
  check(control("watermark-render-canvas").height === 1295, "Preview did not adopt the five-row canvas.");

  // Hold the first decode until a different row and selection have rendered.
  const decodeBitmap = window.createImageBitmap;
  let resume;
  const delayed = new Promise(resolve => { resume = resolve; });
  window.createImageBitmap = async (...args) => {
    window.createImageBitmap = decodeBitmap;
    await delayed;
    return decodeBitmap(...args);
  };
  select(0);
  select(1);
  fields.querySelector("[data-action=all]").click();
  fields.querySelector("[data-action=no-weather]").click();
  altitude.click();
  await until(previewReady, "Latest selection did not render.");
  resume();
  await new Promise(resolve => setTimeout(resolve, 80));
  check(same(previews(), compact), "Stale photo or layout replaced the latest preview.");

  const baseline = await exportPixels();
  check(same(baseline.slice(-canvases.length), compact), "Export differs from the preview.");
  const last = dual ? "D3" : "B3";
  const omitWeather = (ref, value) => ref === last ? value.replace(/天气：.*\n/, "") : value.replace(/天气：.*/, "天气：大雨");
  await upload(omitWeather);
  const hidden = await exportPixels();
  check(same(hidden, baseline), "Changing or omitting a hidden value altered exported pixels.");
  select(0);
  await until(previewReady, "Could not select the first workbook row.");
  const originalFile = input.files[0];
  weather.click();
  const error = control("validation").textContent;
  check(error.includes("第 3 行") && error.includes("天气") && (!dual || (error.includes("施工后") && !error.includes("施工前"))),
    "Missing weather on an unselected row was not correctly located. " + error);
  check(button.disabled && !confirm.checked && control("record-list").querySelectorAll(".error").length === 1,
    "Missing selected value did not block the whole workbook.");
  weather.click();
  check(input.files[0] === originalFile && !control("validation").textContent && button.disabled,
    "Hiding weather should revalidate in place and require a new review.");
  for (const ref of dual ? ["C3", "D3"] : ["B3"]) {
    await upload((cell, value) => cell === ref ? value.replace(/施工内容：.*/, "施工内容：另一个点位") : value);
    select(1);
    await until(previewReady, "No preview of changed records.");
    const updated = await exportPixels();
    const changed = updated.flatMap((image, i) => image === baseline[i] ? [] : [i]);
    check(same(changed, [dual ? (ref === "C3" ? 2 : 3) : 1]), ref + " must affect only its own photo.");
    check(same(updated.slice(-canvases.length), previews()), "Changed previews do not match the output.");
  }
}

export async function runAdaptiveBatchChecks(cdp, prefix) {
  await cdp.evaluate("(" + checkBatchFields.toString() + ")(" + JSON.stringify(prefix) + ")");
}
