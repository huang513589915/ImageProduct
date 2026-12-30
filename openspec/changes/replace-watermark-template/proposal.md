# Proposal

## Why

The current bundled blank watermark is less clear than the supplied replacement image. Using the clearer template will improve generated watermark legibility while keeping the tool's established text styling and placement familiar.

## What Changes

- Replace the bundled blank watermark image with `img/中国移动水印模板 2清晰版本.png` for both single-photo and batch workflows.
- Keep the existing seven text fields, font, color, coordinates, sizing, alignment, and overflow validation unchanged.
- Verify the new asset in generated watermark previews and photo compositions for both workflows.

## Capabilities

### New Capabilities

- `watermark-template`: Defines the bundled blank watermark resource shared by the single-photo and batch workflows.

### Modified Capabilities

None.

## Impact

The bundled template asset and its browser smoke coverage are affected. Text rendering, photo composition, CSV fields, and batch behavior remain unchanged.
