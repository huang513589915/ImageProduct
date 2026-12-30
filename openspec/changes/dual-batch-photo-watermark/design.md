# Design

## Context

The current batch importer expects two columns and stores one photo formula and one image list per worksheet row. Traditional worksheet pictures are currently accepted only in the first column, and WPS `DISPIMG` resolution is attached to the row rather than an individual cell. The current export builder writes a single image into column A for each consecutive output row. The sample workbook's first two photo cells reference the same `DISPIMG` identifier, so it is not a valid two-distinct-photo input pair.

## Goals / Non-Goals

**Goals:**

- Add a separate before-and-after workflow that reads, validates, previews, composes, and exports two independent photos per worksheet row.
- Reuse the current field parser, watermark rendering, composition settings, capture-metadata handling, and local `.xlsx` packaging approach.
- Keep the existing single-photo and one-photo batch interfaces and input/output contracts unchanged.

**Non-Goals:**

- Editing input workbook data or adding history, OCR, remote services, or image cleanup.
- Accepting arbitrary four-column layouts; the first worksheet must use the four supported headers in the specified order.
- Creating additional user-adjustable settings per photo; both photos in a batch use the same size, opacity, and output-format controls.

## Decisions

1. **Add a separate dual-batch workspace and data model.** Keep the current batch state and behavior independent. A dual row contains two photo slots and two parsed watermark value sets, with row and slot context retained for issues and progress. This keeps pairing explicit and avoids overloading the existing one-photo row shape. A shared workspace shell or helpers may be reused, but the existing batch parser and export contract remain available.

2. **Extend workbook parsing to resolve images by cell coordinate.** The dual parser will validate the four headers, read information from columns C and D, and associate ordinary drawing images or WPS `DISPIMG` formulas with columns A and B respectively. WPS formula identifiers must be resolved for each cell instead of storing only one formula at the row level. Keep the current `parseBatchWorkbook` interface or a compatibility adapter for the one-photo flow, so its first-column behavior remains unchanged.

3. **Require two separate source images per data row.** Preflight will require exactly one readable PNG/JPEG in each photo slot and a complete, fitting information block for each matching slot. When both slots resolve to the same WPS image identifier/media or contain byte-for-byte identical embedded image data, report a duplicated photo for that row and block export; the supplied sample workbook has this duplicate identifier and should be corrected before it is used as a valid example. Empty trailing template rows remain ignorable, while a partially populated data row blocks the entire batch.

4. **Review and compose both photos for a selected row.** Extend the dual workspace preview to display the two independently watermarked photos side by side. Use the existing fixed bottom-left placement and shared size, opacity, and output-format controls. Require the same batch-wide confirmation before enabling export. Preflight and progress should count individual photos as well as identify the pair's worksheet row and slot when an error occurs.

5. **Generalize cell-image workbook generation to a row-by-column grid.** The exporter will accept each pair as two output image entries, generate a unique WPS image identifier and media relationship for every cell, and write `DISPIMG` formulas into A1/B1, A2/B2, and subsequent rows. Keep the current one-column API as an adapter or compatibility mode. This yields one image-only workbook with pair association visible in each row and avoids downloading separate files or reusing the input workbook.

6. **Verify locally with unit and browser workflows.** Add synthetic workbooks containing distinct images in both supported image columns, including two WPS identifiers and traditional drawing anchors. Include the supplied sample as a regression case for duplicate-ID detection. Browser coverage should inspect output formulas and media relationships for both columns, confirm row pairing and formats, and prove that a failure in either photo prevents the entire download. Update the usage guide and keep processing in the browser.

## Risks / Trade-offs

- [The WPS parser currently maps formulas by row, not cell] → Add cell-coordinate mapping and verify A/B formulas resolve to the correct independent media.
- [The supplied example has the same photo identifier in both photo columns] → Treat it as an invalid pair during preflight and test that the user receives a row-specific duplicate-photo error.
- [Two photos per row roughly doubles decode, canvas, and packaging work] → Process images sequentially, release decoded images and canvases after each photo, and retain only the already-required output bytes until the all-or-nothing workbook is generated.
- [WPS `DISPIMG` support can vary in other spreadsheet applications] → Keep WPS as the primary target and state compatibility guidance in the dual-batch interface and README.

## Migration Plan

Add the dual-batch workspace, template, parser path, and two-column output without changing existing workflows. If the new mode has compatibility issues, remove or disable that workspace while preserving the current single-photo and one-photo batch behavior.
