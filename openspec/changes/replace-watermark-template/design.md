# Design

## Context

See proposal.md - Why. Both workspaces currently load the same bundled `watermark_tool/assets/watermark-template.png`. The supplied replacement has the same native dimensions as the current asset, while text values are rendered separately using fixed positions and shared styling.

## Goals / Non-Goals

**Goals:**
- Make the supplied clear artwork the one fixed template used by both workspaces.
- Keep the current field coordinates, typography, alignment, and fit checks unchanged.
- Verify the replacement in both watermark-only and photo-composition previews.

**Non-Goals:**
- Add user-selectable templates or change the template loading UI.
- Change text content, field geometry, font, color, watermark placement, or composition settings.

## Decisions

### Replace the bundled asset at its existing path

Copy `img/中国移动水印模板 2清晰版本.png` to the existing bundled asset path `watermark_tool/assets/watermark-template.png`. Both workspace loaders already use that path, so the replacement stays local and requires no separate runtime path or code branch. Loading the source image directly from `img/` was rejected because the static app serves its own tool directory and should remain self-contained.

### Keep text rendering unchanged and verify visually

Leave the existing field positions and rendering settings intact. The replacement has matching dimensions and the same blank field layout, so retaining the established coordinates is the intended behavior. Update browser coverage to use the replacement asset as its blank-pixel baseline, then verify that all seven values still align with the supplied filled reference and that single and batch previews render the same template.

## Risks / Trade-offs

- [Risk] Artwork or row-boundary differences could make unchanged text coordinates look misaligned → Compare the rendered text bounds against the filled reference and inspect all seven rows in both workspaces.
- [Risk] A stale test baseline could reject the new artwork even when rendering is correct → Read the bundled replacement as the baseline for pixel-preservation checks.

## Migration Plan

Replace the bundled PNG in place. Rollback consists of restoring the previous bundled image; no user data or settings need migration.
