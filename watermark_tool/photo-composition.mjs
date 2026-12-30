export function calculateOverlayRect(photoWidth, photoHeight, watermarkWidth, watermarkHeight, widthPercent, insetXPercent = 0.018, insetYPercent = 0.012) {
  const width = Math.max(1, Number(photoWidth));
  const height = Math.max(1, Number(photoHeight));
  const markWidth = Math.max(1, Number(watermarkWidth));
  const markHeight = Math.max(1, Number(watermarkHeight));
  let overlayWidth = width * Math.max(1, Math.min(100, Number(widthPercent))) / 100;
  let overlayHeight = overlayWidth * markHeight / markWidth;
  const maxHeight = height * 0.68;
  if (overlayHeight > maxHeight) {
    overlayHeight = maxHeight;
    overlayWidth = overlayHeight * markWidth / markHeight;
  }
  const marginX = Math.max(6, Math.round(width * insetXPercent));
  const marginY = Math.max(6, Math.round(height * insetYPercent));
  return {
    x: marginX,
    y: Math.max(0, height - overlayHeight - marginY),
    width: overlayWidth,
    height: overlayHeight,
    marginX,
    marginY,
  };
}

export function drawComposition(context, photo, watermark, width, height, options = {}) {
  const { widthPercent = 30, opacity = 1 } = options;
  const rect = calculateOverlayRect(width, height, watermark.width, watermark.height, widthPercent);
  context.clearRect(0, 0, width, height);
  context.globalAlpha = 1;
  context.drawImage(photo, 0, 0, width, height);
  context.globalAlpha = Math.max(0, Math.min(1, Number(opacity)));
  context.drawImage(watermark, rect.x, rect.y, rect.width, rect.height);
  context.globalAlpha = 1;
  return rect;
}
