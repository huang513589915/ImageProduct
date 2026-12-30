# Tasks

## 1. Parse and validate paired workbooks

- [x] 1.1 Add a dual-batch workbook parser and blank four-column template for “施工前照片”, “施工后照片”, “施工前水印信息” and “施工后水印信息”. Support ordinary embedded images and cell-specific WPS `DISPIMG` media while keeping the existing one-photo parser unchanged, and verify headers, row pairing, and two distinct photo slots with module tests.
- [x] 1.2 Add dual-row validation for two readable PNG/JPEG images, two complete seven-field information blocks, field fit, missing/duplicate/unsupported images, duplicate photo identifiers or bytes, and slot-specific error messages; verify incomplete and duplicated pairs block export in tests.

## 2. Add the dual-batch workspace

- [x] 2.1 Add a separate dual-batch navigation tab and workspace with template download, workbook upload, shared composition controls, confirmation, progress, reset, and WPS compatibility guidance; verify existing single and one-photo batch inputs remain available when switching tabs.
- [x] 2.2 Implement paired row review with two independently rendered previews, row/slot-specific status and errors, fixed bottom-left watermark placement, and shared size/opacity/output-format settings; verify each preview uses its matching photo and watermark values in the browser workflow.

## 3. Export paired photos to Excel

- [x] 3.1 Generalize the WPS cell-image workbook builder to write a no-header two-column grid beginning at A1/B1, with one output row per input pair, unique formulas/media, selected formats, pixel dimensions, and preserved supported metadata; verify package relationships, ordering, and both columns with unit tests.
- [x] 3.2 Implement all-or-nothing dual-batch processing and download of the two-column `.xlsx`, including pair/slot progress and failure reporting; verify a failure in either photo produces no download and a successful mixed-format batch preserves pair order and source workbook bytes.

## 4. Document and verify the feature

- [x] 4.1 Add dual-batch browser smoke coverage using distinct traditional and WPS cell images, the supplied duplicate-ID sample, successful two-column export, and reset/source immutability checks; verify the complete browser workflow passes.
- [x] 4.2 Update the README with the four-column template, A/C and B/D pairing, duplicate-photo requirement, and two-column WPS Excel output; verify the documented labels and download behavior match the UI.
- [x] 4.3 Run the complete Node/Python/browser test suites and OpenSpec strict validation; verify all tests pass and the change validates without warnings.
