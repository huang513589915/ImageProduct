import assert from "node:assert/strict";

// Run these functions in the real page, without making app state public.
function checkControls() {
  const $ = selector => document.querySelector(selector);
  const modes = ["single", "batch", "dual"];
  const select = mode => $("#" + mode + "-workspace-tab").click();
  const count = mode => $("#" + mode + "-fields").querySelectorAll("input:checked").length;
  const counts = () => modes.map(count);
  const initial = counts();
  const single = $("#single-fields");
  const weather = single.querySelector("[value=weather]");
  single.querySelector("[value=altitude]").click();
  single.querySelector("[data-action=no-weather]").click();
  const compact = [count("single"), single.querySelector(".field-count").textContent,
    $("#field-weather").closest("label").hidden, $("#field-altitude").closest("label").hidden];
  const blankPreview = [$("#composition-canvas").hidden, $("#composition-canvas").height,
    $("#download-watermark").disabled];
  select("batch");
  $("#batch-fields [value=construction]").click();
  select("dual");
  $("#dual-fields [value=location]").click();
  select("single");
  const independent = counts();
  single.querySelector("[data-action=all]").click();
  for (const box of single.querySelectorAll("input")) if (box !== weather) box.click();
  weather.click();
  const remaining = [weather.checked, count("single"), single.querySelector('[role="status"]').textContent];
  single.querySelector("[data-action=no-weather]").click();
  const protectedWeather = [weather.checked, count("single")];
  $("#reset-button").click();
  const reset = [counts()];
  for (const mode of ["batch", "dual"]) {
    select(mode);
    $("#" + mode + "-reset-button").click();
    reset.push(counts());
  }
  select("single");
  return { initial, compact, blankPreview, independent, remaining, protectedWeather, reset };
}

function checkInput() {
  const $ = selector => document.querySelector(selector);
  const paste = text => {
    $("#bulk-text").value = text;
    $("#parse-bulk").click();
  };
  const weather = $("#single-fields [value=weather]");
  const edit = $("#field-weather");
  const status = $("#parse-status");
  const disabled = () => [$("#download-watermark").disabled, $("#export-photo").disabled];
  const confirm = () => { if (!$("#accuracy-confirm").checked) $("#accuracy-confirm").click(); };
  paste($("#bulk-text").placeholder);
  const example = status.textContent;
  edit.value = "阴 18℃";
  edit.dispatchEvent(new Event("input"));
  confirm();
  const before = disabled();
  weather.click();
  const after = [...disabled(), $("#accuracy-confirm").checked, $("#watermark-render-canvas").height];
  weather.click();
  const restored = edit.value;
  weather.click();
  paste("天气：晴 20℃");
  confirm();
  const hidden = [...disabled(), status.textContent];
  paste("地点：新地点");
  confirm();
  const partial = [...disabled(), status.textContent];
  weather.click();
  const replaced = [edit.value, $("#field-location").value, status.textContent];
  paste("地点：新地点\n天气：" + "暴雨".repeat(50));
  confirm();
  const overflow = [...disabled(), $("#fit-warning").textContent];
  weather.click();
  confirm();
  const fits = [...disabled(), $("#fit-warning").hidden, status.textContent];
  paste("陌生字段：请核对");
  const unknown = status.textContent;
  paste($("#bulk-text").placeholder.replace(/天气：.*\n/u, ""));
  const compact = [weather.checked, status.textContent, $("#field-location").value];
  return { example, before, after, restored, hidden, partial, replaced, overflow, fits, unknown, compact };
}

async function checkDownloads() {
  const $ = selector => document.querySelector(selector);
  const preview = $("#composition-canvas");
  const watermark = $("#watermark-render-canvas");
  const pixels = canvas => canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
  const matches = (canvas, other) => {
    const data = pixels(canvas);
    const reference = pixels(other);
    return data.length === reference.length && data.every((value, i) => value === reference[i]);
  };
  async function download(button) {
    if (button.disabled) throw new Error(button.id + " is disabled");
    const original = HTMLAnchorElement.prototype.click;
    try {
      const blob = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Download timed out")), 5000);
        HTMLAnchorElement.prototype.click = function () {
          clearTimeout(timer);
          resolve(fetch(this.href).then(response => response.blob()));
        };
        button.click();
      });
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d").drawImage(bitmap, 0, 0);
      bitmap.close();
      return canvas;
    } finally {
      HTMLAnchorElement.prototype.click = original;
    }
  }

  $("#single-fields [value=altitude]").click();
  for (const [selector, value] of [["#size-range", 54], ["#opacity-range", 65]]) {
    $(selector).value = value;
    $(selector).dispatchEvent(new Event("input"));
  }
  const png = await download($("#download-watermark"));
  const pngMatches = matches(png, watermark);
  $("#accuracy-confirm").click();
  const photo = await download($("#export-photo"));

  // Rebuild independently from the actual PNG and the original photo. At
  // 800 x 600 the insets round to 14 and 7 pixels, with no height clamp.
  const expected = document.createElement("canvas");
  expected.width = 800;
  expected.height = 600;
  const ctx = expected.getContext("2d");
  const source = await createImageBitmap($("#photo-input").files[0]);
  ctx.drawImage(source, 0, 0);
  source.close();
  ctx.globalAlpha = 0.65;
  ctx.drawImage(png, 14, 600 - 7 - 1295 / 4, 432, 1295 / 4);
  const result = {
    mark: [png.width, png.height], photo: [photo.width, photo.height],
    pngMatches, previewMatches: matches(preview, expected), photoMatches: matches(photo, expected),
  };
  $("#reset-button").click();
  return result;
}

export async function runFieldChecks(cdp, loadPhoto) {
  const run = fn => cdp.evaluate("(" + fn.toString() + ")()");
  const controls = await run(checkControls);
  assert.deepEqual(controls.initial, [7, 7, 7]);
  assert.deepEqual(controls.compact, [5, "5 / 7", true, true]);
  assert.deepEqual(controls.blankPreview, [false, 1295, true]);
  assert.deepEqual(controls.independent, [5, 6, 6]);
  assert.deepEqual(controls.remaining.slice(0, 2), [true, 1]);
  assert.match(controls.remaining[2], /至少选择一项/);
  assert.deepEqual(controls.protectedWeather, [true, 1]);
  assert.deepEqual(controls.reset, [[7, 6, 6], [7, 7, 6], [7, 7, 7]]);

  await loadPhoto(800, 600, "image/png", "selected-fields.png");
  const result = await run(checkInput);
  assert.match(result.example, /已识别七项/);
  assert.deepEqual(result.before, [false, false]);
  assert.deepEqual(result.after, [false, true, false, 1472]);
  assert.equal(result.restored, "阴 18℃");
  assert.deepEqual(result.hidden.slice(0, 2), [true, true]);
  assert.match(result.hidden[2], /至少填写/);
  assert.deepEqual(result.partial.slice(0, 2), [false, false]);
  assert.match(result.partial[2], /尚未填写.*施工内容/);
  assert.doesNotMatch(result.partial[2], /天气/);
  assert.deepEqual(result.replaced.slice(0, 2), ["", "新地点"]);
  assert.match(result.replaced[2], /天气/);
  assert.deepEqual(result.overflow.slice(0, 2), [true, true]);
  assert.match(result.overflow[2], /天气/);
  assert.deepEqual(result.fits.slice(0, 3), [false, false, true]);
  assert.doesNotMatch(result.fits[3], /天气/);
  assert.match(result.unknown, /字段名/);
  assert.equal(result.compact[0], false);
  assert.doesNotMatch(result.compact[1], /天气|尚未填写/);
  assert.equal(result.compact[2], "示例县・示例新村");
  assert.deepEqual(await run(checkDownloads), {
    mark: [1728, 1295], photo: [800, 600], pngMatches: true, previewMatches: true, photoMatches: true,
  });
  console.log("PASS: independent field choices, partial input, confirmation and adaptive PNG/photo pixels.");
}
