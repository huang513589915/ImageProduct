# Design

## Context

`batch-app.mjs` currently renders each validated row to image bytes, preserves supported capture metadata, stores the images in a ZIP, and downloads the archive only after the whole batch succeeds. `batch-workbook.mjs` already reads WPS cell images by resolving `DISPIMG` formulas through `xl/cellimages.xml` and its relationships. The existing vendored `fflate` module can package OOXML files without adding a dependency.

## Goals / Non-Goals

**Goals:**

- Generate a minimal `.xlsx` package that WPS opens as an image-only worksheet with one embedded cell image in each consecutive A-column cell.
- Keep the processing pipeline all-or-nothing and preserve output order, selected format, pixel dimensions, and existing metadata handling.
- Reuse the browser's existing ZIP packaging utility and run fully offline.

**Non-Goals:**

- Changing batch input workbook parsing, composition behavior, the single-photo workflow, or capture-information validation.
- Adding floating drawing images, external image links, or output text columns.
- Guaranteeing that Microsoft Excel versions outside WPS render the WPS-specific `DISPIMG` format.

## Decisions

1. **Build a new output workbook package rather than altering the uploaded workbook.** The builder will create a fresh workbook with one worksheet, a workbook relationship to the WPS cell-image part, and the minimum content-type and relationship entries required by OOXML. This avoids copying user data or workbook features into an output that should contain only photos. The alternative of modifying the uploaded workbook would retain unrelated cells, formulas, and metadata and could violate the image-only output requirement.

2. **Represent each picture with a `DISPIMG` cell formula and a `cellimages.xml` entry.** Each row will use a unique image identifier in its A-cell formula; the cell-image catalog will map that identifier to a unique media relationship and embedded PNG/JPEG bytes. The worksheet will contain no header or other values. Image dimensions will be preserved in the bytes, while the cell image's display extent and row sizing will preserve aspect ratio and keep the full photo visible. Floating worksheet drawings are not used because they do not meet the requested embedded-cell behavior.

3. **Construct the workbook only after every photo has been rendered.** Continue collecting processed image bytes in memory and create/download the workbook after the processing loop completes. If rendering or workbook packaging fails, report the associated row where available and download nothing. This preserves the current no-partial-output behavior; the alternative of incremental downloads would leave users with incomplete batches.

4. **Keep output packaging browser-local with the existing ZIP library.** Use the current `fflate` package writer for the `.xlsx` container; no new dependency or server endpoint is required. Update the batch button, progress/error copy, browser workflow checks, and README to describe Excel output instead of ZIP output.

## Risks / Trade-offs

- [WPS cell-image packaging is application-specific] → Match the namespaces, formula shape, relationship types, and content type used by the existing WPS workbook fixture, then validate the generated file structure and open a generated sample in WPS.
- [Some Microsoft Excel versions may not render `DISPIMG`] → Identify WPS as the primary compatibility target in the UI guidance and README; keep the output as standard `.xlsx` packaging with embedded media.
- [Large batches temporarily retain all rendered photos in memory] → Preserve the existing batch-size limit and release per-row canvases and decoded images promptly; workbook packaging starts only after successful processing.

## Migration Plan

Replace the ZIP archive download with the generated workbook download in the batch workspace. Existing input templates and user workbooks remain valid and unchanged. If compatibility issues are found, revert the batch export flow and its UI text to ZIP output without changing photo composition or workbook import.
