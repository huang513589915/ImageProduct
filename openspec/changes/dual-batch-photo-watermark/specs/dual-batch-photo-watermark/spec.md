# Spec Delta

## Purpose

This capability processes before-and-after photo pairs from one Excel workbook, applying the watermark information assigned to each individual photo and exporting each completed pair together for review and sharing.

## ADDED Requirements

### Requirement: Provide a separate dual-batch workspace and workbook template
The tool MUST provide a dual-batch workspace without replacing the single-photo or existing one-photo batch workflows, and MUST provide a downloadable `.xlsx` template with two photo columns followed by their two watermark-information columns.

#### Scenario: Switch to dual-batch workspace
- **WHEN** the user opens the dual-batch workspace
- **THEN** the single-photo and one-photo batch workspaces remain available with their current inputs preserved

#### Scenario: Download the dual-batch template
- **WHEN** the user downloads the dual-batch template
- **THEN** its first worksheet has the columns “施工前照片”, “施工后照片”, “施工前水印信息”, and “施工后水印信息” in that order, with data rows for photo pairs

### Requirement: Import and validate two paired photos and watermark blocks per row
The tool MUST pair the first and second photo columns with their respective watermark-information columns in the same worksheet row, and MUST require two distinct readable embedded PNG/JPEG photos and one complete, fitting seven-field watermark block in each pair slot.

#### Scenario: Import a complete pair
- **WHEN** one data row contains a photo in each photo column and complete labeled watermark text in both corresponding information columns
- **THEN** the tool creates two distinct photo records for that worksheet row and pairs each photo only with its assigned information block

#### Scenario: Resolve WPS cell-embedded photos
- **WHEN** either photo cell uses a WPS `DISPIMG` formula and its identifier resolves to embedded PNG/JPEG media
- **THEN** the tool imports that photo into the correct first or second pair slot

#### Scenario: Reject a duplicated photo in both slots
- **WHEN** both photo cells in a row resolve to the same embedded photo
- **THEN** the tool reports the duplicated photo for that worksheet row and blocks export until two different photos are supplied

#### Scenario: Block incomplete or invalid pairs
- **WHEN** either photo is missing, duplicated in its photo cell, unreadable, unsupported, or either information block is incomplete, unrecognized, or exceeds the watermark field area
- **THEN** the tool identifies the worksheet row and affected photo slot or field and blocks the entire dual-batch export

### Requirement: Review both independently composed photos in each pair
The dual-batch workspace MUST let the user review each worksheet row's two source photos and their independently generated watermark previews before export, using the existing bottom-left placement and shared batch composition settings.

#### Scenario: Preview a photo pair
- **WHEN** the user selects a valid worksheet row
- **THEN** the workspace shows previews for both photos with the values from their respective watermark-information columns

#### Scenario: Confirm capture information
- **WHEN** the batch passes validation but the user has not confirmed reviewing all pair capture information
- **THEN** dual-batch export remains unavailable

### Requirement: Export photo pairs as a two-column image-only workbook
After every photo has been composed successfully, the tool MUST download one `.xlsx` workbook with no header or text columns, placing the first and second photos of each input row in columns A and B of the corresponding consecutive output row.

#### Scenario: Export multiple pairs
- **WHEN** every pair in the reviewed workbook succeeds
- **THEN** the output has one row per input pair, with the first photo embedded in column A and the second photo embedded in column B in input order

#### Scenario: Export cell-embedded photos
- **WHEN** the user opens the output in WPS Office
- **THEN** both photos in each row appear as embedded cell images rather than floating or externally linked images

#### Scenario: Preserve selected output format and photo dimensions
- **WHEN** the format is left at each source photo's format or a supported format is selected
- **THEN** each output cell contains that photo in the selected format at its composed pixel dimensions

#### Scenario: Preserve supported capture metadata
- **WHEN** either source photo contains metadata supported by its selected output format
- **THEN** that photo's output retains the supported capture metadata unchanged

### Requirement: Abort the entire pair export if any photo fails
The tool MUST NOT download a partial workbook if either photo in any pair cannot be read, composed, encoded, or packaged successfully.

#### Scenario: One member of a pair fails
- **WHEN** either photo of any pair fails during processing
- **THEN** the tool identifies the worksheet row and photo slot, reports that no workbook was generated, and downloads no result

### Requirement: Process dual-batch workbooks locally without modifying the source
The tool MUST process dual-batch workbook content on the user's device and MUST leave the uploaded workbook unchanged.

#### Scenario: Process a dual-batch workbook
- **WHEN** the user imports, previews, or exports a dual-batch workbook
- **THEN** photo and workbook data remain local and the source workbook is unchanged
