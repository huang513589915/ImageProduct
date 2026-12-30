# Spec Delta

## Purpose

This capability lets colleagues run the existing local photo-watermark application on Windows from a self-contained portable package. It preserves local-only processing while removing the need to install Python or configure a development environment.

## ADDED Requirements

### Requirement: Distribute a self-contained Windows portable package
The project MUST provide a versioned Windows x64 package that includes the launcher and all runtime assets required by the current watermark application.

#### Scenario: Extract the portable package
- **WHEN** a colleague extracts the published Windows x64 ZIP on a supported Windows computer
- **THEN** the package contains a directly launchable executable and usage instructions without requiring a Python installation

#### Scenario: Include the current watermark workflows
- **WHEN** the portable package is launched
- **THEN** it provides the existing single-photo workflow, Excel batch workflow, fixed template, and local ZIP export behavior

### Requirement: Start and stop the local application through the executable
The launcher MUST start the local application on the user's device, open its workspace in the default browser, and stop its local server when the launcher is closed.

#### Scenario: Launch the tool
- **WHEN** the colleague double-clicks the executable
- **THEN** the local service starts on an available loopback port and the browser opens the watermark workspace

#### Scenario: Avoid a port conflict
- **WHEN** the preferred local port is already occupied
- **THEN** the launcher selects another available loopback port and opens the workspace at that address

#### Scenario: Close the launcher
- **WHEN** the colleague closes the launcher window or exits the executable
- **THEN** the local server stops and releases the port

### Requirement: Keep application data local and operate without network access
The portable application MUST keep workbook, photo, preview, and export data on the user's device and MUST NOT require internet access to run its core workflows.

#### Scenario: Process a batch offline
- **WHEN** the colleague launches the tool with no internet connection and imports an `.xlsx` workbook
- **THEN** workbook parsing, image preview, watermark composition, and ZIP export complete locally

#### Scenario: Keep uploaded content local
- **WHEN** the colleague imports or exports photos and workbooks
- **THEN** those files are processed by the local application and are not sent to a remote service
