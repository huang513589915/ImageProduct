# Design

## Context

See proposal.md - Why. The local browser application already supports fixed-template text rendering, bulk text parsing, one-photo composition, output-format selection, and capture-metadata handling. Its current user interface still separates watermark creation and photo composition into two screens. The fixed blank template is the only supported template. The repository contains the blank source at img/中国移动水印模板 .png (1728 × 1472), the filled-watermark reference at img/参考填写文字成功的水印.png (1728 × 1472), an example source photo at img/现场照片.png (1920 × 2560; not a supported-size limit), and the composition reference at img/水印和现场照片合成成功的参考.png (1344 × 1792).

## Goals / Non-Goals

**Goals:**
- Present text fields, photo selection, and the photo-composition preview together in one workspace.
- Generate the fixed-template watermark internally as part of the primary composed-photo download action.
- Keep standalone watermark PNG download available as an optional action.
- Preserve the existing fixed-template appearance, local processing, image metadata handling, and source-photo dimensions.

**Non-Goals:**
- Template uploads, template switching, user-drawn field regions, or per-template styling.
- OCR, background repair, image retouching, or batch photo processing.
- Accounts, remote image services, or saved processing history.

## Decisions

### Keep the fixed template renderer as the single source of watermark pixels

Always render from the bundled blank template. Draw only the entered text at predefined positions, and never paint over the labels, separators, logo, title, or background. Use the same render result for the composition preview, direct photo export, and optional standalone PNG so these outputs cannot drift apart.

### Use one workspace and a direct primary action

Show the paste box, editable fields, one photo selector, composition controls, confirmation, and composition preview on one screen. Keep the composition preview synchronized with the current text and selected photo. The primary action renders the current watermark, composites it with the selected photo, preserves the source dimensions and selected output format, then downloads the new photo directly. This removes the user-facing generate-watermark and continue-to-composition transitions while keeping rendering steps internal.

### Make standalone watermark download optional

Offer a secondary action that downloads the current filled template PNG without requiring a photo. It is not a prerequisite for the primary photo workflow. Reuse the current text values and fit validation.

### Preserve accuracy and export checks

Keep the existing confirmation of the displayed time and location before the direct photo download. Clear that confirmation whenever the text or selected photo changes. Keep format-specific metadata notices, source-file immutability, and the source-format default.

### Keep deterministic bulk parsing and fit checks

Retain labeled and ordered value parsing. Parse complete recognized input and report missing or unrecognized values for review. Measure each value against its fixed blank area and block both photo and standalone watermark export when text would clip.

### Keep image processing local

Load the bundled template and selected photo in the local browser application. Keep image data in session memory, clear it on reset, and use the existing local PNG/JPEG export path. Accept photos with varying dimensions and aspect ratios, preserve each source photo's dimensions, and preserve supported capture metadata.

## Risks / Trade-offs

- [Risk] A combined workspace may feel dense on smaller screens → Keep controls in a responsive side panel and the composition preview as the primary visual area; stack the layout on narrow screens.
- [Risk] A missing photo or invalid text could make the direct action appear unresponsive → Disable the primary button until required inputs, fit checks, and the information confirmation are satisfied, and display field-specific guidance.
- [Risk] Local fonts can render differently across Windows installations → Keep fixed font, letter spacing, row positions, and preview against the supplied filled reference.
- [Risk] Browser codecs may not preserve every metadata field for every format → Retain supported metadata and clearly explain any format-specific limitation before export.

## Migration Plan

Replace the two-screen interaction with one workspace while keeping the renderer and composition pipeline. Add direct photo download as the primary action and place standalone watermark PNG download behind a secondary action. Update the usage guide and verify both outputs using the supplied watermark and composition references.
