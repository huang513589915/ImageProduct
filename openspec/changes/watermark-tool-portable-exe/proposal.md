# Proposal

## Why

The current tool requires each user to install Python and start a batch file before opening the local browser workspace. That makes sharing the tool with colleagues unnecessarily difficult, even though all processing is already local and the application has no server-side dependency.

## What Changes

- Provide a Windows x64 portable distribution that colleagues can unzip and launch by double-clicking one executable.
- Bundle the local HTTP launcher, static application files, fixed watermark template, workbook parser, and browser ZIP assets so Python is not required on the recipient machine.
- Start the local workspace automatically in the default browser and keep all photo, workbook, preview, and ZIP processing on the local device.
- Select an available localhost port at startup and shut down the local server cleanly when the launcher exits.
- Include a versioned build output, usage instructions, and a repeatable Windows packaging command.
- Verify the packaged application on a clean Windows machine without Python installed; keep the existing single-photo and Excel batch behavior unchanged.

## Capabilities

### New Capabilities

- `portable-windows-distribution`: Launch and distribute the local watermark tool as a self-contained Windows portable package without requiring Python or network access.

### Modified Capabilities

None.

## Impact

The Windows launcher and local server startup path, packaging configuration, build scripts, distribution README, and smoke-test workflow are affected. The browser application, fixed template, WPS `DISPIMG` workbook support, image processing, and ZIP export remain the same. PyInstaller becomes a build-time dependency; recipients do not need to install it or Python.
