# Proposal

## Why

Preparing field photos currently requires moving through separate watermark-generation and photo-composition screens. A single workspace that accepts the information and source photo together can remove this extra navigation while keeping the work local to the user's Windows computer.

## What Changes

- Keep the single fixed blank template at img/中国移动水印模板 .png; do not provide template upload or field-region configuration.
- Let the user enter fields individually or paste a labeled block or ordered values for recognition.
- Present watermark information, one source photo, and a composition preview in one workspace.
- Make the primary action generate the watermark internally, composite it onto the selected photo, and download the composed photo directly.
- Keep standalone watermark PNG download available as an optional secondary action.
- Preserve the fixed lower-left placement, size and opacity controls, source-photo dimensions, supported PNG/JPEG export formats, and supported capture metadata.
- Process locally without accounts, remote image uploads, or saved history. Do not generate or randomize capture information.

## Capabilities

### New Capabilities
- photo-watermark-composition: Use the fixed watermark template, recognize pasted information, and compose a single photo from one workspace with optional standalone watermark export.

### Modified Capabilities
- None

## Impact

- The existing local Windows browser application will combine the information form, photo selection, and composition preview in one screen.
- The primary download action, optional watermark export, preview rendering, and workflow documentation are affected.
- The fixed template, filled-watermark reference, and photo-composition reference remain the visual sources for rendering and validation.
