# Specification: downloads

## Overview

This capability enables download management using Firefox downloads API. It provides 4 tools for starting, retrieving, canceling, and opening downloads.

## ADDED Requirements

### Requirement: start-download

The system SHALL allow starting a download.

#### Scenario: Download URL successfully
- **WHEN** the user provides a URL to download
- **THEN** the system SHALL initiate the download and return a download ID

#### Scenario: Download with options
- **WHEN** the user provides download options (filename, saveDir, etc.)
- **THEN** the system SHALL use those options for the download

---

### Requirement: get-downloads

The system SHALL allow retrieving download information.

#### Scenario: Get all downloads
- **WHEN** the user requests download list
- **THEN** the system SHALL return all downloads with their status

#### Scenario: Get specific download
- **WHEN** the user provides a download ID
- **THEN** the system SHALL return that specific download's details

---

### Requirement: cancel-download

The system SHALL allow canceling an active download.

#### Scenario: Cancel download successfully
- **WHEN** the user provides a download ID to cancel
- **THEN** the system SHALL cancel the download and return success

#### Scenario: Cancel completed download
- **WHEN** the user attempts to cancel a completed download
- **THEN** the system SHALL return an error

---

### Requirement: open-download

The system SHALL allow opening a downloaded file.

#### Scenario: Open downloaded file
- **WHEN** the user provides a completed download ID
- **THEN** the system SHALL open the file with the default application
