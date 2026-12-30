# Design

## Context

See proposal.md - Why. The tool is a static browser application served from localhost. The current batch workflow imports a CSV filename manifest and asks the user to select photos separately. It already has a bundled ZIP utility, a labeled multiline watermark-text parser, fixed-template validation, and a serial ZIP export flow.

## Goals / Non-Goals

**Goals:**
- Replace the two-part batch input with one `.xlsx` workbook containing the photo and its complete watermark text on each row.
- Keep workbook parsing and image processing local, with row-specific validation, preview, and all-or-nothing export.
- Reuse the existing field parser, template renderer, composition settings, metadata utilities, and ZIP export where possible.

**Non-Goals:**
- Keep CSV as a batch input, or require a separate batch photo picker.
- Support legacy `.xls`, linked external images, or formula-based `IMAGE` values in the first version.
- Change the single-photo workflow, generate capture information, or edit workbook contents.

## Decisions

### Use a fixed two-column `.xlsx` layout

Provide an offline downloadable workbook template with one worksheet, a header row, and two columns: `照片` and `水印信息`. Each data row contains one standard embedded PNG/JPEG picture placed within its photo cell and the complete seven-field labeled multiline text in the adjacent information cell. The workbook is the only uploaded batch input. Requiring a predictable template keeps row and column associations understandable and removes filename-based pairing.

### Resolve traditional images through worksheet drawing relationships and row anchors

An XLSX workbook is an Open XML package. For traditional worksheet pictures, read the first worksheet and its relationship to drawing parts, follow each picture's media relationship, and associate its top-left cell anchor with the data row in the `照片` column. Read the neighboring `水印信息` cell, including shared-string and inline-string values. Require exactly one PNG/JPEG image per populated data row; reject missing, multiple, unsupported, unreadable, or ambiguously anchored images with worksheet row context.

### Resolve WPS cell images through `DISPIMG` identifiers

WPS may serialize an image placed in a cell as an `_xlfn.DISPIMG("ID",1)` cell formula instead of a worksheet drawing anchor. Read the formula identifier from the photo-column cell, follow the workbook relationship to `cellimages.xml`, map the matching cell-image picture name to its image relationship, then load the referenced media bytes. Pair the resolved image with the watermark text in that same row. Apply the same one-image, PNG/JPEG, readability, and row-specific error checks as for traditional pictures. Do not evaluate formulas or fetch external resources; formulas without a matching embedded cell image remain invalid. Legacy `.xls`, external images, and formula-based `IMAGE` values remain unsupported.

Use the bundled ZIP utility for package access and built-in browser XML parsing rather than a remote service. The blank template can be generated as a small local OOXML workbook and downloaded in-browser; this avoids adding a network dependency.

### Parse complete labeled text blocks and identify outputs by row

Pass each `水印信息` cell to the existing labeled-text parser, then run the existing required-field and fixed-template text-fit checks. Keep row numbers throughout validation and preview so errors do not depend on Excel's internal media filenames. Since embedded pictures do not reliably expose their original filenames, use the worksheet row number to create unique output names such as `row-2-watermarked.jpg`.

### Reuse review and atomic export

Adapt the batch review list to show worksheet rows with their extracted photos and values. Keep the current shared size, opacity, and output-format settings, accuracy confirmation, serial image processing, metadata preservation where supported, progress display, and one-ZIP-only-on-success behavior. Treat the uploaded workbook as read-only and release extracted image and canvas resources during reset.

## Risks / Trade-offs

- [Risk] Spreadsheet applications serialize in-cell pictures differently → Support both standard drawing anchors and WPS `DISPIMG` cell-image package parts, use a supplied workbook template, and report row-level resolution errors.
- [Risk] Excel workbooks can encode text as shared strings or inline strings → Cover both encodings and common row/image layouts in parser fixtures and browser tests.
- [Risk] Embedded image names are often generic media names → Use worksheet row numbers for review labels, errors, and ZIP entry names.
- [Risk] Large workbooks can use substantial memory → Extract image bytes once, process photos serially, and release decoded images and canvases after each preview/export step.

## Migration Plan

Replace the CSV controls and separate photo selection with a single `.xlsx` upload and downloadable workbook template. Update the usage guide and tests to the workbook flow. Rollback can restore the CSV input path and prior batch modules; the single-photo flow and existing composition/export modules remain available throughout.
