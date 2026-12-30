# Tasks

## 1. Build the WPS cell-image workbook

- [x] 1.1 Add an output workbook builder that creates a one-column, no-header worksheet with ordered `DISPIMG` cells and embedded WPS cell-image package parts; verify its generated package structure and cell-to-media relationships with unit tests.
- [x] 1.2 Cover PNG and JPEG media, sequential A1/A2 placement, unique image identifiers, image ordering, and preserved image bytes/dimensions in workbook-builder tests; verify the new module test suite passes.

## 2. Connect the workbook to batch export

- [x] 2.1 Replace ZIP output in the batch workflow with the `.xlsx` workbook builder and update export, progress, error, and button text; verify a successful browser batch produces one workbook download and no ZIP download.
- [x] 2.2 Extend the browser batch workflow test to inspect the downloaded workbook's `DISPIMG` formulas, cell-image catalog, embedded image count/order, image formats/dimensions, and WPS readability; verify a processing failure still produces no download and reports the failing worksheet row.
- [x] 2.3 Update the batch usage guide to explain the image-only Excel output and WPS compatibility; verify the documented input and output flow matches the batch UI.

## 3. Run integration checks

- [x] 3.1 Run the complete watermark-tool test suite and OpenSpec strict validation; verify all tests pass and the change validates without warnings.
