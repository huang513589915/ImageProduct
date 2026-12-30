import { isJpeg, isPng } from "./image-metadata.mjs";
import { strToU8, unzipSync, zipSync } from "./assets/vendor/fflate.browser.js";

const XML_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const DOCUMENT_REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

function xmlEscape(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function createWorksheetXml() {
  const rows = [];
  rows.push('<row r="1" ht="30" customHeight="1"><c r="A1" t="inlineStr" s="1"><is><t>照片</t></is></c><c r="B1" t="inlineStr" s="1"><is><t>水印信息</t></is></c></row>');
  for (let row = 2; row <= 21; row++) {
    rows.push(`<row r="${row}" ht="120" customHeight="1"><c r="A${row}"/><c r="B${row}" s="2"/></row>`);
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${XML_NS}" xmlns:r="${DOCUMENT_REL_NS}"><sheetViews><sheetView workbookViewId="0" showGridLines="1"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/><cols><col min="1" max="1" width="28" customWidth="1"/><col min="2" max="2" width="64" customWidth="1"/></cols><sheetData>${rows.join("")}</sheetData><pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/></worksheet>`;
}

const TEMPLATE_FILES = Object.freeze({
  "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
  "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${XML_NS}" xmlns:r="${DOCUMENT_REL_NS}"><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="水印批量模板" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029"/></workbook>`,
  "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  "xl/worksheets/sheet1.xml": createWorksheetXml(),
  "xl/styles.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${XML_NS}"><fonts count="1"><font><sz val="11"/><name val="Microsoft YaHei"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
});

export function createBlankBatchWorkbook() {
  const files = Object.fromEntries(Object.entries(TEMPLATE_FILES).map(([path, xml]) => [path, strToU8(xml)]));
  return zipSync(files, { level: 6 });
}

function normalizeZipPath(path) {
  const parts = [];
  for (const part of String(path).replaceAll("\\", "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}

function resolvePart(sourcePath, target) {
  const normalizedTarget = String(target ?? "").replaceAll("\\", "/");
  if (normalizedTarget.startsWith("/")) return normalizeZipPath(normalizedTarget);
  const directory = sourcePath.split("/").slice(0, -1).join("/");
  return normalizeZipPath(directory ? directory + "/" + normalizedTarget : normalizedTarget);
}

function relationshipPath(partPath) {
  const parts = partPath.split("/");
  const filename = parts.pop();
  const directory = parts.join("/");
  return (directory ? directory + "/" : "") + "_rels/" + filename + ".rels";
}

function descendants(element, localName) {
  return Array.from(element?.getElementsByTagNameNS?.("*", localName) ?? []);
}

function firstDescendant(element, localName) {
  return descendants(element, localName)[0] ?? null;
}

function directChildren(element) {
  return Array.from(element?.children ?? []);
}

function directChild(element, localName) {
  return directChildren(element).find((child) => child.localName === localName) ?? null;
}

function attributeByLocalName(element, localName) {
  for (const attribute of Array.from(element?.attributes ?? [])) {
    if (attribute.localName === localName) return attribute.value;
  }
  return "";
}

function decodeXmlText(value) {
  return String(value).replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/giu, (_, entity) => {
    const lower = entity.toLowerCase();
    if (lower === "amp") return "&";
    if (lower === "lt") return "<";
    if (lower === "gt") return ">";
    if (lower === "quot") return '"';
    if (lower === "apos") return "'";
    const codePoint = lower.startsWith("#x") ? Number.parseInt(lower.slice(2), 16) : Number.parseInt(lower.slice(1), 10);
    return Number.isFinite(codePoint) && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : "\uFFFD";
  });
}

class MinimalXmlElement {
  constructor(name, attributes = {}) {
    this.nodeName = name;
    this.localName = name.split(":").pop();
    this.attributes = Object.entries(attributes).map(([attributeName, value]) => ({
      name: attributeName,
      localName: attributeName.split(":").pop(),
      value,
    }));
    this.children = [];
    this.content = [];
  }

  getAttribute(name) {
    return this.attributes.find((attribute) => attribute.name === name)?.value ?? "";
  }

  get textContent() {
    return this.content.map((item) => typeof item === "string" ? item : item.textContent).join("");
  }

  getElementsByTagName(name) {
    const found = [];
    const visit = (element) => {
      for (const child of element.children) {
        if (name === "*" || child.nodeName === name || child.localName === name) found.push(child);
        visit(child);
      }
    };
    visit(this);
    return found;
  }

  getElementsByTagNameNS(_namespace, localName) {
    return this.getElementsByTagName(localName);
  }
}

class MinimalXmlDocument extends MinimalXmlElement {
  constructor() {
    super("#document");
  }
}

class MinimalXmlParser {
  parseFromString(source) {
    const document = new MinimalXmlDocument();
    const stack = [document];
    const tokens = String(source).match(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<[^>]+>|[^<]+/gu) ?? [];
    try {
      for (const token of tokens) {
        if (token.startsWith("<!--") || token.startsWith("<?") || token.startsWith("<!DOCTYPE") || token.startsWith("<!doctype")) continue;
        if (token.startsWith("<![CDATA[")) {
          stack.at(-1).content.push(token.slice(9, -3));
          continue;
        }
        if (token.startsWith("</")) {
          const closingName = token.slice(2, -1).trim();
          if (stack.length < 2 || stack.at(-1).nodeName !== closingName) throw new Error("不匹配的 XML 闭合标签");
          stack.pop();
          continue;
        }
        if (token.startsWith("<")) {
          if (token.startsWith("<!")) continue;
          const selfClosing = token.endsWith("/>");
          const body = token.slice(1, selfClosing ? -2 : -1).trim();
          const name = body.match(/^([^\s/>]+)/u)?.[1];
          if (!name) throw new Error("无效的 XML 标签");
          const attributes = {};
          const attributeSource = body.slice(name.length);
          const attributePattern = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gu;
          for (const match of attributeSource.matchAll(attributePattern)) attributes[match[1]] = decodeXmlText(match[2] ?? match[3] ?? "");
          const element = new MinimalXmlElement(name, attributes);
          stack.at(-1).children.push(element);
          stack.at(-1).content.push(element);
          if (!selfClosing) stack.push(element);
          continue;
        }
        if (token) stack.at(-1).content.push(decodeXmlText(token));
      }
      if (stack.length !== 1 || document.children.length !== 1) throw new Error("XML 文档结构不完整");
      return document;
    } catch {
      return { getElementsByTagName: (name) => name === "parsererror" ? [{}] : [] };
    }
  }
}

function parseXml(source, parser = globalThis.DOMParser ?? MinimalXmlParser) {
  if (typeof parser !== "function") throw new Error("当前环境不支持解析 Excel XML。");
  const document = new parser().parseFromString(source, "application/xml");
  if (document.getElementsByTagName("parsererror").length) throw new Error("Excel 工作簿包含无法解析的 XML。");
  return document;
}

function parseRelationships(document) {
  const relationships = new Map();
  for (const relationship of descendants(document, "Relationship")) {
    const id = relationship.getAttribute("Id");
    if (!id) continue;
    relationships.set(id, {
      target: relationship.getAttribute("Target"),
      type: relationship.getAttribute("Type"),
      external: relationship.getAttribute("TargetMode") === "External",
    });
  }
  return relationships;
}

function relationshipTarget(relationships, id) {
  return relationships.get(id) ?? null;
}

function parseCellReference(reference) {
  const match = String(reference ?? "").toUpperCase().match(/^([A-Z]+)(\d+)$/);
  if (!match) return null;
  let column = 0;
  for (const character of match[1]) column = column * 26 + character.charCodeAt(0) - 64;
  return { column, row: Number(match[2]) };
}

function textOf(element) {
  return descendants(element, "t").map((text) => text.textContent ?? "").join("");
}

function readCellValue(cell, sharedStrings) {
  const type = cell.getAttribute("t");
  if (type === "inlineStr") return textOf(directChild(cell, "is"));
  const value = directChild(cell, "v")?.textContent ?? "";
  if (type === "s") return sharedStrings[Number(value)] ?? "";
  if (type === "str") return value;
  return value;
}

function parseSharedStrings(files, parser, workbookPath, workbookRelationships) {
  const sharedStringRelationship = [...workbookRelationships.values()].find((item) => item.type.endsWith("/sharedStrings"));
  const sharedStringsPath = sharedStringRelationship && !sharedStringRelationship.external
    ? resolvePart(workbookPath, sharedStringRelationship.target)
    : "xl/sharedStrings.xml";
  if (!files[sharedStringsPath]) return [];
  const document = parseXml(new TextDecoder().decode(files[sharedStringsPath]), parser);
  return descendants(document, "si").map((item) => textOf(item));
}

function workbookRow(rowNumber, rowMap, dual = false) {
  if (!rowMap.has(rowNumber)) {
    rowMap.set(rowNumber, dual
      ? { worksheetRow: rowNumber, photoSlots: [0, 1].map(() => ({ photoCellValue: "", pictureFormula: "", cellImageId: "", images: [], issues: [] })), informationTexts: ["", ""], issues: [] }
      : { worksheetRow: rowNumber, photoCellValue: "", pictureFormula: "", cellImageId: "", informationText: "", images: [], issues: [] });
  }
  return rowMap.get(rowNumber);
}

function dispimgIdentifier(formula) {
  const match = String(formula ?? "").match(/(?:_xlfn\.)?DISPIMG\s*\(\s*["']([^"']+)["']/iu);
  return match?.[1]?.trim() ?? "";
}

function appendEmbeddedImage(record, bytes, sourcePath, column = 1) {
  if (!bytes) {
    record.issues.push({ type: "missing-media", worksheetRow: record.worksheetRow, message: "第 " + record.worksheetRow + " 行的图片数据缺失。" });
    return;
  }
  const mime = isPng(bytes) ? "image/png" : isJpeg(bytes) ? "image/jpeg" : "";
  if (!mime) {
    record.issues.push({ type: "unsupported-image", worksheetRow: record.worksheetRow, message: "第 " + record.worksheetRow + " 行的图片不是受支持的 PNG/JPEG 格式。" });
    return;
  }
  const extension = mime === "image/png" ? "png" : "jpg";
  record.images.push({
    name: "row-" + record.worksheetRow + "." + extension,
    mime,
    bytes: bytes.slice(),
    worksheetRow: record.worksheetRow,
    column,
    sourcePath,
  });
}

function parsePictureAnchors(drawingDocument, drawingRelationships, drawingPath, files, rowMap) {
  const errors = [];
  const anchors = descendants(drawingDocument, "twoCellAnchor").concat(descendants(drawingDocument, "oneCellAnchor"));
  for (const anchor of anchors) {
    if (!firstDescendant(anchor, "pic")) continue;
    const from = directChild(anchor, "from");
    const row = Number(directChild(from, "row")?.textContent);
    const column = Number(directChild(from, "col")?.textContent);
    if (!Number.isInteger(row) || row < 1 || !Number.isInteger(column) || column < 0) {
      errors.push({ type: "picture-anchor", message: "发现无法定位到工作表数据行的图片，请将图片放在照片列的数据行内。" });
      continue;
    }
    const record = workbookRow(row + 1, rowMap);
    if (column !== 0) record.issues.push({ type: "picture-column", worksheetRow: row + 1, message: "第 " + (row + 1) + " 行的图片不在“照片”列，请按模板放置。" });
    const blip = firstDescendant(anchor, "blip");
    const relationshipId = attributeByLocalName(blip, "embed");
    const relation = relationshipTarget(drawingRelationships, relationshipId);
    if (!relation || relation.external) {
      record.issues.push({ type: "external-image", worksheetRow: row + 1, message: "第 " + (row + 1) + " 行的图片不是嵌入到工作簿中的图片。" });
      continue;
    }
    const mediaPath = resolvePart(drawingPath, relation.target);
    const bytes = files[mediaPath];
    if (!bytes) {
      record.issues.push({ type: "missing-media", worksheetRow: row + 1, message: "第 " + (row + 1) + " 行的图片数据缺失。" });
      continue;
    }
    appendEmbeddedImage(record, bytes, mediaPath, column + 1);
  }
  return errors;
}

function parseWpsCellImages(files, parser, workbookPath, workbookRelationships, rowMap) {
  const allFormulaRows = [...rowMap.values()].filter((row) => row.pictureFormula);
  for (const row of allFormulaRows) {
    if (dispimgIdentifier(row.pictureFormula)) continue;
    row.issues.push({ type: "unsupported-picture-formula", worksheetRow: row.worksheetRow, message: "第 " + row.worksheetRow + " 行的照片单元格公式不是受支持的 DISPIMG 格式。" });
  }
  const formulaRows = allFormulaRows.filter((row) => row.cellImageId);
  if (!formulaRows.length) return;
  const relation = [...workbookRelationships.values()].find((item) => item.type.endsWith("/cellImage") || item.type.endsWith("/cellImages"));
  if (!relation || relation.external) {
    for (const row of formulaRows) {
      row.issues.push({ type: "missing-cell-image-part", worksheetRow: row.worksheetRow, message: "第 " + row.worksheetRow + " 行的 DISPIMG 图片清单不存在。" });
    }
    return;
  }
  const cellImagesPath = resolvePart(workbookPath, relation.target);
  const cellImagesBytes = files[cellImagesPath];
  if (!cellImagesBytes) {
    for (const row of formulaRows) {
      row.issues.push({ type: "missing-cell-image-part", worksheetRow: row.worksheetRow, message: "第 " + row.worksheetRow + " 行的 DISPIMG 图片清单缺失。" });
    }
    return;
  }

  let cellImagesDocument;
  try {
    cellImagesDocument = parseXml(new TextDecoder().decode(cellImagesBytes), parser);
  } catch {
    for (const row of formulaRows) {
      row.issues.push({ type: "invalid-cell-image-part", worksheetRow: row.worksheetRow, message: "第 " + row.worksheetRow + " 行的 DISPIMG 图片清单无法解析。" });
    }
    return;
  }
  const cellImageRelsBytes = files[relationshipPath(cellImagesPath)];
  let cellImageRelationships = new Map();
  if (cellImageRelsBytes) {
    try {
      cellImageRelationships = parseRelationships(parseXml(new TextDecoder().decode(cellImageRelsBytes), parser));
    } catch {
      for (const row of formulaRows) {
        row.issues.push({ type: "invalid-cell-image-relationships", worksheetRow: row.worksheetRow, message: "第 " + row.worksheetRow + " 行的 DISPIMG 媒体关系无法解析。" });
      }
      return;
    }
  }
  const imagesByIdentifier = new Map();
  for (const cellImage of descendants(cellImagesDocument, "cellImage")) {
    const picture = firstDescendant(cellImage, "pic");
    const properties = firstDescendant(picture, "cNvPr");
    const identifier = properties?.getAttribute("name")?.trim() ?? "";
    const blip = firstDescendant(picture, "blip");
    const embeddedRelation = relationshipTarget(cellImageRelationships, attributeByLocalName(blip, "embed"));
    if (!identifier) continue;
    const matches = imagesByIdentifier.get(identifier) ?? [];
    matches.push(embeddedRelation);
    imagesByIdentifier.set(identifier, matches);
  }

  for (const row of formulaRows) {
    const relations = imagesByIdentifier.get(row.cellImageId) ?? [];
    if (relations.length !== 1) {
      row.issues.push({
        type: relations.length ? "ambiguous-cell-image" : "missing-cell-image",
        worksheetRow: row.worksheetRow,
        message: relations.length
          ? "第 " + row.worksheetRow + " 行的 DISPIMG 图片标识对应多张图片。"
          : "第 " + row.worksheetRow + " 行的 DISPIMG 图片标识没有对应的内嵌图片。",
      });
      continue;
    }
    const imageRelation = relations[0];
    if (!imageRelation) {
      row.issues.push({ type: "invalid-cell-image-relationship", worksheetRow: row.worksheetRow, message: "第 " + row.worksheetRow + " 行的 DISPIMG 媒体关系无效。" });
      continue;
    }
    if (imageRelation.external) {
      row.issues.push({ type: "external-image", worksheetRow: row.worksheetRow, message: "第 " + row.worksheetRow + " 行的 DISPIMG 图片不是工作簿内嵌媒体。" });
      continue;
    }
    const mediaPath = resolvePart(cellImagesPath, imageRelation.target);
    appendEmbeddedImage(row, files[mediaPath], mediaPath, 1);
  }
}

function parseWorkbookPackage(files, parser) {
  const errors = [];
  const rootRelationships = files["_rels/.rels"];
  if (!rootRelationships || !files["[Content_Types].xml"]) throw new Error("文件不是有效的 .xlsx 工作簿，请使用提供的 Excel 模板。");

  const rootRels = parseRelationships(parseXml(new TextDecoder().decode(rootRelationships), parser));
  const officeDocumentRelationship = [...rootRels.values()].find((item) => item.type.endsWith("/officeDocument"));
  if (!officeDocumentRelationship || officeDocumentRelationship.external) throw new Error("Excel 工作簿缺少文档关系。");
  const workbookPath = resolvePart("", officeDocumentRelationship.target);
  const workbookBytes = files[workbookPath];
  if (!workbookBytes) throw new Error("Excel 工作簿内容不完整。");
  const workbookDocument = parseXml(new TextDecoder().decode(workbookBytes), parser);
  const workbookRelsPath = relationshipPath(workbookPath);
  const workbookRels = parseRelationships(parseXml(new TextDecoder().decode(files[workbookRelsPath] ?? new Uint8Array()), parser));
  const firstSheet = descendants(workbookDocument, "sheet")[0];
  if (!firstSheet) throw new Error("Excel 工作簿中没有工作表。");
  const sheetRelationship = relationshipTarget(workbookRels, attributeByLocalName(firstSheet, "id"));
  if (!sheetRelationship || sheetRelationship.external) throw new Error("Excel 工作簿的首个工作表关系无效。");
  const worksheetPath = resolvePart(workbookPath, sheetRelationship.target);
  const worksheetBytes = files[worksheetPath];
  if (!worksheetBytes) throw new Error("Excel 工作簿的首个工作表内容缺失。");
  const worksheetDocument = parseXml(new TextDecoder().decode(worksheetBytes), parser);
  const sharedStrings = parseSharedStrings(files, parser, workbookPath, workbookRels);
  const rowMap = new Map();
  const sheetData = firstDescendant(worksheetDocument, "sheetData");
  const headerRow = directChildren(sheetData).find((child) => child.localName === "row" && Number(child.getAttribute("r")) === 1);
  const headers = new Map();
  for (const cell of directChildren(headerRow).filter((child) => child.localName === "c")) {
    const reference = parseCellReference(cell.getAttribute("r"));
    if (reference?.row === 1) headers.set(reference.column, readCellValue(cell, sharedStrings).trim());
  }
  if (headers.get(1) !== "照片" || headers.get(2) !== "水印信息") {
    throw new Error("首个工作表的表头不符合模板，请使用“照片”和“水印信息”两列。");
  }
  for (const rowElement of directChildren(sheetData).filter((child) => child.localName === "row")) {
    const rowNumber = Number(rowElement.getAttribute("r"));
    if (!Number.isInteger(rowNumber) || rowNumber < 2) continue;
    const row = workbookRow(rowNumber, rowMap);
    for (const cell of directChildren(rowElement).filter((child) => child.localName === "c")) {
      const reference = parseCellReference(cell.getAttribute("r"));
      if (!reference || reference.row !== rowNumber) continue;
      const value = readCellValue(cell, sharedStrings);
      if (reference.column === 1) {
        row.photoCellValue = value;
        const formula = directChild(cell, "f")?.textContent ?? "";
        if (formula) {
          row.pictureFormula = formula;
          row.cellImageId = dispimgIdentifier(formula);
        }
      }
      else if (reference.column === 2) row.informationText = value;
    }
  }

  const sheetRelsPath = relationshipPath(worksheetPath);
  const sheetRelsBytes = files[sheetRelsPath];
  if (sheetRelsBytes) {
    const sheetRelationships = parseRelationships(parseXml(new TextDecoder().decode(sheetRelsBytes), parser));
    const drawingRelation = [...sheetRelationships.values()].find((item) => item.type.endsWith("/drawing"));
    if (drawingRelation && !drawingRelation.external) {
      const drawingPath = resolvePart(worksheetPath, drawingRelation.target);
      const drawingBytes = files[drawingPath];
      if (!drawingBytes) throw new Error("工作表的图片布局数据缺失。");
      const drawingDocument = parseXml(new TextDecoder().decode(drawingBytes), parser);
      const drawingRelsPath = relationshipPath(drawingPath);
      const drawingRelsBytes = files[drawingRelsPath];
      const drawingRelationships = drawingRelsBytes
        ? parseRelationships(parseXml(new TextDecoder().decode(drawingRelsBytes), parser))
        : new Map();
      errors.push(...parsePictureAnchors(drawingDocument, drawingRelationships, drawingPath, files, rowMap));
    }
  }

  parseWpsCellImages(files, parser, workbookPath, workbookRels, rowMap);

  const rows = [...rowMap.values()]
    .filter((row) => row.photoCellValue.trim() || row.pictureFormula || row.informationText.trim() || row.images.length || row.issues.length)
    .sort((left, right) => left.worksheetRow - right.worksheetRow);
  if (!rows.length) errors.push({ type: "empty-workbook", message: "Excel 工作簿中没有照片数据行。" });
  return { rows, errors };
}

export function parseBatchWorkbook(workbookBytes, Parser = globalThis.DOMParser) {
  try {
    if (!(workbookBytes instanceof Uint8Array)) workbookBytes = new Uint8Array(workbookBytes);
    const files = unzipSync(workbookBytes);
    return parseWorkbookPackage(files, Parser);
  } catch (error) {
    return {
      rows: [],
      errors: [{ type: "invalid-workbook", message: error?.message || "无法读取 Excel 工作簿，请确认文件为有效的 .xlsx。" }],
    };
  }
}
