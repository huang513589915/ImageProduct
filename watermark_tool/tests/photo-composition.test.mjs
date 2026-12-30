import test from "node:test";
import assert from "node:assert/strict";
import { calculateOverlayRect, drawComposition } from "../photo-composition.mjs";

test("keeps the watermark anchored at the bottom-left while its size changes", () => {
  const small = calculateOverlayRect(1200, 800, 500, 200, 20);
  const large = calculateOverlayRect(1200, 800, 500, 200, 45);
  assert.equal(small.x, large.x);
  assert.equal(small.marginX, 22);
  assert.equal(large.marginX, 22);
  assert.equal(small.marginY, 10);
  assert.equal(Math.round(800 - small.y - small.height), small.marginY);
  assert.equal(Math.round(800 - large.y - large.height), large.marginY);
  assert.ok(large.width > small.width);
});

test("bounds a tall watermark within the preview photo", () => {
  const rect = calculateOverlayRect(500, 300, 300, 1200, 80);
  assert.ok(rect.height <= 204.001);
  assert.ok(rect.width <= 500);
  assert.ok(rect.x >= 0 && rect.y >= 0);
});

test("matches the supplied composition reference's width and bottom-left inset", () => {
  const rect = calculateOverlayRect(1344, 1792, 1728, 1472, 46);
  assert.equal(rect.width, 618.24);
  assert.equal(rect.x, 24);
  assert.equal(rect.marginY, 22);
  assert.ok(Math.abs(rect.y - (1792 - rect.height - 22)) < 0.001);
});

test("draws the source photo first and applies opacity only to the watermark", () => {
  const calls = [];
  const context = {
    set globalAlpha(value) { calls.push(["alpha", value]); },
    clearRect(...args) { calls.push(["clear", ...args]); },
    drawImage(...args) { calls.push(["draw", ...args]); },
  };
  const photo = { id: "photo" };
  const watermark = { id: "watermark", width: 400, height: 200 };
  const rect = drawComposition(context, photo, watermark, 1000, 700, { widthPercent: 30, opacity: 0.6 });
  assert.deepEqual(calls[1], ["alpha", 1]);
  assert.deepEqual(calls[2], ["draw", photo, 0, 0, 1000, 700]);
  assert.deepEqual(calls[3], ["alpha", 0.6]);
  assert.deepEqual(calls[4], ["draw", watermark, rect.x, rect.y, rect.width, rect.height]);
  assert.deepEqual(calls[5], ["alpha", 1]);
});
