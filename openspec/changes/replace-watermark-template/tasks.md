# Tasks

## 1. Replace the bundled template

- [x] 1.1 Replace `watermark_tool/assets/watermark-template.png` with `img/中国移动水印模板 2清晰版本.png`; verify the bundled image remains 1728×1472 and matches the source file byte-for-byte.
- [x] 1.2 Update browser regression coverage to use the replacement image as the blank-template baseline; verify the seven entered values retain their existing alignment against the filled reference.

## 2. Verify both workspaces

- [x] 2.1 Extend the browser smoke flow to verify the replacement template renders in both single-photo and batch previews, and run the full smoke test to confirm existing composition and batch export behavior remains intact.
- [x] 2.2 Run `node --test tests/*.test.mjs`, `node tests/browser-workflow.smoke.mjs`, and `openspec validate replace-watermark-template --strict`; confirm all checks pass.
