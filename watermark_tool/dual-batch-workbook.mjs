import { createBlankBatchWorkbook, parseBatchWorkbook } from "./batch-workbook.mjs";
import { strToU8, unzipSync, zipSync } from "./assets/vendor/fflate.browser.js";

const HEADERS = ["施工前照片", "施工后照片", "施工前水印信息", "施工后水印信息"];
const LEGACY_HEADERS = ["照片", "水印信息"];

function normalizePath(path) {
  const parts = [];
  for (const part of String(path ?? "").replaceAll("\\", "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}

function relationshipFile(path) {
  const parts = path.split("/");
  const name = parts.pop();
  return (parts.length ? parts.join("/") + "/" : "") + "_rels/" + name + ".rels";
}

function relationships(xml) {
  return [...String(xml).matchAll(/<Relationship\b([^>]*)\/?\s*>/gu)].map((match) => {
    const attrs = Object.fromEntries([...match[1].matchAll(/([\w:]+)="([^"]*)"/gu)].map((item) => [item[1].split(":").at(-1), item[2]]));
    return attrs;
  });
}

function partTarget(source, target) {
  const value = String(target ?? "").replaceAll("\\", "/");
  return normalizePath(value.startsWith("/") ? value : source.split("/").slice(0, -1).concat(value).join("/"));
}

function workbookPaths(files) {
  const rootRels = relationships(new TextDecoder().decode(files["_rels/.rels"] ?? new Uint8Array()));
  const office = rootRels.find((item) => item.Type?.endsWith("/officeDocument"));
  if (!office || office.TargetMode === "External") throw new Error("工作簿缺少有效的文档关系。");
  const workbookPath = partTarget("", office.Target);
  const workbookXml = new TextDecoder().decode(files[workbookPath] ?? new Uint8Array());
  const workbookRelsPath = relationshipFile(workbookPath);
  const workbookRels = relationships(new TextDecoder().decode(files[workbookRelsPath] ?? new Uint8Array()));
  const id = workbookXml.match(/<sheet\b[^>]*\br:id="([^"]+)"/u)?.[1];
  const sheet = workbookRels.find((item) => item.Id === id && item.Type?.endsWith("/worksheet"));
  if (!sheet || sheet.TargetMode === "External") throw new Error("工作簿首个工作表关系无效。");
  return { workbookPath, worksheetPath: partTarget(workbookPath, sheet.Target), workbookRelsPath };
}

function decodeXmlText(value) {
  return String(value).replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/giu, (_, entity) => {
    const lower = entity.toLowerCase();
    if (lower === "amp") return "&";
    if (lower === "lt") return "<";
    if (lower === "gt") return ">";
    if (lower === "quot") return '"';
    if (lower === "apos") return "'";
    const code = lower.startsWith("#x") ? Number.parseInt(lower.slice(2), 16) : Number.parseInt(lower.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : "";
  });
}

function cellContent(cell) {
  const inline = cell.match(/<is\b[^>]*>([\s\S]*?)<\/is>/u)?.[1];
  if (inline !== undefined) return [...inline.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/gu)].map((match) => decodeXmlText(match[1])).join("");
  return decodeXmlText(cell.match(/<v\b[^>]*>([\s\S]*?)<\/v>/u)?.[1] ?? "");
}

function readHeaders(files, worksheetXml, workbookPath, workbookRelsPath) {
  const workbookRels = relationships(new TextDecoder().decode(files[workbookRelsPath] ?? new Uint8Array()));
  const sharedRel = workbookRels.find((item) => item.Type?.endsWith("/sharedStrings"));
  let sharedStrings = [];
  if (sharedRel && sharedRel.TargetMode !== "External") {
    const path = partTarget(workbookPath, sharedRel.Target);
    const xml = new TextDecoder().decode(files[path] ?? new Uint8Array());
    sharedStrings = [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/gu)].map((item) => [...item[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/gu)].map((text) => decodeXmlText(text[1])).join(""));
  }
  const row = worksheetXml.match(/<row\b(?=[^>]*\br="1")[^>]*>([\s\S]*?)<\/row>/u)?.[1] ?? "";
  const cells = [...row.matchAll(/<c\b[^>]*(?:\/>|>[\s\S]*?<\/c>)/gu)].map((match) => match[0]);
  return cells.map((cell) => {
    const ref = cell.match(/\br="([A-Z]+)1"/u)?.[1];
    const formula = cell.match(/<f\b[^>]*>([\s\S]*?)<\/f>/u)?.[1] ?? "";
    if (!ref) return null;
    const value = cellContent(cell);
    const type = cell.match(/\bt="([^"]+)"/u)?.[1];
    const resolved = type === "s" ? sharedStrings[Number(value)] ?? "" : value;
    return [ref, decodeXmlText(formula || resolved).trim()];
  }).filter(Boolean);
}

function relocateCell(cell, toColumn, rowNumber) {
  if (!cell) return `<c r="${toColumn}${rowNumber}"/>`;
  return cell.replace(/\br="[A-Z]+\d+"/u, `r="${toColumn}${rowNumber}"`);
}

function transformWorksheet(xml, photoColumn, infoColumn) {
  const columnLetter = photoColumn === 0 ? "A" : "B";
  const infoLetter = infoColumn === 2 ? "C" : "D";
  let replacedCount = 0;
  const transformed = xml.replace(/<row\b([^>]*)>([\s\S]*?)<\/row>/gu, (full, attributes, content) => {
    const rowNumber = Number(attributes.match(/\br="(\d+)"/u)?.[1]);
    if (!Number.isInteger(rowNumber)) return full;
    replacedCount++;
    if (rowNumber === 1) return `<row${attributes}><c r="A1" t="inlineStr"><is><t>${LEGACY_HEADERS[0]}</t></is></c><c r="B1" t="inlineStr"><is><t>${LEGACY_HEADERS[1]}</t></is></c></row>`;
    const cells = new Map();
    for (const [column, letter] of [["A", "A"], ["B", "B"], ["C", "C"], ["D", "D"]]) {
      const cell = content.match(new RegExp(`<c\\b[^>]*\\br="${letter}${rowNumber}"[^>]*(?:\\/>|>[\\s\\S]*?<\\/c>)`, "u"))?.[0];
      if (cell) cells.set(column + rowNumber, cell);
    }
    const photo = relocateCell(cells.get(columnLetter + rowNumber), "A", rowNumber);
    const info = relocateCell(cells.get(infoLetter + rowNumber), "B", rowNumber);
    return `<row${attributes}>${photo}${info}</row>`;
  });
  if (!replacedCount) throw new Error("首个工作表没有可读取的行。");
  return transformed;
}

function transformDrawings(files, worksheetPath, photoColumn) {
  const worksheetRelsPath = relationshipFile(worksheetPath);
  const sheetRels = relationships(new TextDecoder().decode(files[worksheetRelsPath] ?? new Uint8Array()));
  const drawingRel = sheetRels.find((item) => item.Type?.endsWith("/drawing"));
  if (!drawingRel || drawingRel.TargetMode === "External") return;
  const drawingPath = partTarget(worksheetPath, drawingRel.Target);
  if (!files[drawingPath]) return;
  let xml = new TextDecoder().decode(files[drawingPath]);
    xml = xml.replace(/<xdr:(twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/xdr:\1>/gu, (anchor) => {
      if (!anchor.includes("<xdr:pic")) return anchor;
      const from = anchor.match(/<xdr:from\b[^>]*>([\s\S]*?)<\/xdr:from>/u)?.[1] ?? "";
      const column = Number(from.match(/<xdr:col\b[^>]*>(\d+)<\/xdr:col>/u)?.[1]);
      if (column !== photoColumn) return "";
      return anchor.replace(/(<xdr:from\b[^>]*>[\s\S]*?<xdr:col\b[^>]*>)\d+(<\/xdr:col>)/u, "$1" + "0" + "$2");
    });
  files[drawingPath] = strToU8(xml);
}

function buildSingleSlotWorkbook(originalFiles, worksheetPath, photoColumn, infoColumn, anchorColumn) {
  const files = Object.fromEntries(Object.entries(originalFiles).map(([path, bytes]) => [path, bytes.slice()]));
  const worksheet = new TextDecoder().decode(files[worksheetPath]);
  files[worksheetPath] = strToU8(transformWorksheet(worksheet, photoColumn, infoColumn));
  transformDrawings(files, worksheetPath, anchorColumn);
  return zipSync(files, { level: 0 });
}

export function createBlankDualBatchWorkbook() {
  const files = unzipSync(createBlankBatchWorkbook());
  const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0" showGridLines="1"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/><cols><col min="1" max="2" width="28" customWidth="1"/><col min="3" max="4" width="64" customWidth="1"/></cols><sheetData><row r="1" ht="30" customHeight="1">${HEADERS.map((value, i) => `<c r="${String.fromCharCode(65 + i)}1" t="inlineStr" s="1"><is><t>${value}</t></is></c>`).join("")}</row>${Array.from({ length: 20 }, (_, i) => { const row = i + 2; return `<row r="${row}" ht="120" customHeight="1"><c r="A${row}"/><c r="B${row}"/><c r="C${row}" s="2"/><c r="D${row}" s="2"/></row>`; }).join("")}</sheetData></worksheet>`;
  files["xl/worksheets/sheet1.xml"] = strToU8(worksheet);
  return zipSync(files, { level: 6 });
}

export function parseDualBatchWorkbook(workbookBytes) {
  try {
    const original = unzipSync(workbookBytes instanceof Uint8Array ? workbookBytes : new Uint8Array(workbookBytes));
    const { workbookPath, worksheetPath, workbookRelsPath } = workbookPaths(original);
    const worksheetXml = new TextDecoder().decode(original[worksheetPath] ?? new Uint8Array());
    const headers = new Map(readHeaders(original, worksheetXml, workbookPath, workbookRelsPath));
    if (HEADERS.some((header, index) => headers.get(String.fromCharCode(65 + index)) !== header)) {
      throw new Error("首个工作表的表头必须依次为：施工前照片、施工后照片、施工前水印信息、施工后水印信息。");
    }
    const [beforeBytes, afterBytes] = [buildSingleSlotWorkbook(original, worksheetPath, 0, 2, 0), buildSingleSlotWorkbook(original, worksheetPath, 1, 3, 1)];
    const before = parseBatchWorkbook(beforeBytes);
    const after = parseBatchWorkbook(afterBytes);
    const rowsByNumber = new Map();
    for (const [slotIndex, parsed] of [before, after].entries()) {
      for (const row of parsed.rows) {
        const dualRow = rowsByNumber.get(row.worksheetRow) ?? { worksheetRow: row.worksheetRow, photoSlots: [{ images: [], issues: [], cellImageId: "" }, { images: [], issues: [], cellImageId: "" }], informationTexts: ["", ""], issues: [] };
        const imageSlot = dualRow.photoSlots[slotIndex];
        imageSlot.images = row.images;
        imageSlot.issues.push(...row.issues.map((issue) => ({ ...issue, slot: slotIndex })));
        imageSlot.cellImageId = row.cellImageId ?? "";
        imageSlot.pictureFormula = row.pictureFormula ?? "";
        imageSlot.photoCellValue = row.photoCellValue ?? "";
        dualRow.informationTexts[slotIndex] = row.informationText ?? "";
        rowsByNumber.set(row.worksheetRow, dualRow);
      }
    }
    const rows = [...rowsByNumber.values()].sort((left, right) => left.worksheetRow - right.worksheetRow);
    const errors = [...before.errors, ...after.errors].filter((issue) => issue.type !== "empty-workbook");
    if (!rows.length) errors.push({ type: "empty-workbook", message: "Excel 工作簿中没有照片数据行。" });
    return { rows, errors };
  } catch (error) {
    return { rows: [], errors: [{ type: "invalid-workbook", message: error?.message || "无法读取 Excel 工作簿。" }] };
  }
}
