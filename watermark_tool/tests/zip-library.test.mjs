import test from "node:test";
import assert from "node:assert/strict";
import { strToU8, unzipSync, zipSync } from "../assets/vendor/fflate.browser.js";

test("bundled local ZIP module creates and reads archives without a remote package", () => {
  const archive = zipSync({
    "photo-one-watermarked.png": strToU8("image-one"),
    "photo-two-watermarked.jpg": strToU8("image-two"),
  }, { level: 0 });
  const files = unzipSync(archive);
  assert.deepEqual(Object.keys(files).sort(), ["photo-one-watermarked.png", "photo-two-watermarked.jpg"]);
  assert.equal(new TextDecoder().decode(files["photo-one-watermarked.png"]), "image-one");
  assert.equal(new TextDecoder().decode(files["photo-two-watermarked.jpg"]), "image-two");
});
