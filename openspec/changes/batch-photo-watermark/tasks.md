# Tasks

## 1. Separate workspaces

- [x] 1.1 Add navigation between the existing single-photo workspace and a separate batch workspace without losing either workspace's current inputs; verify switching back and forth in the browser and confirm the existing single-photo smoke flow still passes.
- [x] 1.2 Add responsive batch layout and multi-photo PNG/JPEG selection; verify multiple files are accepted and the batch page remains usable at desktop and narrow viewport widths.
- [x] 1.3 Document the two workspaces and how to enter batch mode in the Windows README; verify the documented navigation matches the UI.

## 2. CSV template and parsing

- [x] 2.1 Add a downloadable UTF-8 BOM CSV template with the exact filename and seven field columns; verify the downloaded bytes contain the expected headers and open as readable Chinese in spreadsheet software.
- [x] 2.2 Implement a standalone CSV parser for quoted commas, escaped quotes, CRLF, embedded newlines, and malformed rows; add unit tests for each case and update the README with template usage and required columns.

## 3. Exact matching and preflight validation

- [x] 3.1 Match selected photos to CSV rows by exact full filename, including extension, and report unmatched photos, extra rows, and duplicate names; add unit tests covering each mapping and error case.
- [x] 3.2 Require all seven fields and run fixed-template text-fit validation for every row; add tests for blank/whitespace-only values and overflow and document how the UI reports issues.
- [x] 3.3 Block batch export until all preflight errors are fixed and show actionable file/row/field context; verify in browser tests that any one error disables the batch action and corrected data enables it.

## 4. Per-photo preview

- [x] 4.1 Add a batch review list and selectable row-specific composition preview using shared size, opacity, and output-format controls; verify different rows show their own values while the single-photo page remains intact.
- [x] 4.2 Add browser coverage for preview updates, fixed lower-left placement, source dimensions, capture-information confirmation, and session reset; update the README with the review and confirmation steps.

## 5. Atomic ZIP export

- [x] 5.1 Bundle a browser-compatible ZIP module as a local application asset; verify the batch page and ZIP module work without network access and include required license attribution.
- [x] 5.2 Process images sequentially, preserve source dimensions and supported metadata, apply source-format default or selected PNG/JPEG format, and release temporary image resources; verify each output image opens with expected dimensions, format, metadata, and unique filename.
- [x] 5.3 Build and download one ZIP only after every photo succeeds; on any read/composition/encoding/archive failure, identify the failed filename, discard partial outputs, and do not download a ZIP; verify both all-success and injected-failure browser workflows and document progress/error behavior.
- [x] 5.4 Run the full 20-photo workflow with mixed PNG/JPEG sizes and distinct CSV values; verify exact one-to-one content mapping, ZIP entry count, no source-file changes, all-or-nothing behavior, and OpenSpec strict validation.

## 6. Replace CSV input with an Excel workbook

- [x] 6.1 Generate a downloadable `.xlsx` template with a first worksheet containing `照片` and `水印信息` columns, readable row sizing, and local-only generation; verify the workbook opens and exposes the expected cells.
- [x] 6.2 Parse workbook rows and traditional drawing/media relationships to extract one embedded PNG/JPEG photo per data row and its adjacent text block; add fixtures and unit tests for supported image anchors, shared/inline strings, malformed workbooks, and unsupported image cases.
- [x] 6.3 Update the batch guide in `watermark_tool/README.md` to describe the two-column workbook, image placement in the same row, full labeled multiline information, and `.xlsx`-only support; verify the documented steps match the template and UI.

## 7. Validate and review workbook rows

- [x] 7.1 Parse each `水印信息` cell with the labeled watermark parser and validate all seven required fields and template fit; add tests for missing labels, unrecognized lines, whitespace, and overflow with worksheet row context.
- [x] 7.2 Replace CSV and separate photo-selection controls with a single workbook upload; verify browser preflight blocks missing, multiple, unreadable, unsupported, or unanchored pictures and malformed text, then enables export after correction.
- [x] 7.3 Adapt the review list and preview to display workbook row numbers, extracted photos, and row-specific watermarks; verify existing shared composition settings, capture-information confirmation, and single-photo workspace behavior remain intact.

## 8. Verify end-to-end workbook export

- [x] 8.1 Run a 20-row workbook with mixed PNG/JPEG sizes and distinct text blocks; verify each ZIP image matches the values from its worksheet row, output dimensions and supported metadata are retained, entry names are unique, the workbook stays unchanged, and an injected failure prevents any ZIP download.
- [x] 8.2 Run `node --test tests/*.test.mjs`, `node tests/browser-workflow.smoke.mjs`, and `openspec validate batch-photo-watermark --strict`; confirm the complete workbook workflow and existing single-photo flow pass.

## 9. Support WPS cell-embedded images

- [x] 9.1 Resolve `DISPIMG` photo-cell formulas through the WPS cell-image relationship and embedded media; add parser tests for valid mappings, repeated media relationships, missing identifiers, malformed relationships, unsupported media, and unsupported formulas.
- [x] 9.2 Update the workbook usage guide and browser workflow for WPS cell-embedded pictures; verify the supplied `img/photo-watermark-template.xlsx` imports its images and matching rows, then rerun unit, browser, and strict OpenSpec validation.
