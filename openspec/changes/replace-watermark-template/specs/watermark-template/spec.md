# Spec Delta

## Purpose

Defines the fixed blank watermark artwork shared by single-photo and batch workflows, while preserving how users' seven information values appear in the template.

## ADDED Requirements

### Requirement: Use the supplied clear template in both workflows
The tool MUST use the supplied clear blank watermark artwork as its fixed template in both single-photo and batch workflows, preserving its original artwork and layout while adding values only in the corresponding blank areas.

#### Scenario: Open either workflow
- **WHEN** the user opens the single-photo or batch workspace
- **THEN** the watermark preview is based on the supplied clear blank template

#### Scenario: Render information on the replacement template
- **WHEN** the user enters or imports the seven watermark values
- **THEN** each value appears in its corresponding existing field position with the existing text styling and alignment
