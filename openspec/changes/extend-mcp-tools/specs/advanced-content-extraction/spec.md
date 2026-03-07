# Specification: advanced-content-extraction

## Overview

This capability enables advanced content extraction beyond basic text retrieval. It provides 5 tools for extracting tables, forms, links, images, and structured data from web pages.

## ADDED Requirements

### Requirement: extract-tables

The system SHALL allow extracting table data from web pages.

#### Scenario: Extract single table
- **WHEN** the user provides a selector for a table element
- **THEN** the system SHALL extract rows and cells as structured data

#### Scenario: Extract multiple tables
- **WHEN** the user provides a selector matching multiple tables
- **THEN** the system SHALL return an array of table data

---

### Requirement: extract-forms

The system SHALL allow extracting form structure and values.

#### Scenario: Extract form fields
- **WHEN** the user provides a selector for a form
- **THEN** the system SHALL extract all form fields with their names, types, and current values

#### Scenario: Extract form with submit action
- **WHEN** the form has an action attribute
- **THEN** the system SHALL include the form's submit action URL

---

### Requirement: extract-links

The system SHALL allow extracting all links from a page or section.

#### Scenario: Extract all links
- **WHEN** the user requests link extraction without a selector
- **THEN** the system SHALL return all links on the page

#### Scenario: Extract links from section
- **WHEN** the user provides a selector for a page section
- **THEN** the system SHALL return only links within that section

---

### Requirement: extract-images

The system SHALL allow extracting image information from a page.

#### Scenario: Extract images with src
- **WHEN** the user requests image extraction
- **THEN** the system SHALL return image URLs, alt text, and dimensions when available

#### Scenario: Extract images from gallery
- **WHEN** the user provides a selector for an image gallery
- **THEN** the system SHALL return images from that specific gallery

---

### Requirement: extract-structured-data

The system SHALL allow extracting structured data (JSON-LD, microdata) from pages.

#### Scenario: Extract JSON-LD
- **WHEN** the page contains JSON-LD structured data
- **THEN** the system SHALL parse and return the structured data

#### Scenario: Extract microdata
- **WHEN** the page contains microdata (schema.org)
- **THEN** the system SHALL extract and return the structured data

#### Scenario: No structured data
- **WHEN** the page contains no structured data
- **THEN** the system SHALL return an empty result
