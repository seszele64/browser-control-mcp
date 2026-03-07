# Browser Control MCP - Permissions Guide

This document explains all the permissions required by the Browser Control MCP Firefox extension and why they are needed.

## Overview

The Browser Control MCP extension requires various permissions to provide its 65 browser automation tools. All permissions are necessary for the functionality described and are used responsibly.

## Required Permissions

### Core Permissions

#### `tabs`
**Required for**: Tab management tools (19 tools)
**Tools**: open-tab, close-tabs, get-tab-list, reorder-tabs, discard-tab, reload-tab, duplicate-tab, set-tab-zoom, get-tab-zoom, mute-tab, unmute-tab, navigate-tab-back, navigate-tab-forward, print-tab, select-multiple-tabs, get-tab-content, find-highlight, group-tabs
**Why**: Essential for all tab operations including creating, closing, querying, and modifying tabs.

#### `windows`
**Required for**: Window management tools (5 tools)
**Tools**: create-window, get-window-list, update-window, close-window, move-tab-to-window
**Why**: Allows the extension to create and manage browser windows.

#### `history`
**Required for**: get-browser-recent-history
**Why**: Enables reading the browser's history to search for previously visited pages.

#### `storage`
**Required for**: get-storage-data, set-storage-data, and extension configuration
**Why**: Stores extension settings, tool enablement, domain deny list, and audit logs.

### Scripting & Content Permissions

#### `scripting`
**Required for**: Content extraction and interaction tools (14 tools)
**Tools**: click-element, fill-input, scroll-to-element, execute-script, highlight-element, extract-element-text, extract-element-attribute, simulate-keypress, extract-tables, extract-forms, extract-links, extract-images, extract-structured-data
**Why**: Allows executing scripts in web page context to interact with page elements and extract content.

### Data Management Permissions

#### `bookmarks`
**Required for**: Bookmark management tools (5 tools)
**Tools**: create-bookmark, get-bookmarks, search-bookmarks, update-bookmark, delete-bookmark
**Why**: Enables reading and modifying browser bookmarks.

#### `downloads`
**Required for**: Download management tools (4 tools)
**Tools**: start-download, get-downloads, cancel-download, open-download
**Why**: Allows managing file downloads including starting, monitoring, and opening downloaded files.

#### `cookies`
**Required for**: Cookie management tools (3 tools)
**Tools**: get-cookies, set-cookie, delete-cookie
**Why**: Enables reading, creating, and deleting browser cookies.

### Automation Permissions

#### `commands`
**Required for**: Keyboard shortcut tools (2 tools)
**Tools**: register-keyboard-shortcut, list-registered-shortcuts
**Why**: Allows registering and managing keyboard shortcuts.

#### `alarms`
**Required for**: Scheduled task tools (3 tools)
**Tools**: create-scheduled-task, list-scheduled-tasks, cancel-scheduled-task
**Why**: Enables scheduling tasks that run at specific times or intervals.

### Network & Monitoring Permissions

#### `webRequest` and `webRequestBlocking`
**Required for**: Network monitoring tools (4 tools)
**Tools**: start-network-monitoring, stop-network-monitoring, get-network-logs, clear-network-logs
**Why**: Allows intercepting and logging HTTP requests and responses.

### AI Permissions (Firefox 133+)

#### `ml`
**Required for**: ML API tools (5 tools)
**Tools**: summarize-page, classify-text, answer-question, extract-entities, translate-text
**Why**: Enables access to Firefox's on-device AI/ML capabilities for local processing.

### Optional Permissions

#### `*://*/*` (host permission)
**Required for tools on specific websites**: All content-related
**Why**: Allows the extension to access website content. This is an optional permission that users can grant per-domain via the extension's options page.

#### `find`
**Required for**: find-highlight tool
**Why**: Enables the browser's find functionality for searching text in pages.

## Permission Usage Summary

| Category | Permission | Tool Count |
|----------|------------|------------|
| Core | tabs | 19 |
| Core | windows | 5 |
| Core | history | 1 |
| Core | storage | 2 |
| Scripting | scripting | 14 |
| Data | bookmarks | 5 |
| Data | downloads | 4 |
| Data | cookies | 3 |
| Automation | commands | 2 |
| Automation | alarms | 3 |
| Network | webRequest, webRequestBlocking | 4 |
| AI | ml | 5 |
| **Total** | | **65 tools** |

## Security & Privacy

- All permissions are declared in the extension manifest and visible to users during installation
- The extension uses a local-only WebSocket connection - no data leaves your machine
- Content access requires explicit user consent per domain
- An audit log tracks all tool usage
- All tool permissions can be individually enabled/disabled in the extension settings

## Disabling Tools

Users can disable individual tools or categories via the extension's options page. Disabling a tool prevents its associated permission from being used for that specific functionality.
