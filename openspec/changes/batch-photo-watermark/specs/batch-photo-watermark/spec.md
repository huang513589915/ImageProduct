# Spec Delta

## Purpose

This capability lets a user apply distinct, user-supplied watermark information to a group of photos from one reviewed Excel workbook, while keeping the existing single-photo workflow available.

## ADDED Requirements

### Requirement: Preserve the single-photo workflow and provide a separate batch workspace
The tool MUST keep its existing single-photo watermark workflow available and provide a separate workspace for batch processing. Switching workspaces MUST NOT discard the other workspace's current unsaved inputs.

#### Scenario: Switch between single and batch workspaces
- **WHEN** the user switches from one workspace to the other
- **THEN** the selected workspace is shown and the other workspace's current inputs remain available when the user returns

### Requirement: Provide and accept an Excel workbook with embedded photos and text blocks
The batch workspace MUST provide a downloadable `.xlsx` template and accept a workbook whose first worksheet has a photo column and a watermark-information column.

#### Scenario: Download the workbook template
- **WHEN** the user downloads the blank template
- **THEN** it contains a `照片` column and a `水印信息` column, with one data row per photo

#### Scenario: Import a workbook with complete rows
- **WHEN** the user uploads an `.xlsx` workbook with one embedded PNG/JPEG image in the photo column and a complete labeled multiline information block in the same row
- **THEN** the tool imports that row as one photo record and preserves the supplied field text and punctuation

#### Scenario: Import WPS cell-embedded pictures
- **WHEN** the first worksheet stores a photo cell as a `DISPIMG` formula and the corresponding picture is defined in the WPS `cellimages.xml` package part
- **THEN** the tool resolves the formula's image identifier to its embedded PNG/JPEG media and pairs it with the watermark text from the same worksheet row

#### Scenario: Replace the CSV import path
- **WHEN** the user opens batch mode
- **THEN** the tool accepts the workbook as the sole batch input and does not require a separate photo selection or CSV manifest

### Requirement: Match embedded photos to information by worksheet row
The tool MUST associate each supported embedded image with the watermark-information cell in the same data row and MUST NOT use filename matching.

#### Scenario: Match an image and text block in the same row
- **WHEN** a data row contains one supported embedded image in the photo column and its information block in the watermark-information column
- **THEN** that image is paired with the text from the same worksheet row

#### Scenario: Report missing, duplicate, or unsupported images
- **WHEN** a data row has no embedded image, more than one image, an unsupported image format, or an unreadable image
- **THEN** the tool identifies the worksheet row and blocks batch export

#### Scenario: Report an unresolved WPS cell image
- **WHEN** a `DISPIMG` formula has no matching cell-image identifier, an invalid media relationship, or unsupported media
- **THEN** the tool reports the worksheet row and blocks batch export

### Requirement: Validate the complete batch before export
The tool MUST validate every workbook data row for exactly one readable supported photo, all seven watermark fields, and text that fits the fixed watermark template before enabling batch export.

#### Scenario: Report missing or unrecognized information
- **WHEN** a row's text block omits a required field or contains unrecognized content
- **THEN** the tool reports the worksheet row and affected field or content and blocks the entire batch export

#### Scenario: Report text that exceeds template space
- **WHEN** any supplied field value exceeds its predefined blank area
- **THEN** the tool identifies the worksheet row and field and blocks batch export without cropping or omitting text

#### Scenario: Start only after all preflight issues are resolved
- **WHEN** any workbook, image, row, or field validation issue exists
- **THEN** batch export remains unavailable until all issues are corrected and validation passes again

### Requirement: Review each photo with its own watermark preview
The batch workspace MUST show a reviewable list of workbook rows and let the user preview each embedded photo with the watermark generated from that row's values before export.

#### Scenario: Inspect a matched record
- **WHEN** the user selects a valid workbook row in the batch review list
- **THEN** the tool displays that row's photo with its row-specific watermark at the fixed bottom-left position using the current batch composition settings

### Requirement: Apply consistent batch composition settings
The tool MUST apply one shared watermark size, opacity, and output-format setting to all photos in a batch while rendering each row's own information values.

#### Scenario: Compose photos with distinct information
- **WHEN** a valid batch is exported
- **THEN** every photo receives the seven values from its own worksheet row, with the watermark anchored at the bottom left, and retains its pixel dimensions

#### Scenario: Choose the output format
- **WHEN** the user leaves the format at its default or selects PNG or JPEG
- **THEN** each photo is exported in its embedded source format by default or in the selected supported format

### Requirement: Preserve the workbook and supported capture metadata
The tool MUST leave the uploaded workbook unchanged and MUST preserve supported capture-time and location metadata from embedded source images when the chosen output format supports it.

#### Scenario: Keep the workbook unchanged
- **WHEN** a batch is processed successfully
- **THEN** the uploaded workbook remains unchanged and the ZIP contains separate watermarked output images

#### Scenario: Preserve supported metadata
- **WHEN** an embedded source image contains metadata supported by the chosen output format
- **THEN** its exported image retains those metadata values unchanged

### Requirement: Confirm batch information before export
The tool MUST require the user to confirm that the displayed time and location information across the batch has been reviewed and is accurate before export.

#### Scenario: Require accuracy confirmation
- **WHEN** the batch has passed preflight but the user has not confirmed its displayed information
- **THEN** the batch export action remains unavailable

### Requirement: Export the complete batch as one ZIP
The tool MUST create one ZIP containing a uniquely named watermarked output for every workbook data row, report progress and row-specific errors, and MUST NOT download a partial ZIP if any image cannot be read, composed, or encoded.

#### Scenario: Download a successful batch
- **WHEN** every workbook data row is processed successfully
- **THEN** the tool downloads one ZIP containing one uniquely named output image per row

#### Scenario: Abort when photo processing fails
- **WHEN** any embedded photo cannot be read, composed, or encoded during batch processing
- **THEN** the tool identifies the worksheet row, does not download a ZIP, and leaves the workbook unchanged

#### Scenario: Show batch progress
- **WHEN** the batch is processing
- **THEN** the tool displays completed and total photo counts and reports any row-specific error

### Requirement: Process workbook images locally without retaining history
The tool MUST process the workbook, embedded images, previews, and generated outputs on the user's device and MUST NOT retain them after the current session is reset or closed.

#### Scenario: Process a workbook locally
- **WHEN** the user imports, previews, or exports a workbook
- **THEN** workbook and image data remain on the user's device and are not sent to a remote service

#### Scenario: Clear the batch session
- **WHEN** the user resets the batch workspace or closes the tool
- **THEN** the workbook, extracted images, previews, and in-memory outputs are cleared and no processing history is shown
