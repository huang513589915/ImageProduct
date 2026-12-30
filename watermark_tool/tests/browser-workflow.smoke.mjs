import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { runBatchWorkflowSmoke } from "./browser-batch-workflow.smoke.mjs";
import { runDualBatchWorkflowSmoke } from "./browser-dual-batch-workflow.smoke.mjs";
import { runFieldChecks } from "./browser-fields.smoke.mjs";
import { runLayoutChecks } from "./browser-layout.smoke.mjs";
import { localSample, makeWpsSample } from "./workbook-fixtures.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const serverEntry = path.join(root, "server.py");
const packagedServerExe = process.env.WATERMARK_SERVER_EXE;
const edgeCandidates = [
  process.env.EDGE_PATH,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);
const edgePath = edgeCandidates.find((candidate) => existsSync(candidate));

async function freePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  await new Promise((resolve) => server.close(resolve));
  return address.port;
}

async function waitFor(check, message, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await check()) return;
    await delay(100);
  }
  throw new Error(message);
}

class DevTools {
  constructor(socket, errors) {
    this.socket = socket;
    this.errors = errors;
    this.nextId = 1;
    this.pending = new Map();
    socket.addEventListener("message", ({ data }) => {
      const message = JSON.parse(data);
      if (message.method === "Runtime.exceptionThrown") {
        errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
      }
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const response = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
    }
    return response.result.value;
  }
}

if (process.platform !== "win32" || !edgePath) {
  console.log("SKIP: local Edge browser workflow smoke test requires Windows Microsoft Edge.");
  process.exit(0);
}

const templateBytes = await readFile(path.join(root, "assets", "watermark-template.png"));
const suppliedTemplateBytes = await localSample("中国移动水印模板 2清晰版本.png");
if (suppliedTemplateBytes) {
  assert.deepEqual(templateBytes, suppliedTemplateBytes, "The bundled blank template should match the supplied clear version byte-for-byte.");
}
const filledReferenceBytes = await localSample("参考填写文字成功的水印.png");
const wpsSampleWorkbook = await localSample("photo-watermark-template.xlsx");

function templateCanvasCheckScript(selector) {
  return "(async()=>{const canvas=document.querySelector(" + JSON.stringify(selector) + ");const response=await fetch('./assets/watermark-template.png');const source=await createImageBitmap(await response.blob());const baseline=document.createElement('canvas');baseline.width=source.width;baseline.height=source.height;baseline.getContext('2d').drawImage(source,0,0);const expected=baseline.getContext('2d').getImageData(0,0,baseline.width,baseline.height).data;const actual=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;const bands=[[407,555],[556,712],[713,870],[871,1023],[1024,1179],[1180,1334],[1335,1471]];let outsideTextChanges=0;let textChanges=0;for(let y=0;y<canvas.height;y++){for(let x=0;x<canvas.width;x++){const i=(y*canvas.width+x)*4;const changed=expected[i]!==actual[i]||expected[i+1]!==actual[i+1]||expected[i+2]!==actual[i+2]||expected[i+3]!==actual[i+3];if(!changed)continue;if(x>=560&&bands.some(([top,bottom])=>y>=top&&y<=bottom))textChanges++;else outsideTextChanges++;}}source.close();baseline.width=0;baseline.height=0;return{dimensions:[canvas.width,canvas.height],outsideTextChanges,textChanges}})()";
}

const port = await freePort();
const debugPort = await freePort();
const profileDir = await mkdtemp(path.join(os.tmpdir(), "watermark-edge-profile-"));
const python = process.env.PYTHON ?? "python";
const server = spawn(packagedServerExe || python, packagedServerExe ? [] : [serverEntry], {
  cwd: root,
  env: { ...process.env, WATERMARK_PORT: String(port), WATERMARK_OPEN_BROWSER: packagedServerExe ? "0" : process.env.WATERMARK_OPEN_BROWSER ?? "1" },
  stdio: "ignore",
  windowsHide: true,
});
let browser;
let socket;
const browserErrors = [];

try {
  const appUrl = "http://127.0.0.1:" + port + "/";
  await waitFor(async () => {
    try { return (await fetch(appUrl)).ok; } catch { return false; }
  }, "The local app server did not start.");

  browser = spawn(edgePath, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--remote-debugging-port=" + debugPort, "--user-data-dir=" + profileDir, appUrl,
  ], { stdio: "ignore", windowsHide: true });

  const targetsUrl = "http://127.0.0.1:" + debugPort + "/json";
  let target;
  await waitFor(async () => {
    try {
      const response = await fetch(targetsUrl);
      const targets = await response.json();
      target = targets.find((item) => item.type === "page" && item.url === appUrl);
      return Boolean(target);
    } catch { return false; }
  }, "Edge did not expose the app page through DevTools.");

  socket = new WebSocket(target.webSocketDebuggerUrl);
  await once(socket, "open");
  const cdp = new DevTools(socket, browserErrors);
  await cdp.send("Runtime.enable");
  await cdp.send("Page.enable");

  await waitFor(
    () => cdp.evaluate("(()=>{const canvas=document.querySelector('#watermark-render-canvas');return Boolean(canvas&&canvas.width===1728&&canvas.height===1472)})()"),
    "The bundled fixed watermark template did not load.",
  );
  const initialTemplatePixels = await cdp.evaluate(templateCanvasCheckScript("#watermark-render-canvas"));
  assert.deepEqual(initialTemplatePixels, { dimensions: [1728, 1472], outsideTextChanges: 0, textChanges: 0 }, "The single-photo watermark canvas should begin from the clear blank template.");
  await waitFor(() => cdp.evaluate("performance.getEntriesByType('resource').some(entry=>entry.name.includes('fflate.browser.js'))"), "The local ZIP module was not loaded.");
  const remoteResources = await cdp.evaluate("performance.getEntriesByType('resource').map(entry=>entry.name).filter(name=>{try{return new URL(name).origin!==location.origin}catch{return false}})");
  assert.deepEqual(remoteResources, [], "The UI and ZIP module should load without remote resources.");
  const initial = await cdp.evaluate("({ workspaces: document.querySelectorAll('.step-screen').length, photoInput: Boolean(document.querySelector('#photo-input')), preview: Boolean(document.querySelector('#composition-canvas')), exportButton: Boolean(document.querySelector('#export-photo')), watermarkButtonDisabled: document.querySelector('#download-watermark').disabled })");
  assert.deepEqual(initial, { workspaces: 1, photoInput: true, preview: true, exportButton: true, watermarkButtonDisabled: true });
  await runLayoutChecks(cdp);
  await runFieldChecks(cdp, loadPhoto);
  const samplePhoto = Buffer.from(await cdp.evaluate(`(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1920;
    canvas.height = 2560;
    const context = canvas.getContext("2d");
    context.fillStyle = "#426589";
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL().split(",")[1];
  })()`), "base64");
  if (wpsSampleWorkbook) assert.ok(wpsSampleWorkbook.length > 7_000_000);
  await runBatchWorkflowSmoke({ cdp, assert, wpsSampleBytes: Array.from(wpsSampleWorkbook ?? makeWpsSample(samplePhoto)) });
  await runDualBatchWorkflowSmoke({ cdp, assert, waitFor, duplicateWorkbookBytes: makeWpsSample(samplePhoto, { dual: true }) });

  const workspaceState = await cdp.evaluate("(()=>{const input=document.querySelector('#field-construction');input.value='导航保留测试';document.querySelector('#batch-workspace-tab').click();const batchShown=!document.querySelector('#batch-workspace').hidden&&document.querySelector('#single-workspace').hidden;document.querySelector('#single-workspace-tab').click();return{batchShown,restored:!document.querySelector('#single-workspace').hidden&&document.querySelector('#batch-workspace').hidden,value:input.value,selected:document.querySelector('#single-workspace-tab').getAttribute('aria-selected')}})()");
  assert.deepEqual(workspaceState, { batchShown: true, restored: true, value: "导航保留测试", selected: "true" });

  await cdp.send("Page.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  const mobileColumns = await cdp.evaluate("getComputedStyle(document.querySelector('.edit-layout')).gridTemplateColumns");
  assert.equal(mobileColumns.trim().split(/\s+/).length, 1, "The workspace should stack on a narrow screen.");
  const batchMobileColumns = await cdp.evaluate("getComputedStyle(document.querySelector('.batch-layout')).gridTemplateColumns");
  assert.equal(batchMobileColumns.trim().split(/\s+/).length, 1, "The batch workspace should stack on a narrow screen.");
  await cdp.send("Page.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

  const values = {
    construction: "示例测试村 GF01",
    "capture-time": "2026.10.18 06:10",
    weather: "晴 20℃",
    location: "示例县・示例测试村",
    longitude: "110.000000°E",
    latitude: "30.000000°N",
    altitude: "77.1 米",
  };
  const setValuesScript = "(function(){const values=" + JSON.stringify(values) +
    ";for(const [key,value] of Object.entries(values)){const input=document.querySelector('#field-'+key);input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));}return true;})()";
  const labeledPaste = [
    "施工内容： 示例测试村 GF01",
    "拍摄时间： 2026.10.18 06:10",
    "天气： 晴 20℃",
    "地点： 示例县・示例测试村",
    "经度： 110.000000°E",
    "纬度： 30.000000°N",
    "海拔： 77.1 米",
  ].join("\n");
  await cdp.evaluate("document.querySelector('#bulk-text').value=" + JSON.stringify(labeledPaste) + ";document.querySelector('#parse-bulk').click();true");
  const parsedFields = await cdp.evaluate("Object.fromEntries([...document.querySelectorAll('#field-list input')].map(input=>[input.id.replace('field-',''),input.value]))");
  assert.deepEqual(parsedFields, values, "The bulk paste control should recognize and populate all labeled fields.");
  assert.match(await cdp.evaluate("document.querySelector('#parse-status').textContent"), /已识别七项/);

  const warning = await cdp.evaluate("({ hidden: document.querySelector('#fit-warning').hidden, disabled: document.querySelector('#download-watermark').disabled, photoExportDisabled: !document.querySelector('#photo-input').files.length || document.querySelector('#export-photo').disabled })");
  assert.deepEqual(warning, { hidden: true, disabled: false, photoExportDisabled: true });

  if (filledReferenceBytes) {
    const templateDataUrl = "data:image/png;base64," + templateBytes.toString("base64");
    const referenceDataUrl = "data:image/png;base64," + filledReferenceBytes.toString("base64");
    const referenceCheckScript = "(async function(){const source=new Image();source.src=" + JSON.stringify(templateDataUrl) +
      ";await source.decode();const ref=new Image();ref.src=" + JSON.stringify(referenceDataUrl) +
      ";await ref.decode();const canvas=document.querySelector('#watermark-render-canvas');const base=document.createElement('canvas');base.width=source.naturalWidth;base.height=source.naturalHeight;base.getContext('2d').drawImage(source,0,0);const a=base.getContext('2d').getImageData(0,0,base.width,base.height).data;const b=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;const reference=document.createElement('canvas');reference.width=ref.naturalWidth;reference.height=ref.naturalHeight;reference.getContext('2d').drawImage(ref,0,0);const c=reference.getContext('2d').getImageData(0,0,reference.width,reference.height).data;const bands=[[407,555],[556,712],[713,870],[871,1023],[1024,1179],[1180,1334],[1335,1471]];let outsideDiff=0;for(let y=0;y<canvas.height;y++){for(let x=0;x<canvas.width;x++){const i=(y*canvas.width+x)*4;const changed=a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3];const allowed=x>=560&&bands.some(([top,bottom])=>y>=top&&y<=bottom);if(changed&&!allowed)outsideDiff++;}}const boxes=bands.map(([top,bottom])=>{const getBox=(data)=>{let minX=canvas.width,minY=canvas.height,maxX=-1,maxY=-1;for(let y=top;y<=bottom;y++){let count=0;for(let x=560;x<1710;x++){const i=(y*canvas.width+x)*4;if(data[i]<80&&data[i+1]<80&&data[i+2]<80)count++;}if(count>10){minY=Math.min(minY,y);maxY=Math.max(maxY,y);}}for(let x=560;x<1710;x++){let count=0;for(let y=top;y<=bottom;y++){const i=(y*canvas.width+x)*4;if(data[i]<80&&data[i+1]<80&&data[i+2]<80)count++;}if(count>5){minX=Math.min(minX,x);maxX=Math.max(maxX,x);}}return [minX,minY,maxX,maxY];};return [getBox(b),getBox(c)];});return{outsideDiff,boxes};})()";
    const referenceCheck = await cdp.evaluate(referenceCheckScript);
    assert.equal(referenceCheck.outsideDiff, 0, "Template pixels outside the seven text rows must remain unchanged.");
    for (const [actual, reference] of referenceCheck.boxes) {
      assert.ok(Math.abs(actual[0] - reference[0]) < 18, "Text should start at the reference alignment.");
      assert.ok(Math.abs(actual[1] - reference[1]) < 14, "Text should use the reference row baseline.");
      assert.ok(Math.abs(actual[3] - reference[3]) < 18, "Text should use the reference row height.");
      assert.ok(Math.abs(actual[2] - reference[2]) < 60, "Text width should stay close to the supplied reference style.");
    }
  } else {
    const pixels = await cdp.evaluate(templateCanvasCheckScript("#watermark-render-canvas"));
    assert.equal(pixels.outsideTextChanges, 0, "The template outside the seven text rows must remain unchanged.");
    assert.ok(pixels.textChanges > 0, "The entered text should be visible on the watermark.");
  }

  await cdp.evaluate("document.querySelector('#field-construction').value='超长'.repeat(100);document.querySelector('#field-construction').dispatchEvent(new Event('input',{bubbles:true}));true");
  const overflow = await cdp.evaluate("({ hidden: document.querySelector('#fit-warning').hidden, disabled: document.querySelector('#download-watermark').disabled, photoDisabled: document.querySelector('#export-photo').disabled, text: document.querySelector('#fit-warning').innerText })");
  assert.equal(overflow.hidden, false);
  assert.equal(overflow.disabled, true);
  assert.equal(overflow.photoDisabled, true);
  assert.match(overflow.text, /施工内容/);
  await cdp.evaluate(setValuesScript);

  await cdp.evaluate("HTMLAnchorElement.prototype.click=function(){const name=this.download;window.__downloadCapture=fetch(this.href).then(response=>response.blob()).then(async blob=>{const image=await createImageBitmap(blob);const result={name,mime:blob.type,bytes:blob.size,width:image.width,height:image.height};image.close();return result;});};document.querySelector('#download-watermark').click();true");
  await waitFor(() => cdp.evaluate("Boolean(window.__downloadCapture)"), "Optional watermark PNG download was not triggered without a photo.");
  const generated = await cdp.evaluate("(async function(){return await window.__downloadCapture;})()");
  assert.equal(generated.name, "updated-watermark.png");
  assert.equal(generated.mime, "image/png");
  assert.ok(generated.bytes > 0);
  assert.deepEqual([generated.width, generated.height], [1728, 1472]);

  async function loadPhoto(width, height, type, name) {
    const script = "(async function(){const canvas=document.createElement('canvas');canvas.width=" + width +
      ";canvas.height=" + height + ";const ctx=canvas.getContext('2d');ctx.fillStyle='#3b70b8';ctx.fillRect(0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve," +
      JSON.stringify(type) + "));const file=new File([blob]," + JSON.stringify(name) + ",{type:" + JSON.stringify(type) +
      "});const transfer=new DataTransfer();transfer.items.add(file);const input=document.querySelector('#photo-input');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));return file.size;})()";
    const size = await cdp.evaluate(script);
    assert.ok(size > 0);
    await waitFor(() => cdp.evaluate("document.querySelector('#composition-canvas').width === " + width +
      " && document.querySelector('#composition-canvas').height === " + height), "Composition preview dimensions did not follow the source photo.");
  }

  await loadPhoto(800, 600, "image/png", "landscape.png");
  assert.equal(await cdp.evaluate("document.querySelector('#output-format').value"), "source", "Source format should be the default export choice.");
  const composition = await cdp.evaluate("(()=>{const canvas=document.querySelector('#composition-canvas');const ctx=canvas.getContext('2d');return{width:canvas.width,height:canvas.height,outside:[...ctx.getImageData(700,500,1,1).data],inside:[...ctx.getImageData(100,500,1,1).data],opacity:document.querySelector('#opacity-range').value};})()");
  assert.deepEqual([composition.width, composition.height], [800, 600]);
  assert.deepEqual(composition.outside.slice(0, 3), [59, 112, 184]);
  assert.notDeepEqual(composition.inside.slice(0, 3), [59, 112, 184]);
  assert.equal(composition.opacity, "100");

  await cdp.evaluate("document.querySelector('#opacity-range').value='50';document.querySelector('#opacity-range').dispatchEvent(new Event('input',{bubbles:true}));true");
  const semiTransparentOutside = await cdp.evaluate("(()=>[...document.querySelector('#composition-canvas').getContext('2d').getImageData(700,500,1,1).data])()");
  assert.deepEqual(semiTransparentOutside.slice(0, 3), [59, 112, 184]);

  await cdp.evaluate("document.querySelector('#opacity-range').value='100';document.querySelector('#opacity-range').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#accuracy-confirm').checked=true;document.querySelector('#accuracy-confirm').dispatchEvent(new Event('change',{bubbles:true}));true");
  await cdp.evaluate("(async function(){window.__sourceBefore=Array.from(await document.querySelector('#photo-input').files[0].arrayBuffer());window.__downloadCapture=null;document.querySelector('#export-photo').click();return true;})()");
  await waitFor(() => cdp.evaluate("Boolean(window.__downloadCapture)"), "PNG photo export was not triggered.");
  const pngExport = await cdp.evaluate("(async function(){return await window.__downloadCapture;})()");
  assert.equal(pngExport.mime, "image/png");
  assert.deepEqual([pngExport.width, pngExport.height], [800, 600]);
  assert.equal(pngExport.name, "landscape-watermarked.png");
  const unchangedPngSource = await cdp.evaluate("(async function(){return JSON.stringify(window.__sourceBefore)===JSON.stringify(Array.from(await document.querySelector('#photo-input').files[0].arrayBuffer()));})()");
  assert.equal(unchangedPngSource, true, "PNG export must leave the selected source file bytes unchanged.");

  await loadPhoto(1200, 500, "image/jpeg", "wide.jpg");
  assert.equal(await cdp.evaluate("document.querySelector('#output-format').value"), "source");
  const photoDimensions = await cdp.evaluate("({width:document.querySelector('#composition-canvas').width,height:document.querySelector('#composition-canvas').height,notice:document.querySelector('#metadata-notice').textContent})");
  assert.deepEqual([photoDimensions.width, photoDimensions.height], [1200, 500]);
  assert.match(photoDimensions.notice, /EXIF/);
  assert.equal(await cdp.evaluate("document.querySelector('#export-photo').disabled"), true, "Export must wait for the capture information confirmation.");

  await cdp.evaluate("document.querySelector('#accuracy-confirm').checked=true;document.querySelector('#accuracy-confirm').dispatchEvent(new Event('change',{bubbles:true}));true");
  const exportEnabled = await cdp.evaluate("!document.querySelector('#export-photo').disabled");
  assert.equal(exportEnabled, true);
  await cdp.evaluate("document.querySelector('#output-format').value='image/png';document.querySelector('#output-format').dispatchEvent(new Event('change',{bubbles:true}));true");
  await cdp.evaluate("window.__downloadCapture=null;document.querySelector('#export-photo').click();true");
  await waitFor(() => cdp.evaluate("Boolean(window.__downloadCapture)"), "JPEG-to-PNG photo export was not triggered.");
  const convertedPng = await cdp.evaluate("(async function(){return await window.__downloadCapture;})()");
  assert.equal(convertedPng.mime, "image/png");
  assert.deepEqual([convertedPng.width, convertedPng.height], [1200, 500]);

  await cdp.evaluate("document.querySelector('#output-format').value='source';document.querySelector('#output-format').dispatchEvent(new Event('change',{bubbles:true}));true");
  await cdp.evaluate("(async function(){window.__sourceBefore=Array.from(await document.querySelector('#photo-input').files[0].arrayBuffer());window.__downloadCapture=null;document.querySelector('#export-photo').click();return true;})()");
  await waitFor(() => cdp.evaluate("Boolean(window.__downloadCapture)"), "Composed photo export was not triggered.");
  const exported = await cdp.evaluate("(async function(){return await window.__downloadCapture;})()");
  assert.equal(exported.mime, "image/jpeg");
  assert.deepEqual([exported.width, exported.height], [1200, 500]);
  assert.equal(exported.name, "wide-watermarked.jpg");
  const unchangedJpegSource = await cdp.evaluate("(async function(){return JSON.stringify(window.__sourceBefore)===JSON.stringify(Array.from(await document.querySelector('#photo-input').files[0].arrayBuffer()));})()");
  assert.equal(unchangedJpegSource, true, "JPEG export must leave the selected source file bytes unchanged.");

  const errors = await cdp.evaluate("document.querySelector('#field-list').querySelectorAll('input').length");
  assert.equal(errors, 7);
  assert.deepEqual(browserErrors, []);

  await cdp.evaluate("document.querySelector('#reset-button').click();true");
  const reset = await cdp.evaluate("({templateLoaded:document.querySelector('#watermark-render-canvas').width===1728,fields:[...document.querySelectorAll('#field-list input')].every(input=>input.value===''),photoHidden:document.querySelector('#composition-canvas').hidden,exportDisabled:document.querySelector('#export-photo').disabled,watermarkDisabled:document.querySelector('#download-watermark').disabled})");
  assert.deepEqual(reset, { templateLoaded: true, fields: true, photoHidden: true, exportDisabled: true, watermarkDisabled: true });
  console.log("PASS: responsive single/batch workspaces, XLSX template and validation, drawing and WPS DISPIMG photo mapping, row-specific previews, mixed-format cell-image Excel exports, metadata preservation, all-or-nothing failure, 20-row workbook mapping, source immutability, and session reset.");
} finally {
  socket?.close();
  if (browser?.pid) {
    browser.kill();
    await Promise.race([once(browser, "exit"), delay(1000)]);
  }
  if (server?.pid) {
    server.kill();
    await Promise.race([once(server, "exit"), delay(1000)]);
  }
  await delay(250);
  try {
    await rm(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
  } catch (error) {
    if (error.code !== "EBUSY" && error.code !== "EPERM") throw error;
  }
}
