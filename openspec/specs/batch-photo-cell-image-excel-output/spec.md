# batch-photo-cell-image-excel-output Specification

## Purpose

This capability exports a completed batch of watermarked photos as one Excel workbook with the photos embedded in worksheet cells, so the ordered results can be reviewed and shared as a single file.

## Requirements

### Requirement: Export a successful batch as an image-only workbook
The tool MUST replace the batch ZIP download with one `.xlsx` workbook containing the completed photos and no header or watermark-text data.

#### Scenario: Download a successful batch
- **WHEN** every photo in the reviewed batch is composed successfully
- **THEN** the tool downloads one `.xlsx` workbook containing all completed photos and no ZIP archive

### Requirement: Place one embedded photo in each consecutive cell
The output workbook MUST place each photo in column A, starting at A1, with one photo per consecutive row in batch order and no floating or externally linked images.

#### Scenario: Open the output in WPS
- **WHEN** the user opens the generated workbook in WPS Office
- **THEN** each completed photo appears as an embedded cell image in A1, A2, and subsequent rows in the same order as the batch

#### Scenario: Export one photo
- **WHEN** a batch contains one successfully composed photo
- **THEN** the workbook contains that photo in cell A1 without a header row

### Requirement: Preserve photo output format and image dimensions
The output workbook MUST embed the completed image bytes using the selected output format and preserve each composed photo's pixel dimensions.

#### Scenario: Export photos in their selected formats
- **WHEN** the batch contains images with different source formats or the user selects one output format
- **THEN** each embedded image uses the format selected for that photo by the batch format setting and retains its composed pixel dimensions

### Requirement: Abort workbook export when any photo fails
The tool MUST NOT download an output workbook unless every photo has been read, composed, and encoded successfully.

#### Scenario: A photo fails during processing
- **WHEN** any photo cannot be read, composed, or encoded
- **THEN** the tool identifies the failing worksheet row and does not download an `.xlsx` file or partial result

### Requirement: Keep the output local and leave the input workbook unchanged
The tool MUST generate the output locally and MUST NOT modify the uploaded workbook.

#### Scenario: Export a batch workbook
- **WHEN** the user processes and downloads a batch
- **THEN** the source workbook remains unchanged and its photo data is not sent to a remote service
