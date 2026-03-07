# Specification: cookies

## Overview

This capability enables cookie management using Firefox cookies API. It provides 3 tools for getting, setting, and deleting cookies.

## ADDED Requirements

### Requirement: get-cookies

The system SHALL allow retrieving cookies.

#### Scenario: Get all cookies for URL
- **WHEN** the user provides a URL
- **THEN** the system SHALL return all cookies for that domain

#### Scenario: Get cookies with filters
- **WHEN** the user provides additional filters (name, secure, etc.)
- **THEN** the system SHALL return only matching cookies

---

### Requirement: set-cookie

The system SHALL allow setting a cookie.

#### Scenario: Set cookie successfully
- **WHEN** the user provides URL, name, and value
- **THEN** the system SHALL create or update the cookie and return success

#### Scenario: Set cookie with options
- **WHEN** the user provides additional options (expires, secure, httpOnly, etc.)
- **THEN** the system SHALL set the cookie with those attributes

---

### Requirement: delete-cookie

The system SHALL allow deleting a cookie.

#### Scenario: Delete cookie successfully
- **WHEN** the user provides URL and cookie name
- **THEN** the system SHALL remove the cookie and return success
