const MIME_BY_EXTENSION = new Map([
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
]);

export function validateImageFile(file) {
  if (!file || typeof file.name !== "string") {
    return { ok: false, message: "请选择一张 PNG 或 JPEG 图片。" };
  }

  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const expectedMime = MIME_BY_EXTENSION.get(extension);
  const mime = (file.type ?? "").toLowerCase();
  const supportedMime = mime === "image/png" || mime === "image/jpeg";

  if (!expectedMime || (mime && !supportedMime)) {
    return { ok: false, message: "暂不支持这个文件格式，请选择 PNG、JPG 或 JPEG 图片。" };
  }
  if (mime && mime !== expectedMime) {
    return { ok: false, message: "文件扩展名和图片格式不一致，请选择有效的 PNG 或 JPEG 图片。" };
  }
  return { ok: true, mime: expectedMime };
}

export async function decodeImageFile(file) {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file, { imageOrientation: "none" });
    return {
      image: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      dispose: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    return {
      image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      dispose: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}
