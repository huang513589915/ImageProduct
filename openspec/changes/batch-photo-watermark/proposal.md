# Proposal

## Why

Preparing a separate CSV and selecting image files requires maintaining two matching lists. Letting the user place each photo beside its complete watermark text in one workbook makes the one-photo/one-record relationship easier to prepare and review.

## What Changes

- Keep the current single-photo page and workflow unchanged.
- Replace the batch CSV import and separate multi-photo selection with one `.xlsx` workbook upload.
- Provide a downloadable workbook template with a photo column and a watermark-information column; each data row contains one embedded PNG/JPEG photo and the complete seven-field, labeled multiline text for that photo.
- Import both traditional worksheet drawing images and WPS cell-embedded images represented by `DISPIMG` formulas and the workbook's `cellimages.xml` package parts.
- Pair the embedded photo and watermark text by worksheet row; validate image presence, supported format, all seven fields, and text fit before export.
- Retain per-photo preview, user confirmation, local processing, progress reporting, and all-or-nothing ZIP output.
- Do not generate, infer, or randomize capture information.

## Capabilities

### New Capabilities

- `batch-photo-watermark`: Match each embedded photo in an Excel workbook to complete, user-provided watermark text from the same row; validate, preview, and export the reviewed batch.

### Modified Capabilities

None.

## Impact

The batch workspace input UI, workbook template and parsing, image/row validation, browser tests, and usage guide are affected. The single-photo workflow and the batch composition and ZIP behavior remain available. Workbook and image processing remain local to the browser.
