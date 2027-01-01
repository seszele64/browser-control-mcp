# Specification: keyboard-shortcuts

## Overview

This capability enables registering and managing custom keyboard shortcuts backed by the extension's five manifest command slots (`shortcut-1`…`shortcut-5`). Registration binds a caller-supplied name to an available slot; pressing a registered shortcut logs activation in the extension console (no MCP callback or event parameter exists in this version). It provides 2 tools for registering shortcuts and listing registered shortcuts.

## ADDED Requirements

### Requirement: register-keyboard-shortcut

The system SHALL allow registering a custom keyboard shortcut by allocating one of five manifest command slots (`shortcut-1`…`shortcut-5`) to a caller-supplied name, up to 5 active shortcuts.

#### Scenario: Register shortcut successfully
- **WHEN** the user provides a unique name, valid shortcut string, and optional description while a manifest slot is available
- **THEN** the system SHALL allocate a slot, bind the shortcut, and report success with the caller name and normalized shortcut in the MCP text result

#### Scenario: Register duplicate shortcut
- **WHEN** the user attempts to register a shortcut with a name that already exists
- **THEN** the system SHALL return an MCP error result indicating the shortcut already exists

#### Scenario: Register invalid shortcut
- **WHEN** the user provides an invalid shortcut format (e.g., single key without modifiers when not allowed)
- **THEN** the system SHALL return an MCP error result indicating the shortcut format is invalid

#### Scenario: Register conflicting shortcut
- **WHEN** the user registers a shortcut that conflicts with browser or other extension shortcuts
- **THEN** the system SHALL return an MCP error result indicating a conflict

#### Scenario: Register when slots are full
- **WHEN** the user attempts to register a shortcut after all 5 manifest slots are already allocated
- **THEN** the system SHALL return an MCP error result indicating the shortcut slots are full

#### Scenario: Activate a registered shortcut
- **WHEN** the user presses a registered shortcut
- **THEN** the extension SHALL log the activation with the caller name and slot in the extension console (no MCP callback or event parameter exists in this version)

---

### Requirement: list-registered-shortcuts

The system SHALL allow listing all actually registered keyboard shortcuts.

#### Scenario: List all shortcuts
- **WHEN** the user requests to list all registered shortcuts
- **THEN** the system SHALL return MCP text lines with name, shortcut, and description for shortcuts actually registered to a manifest slot (no placeholder manifest commands)
