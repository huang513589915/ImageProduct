import test from "node:test";
import assert from "node:assert/strict";
import { validateImageFile } from "../image-utils.mjs";

test("accepts PNG and JPEG image files", () => {
  assert.deepEqual(validateImageFile({ name: "template.png", type: "image/png" }), { ok: true, mime: "image/png" });
  assert.deepEqual(validateImageFile({ name: "photo.jpg", type: "image/jpeg" }), { ok: true, mime: "image/jpeg" });
  assert.deepEqual(validateImageFile({ name: "photo.jpeg", type: "" }), { ok: true, mime: "image/jpeg" });
});

test("rejects unsupported formats and mismatched MIME types", () => {
  assert.equal(validateImageFile({ name: "photo.webp", type: "image/webp" }).ok, false);
  assert.equal(validateImageFile({ name: "photo.png", type: "image/jpeg" }).ok, false);
  assert.equal(validateImageFile(null).ok, false);
});
