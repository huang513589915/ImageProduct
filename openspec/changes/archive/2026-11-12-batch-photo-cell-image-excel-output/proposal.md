# Proposal

## Why

The current batch workflow downloads a ZIP of separate photos, which makes the results harder to review and share as a single deliverable. Exporting a workbook with each completed photo embedded in its own cell gives the user one ordered Excel file that can be opened and checked directly.

## What Changes

- Replace the successful batch ZIP download with one `.xlsx` workbook download.
- Put each completed photo in column A, starting at A1, with one image per row and no header row or other output data.
- Store the photos as WPS cell-embedded images so they remain embedded in the workbook rather than being floating sheet objects or external links.
- Keep the existing input validation, per-row review, shared composition settings, local processing, progress feedback, and all-or-nothing failure behavior.
- Preserve the generated photo order and selected output image format; do not modify the uploaded workbook.

## Capabilities

### New Capabilities

- `batch-photo-cell-image-excel-output`: Export the successful batch as an ordered, image-only Excel workbook using WPS cell-embedded pictures.

### Modified Capabilities

None.

## Impact

The batch export flow, workbook generation, batch interface text, browser and module tests, and README are affected. The single-photo workflow and batch input workbook format remain unchanged. WPS is the primary target for the `DISPIMG` cell-image format; rendering support in Microsoft Excel may vary by version.
