import { runAdaptiveBatchChecks } from "./browser-batch-fields.mjs";
import assert from "node:assert/strict";
import { unzipSync } from "../assets/vendor/fflate.browser.js";

const INFO = (index = 13) => [
  "施工内容：示例测试村 GF" + String(index).padStart(2, "0"),
  "拍摄时间：2026.10.18 06:10",
  "天气：晴 20℃",
  "地点：示例县・示例测试村",
  "经度：110.000000°E",
  "纬度：30.000000°N",
  "海拔：77.1 米",
].join("\n");

async function setWorkbook(cdp, rows, filename = "batch.xlsx") {
  const script = "(async()=>{const rows=" + JSON.stringify(rows) + ";const filename=" + JSON.stringify(filename) + ";" +
    "const {zipSync,strToU8}=await import('./assets/vendor/fflate.browser.js');const xml=(v)=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('\"','&quot;').replaceAll(\"'\",'&apos;');" +
    "const entries={};const imageRels=[];const anchors=[];const expected=[];let imageIndex=0;" +
    "for(let i=0;i<rows.length;i++){const item=rows[i];if(item.missing)continue;let bytes,mime=item.mime||'image/png';if(item.unreadable){bytes=new Uint8Array([137,80,78,71,13,10,26,10]);mime='image/png';}else if(mime==='image/gif'){bytes=new Uint8Array([71,73,70,56,57,97,1,0,1,0]);}else{const canvas=document.createElement('canvas');canvas.width=item.width||320;canvas.height=item.height||240;const ctx=canvas.getContext('2d');ctx.fillStyle=item.color||'#396db8';ctx.fillRect(0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime));bytes=new Uint8Array(await blob.arrayBuffer());if(item.exif&&mime==='image/jpeg'){const exif=new Uint8Array([69,120,105,102,0,0,73,73,42,0,8,0,0,0]);const marker=new Uint8Array(4+exif.length);marker.set([255,225,0,exif.length+2]);marker.set(exif,4);const complete=new Uint8Array(bytes.length+marker.length);complete.set(bytes.subarray(0,2));complete.set(marker,2);complete.set(bytes.subarray(2),2+marker.length);bytes=complete;}}" +
    "const count=item.multiple?2:1;for(let copy=0;copy<count;copy++){imageIndex++;const ext=mime==='image/png'?'png':mime==='image/jpeg'?'jpg':'gif';const rid='rIdImage'+imageIndex;entries['xl/media/image'+imageIndex+'.'+ext]=bytes;imageRels.push('<Relationship Id=\"'+rid+'\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/image\" Target=\"../media/image'+imageIndex+'.'+ext+'\"/>');const column=item.wrongColumn?1:0;const row=i+1;const pic='<xdr:pic><xdr:blipFill><a:blip r:embed=\"'+rid+'\"/></xdr:blipFill></xdr:pic>';if(item.unanchored){anchors.push('<xdr:absoluteAnchor>'+pic+'</xdr:absoluteAnchor>');}else{anchors.push('<xdr:twoCellAnchor><xdr:from><xdr:col>'+column+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+row+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>'+column+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+(row+1)+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>'+pic+'<xdr:clientData/></xdr:twoCellAnchor>');}}" +
    "expected.push({worksheetRow:i+2,info:item.info,color:item.color||'#396db8',width:item.width||320,height:item.height||240,mime:item.mime||'image/png',bytes:Array.from(bytes)});} " +
    "const sheetRows=['<row r=\"1\"><c r=\"A1\" t=\"inlineStr\"><is><t>照片</t></is></c><c r=\"B1\" t=\"inlineStr\"><is><t>水印信息</t></is></c></row>',...rows.map((item,i)=>'<row r=\"'+(i+2)+'\"><c r=\"B'+(i+2)+'\" t=\"inlineStr\"><is><t xml:space=\"preserve\">'+xml(item.info||'')+'</t></is></c></row>')].join('');" +
    "const drawing=anchors.length?'<drawing r:id=\"rIdDraw\"/>':'';const files={'[Content_Types].xml':`<?xml version=\"1.0\"?><Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Default Extension=\"png\" ContentType=\"image/png\"/><Default Extension=\"jpg\" ContentType=\"image/jpeg\"/><Default Extension=\"gif\" ContentType=\"image/gif\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/><Override PartName=\"/xl/drawings/drawing1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.drawing+xml\"/></Types>`," +
    "'_rels/.rels':`<?xml version=\"1.0\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>`," +
    "'xl/workbook.xml':`<?xml version=\"1.0\"?><workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets><sheet name=\"工作表1\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>`," +
    "'xl/_rels/workbook.xml.rels':`<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/></Relationships>`," +
    "'xl/worksheets/sheet1.xml':`<?xml version=\"1.0\"?><worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheetData>${sheetRows}</sheetData>${drawing}</worksheet>`,...entries};if(anchors.length){files['xl/worksheets/_rels/sheet1.xml.rels']=`<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rIdDraw\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing\" Target=\"../drawings/drawing1.xml\"/></Relationships>`;files['xl/drawings/drawing1.xml']=`<xdr:wsDr xmlns:xdr=\"http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing\" xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\">${anchors.join('')}</xdr:wsDr>`;files['xl/drawings/_rels/drawing1.xml.rels']=`<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">${imageRels.join('')}</Relationships>`;}const packageBytes=zipSync(Object.fromEntries(Object.entries(files).map(([path,value])=>[path,typeof value==='string'?strToU8(value):value])),{level:0});const file=new File([packageBytes],filename,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const transfer=new DataTransfer();transfer.items.add(file);const input=document.querySelector('#batch-workbook-input');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));window.__batchWorkbookFile=file;window.__batchExpectedRows=expected;return{bytes:packageBytes.length,rows:rows.length};})()";
  return cdp.evaluate(script);
}

async function setWpsWorkbook(cdp, informationText) {
  const info = JSON.stringify(informationText);
  const script = "(async()=>{const info=" + info + ";const {zipSync,strToU8}=await import('./assets/vendor/fflate.browser.js');" +
    "const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240;const ctx=canvas.getContext('2d');ctx.fillStyle='#628947';ctx.fillRect(0,0,320,240);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));const photo=new Uint8Array(await blob.arrayBuffer());" +
    "const files={'[Content_Types].xml':`<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Default Extension=\"png\" ContentType=\"image/png\"/></Types>`," +
    "'_rels/.rels':`<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>`," +
    "'xl/workbook.xml':`<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets><sheet name=\"Sheet1\" sheetId=\"1\" r:id=\"rIdSheet\"/></sheets></workbook>`," +
    "'xl/_rels/workbook.xml.rels':`<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rIdSheet\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/><Relationship Id=\"rIdCellImages\" Type=\"http://www.wps.cn/officeDocument/2020/cellImage\" Target=\"cellimages.xml\"/></Relationships>`," +
    "'xl/worksheets/sheet1.xml':`<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData><row r=\"1\"><c r=\"A1\" t=\"inlineStr\"><is><t>照片</t></is></c><c r=\"B1\" t=\"inlineStr\"><is><t>水印信息</t></is></c></row><row r=\"2\"><c r=\"A2\" t=\"str\"><f>_xlfn.DISPIMG(&quot;ID_ROW_2&quot;,1)</f><v>=DISPIMG(&quot;ID_ROW_2&quot;,1)</v></c><c r=\"B2\" t=\"inlineStr\"><is><t xml:space=\"preserve\">${info.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}</t></is></c></row></sheetData></worksheet>`," +
    "'xl/cellimages.xml':`<etc:cellImages xmlns:etc=\"http://www.wps.cn/officeDocument/2017/etCustomData\" xmlns:xdr=\"http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing\" xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><etc:cellImage><xdr:pic><xdr:nvPicPr><xdr:cNvPr id=\"2\" name=\"ID_ROW_2\"/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed=\"rIdPhoto\"/></xdr:blipFill></xdr:pic></etc:cellImage></etc:cellImages>`," +
    "'xl/_rels/cellimages.xml.rels':`<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rIdPhoto\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/image\" Target=\"media/photo.png\"/></Relationships>`," +
    "'xl/media/photo.png':photo};const bytes=zipSync(Object.fromEntries(Object.entries(files).map(([path,value])=>[path,typeof value==='string'?strToU8(value):value])),{level:0});const file=new File([bytes],'wps-cell-image.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const transfer=new DataTransfer();transfer.items.add(file);const input=document.querySelector('#batch-workbook-input');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));window.__batchWorkbookFile=file;window.__batchExpectedRows=[{worksheetRow:2,info,color:'#628947',width:320,height:240,mime:'image/png'}];return bytes.length;})()";
  return cdp.evaluate(script);
}

async function resetBatch(cdp) {
  await cdp.evaluate("document.querySelector('#batch-reset-button').click();true");
}

async function waitFor(check, message, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(message);
}

export async function runBatchWorkflowSmoke({ cdp, assert, wpsSampleBytes }) {
  const controls = await cdp.evaluate("({input:Boolean(document.querySelector('#batch-workbook-input')),multiple:document.querySelector('#batch-workbook-input').multiple,separatePhotoInput:Boolean(document.querySelector('#batch-photo-input')),templateButton:Boolean(document.querySelector('#download-batch-template'))})");
  assert.deepEqual(controls, { input: true, multiple: false, separatePhotoInput: false, templateButton: true });

  await cdp.evaluate("(()=>{const original=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){const name=this.download;window.__templateCapture=fetch(this.href).then(response=>response.blob()).then(async blob=>({name,mime:blob.type,bytes:Array.from(new Uint8Array(await blob.arrayBuffer()))}));};document.querySelector('#download-batch-template').click();HTMLAnchorElement.prototype.click=original;return true})()");
  const template = await cdp.evaluate("(async()=>await window.__templateCapture)()");
  assert.equal(template.name, "photo-watermark-template.xlsx");
  assert.match(template.mime, /spreadsheetml\.sheet/);
  const templateFiles = unzipSync(Uint8Array.from(template.bytes));
  const templateSheet = new TextDecoder().decode(templateFiles["xl/worksheets/sheet1.xml"]);
  assert.match(templateSheet, /<t>照片<\/t>/);
  assert.match(templateSheet, /<t>水印信息<\/t>/);
  assert.match(templateSheet, /<col min="1" max="1" width="28"/);
  assert.match(templateSheet, /<col min="2" max="2" width="64"/);
  assert.equal((templateSheet.match(/<row r="\d+"/g) ?? []).length, 21);
  assert.match(templateSheet, /<row r="21" ht="120"/);
  assert.equal(await cdp.evaluate("document.querySelector('#batch-export-button').disabled"), true);

  await setWorkbook(cdp, [{ info: INFO(), missing: true }], "legacy.xls");
  await waitFor(() => cdp.evaluate("document.querySelector('#batch-validation').textContent.includes('只支持 .xlsx')"), "A legacy Excel file was not rejected.");
  assert.equal(await cdp.evaluate("document.querySelector('#batch-export-button').disabled"), true);

  await setWorkbook(cdp, [{ info: INFO(), missing: true }]);
  await waitFor(() => cdp.evaluate("document.querySelector('#batch-validation').textContent.includes('照片列中没有嵌入图片')"), "A workbook row with no embedded photo was not blocked.");
  assert.match(await cdp.evaluate("document.querySelector('#batch-validation').textContent"), /第 2 行/);
  assert.equal(await cdp.evaluate("document.querySelector('#batch-export-button').disabled"), true);

  await setWorkbook(cdp, [{ info: INFO(), multiple: true }]);
  await waitFor(() => cdp.evaluate("document.querySelector('#batch-validation').textContent.includes('有多张图片')"), "Multiple embedded photos in one row were not blocked.");

  await setWorkbook(cdp, [{ info: INFO(), mime: "image/gif" }]);
  await waitFor(() => cdp.evaluate("document.querySelector('#batch-validation').textContent.includes('不是受支持的 PNG/JPEG 格式')"), "An unsupported embedded image format was not blocked.");

  await setWorkbook(cdp, [{ info: INFO().replace("晴 20℃", "超长天气".repeat(12)), unreadable: true }]);
  await waitFor(() => cdp.evaluate("document.querySelector('#batch-validation').textContent.includes('嵌入图片无法读取')"), "An unreadable embedded image was not blocked.");

  assert.match(await cdp.evaluate("document.querySelector('#batch-validation').textContent"), /天气文字超出/);
  await cdp.evaluate("document.querySelector('#batch-fields input[value=weather]').click();true");
  const imageOnly = await cdp.evaluate("document.querySelector('#batch-validation').textContent");
  assert.match(imageOnly, /嵌入图片无法读取/);
  assert.doesNotMatch(imageOnly, /天气文字超出/);
  assert.equal(await cdp.evaluate("document.querySelector('#batch-export-button').disabled"), true);
  await resetBatch(cdp);

  await setWorkbook(cdp, [{ info: INFO(), unanchored: true }]);
  await waitFor(() => cdp.evaluate("document.querySelector('#batch-validation').textContent.includes('照片列中没有嵌入图片')"), "An unanchored embedded photo was not blocked.");

  await setWpsWorkbook(cdp, INFO(31));
  await waitFor(() => cdp.evaluate("document.querySelector('#batch-summary').textContent.includes('1 行照片信息全部检查通过')"), "A WPS DISPIMG row did not pass preflight.");
  assert.equal(await cdp.evaluate("document.querySelectorAll('#batch-record-list .batch-record-button').length"), 1);
  await cdp.evaluate("document.querySelector('#batch-record-list .batch-record-button').click();true");
  await waitFor(() => cdp.evaluate("!document.querySelector('#batch-preview-canvas').hidden"), "The WPS cell-embedded photo preview did not render.");
  assert.match(await cdp.evaluate("document.querySelector('#batch-preview-dimensions').textContent"), /Excel 第 2 行/);
  assert.deepEqual(await cdp.evaluate("(()=>[document.querySelector('#batch-preview-canvas').width,document.querySelector('#batch-preview-canvas').height])()"), [320, 240]);
  await resetBatch(cdp);

  const suppliedWorkbook = await cdp.evaluate("(async()=>{const bytes=Uint8Array.from(" + JSON.stringify(wpsSampleBytes) + ");const blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const file=new File([blob],'photo-watermark-template.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const transfer=new DataTransfer();transfer.items.add(file);const input=document.querySelector('#batch-workbook-input');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));return{size:blob.size,rows:file.name}})()");
  assert.equal(suppliedWorkbook.size, wpsSampleBytes.length);
  await waitFor(() => cdp.evaluate("document.querySelectorAll('#batch-record-list .batch-record-button').length >= 3"), "The supplied WPS workbook rows were not parsed.", 30000);
  const suppliedRows = await cdp.evaluate("[...document.querySelectorAll('#batch-record-list .batch-record-button')].map(button=>button.querySelector('strong').textContent)");
  assert.deepEqual(suppliedRows.slice(0, 3), ["第 2 行", "第 3 行", "第 4 行"]);
  assert.match(await cdp.evaluate("document.querySelector('#batch-validation').textContent"), /地点文字超出可用宽度/);
  assert.match(await cdp.evaluate("document.querySelector('#batch-validation').textContent"), /照片列中没有嵌入图片/);
  await cdp.evaluate("document.querySelector('#batch-record-list .batch-record-button').click();true");
  await waitFor(() => cdp.evaluate("!document.querySelector('#batch-preview-canvas').hidden"), "The supplied WPS photo did not render in the batch preview.", 30000);
  assert.deepEqual(await cdp.evaluate("(()=>[document.querySelector('#batch-preview-canvas').width,document.querySelector('#batch-preview-canvas').height])()"), [1920, 2560]);
  assert.match(await cdp.evaluate("document.querySelector('#batch-preview-dimensions').textContent"), /Excel 第 2 行/);
  await resetBatch(cdp);

  await setWorkbook(cdp, [{ info: INFO().replace("天气：晴 20℃\n", "") + "\n备注：未识别内容" }]);
  await waitFor(() => cdp.evaluate("document.querySelector('#batch-validation').textContent.includes('缺少“天气”')"), "A missing field in a workbook text block was not blocked.");
  const malformed = await cdp.evaluate("document.querySelector('#batch-validation').textContent");
  assert.match(malformed, /第 2 行/);
  assert.match(malformed, /备注：未识别内容/);

  const twoRows = [
    { info: INFO(13), color: "#396db8", width: 320, height: 240, mime: "image/png" },
    { info: INFO(2).replace("06:10", "06:30"), color: "#c06437", width: 240, height: 300, mime: "image/jpeg", exif: true },
  ];
  await setWorkbook(cdp, twoRows);
  await waitFor(() => cdp.evaluate("document.querySelector('#batch-summary').textContent.includes('2 行照片信息全部检查通过')"), "Two valid workbook rows did not pass preflight.");
  assert.equal(await cdp.evaluate("document.querySelectorAll('#batch-record-list .batch-record-button').length"), 2);
  await cdp.evaluate("document.querySelector('#batch-record-list .batch-record-button').click();true");
  await waitFor(() => cdp.evaluate("!document.querySelector('#batch-preview-canvas').hidden"), "The first workbook row preview did not render.");
  const firstPreview = await cdp.evaluate("(()=>({label:document.querySelector('#batch-preview-dimensions').textContent,dimensions:[document.querySelector('#batch-preview-canvas').width,document.querySelector('#batch-preview-canvas').height],pixels:document.querySelector('#batch-preview-canvas').toDataURL()}))()");
  assert.match(firstPreview.label, /Excel 第 2 行/);
  assert.deepEqual(firstPreview.dimensions, [320, 240]);
  await cdp.evaluate("document.querySelectorAll('#batch-record-list .batch-record-button')[1].click();true");
  await waitFor(() => cdp.evaluate("document.querySelector('#batch-preview-dimensions').textContent.includes('Excel 第 3 行')"), "The second workbook row preview did not render.");
  const secondPreview = await cdp.evaluate("document.querySelector('#batch-preview-canvas').toDataURL()");
  assert.notEqual(secondPreview, firstPreview.pixels, "Each workbook row should preview its own source image and watermark values.");
  assert.deepEqual(await cdp.evaluate("(()=>[document.querySelector('#batch-preview-canvas').width,document.querySelector('#batch-preview-canvas').height])()"), [240, 300]);
  assert.equal(await cdp.evaluate("document.querySelector('#batch-export-button').disabled"), true, "A valid batch still requires capture-information confirmation.");
  await cdp.evaluate("document.querySelector('#batch-opacity-range').value='50';document.querySelector('#batch-opacity-range').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#batch-size-range').value='35';document.querySelector('#batch-size-range').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#batch-output-format').value='image/png';document.querySelector('#batch-output-format').dispatchEvent(new Event('change',{bubbles:true}));true");
  assert.deepEqual(await cdp.evaluate("({opacity:document.querySelector('#batch-opacity-output').value,size:document.querySelector('#batch-size-output').value,format:document.querySelector('#batch-output-format').value,dimensions:[document.querySelector('#batch-preview-canvas').width,document.querySelector('#batch-preview-canvas').height]})"), { opacity: "50%", size: "35%", format: "image/png", dimensions: [240, 300] });

  await cdp.evaluate("document.querySelector('#batch-opacity-range').value='100';document.querySelector('#batch-opacity-range').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#batch-size-range').value='46';document.querySelector('#batch-size-range').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#batch-output-format').value='source';document.querySelector('#batch-output-format').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#batch-accuracy-confirm').checked=true;document.querySelector('#batch-accuracy-confirm').dispatchEvent(new Event('change',{bubbles:true}));true");
  assert.equal(await cdp.evaluate("document.querySelector('#batch-export-button').disabled"), false, "A valid and confirmed workbook should enable export.");
  await cdp.evaluate("(()=>{window.__batchAnchorOriginal=HTMLAnchorElement.prototype.click;window.__batchDownloadCount=0;HTMLAnchorElement.prototype.click=function(){if(this.download==='watermarked-photos.xlsx'){window.__batchDownloadCount++;window.__batchWorkbookOutput=fetch(this.href).then(response=>response.blob());}else{window.__batchAnchorOriginal.call(this);}};return true})()");
  await cdp.evaluate("(async()=>{window.__batchWorkbookBefore=Array.from(new Uint8Array(await window.__batchWorkbookFile.arrayBuffer()));document.querySelector('#batch-export-button').click();return true})()");
  await waitFor(() => cdp.evaluate("Boolean(window.__batchWorkbookOutput)"), "Workbook batch export did not start an Excel download.");
  const mixedWorkbook = await cdp.evaluate("(async()=>{const blob=await window.__batchWorkbookOutput;const {unzipSync}=await import('./assets/vendor/fflate.browser.js');const files=unzipSync(new Uint8Array(await blob.arrayBuffer()));const sheet=new TextDecoder().decode(files['xl/worksheets/sheet1.xml']);const catalog=new TextDecoder().decode(files['xl/cellimages.xml']);const rels=new TextDecoder().decode(files['xl/_rels/cellimages.xml.rels']);const formulas=[...sheet.matchAll(/<c r=\"(A\\d+)\" t=\"str\"><f>_xlfn\\.DISPIMG\\(&quot;(ID_[A-F0-9]+_\\d+)&quot;,1\\)<\\/f>/g)].map(match=>[match[1],match[2]]);const entries=[...catalog.matchAll(/<etc:cellImage>([\\s\\S]*?)<\\/etc:cellImage>/g)].map(match=>({id:match[1].match(/<xdr:cNvPr[^>]+name=\"([^\"]+)\"/)?.[1],rid:match[1].match(/<a:blip r:embed=\"([^\"]+)\"/)?.[1]}));const relationships=[...rels.matchAll(/<Relationship Id=\"([^\"]+)\" Type=\"[^\"]+image\" Target=\"media\\/([^\"]+)\"\\/>/g)].map(match=>[match[1],match[2]]);const relationshipMap=new Map(relationships);const output=[];for(let i=0;i<formulas.length;i++){const [cell,id]=formulas[i];const entry=entries.find(item=>item.id===id);const mediaName=relationshipMap.get(entry?.rid);const mime=mediaName?.endsWith('.png')?'image/png':'image/jpeg';const data=files['xl/media/'+mediaName];const image=await createImageBitmap(new Blob([data],{type:mime}));output.push({cell,id,mediaName,mime,width:image.width,height:image.height,bytes:Array.from(data)});image.close();}const unchanged=JSON.stringify(window.__batchWorkbookBefore)===JSON.stringify(Array.from(new Uint8Array(await window.__batchWorkbookFile.arrayBuffer())));return{type:blob.type,files:Object.keys(files),formulas,entries,relationships,images:output,unchanged,downloads:window.__batchDownloadCount,worksheet:sheet}})()");
  assert.equal(mixedWorkbook.type, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  assert.deepEqual(mixedWorkbook.formulas.map(([cell]) => cell), ["A1", "A2"]);
  assert.equal(new Set(mixedWorkbook.formulas.map(([, id]) => id)).size, 2);
  assert.deepEqual(mixedWorkbook.images.map(({ mime, width, height }) => [mime, width, height]), [["image/png", 320, 240], ["image/jpeg", 240, 300]]);
  assert.equal(mixedWorkbook.entries.length, 2);
  assert.equal(mixedWorkbook.relationships.length, 2);
  assert.equal(mixedWorkbook.unchanged, true, "Export must not modify the uploaded workbook.");
  assert.equal(mixedWorkbook.downloads, 1);
  assert.equal(mixedWorkbook.files.filter((name) => /^xl\/media\/image\d+\.(png|jpg)$/.test(name)).length, 2);
  const jpegBytes = Uint8Array.from(mixedWorkbook.images.find((image) => image.mime === "image/jpeg").bytes);
  const { extractJpegExifSegment } = await import("../image-metadata.mjs");
  assert.ok(extractJpegExifSegment(jpegBytes), "The JPEG output should retain its EXIF segment.");
  await runAdaptiveBatchChecks(cdp, "batch");

  await resetBatch(cdp);
  await setWorkbook(cdp, twoRows);
  await waitFor(() => cdp.evaluate("document.querySelector('#batch-summary').textContent.includes('2 行照片信息全部检查通过')"), "The batch could not be restored after reset.");
  await cdp.evaluate("(()=>{window.__batchWorkbookOutput=null;window.__batchDownloadCount=0;window.__batchOriginalToBlob=HTMLCanvasElement.prototype.toBlob;window.__batchToBlobCalls=0;HTMLCanvasElement.prototype.toBlob=function(callback,...args){window.__batchToBlobCalls++;callback(null);};document.querySelector('#batch-accuracy-confirm').checked=true;document.querySelector('#batch-accuracy-confirm').dispatchEvent(new Event('change',{bubbles:true}));return true})()");
  await waitFor(() => cdp.evaluate("!document.querySelector('#batch-export-button').disabled"), "The corrected workbook was not ready for the failure-injection check.");
  await cdp.evaluate("document.querySelector('#batch-export-button').click();true");
  try {
    await waitFor(() => cdp.evaluate("document.querySelector('#batch-progress-label').textContent.includes('未下载 Excel')"), "An injected image-encoding failure did not abort the workbook output.");
  } catch (error) {
    const debug = await cdp.evaluate("({progress:document.querySelector('#batch-progress-label').textContent,validation:document.querySelector('#batch-validation').textContent,disabled:document.querySelector('#batch-export-button').disabled,calls:window.__batchToBlobCalls,downloads:window.__batchDownloadCount,button:document.querySelector('#batch-export-button').textContent})");
    throw new Error(error.message + " State: " + JSON.stringify(debug));
  }
  const failure = await cdp.evaluate("({downloads:window.__batchDownloadCount,error:document.querySelector('#batch-validation').textContent})");
  assert.equal(failure.downloads, 0);
  assert.match(failure.error, /Excel 第 2 行/);
  assert.equal(await cdp.evaluate("document.querySelector('#batch-fields input').matches(':disabled')"), false);
  await cdp.evaluate("HTMLCanvasElement.prototype.toBlob=window.__batchOriginalToBlob;true");

  const twentyRows = Array.from({ length: 20 }, (_, index) => ({
    info: [
      "施工内容：示例批量点位 GF" + String(index + 1).padStart(2, "0"),
      "拍摄时间：2026.10." + String(10 + index % 20).padStart(2, "0") + " 0" + (index % 9) + ":" + String(index * 3 % 60).padStart(2, "0"),
      "天气：晴 " + (16 + index % 12) + "℃",
      "地点：示例县・批量测试村" + String(index + 1).padStart(2, "0"),
      "经度：110.00" + String(index).padStart(4, "0") + "°E",
      "纬度：30.00" + String(index).padStart(4, "0") + "°N",
      "海拔：77.1 米",
    ].join("\n"),
    color: "hsl(" + (index * 37) + " 60% 46%)",
    width: 640 + index * 5,
    height: 420 + index * 3,
    mime: index % 2 ? "image/jpeg" : "image/png",
    exif: index === 1,
  }));
  assert.equal(await cdp.evaluate("document.querySelectorAll('#batch-fields input:checked').length"), 7);
  await setWorkbook(cdp, twentyRows);
  await waitFor(() => cdp.evaluate("document.querySelector('#batch-summary').textContent.includes('20 行照片信息全部检查通过')"), "The 20-row workbook did not pass preflight.", 30000);
  const baseline = await cdp.evaluate("(async()=>({bytes:Array.from(new Uint8Array(await window.__batchWorkbookFile.arrayBuffer())),rows:window.__batchExpectedRows}))()");
  await cdp.evaluate("document.querySelector('#batch-accuracy-confirm').checked=true;document.querySelector('#batch-accuracy-confirm').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#batch-size-range').value='46';document.querySelector('#batch-size-range').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#batch-opacity-range').value='100';document.querySelector('#batch-opacity-range').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#batch-output-format').value='source';document.querySelector('#batch-output-format').dispatchEvent(new Event('change',{bubbles:true}));true");
  await cdp.evaluate("(()=>{window.__batchWorkbookOutput=null;window.__batchDownloadCount=0;document.querySelector('#batch-export-button').click();return true})()");
  try {
    await waitFor(() => cdp.evaluate("Boolean(window.__batchWorkbookOutput)"), "The 20-row Excel workbook download did not start.", 30000);
  } catch (error) {
    const state = await cdp.evaluate("({progress:document.querySelector('#batch-progress-label').textContent,validation:document.querySelector('#batch-validation').textContent,button:document.querySelector('#batch-export-button').textContent,disabled:document.querySelector('#batch-export-button').disabled,downloads:window.__batchDownloadCount})");
    throw new Error(error.message + " State: " + JSON.stringify(state));
  }
  const verified = await cdp.evaluate("(async()=>{const blob=await window.__batchWorkbookOutput;const {unzipSync}=await import('./assets/vendor/fflate.browser.js');const {drawFixedWatermark}=await import('./template-render.mjs');const {drawComposition}=await import('./photo-composition.mjs');const {parseBulkWatermarkText}=await import('./bulk-text-parser.mjs');const {inspectCaptureMetadata}=await import('./image-metadata.mjs');const files=unzipSync(new Uint8Array(await blob.arrayBuffer()));const sheet=new TextDecoder().decode(files['xl/worksheets/sheet1.xml']);const catalog=new TextDecoder().decode(files['xl/cellimages.xml']);const rels=new TextDecoder().decode(files['xl/_rels/cellimages.xml.rels']);const formulas=[...sheet.matchAll(/<c r=\"(A\\d+)\" t=\"str\"><f>_xlfn\\.DISPIMG\\(&quot;(ID_[A-F0-9]+_\\d+)&quot;,1\\)<\\/f>/g)].map(match=>[match[1],match[2]]);const entries=[...catalog.matchAll(/<etc:cellImage>([\\s\\S]*?)<\\/etc:cellImage>/g)].map(match=>({id:match[1].match(/<xdr:cNvPr[^>]+name=\"([^\"]+)\"/)?.[1],rid:match[1].match(/<a:blip r:embed=\"([^\"]+)\"/)?.[1]}));const relationships=[...rels.matchAll(/<Relationship Id=\"([^\"]+)\" Type=\"[^\"]+image\" Target=\"media\\/([^\"]+)\"\\/>/g)].map(match=>[match[1],match[2]]);const relationshipMap=new Map(relationships);const templateBitmap=await createImageBitmap(await (await fetch('./assets/watermark-template.png')).blob());const checks=[];for(let index=0;index<formulas.length;index++){const [cell,id]=formulas[index];const entry=entries.find(item=>item.id===id);const mediaName=relationshipMap.get(entry?.rid);if(!mediaName)throw new Error('No media relationship for '+cell);const bytes=files['xl/media/'+mediaName];const mime=mediaName.endsWith('.png')?'image/png':'image/jpeg';const expected=window.__batchExpectedRows[index];if(!expected)throw new Error('No input record for '+cell);const source=await createImageBitmap(new Blob([Uint8Array.from(expected.bytes)],{type:expected.mime}));const watermark=document.createElement('canvas');watermark.width=templateBitmap.width;watermark.height=templateBitmap.height;drawFixedWatermark(watermark.getContext('2d'),templateBitmap,watermark.width,watermark.height,parseBulkWatermarkText(expected.info).values);const output=document.createElement('canvas');output.width=source.width;output.height=source.height;drawComposition(output.getContext('2d'),source,watermark,output.width,output.height,{widthPercent:46,opacity:1});const expectedBlob=await new Promise(resolve=>output.toBlob(resolve,mime,0.94));const actual=await createImageBitmap(new Blob([bytes],{type:mime}));const expectedImage=await createImageBitmap(expectedBlob);const a=document.createElement('canvas');a.width=output.width;a.height=output.height;a.getContext('2d').drawImage(expectedImage,0,0);const b=document.createElement('canvas');b.width=actual.width;b.height=actual.height;b.getContext('2d').drawImage(actual,0,0);const aa=a.getContext('2d').getImageData(0,0,a.width,a.height).data;const bb=b.getContext('2d').getImageData(0,0,b.width,b.height).data;let total=0;for(let i=0;i<aa.length;i+=4)total+=Math.abs(aa[i]-bb[i])+Math.abs(aa[i+1]-bb[i+1])+Math.abs(aa[i+2]-bb[i+2]);checks.push({cell,id,mediaName,mime,width:actual.width,height:actual.height,diff:total/(actual.width*actual.height*3),metadata:inspectCaptureMetadata(bytes,mime).hasCaptureMetadata});source.close();actual.close();expectedImage.close();output.width=output.height=a.width=a.height=b.width=b.height=watermark.width=watermark.height=0;}templateBitmap.close();return{files:Object.keys(files),formulas,entries,relationships,checks,downloadCount:window.__batchDownloadCount,unchanged:JSON.stringify(BASELINE_BYTES)===JSON.stringify(Array.from(new Uint8Array(await window.__batchWorkbookFile.arrayBuffer())))};})()".replace("BASELINE_BYTES", JSON.stringify(baseline.bytes)));
  assert.equal(verified.formulas.length, 20);
  assert.deepEqual(verified.formulas.map(([cell]) => cell), Array.from({ length: 20 }, (_, index) => "A" + (index + 1)));
  assert.equal(new Set(verified.formulas.map(([, id]) => id)).size, 20);
  assert.equal(verified.entries.length, 20);
  assert.equal(verified.relationships.length, 20);
  assert.equal(verified.downloadCount, 1);
  assert.equal(verified.unchanged, true);
  assert.equal(verified.checks.length, 20);
  for (let index = 0; index < verified.checks.length; index++) {
    const check = verified.checks[index];
    const source = twentyRows[index];
    assert.equal(check.cell, "A" + (index + 1));
    assert.equal(check.mediaName, "image" + (index + 1) + "." + (source.mime === "image/png" ? "png" : "jpg"));
    assert.equal(check.width, source.width);
    assert.equal(check.height, source.height);
    assert.ok(check.diff < 1, check.cell + " should use the values from its worksheet row (mean channel difference " + check.diff + ").");
  }
  assert.ok(verified.checks.some((check) => check.metadata), "A supported JPEG capture metadata segment should survive batch export.");
  await cdp.evaluate("HTMLAnchorElement.prototype.click=window.__batchAnchorOriginal;document.querySelector('#batch-reset-button').click();true");
  const reset = await cdp.evaluate("({files:document.querySelector('#batch-workbook-input').files.length,previewHidden:document.querySelector('#batch-preview-canvas').hidden,exportDisabled:document.querySelector('#batch-export-button').disabled,confirmation:document.querySelector('#batch-accuracy-confirm').checked})");
  assert.deepEqual(reset, { files: 0, previewHidden: true, exportDisabled: true, confirmation: false });
}
