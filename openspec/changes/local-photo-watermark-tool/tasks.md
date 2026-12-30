# Tasks

## 1. Local application foundation

- [x] 1.1 Establish the Windows local application structure and startup flow; verify it launches in a browser without requiring a remote service.
- [x] 1.2 Add local image input handling for watermark and photo formats; verify unsupported files produce a clear user-facing error.

## 2. Fixed watermark template

- [x] 2.1 Bundle img/中国移动水印模板 .png (1728 × 1472) as the fixed template and replace user-defined regions with predefined text positions; compare against img/参考填写文字成功的水印.png; verify the logo, title, labels, background, dividers, and layout remain unchanged.
- [x] 2.2 Provide manual inputs for construction content, capture time, weather, location, longitude, latitude, and altitude; verify each value appears only in its corresponding blank area.
- [x] 2.3 Measure values against the fixed blank areas and warn before generation when text would overflow; verify the tool does not crop or omit oversized text.
- [x] 2.4 Generate and download the completed fixed template as a standalone PNG; verify it opens independently of a photo, retains 1728 × 1472 dimensions, and matches the supplied filled-watermark reference.
- [x] 2.5 Add a multiline paste field that recognizes labeled information and the fixed ordered value sequence; verify punctuation/spaces are preserved and incomplete input is reported for review.
- [x] 2.6 Calibrate dynamic text font spacing and vertical baselines against the fixed row labels and filled-watermark reference; verify glyph bounds align row by row.

## 3. Single-workspace photo composition

- [x] 3.1 Combine watermark information, photo selection, and composition preview in one responsive workspace; verify all are available together without a screen transition.
- [x] 3.2 Add watermark opacity control and composition preview; verify opacity changes do not modify source-photo pixels outside the overlay area.
- [x] 3.3 Make the primary action render the current watermark, composite it onto the selected photo, and directly download the result; verify one action produces the source-sized output in the selected format.
- [x] 3.4 Keep standalone watermark PNG download as an optional secondary action independent of photo selection; verify it downloads the current filled template at native dimensions.

## 4. Export and information integrity

- [x] 4.1 Export new PNG and JPEG files at each source photo's pixel dimensions, default to the source format, and allow format selection; verify both outputs open and preserve dimensions for photos with different sizes and aspect ratios.
- [x] 4.2 Preserve supported source capture-time and location metadata without rewriting values, and warn before export when the selected format cannot retain them; verify with metadata-bearing sample images.
- [x] 4.3 Add an export confirmation for displayed time and location accuracy; verify export requires the user's confirmation and no randomized date or coordinate generation is available.
- [x] 4.4 Verify export creates a separate output and leaves the uploaded source file unchanged using a before-and-after file comparison.

## 5. Local-only session handling

- [x] 5.1 Keep the bundled template, selected photos, and previews on-device and clear session data when the user resets or closes the tool; verify no image history appears after a new session.
- [x] 5.2 Update Windows usage documentation for the single-workspace direct-download flow and optional standalone PNG; verify the documented actions match the application.
