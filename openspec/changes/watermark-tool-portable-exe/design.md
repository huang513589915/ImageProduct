# Design

## Context

See proposal.md - Why. The application is a static browser UI served by `watermark_tool/server.py`, a small Python `http.server` wrapper. The UI uses local assets and browser APIs, and the workspace already binds to `127.0.0.1`; the current root batch launcher requires an installed Python runtime. PyInstaller is available in the development environment.

## Goals / Non-Goals

**Goals:**
- Package the existing server and static application as a Windows x64 portable directory that can be zipped for colleagues.
- Keep the browser UI and processing code unchanged while making the launcher self-contained.
- Make startup resilient to an occupied port and terminate the server cleanly on process exit.
- Provide a repeatable build and a clean-machine validation path.

**Non-Goals:**
- Replace the browser workspace with a native desktop UI.
- Create an installer, auto-updater, user accounts, or a shared server.
- Support macOS or Linux in this distribution.

## Decisions

### Bundle the existing local server with PyInstaller

Build a console-subsystem executable with PyInstaller and bundle the static web files and assets as data files. Keep the HTML/JavaScript application intact and retain the loopback-only server model. This reuses the current tested architecture and keeps the first distribution small in scope; Electron or Tauri would require changing the runtime shell and validating browser file/download behavior again.

Use a one-directory (`onedir`) bundle placed inside a versioned release directory and publish that directory as a ZIP. Although a single-file executable is convenient, one-directory packaging is easier to diagnose, starts more predictably, and avoids extraction surprises for a multi-megabyte fixed template and bundled libraries.

### Bind an ephemeral loopback port and manage process lifetime

Probe an OS-assigned available port on `127.0.0.1`, start `ThreadingHTTPServer` on that port, and pass the selected address to the default browser. Do not bind to all interfaces. Handle Ctrl+C/window close and process termination so the server closes in `finally` and the executable remains the owner of its lifetime.

### Resolve assets from the packaged runtime directory

Use a path helper that works for both source execution and PyInstaller's bundled `_MEIPASS` data directory. The server must serve `index.html`, modules, styles, fixed template, and vendor assets from the same read-only application root. User-selected workbook and photo bytes remain in memory and generated outputs continue to use browser downloads.

### Add a reproducible build and smoke check

Add a pinned packaging requirements file and a PowerShell build script that cleans the prior release output, invokes PyInstaller with explicit data collection, and creates a named versioned ZIP. Add a packaging smoke test that starts the built executable, confirms the HTTP page and critical assets respond on localhost, validates that it has no Python runtime dependency, then stops the process and confirms the listener exits. Run the final bundle in a clean Windows environment without Python installed.

## Risks / Trade-offs

- [Risk] Antivirus or SmartScreen may warn about an unsigned executable → Keep the build reproducible, document the first-run prompt, and consider code signing separately if distribution policy requires it.
- [Risk] Bundled static files may be omitted or placed at unexpected paths → Explicitly include required files and verify the page, fixed watermark template, and local ZIP module through the packaged server.
- [Risk] A fixed localhost port can conflict with another copy of the tool → Select an ephemeral loopback port at runtime and report startup failures clearly.
- [Risk] A one-directory package contains several files and may be copied incompletely → Distribute a versioned ZIP and document that the folder must remain intact after extraction.
- [Risk] Windows firewall or endpoint policy can restrict local servers → Bind exclusively to loopback and validate with the target organization's endpoint configuration.

## Migration Plan

Keep `python server.py` and the existing batch launcher available for development. Add the PyInstaller build path as an additional distribution route. Publish the extracted folder structure inside a versioned ZIP; roll back by removing the ZIP without changing the source-based launch method.
