# Specification: scheduled-tasks

## Overview

This capability enables alarm-based task scheduling using Firefox alarms API. It provides 3 tools for creating, listing, and canceling scheduled tasks.

## ADDED Requirements

### Requirement: create-scheduled-task

The system SHALL allow creating a scheduled task that fires at specified intervals or times.

#### Scenario: Create one-time task
- **WHEN** the user provides a task name and delayInMinutes without periodInMinutes
- **THEN** the system SHALL create a one-time task that fires once

#### Scenario: Create repeating task
- **WHEN** the user provides delayInMinutes and periodInMinutes
- **THEN** the system SHALL create a recurring task

#### Scenario: Create task with exact time
- **WHEN** the user provides a Unix timestamp (when parameter)
- **THEN** the system SHALL schedule the task for that exact time

#### Scenario: Duplicate task name
- **WHEN** the user attempts to create a task with an existing name
- **THEN** the system SHALL return an error indicating the task already exists

---

### Requirement: list-scheduled-tasks

The system SHALL allow listing all scheduled tasks.

#### Scenario: List all tasks
- **WHEN** the user requests to list all tasks
- **THEN** the system SHALL return an array of task objects with name, scheduledTime, and periodInMinutes

---

### Requirement: cancel-scheduled-task

The system SHALL allow canceling a scheduled task.

#### Scenario: Cancel task successfully
- **WHEN** the user provides a valid task name to cancel
- **THEN** the system SHALL remove the task and return success

#### Scenario: Cancel non-existent task
- **WHEN** the user provides a task name that doesn't exist
- **THEN** the system SHALL return an error indicating task not found
