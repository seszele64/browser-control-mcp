# Specification: window-management

## Overview

This capability enables browser window operations including creating, listing, updating, and closing windows, as well as moving tabs between windows. It provides 5 tools.

## ADDED Requirements

### Requirement: create-window

The system SHALL allow creating a new browser window with optional tabs.

#### Scenario: Create normal window
- **WHEN** the user provides window parameters (width, height, etc.) without specifying type
- **THEN** the system SHALL create a normal browser window and return window ID and tab IDs

#### Scenario: Create window with URLs
- **WHEN** the user provides an array of URLs to open
- **THEN** the system SHALL create a window with tabs for each URL

#### Scenario: Create incognito window
- **WHEN** the user provides incognito=true
- **THEN** the system SHALL create a private browsing window

#### Scenario: Create popup window
- **WHEN** the user provides type=popup with dimensions
- **THEN** the system SHALL create a popup window with specified dimensions

---

### Requirement: get-window-list

The system SHALL allow getting a list of all open browser windows.

#### Scenario: List all windows
- **WHEN** the user requests window list without filters
- **THEN** the system SHALL return all windows with their properties

#### Scenario: Filter by window type
- **WHEN** the user provides a windowType filter
- **THEN** the system SHALL return only windows of that type

---

### Requirement: update-window

The system SHALL allow updating properties of an existing window.

#### Scenario: Resize window
- **WHEN** the user provides width and height for a window
- **THEN** the system SHALL resize the window to those dimensions

#### Scenario: Move window
- **WHEN** the user provides left and top coordinates
- **THEN** the system SHALL move the window to that position

#### Scenario: Focus window
- **WHEN** the user provides focused=true
- **THEN** the system SHALL bring the window to front

#### Scenario: Set window state
- **WHEN** the user provides a window state (minimized, maximized, fullscreen)
- **THEN** the system SHALL apply that state to the window

---

### Requirement: close-window

The system SHALL allow closing a browser window.

#### Scenario: Close window successfully
- **WHEN** the user provides a valid window ID
- **THEN** the system SHALL close the window and return success

#### Scenario: Close last window
- **WHEN** the user attempts to close the last remaining window
- **THEN** the system SHALL return an error indicating cannot close last window

---

### Requirement: move-tab-to-window

The system SHALL allow moving a tab from one window to another.

#### Scenario: Move tab to existing window
- **WHEN** the user provides a tab ID and target window ID
- **THEN** the system SHALL move the tab to the target window

#### Scenario: Move tab with insert index
- **WHEN** the user provides an insertIndex
- **THEN** the system SHALL place the tab at that position in the tab strip
