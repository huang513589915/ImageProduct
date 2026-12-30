# Tasks

## 1. Package-aware local server lifecycle

- [x] 1.1 Make the server resolve source and PyInstaller asset roots, bind only to an OS-selected loopback port, open the default browser at the selected address, and stop cleanly on Ctrl+C/window close; add tests for port selection, local-only binding, asset routing, and shutdown.
- [x] 1.2 Keep the existing Python development launcher working with the new server behavior; update the developer launch instructions and verify `python server.py` still opens the existing UI and serves the template and local ZIP module.

## 2. Reproducible Windows packaging

- [x] 2.1 Add a pinned PyInstaller build requirement and packaging configuration that bundles the server with all static UI modules, stylesheet, fixed watermark asset, and vendored browser ZIP library; verify a clean build contains every required runtime asset.
- [x] 2.2 Add a PowerShell release script that accepts a version, builds a Windows x64 onedir distribution, writes it to a versioned staging folder, and creates a named ZIP; verify repeated builds replace only generated output and include the executable and instructions.

## 3. Portable user experience and distribution guidance

- [x] 3.1 Add colleague-facing Windows instructions for extraction, double-click launch, browser use, local processing, and exit; verify the steps match the packaged folder and current single/batch workflows.
- [x] 3.2 Provide clear startup failure feedback and an application icon/version resource where practical; verify the executable identifies the application and reports a useful message if it cannot start the local server.

## 4. Packaged application verification

- [x] 4.1 Add a packaging smoke test that launches the built executable with a restricted PATH, confirms it serves the page, fixed template, and local ZIP asset through loopback, and confirms the listener exits when the process closes.
- [x] 4.2 Validate the produced ZIP with Python removed from the process PATH, run the existing single-photo and workbook browser workflows against the packaged server, and verify the release instructions and OpenSpec strict validation.
