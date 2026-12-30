# Spec Delta

## ADDED Requirements

### Requirement: Use the fixed watermark template
The tool MUST use the supplied fixed blank watermark template and MUST NOT ask the user to upload or configure a template during normal use. It MUST preserve the template artwork and layout, adding entered values only in the corresponding blank text areas.

#### Scenario: Fill the fixed template
- **WHEN** the user enters watermark information
- **THEN** the tool places each value in its predefined blank area while leaving the logo, title, labels, background, dividers, layout, and all other template pixels unchanged

#### Scenario: Keep the fixed template unchanged across sessions
- **WHEN** the user starts a new watermark
- **THEN** the tool starts from the original blank template rather than from a previously generated watermark

### Requirement: Enter watermark information manually
The tool MUST let the user enter construction content, capture time, weather, location, longitude, latitude, and altitude as text. It MUST render the supplied values as entered and MUST NOT generate or randomize dates, locations, or coordinates.

#### Scenario: Edit watermark values
- **WHEN** the user changes one or more information fields
- **THEN** the preview updates those values in their corresponding fixed positions without changing other values or template artwork

#### Scenario: Keep capture information accurate
- **WHEN** the user prepares a photo for export
- **THEN** the tool asks the user to confirm that displayed capture time and location information reflect the actual photo

### Requirement: Paste and recognize watermark information
The tool MUST accept pasted multi-line text with field labels or values in the template's fixed field order and populate the corresponding information inputs. It MUST preserve value punctuation and spaces and identify missing or unrecognized fields for user review.

#### Scenario: Recognize labeled information
- **WHEN** the user pastes lines with labels such as “施工内容：示例新村 GF01” and “拍摄时间：2026.10.18 06:10”
- **THEN** the tool maps recognized labels to their matching inputs and preserves the value text

#### Scenario: Recognize ordered values
- **WHEN** the user pastes the seven values in the fixed field order with recognizable date/time, weather, coordinate, and altitude formats
- **THEN** the tool separates the values and fills the corresponding inputs

#### Scenario: Review incomplete or unrecognized text
- **WHEN** the pasted text is incomplete or includes content the tool cannot identify
- **THEN** the tool reports recognized, missing, and unrecognized content for user review

### Requirement: Match entered text to template styling and alignment
The tool MUST render entered values with weight, size, color, and vertical alignment consistent with the template labels and supplied filled-watermark reference.

#### Scenario: Align text within each row
- **WHEN** the tool renders a value beside a fixed template label
- **THEN** the value appears on the same row with glyph bounds and starting position consistent with the reference

### Requirement: Preview and fit text in the fixed template
The tool MUST preview the completed fixed template and warn when entered text cannot fit in its predefined blank area before photo export or standalone watermark download.

#### Scenario: Value exceeds its available area
- **WHEN** an entered value is wider than its predefined blank area
- **THEN** the tool identifies the affected field and prevents export without silently cropping or omitting text

### Requirement: Provide one workspace for information and photo selection
The tool MUST present watermark information entry, source-photo selection, and composition preview in one user-facing workspace. The user MUST NOT need to move through a separate watermark-generation screen before composing a photo.

#### Scenario: Prepare a photo in one workspace
- **WHEN** the user opens the tool
- **THEN** the information fields, photo input, and composition preview are available in the same workspace

#### Scenario: Preview updates with inputs
- **WHEN** the user changes watermark text, photo, size, or opacity
- **THEN** the same workspace updates the applicable watermark or photo composition preview

### Requirement: Generate and download a composed photo directly
The primary action MUST render the fixed-template watermark internally, composite it onto the selected photo, and download the new composed photo without requiring a separate watermark-generation or selection action.

#### Scenario: Download composed photo
- **WHEN** the user has entered watermark information, selected one photo, reviewed the preview, confirmed the displayed capture information, and activates the primary action
- **THEN** the tool generates and downloads a new photo with the watermark at the fixed bottom-left position

#### Scenario: Wait for required inputs
- **WHEN** no photo is selected, required information is invalid, text overflows its available area, or capture information has not been confirmed
- **THEN** the primary action remains unavailable and the tool identifies what the user needs to correct

### Requirement: Export the standalone watermark as an optional output
The tool MUST allow the user to download the completed fixed template as a standalone PNG without making that download a prerequisite for photo composition.

#### Scenario: Download optional watermark PNG
- **WHEN** the user chooses the optional watermark-download action
- **THEN** the tool downloads the filled fixed template as a PNG at its native dimensions

#### Scenario: Compose without downloading the watermark
- **WHEN** the user selects a photo but does not request a standalone watermark file
- **THEN** the tool can still compose and download the photo using the internally rendered watermark

### Requirement: Compose one photo with adjustable watermark
The tool MUST process one source photo at a time and place the watermark at the bottom-left corner. The user MUST be able to adjust watermark size and opacity without moving its anchor, and the tool MUST NOT alter source-photo pixels outside the watermark overlay area.

#### Scenario: Adjust composition
- **WHEN** the user changes watermark size or opacity
- **THEN** the same-screen preview reflects the setting while keeping the watermark anchored at the bottom left

### Requirement: Export without modifying source files
The tool MUST export a new PNG or JPEG at the source photo's pixel dimensions and leave the uploaded source file unchanged. The default format MUST match the source photo, and the user MUST be able to select either supported format. Where supported, the tool MUST preserve original capture metadata unchanged.

#### Scenario: Export a composition
- **WHEN** the user confirms the displayed information and selects the primary export action
- **THEN** the tool downloads a new composed image at the source photo's dimensions

#### Scenario: Select output format
- **WHEN** the user chooses PNG or JPEG
- **THEN** the tool exports the composition in the selected format

#### Scenario: Preserve supported source metadata
- **WHEN** the source photo contains metadata supported by the selected output format
- **THEN** the exported image retains those metadata values unchanged

### Requirement: Process images locally without retaining history
The tool MUST process the bundled watermark template and selected photo on the user's Windows device, MUST NOT send them to a remote service, and MUST NOT retain image history after the current session ends.

#### Scenario: Process images locally
- **WHEN** the user previews or exports a watermark or photo
- **THEN** all image processing occurs on the user's device without remote image transfer

#### Scenario: End the session
- **WHEN** the user closes or resets the tool
- **THEN** the tool does not show a saved history of uploaded or generated images
