import { readFile } from "node:fs/promises";
import { createCellImageWorkbook } from "../batch-cell-image-workbook.mjs";
import { strFromU8, strToU8, unzipSync, zipSync } from "../assets/vendor/fflate.browser.js";

export async function localSample(name) {
  if (process.env.WATERMARK_TEST_NO_LOCAL_SAMPLES === "1") return null;
  try {
    return await readFile(new URL("../../img/" + name, import.meta.url));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return null;
  }
}

// Reproduce the two WPS validation cases without distributing any field photos.
export function makeWpsSample(png, { dual = false } = {}) {
  const image = { bytes: png, mime: "image/png", width: 1920, height: 2560 };
  const files = unzipSync(createCellImageWorkbook([image, image, image]));
  const ids = [...strFromU8(files["xl/cellimages.xml"]).matchAll(/name="(ID_[^"]+)"/g)].map(match => match[1]);
  const headers = dual ? ["施工前照片", "施工后照片", "施工前水印信息", "施工后水印信息"] : ["照片", "水印信息"];
  const text = (address, value) => `<c r="${address}" t="inlineStr"><is><t>${value}</t></is></c>`;
  const photo = (address, id) => `<c r="${address}" t="str"><f>_xlfn.DISPIMG(&quot;${id}&quot;,1)</f></c>`;
  const info = (label, location = "示例新村") => [
    "施工内容：" + label, "拍摄时间：2026.10.18 06:10", "天气：晴 20℃", "地点：" + location,
    "经度：110.000000°E", "纬度：30.000000°N", "海拔：77.1 米",
  ].join("\n");
  const header = headers.map((value, index) => text("ABCD"[index] + "1", value)).join("");
  const rows = [`<row r="1">${header}</row>`];
  for (let row = 2; row <= (dual ? 4 : 9); row++) {
    const id = ids[row - 2];
    let cells = id ? photo("A" + row, id) : "";
    if (dual) {
      // Reuse the same image ID in each pair, but supply two different watermarks.
      cells += photo("B" + row, id) + text("C" + row, info("施工前")) + text("D" + row, info("施工后"));
    } else {
      // The last five rows lack photos, and one also has an oversized location.
      cells += text("B" + row, info("示例 " + row, row === 5 ? "示例地点".repeat(10) : undefined));
    }
    rows.push(`<row r="${row}">${cells}</row>`);
  }
  files["xl/worksheets/sheet1.xml"] = strToU8(
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.join("")}</sheetData></worksheet>`,
  );
  return zipSync(files, { level: 0 });
}
