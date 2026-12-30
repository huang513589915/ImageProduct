import { runAdaptiveBatchChecks } from "./browser-batch-fields.mjs";

export async function runDualBatchWorkflowSmoke({ cdp, assert, waitFor, duplicateWorkbookBytes }) {
  await cdp.evaluate("document.querySelector('#dual-workspace-tab').click();true");
  const preserved = await cdp.evaluate("({single:!!document.querySelector('#photo-input'),batch:!!document.querySelector('#batch-workbook-input'),dual:!!document.querySelector('#dual-workbook-input'),selected:document.querySelector('#dual-workspace-tab').getAttribute('aria-selected')})");
  assert.deepEqual(preserved, { single: true, batch: true, dual: true, selected: "true" });

  const duplicateBytes = JSON.stringify(Array.from(duplicateWorkbookBytes));
  await cdp.evaluate("(async()=>{const bytes=Uint8Array.from(" + duplicateBytes + ");const file=new File([bytes],'duplicate-photo-slots.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const transfer=new DataTransfer();transfer.items.add(file);const input=document.querySelector('#dual-workbook-input');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));return true})()");
  await waitFor(() => cdp.evaluate("document.querySelector('#dual-validation').textContent.includes('重复')"), "The supplied WPS duplicate-ID sample was not rejected.");
  const duplicate = await cdp.evaluate("({summary:document.querySelector('#dual-summary').textContent,disabled:document.querySelector('#dual-export-button').disabled})");
  assert.equal(duplicate.disabled, true);
  assert.match(duplicate.summary, /问题/);
  await cdp.evaluate("document.querySelector('#dual-fields input[value=weather]').click();true");
  assert.match(await cdp.evaluate("document.querySelector('#dual-validation').textContent"), /重复/);

  const fixture = `
    (async()=>{
      const {zipSync,strToU8}=await import('./assets/vendor/fflate.browser.js');
      const records=[
        {widths:[[320,240],[240,320]],colors:['#396db8','#b85a39'],names:['施工前一','施工后一']},
        {widths:[[360,260],[280,340]],colors:['#557a36','#8255a0'],names:['施工前二','施工后二']},
      ];
      const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
      const info=name=>['施工内容：'+name,'拍摄时间：2026.11.18 07:11','天气：晴 20℃','地点：示例县・'+name,'经度：110.000000°E','纬度：30.000000°N','海拔：77.1 米'].join('\\n');
      const files={},mediaRels=[],anchors=[],expected=[],wpsEntries=[],wpsRelationships=[],imageCells=records.map(()=>[null,null]);let index=0;
      for(let r=0;r<records.length;r++) for(let c=0;c<2;c++) {
        const item=records[r], [width,height]=item.widths[c], mime=(r===0&&c===1)?'image/jpeg':'image/png';
        const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d');ctx.fillStyle=item.colors[c];ctx.fillRect(0,0,width,height);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime));const bytes=new Uint8Array(await blob.arrayBuffer());index++;
        const ext=mime==='image/png'?'png':'jpg', filename='image'+index+'.'+ext, cell=(c===0?'A':'B')+(r+2), isWps=(r===0&&c===0)||(r===1&&c===1);
        files['xl/media/'+filename]=bytes;
        if(isWps){const id='ID_DUAL_'+index,rid='rIdWps'+index;imageCells[r][c]='<c r="'+cell+'" t="str"><f>_xlfn.DISPIMG(&quot;'+id+'&quot;,1)</f><v>=DISPIMG(&quot;'+id+'&quot;,1)</v></c>';wpsEntries.push('<etc:cellImage><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="'+(index+1)+'" name="'+id+'"/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="'+rid+'"/></xdr:blipFill></xdr:pic></etc:cellImage>');wpsRelationships.push('<Relationship Id="'+rid+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/'+filename+'"/>');}
        else {const rid='rIdImage'+index;mediaRels.push('<Relationship Id="'+rid+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/'+filename+'"/>');const row=r+1,col=c;anchors.push('<xdr:twoCellAnchor><xdr:from><xdr:col>'+col+'</xdr:col><xdr:row>'+row+'</xdr:row></xdr:from><xdr:to><xdr:col>'+col+'</xdr:col><xdr:row>'+(row+1)+'</xdr:row></xdr:to><xdr:pic><xdr:blipFill><a:blip r:embed="'+rid+'"/></xdr:blipFill></xdr:pic><xdr:clientData/></xdr:twoCellAnchor>');}
        expected.push({cell:(c===0?'A':'B')+(r+1),width,height,color:item.colors[c],mime});canvas.width=0;canvas.height=0;
      }
      const header=['施工前照片','施工后照片','施工前水印信息','施工后水印信息'].map((v,i)=>'<c r="'+String.fromCharCode(65+i)+'1" t="inlineStr"><is><t>'+v+'</t></is></c>').join('');
      const sheetRows=['<row r="1">'+header+'</row>',...records.map((item,r)=>'<row r="'+(r+2)+'">'+(imageCells[r][0]||'<c r="A'+(r+2)+'"/>')+(imageCells[r][1]||'<c r="B'+(r+2)+'"/>')+'<c r="C'+(r+2)+'" t="inlineStr"><is><t xml:space="preserve">'+esc(info(item.names[0]))+'</t></is></c><c r="D'+(r+2)+'" t="inlineStr"><is><t xml:space="preserve">'+esc(info(item.names[1]))+'</t></is></c></row>')].join('');
      files['[Content_Types].xml']='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/cellimages.xml" ContentType="application/vnd.wps-officedocument.cellimage+xml"/></Types>';
      files['_rels/.rels']='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
      files['xl/workbook.xml']='<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Pairs" sheetId="1" r:id="rIdSheet"/></sheets></workbook>';
      files['xl/_rels/workbook.xml.rels']='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdSheet" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'+(wpsEntries.length?'<Relationship Id="rIdCellImages" Type="http://www.wps.cn/officeDocument/2020/cellImage" Target="cellimages.xml"/>':'')+'</Relationships>';
      files['xl/worksheets/sheet1.xml']='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData>'+sheetRows+'</sheetData><drawing r:id="rIdDrawing"/></worksheet>';
      if(anchors.length){files['xl/worksheets/_rels/sheet1.xml.rels']='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdDrawing" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>';files['xl/drawings/drawing1.xml']='<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+anchors.join('')+'</xdr:wsDr>';files['xl/drawings/_rels/drawing1.xml.rels']='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+mediaRels.join('')+'</Relationships>';}
      if(wpsEntries.length){files['xl/cellimages.xml']='<etc:cellImages xmlns:etc="http://www.wps.cn/officeDocument/2017/etCustomData" xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+wpsEntries.join('')+'</etc:cellImages>';files['xl/_rels/cellimages.xml.rels']='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+wpsRelationships.join('')+'</Relationships>';}
      const bytes=zipSync(Object.fromEntries(Object.entries(files).map(([path,value])=>[path,typeof value==='string'?strToU8(value):value])),{level:0});
      const file=new File([bytes],'dual-distinct-images.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const transfer=new DataTransfer();transfer.items.add(file);const input=document.querySelector('#dual-workbook-input');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));window.__dualWorkbookFile=file;window.__dualWorkbookBefore=Array.from(bytes);window.__dualExpected=expected;return {size:bytes.length,expected};
    })()`;
  await cdp.evaluate("document.querySelector('#dual-reset-button').click();true");
  await cdp.evaluate(fixture);
  await waitFor(() => cdp.evaluate("document.querySelector('#dual-summary').textContent.includes('2 行双照片已通过检查')"), "The dual workbook was not parsed and preflighted.");
  await cdp.evaluate("document.querySelector('#dual-record-list').querySelector('button').click();true");
  await waitFor(() => cdp.evaluate("!document.querySelector('#dual-preview-canvas-0').hidden&&!document.querySelector('#dual-preview-canvas-1').hidden"), "Both independently matched previews did not render.");
  const previews = await cdp.evaluate("({sizes:[['#dual-preview-canvas-0','#dual-preview-canvas-1'].map(s=>{const c=document.querySelector(s);return[c.width,c.height]})],confirmDisabled:document.querySelector('#dual-export-button').disabled})");
  assert.deepEqual(previews.sizes, [[[320, 240], [240, 320]]]);
  assert.equal(previews.confirmDisabled, true);

  await cdp.evaluate("(()=>{window.__dualOutput=null;window.__dualDownloads=0;window.__dualBlobCalls=0;window.__dualOriginalClick=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download==='watermarked-photo-pairs.xlsx'){window.__dualDownloads++;window.__dualOutput=fetch(this.href).then(r=>r.blob());}else window.__dualOriginalClick.call(this);};window.__dualOriginalToBlob=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(callback,...args){window.__dualBlobCalls++;if(window.__dualBlobCalls===2){callback(null);return;}window.__dualOriginalToBlob.call(this,callback,...args);};document.querySelector('#dual-accuracy-confirm').checked=true;document.querySelector('#dual-accuracy-confirm').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#dual-export-button').click();return true})()");
  await waitFor(() => cdp.evaluate("document.querySelector('#dual-progress-label').textContent.includes('未下载')"), "An injected image encoding failure did not abort the pair export.");
  const failure = await cdp.evaluate("({downloads:window.__dualDownloads,validation:document.querySelector('#dual-validation').textContent})");
  assert.equal(failure.downloads, 0);
  assert.match(failure.validation, /第 2 行/);
  assert.match(failure.validation, /施工后/);
  assert.equal(await cdp.evaluate("document.querySelector('#dual-fields input').matches(':disabled')"), false);
  await cdp.evaluate("HTMLCanvasElement.prototype.toBlob=window.__dualOriginalToBlob;document.querySelector('#dual-reset-button').click();true");
  await cdp.evaluate(fixture);
  await waitFor(() => cdp.evaluate("document.querySelector('#dual-summary').textContent.includes('2 行双照片已通过检查')"), "The workbook could not be restored after reset.");
  await cdp.evaluate("(()=>{document.querySelector('#dual-accuracy-confirm').checked=true;document.querySelector('#dual-accuracy-confirm').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#dual-export-button').click();return true})()");
  await waitFor(() => cdp.evaluate("Boolean(window.__dualOutput)"), "Successful dual export did not trigger a workbook download.");
  const output = await cdp.evaluate("(async()=>{const blob=await window.__dualOutput;const {unzipSync}=await import('./assets/vendor/fflate.browser.js');const files=unzipSync(new Uint8Array(await blob.arrayBuffer()));const sheet=new TextDecoder().decode(files['xl/worksheets/sheet1.xml']);const formulas=[...sheet.matchAll(/<c r=\"([AB]\\d+)\" t=\"str\"><f>_xlfn\\.DISPIMG\\(&quot;([^&]+)&quot;/g)].map(m=>[m[1],m[2]]);return{type:blob.type,formulas,unique:new Set(formulas.map(x=>x[1])).size,media:Object.keys(files).filter(x=>/^xl\\/media\\/image\\d+\\.(png|jpg)$/.test(x)).length,mediaNames:Object.keys(files).filter(x=>/^xl\\/media\\/image\\d+\\.(png|jpg)$/.test(x)),unchanged:JSON.stringify(window.__dualWorkbookBefore)===JSON.stringify(Array.from(new Uint8Array(await window.__dualWorkbookFile.arrayBuffer()))),downloads:window.__dualDownloads}})()");
  assert.equal(output.type, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  assert.deepEqual(output.formulas.map(([cell]) => cell), ["A1", "B1", "A2", "B2"]);
  assert.equal(output.unique, 4);
  assert.equal(output.media, 4);
  assert.ok(output.mediaNames.some((name) => name.endsWith("image2.jpg")));
  assert.equal(output.unchanged, true);
  assert.equal(output.downloads, 1);
  await runAdaptiveBatchChecks(cdp, "dual");
  await cdp.evaluate("HTMLAnchorElement.prototype.click=window.__dualOriginalClick;true");
  await cdp.evaluate("document.querySelector('#dual-reset-button').click();document.querySelector('#single-workspace-tab').click();true");
  const reset = await cdp.evaluate("({file:document.querySelector('#dual-workbook-input').files.length,firstHidden:document.querySelector('#dual-preview-canvas-0').hidden,secondHidden:document.querySelector('#dual-preview-canvas-1').hidden,disabled:document.querySelector('#dual-export-button').disabled,confirm:document.querySelector('#dual-accuracy-confirm').checked,singleShown:!document.querySelector('#single-workspace').hidden})");
  assert.equal(await cdp.evaluate("document.querySelectorAll('#dual-fields input:checked').length"), 7);
  assert.deepEqual(reset, { file: 0, firstHidden: true, secondHidden: true, disabled: true, confirm: false, singleShown: true });
}
