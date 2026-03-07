# Specification: bookmarks

## Overview

This capability enables bookmark management using Firefox bookmarks API. It provides 5 tools for creating, retrieving, searching, updating, and deleting bookmarks.

## ADDED Requirements

### Requirement: create-bookmark

The system SHALL allow creating a new bookmark.

#### Scenario: Create bookmark successfully
- **WHEN** the user provides a URL and title
- **THEN** the system SHALL create a bookmark and return its ID

#### Scenario: Create bookmark in folder
- **WHEN** the user provides a parentFolderId
- **THEN** the system SHALL create the bookmark in that folder

---

### Requirement: get-bookmarks

The system SHALL allow retrieving bookmarks.

#### Scenario: Get all bookmarks
- **WHEN** the user requests bookmarks without filters
- **THEN** the system SHALL return the bookmark tree

#### Scenario: Get bookmark by ID
- **WHEN** the user provides a bookmark ID
- **THEN** the system SHALL return that specific bookmark

---

### Requirement: search-bookmarks

The system SHALL allow searching bookmarks.

#### Scenario: Search by title
- **WHEN** the user provides a search query
- **THEN** the system SHALL return bookmarks matching the query in title or URL

---

### Requirement: update-bookmark

The system SHALL allow updating an existing bookmark.

#### Scenario: Update bookmark properties
- **WHEN** the user provides a bookmark ID and new properties
- **THEN** the system SHALL update the bookmark and return success

---

### Requirement: delete-bookmark

The system SHALL allow deleting a bookmark.

#### Scenario: Delete bookmark successfully
- **WHEN** the user provides a bookmark ID to delete
- **THEN** the system SHALL remove the bookmark and return success

#### Scenario: Delete bookmark with children
- **WHEN** the user deletes a folder with children
- **THEN** the system SHALL delete all children as well
