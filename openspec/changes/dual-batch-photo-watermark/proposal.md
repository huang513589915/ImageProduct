# Proposal

## Why

Some field records need a before-and-after pair with separate capture information for each photo. Preparing two independent batch workbooks makes it easier to mispair images and watermark text; a dedicated two-photo workflow keeps each pair together from review through export.

## What Changes

- Add a separate “双批量合成” workspace while keeping the single-photo and existing one-photo batch workspaces available.
- Accept an `.xlsx` workbook whose first worksheet uses four columns: “施工前照片”, “施工后照片”, “施工前水印信息”, and “施工后水印信息”. Each data row contains two embedded PNG/JPEG photos and one complete seven-field watermark text block for each photo.
- Pair columns A and C, and columns B and D, by worksheet row. Validate both photo slots and both watermark blocks, and block the entire export if either member of any pair has an issue.
- Provide row-level review and previews for both independently composed photos, using the existing watermark placement, shared composition settings, confirmation, and local processing behavior.
- Export a new `.xlsx` workbook with no header row or text columns. Each input row becomes one output row with its first and second composed photos embedded in columns A and B in the same pair order.
- Keep the existing batch export behavior unchanged.

## Capabilities

### New Capabilities

- `dual-batch-photo-watermark`: Review and compose two independently watermarked photos per workbook row and export each pair together in a two-column image-only Excel workbook.

### Modified Capabilities

None.

## Impact

The application navigation and workspace UI, Excel workbook parsing and validation, paired previews and composition flow, cell-image workbook generation, browser and module tests, and README are affected. The existing single-photo and one-photo batch workflows remain available and unchanged. Input and output processing remains local; WPS `DISPIMG` cell images are the primary compatibility target.
