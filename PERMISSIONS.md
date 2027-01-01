# Browser Control MCP - Permissions Guide

This document explains all the permissions required by the Browser Control MCP Firefox extension and why they are needed.

## Overview

The Browser Control MCP extension requires various permissions to provide its 65 browser automation tools. All permissions are necessary for the functionality described and are used responsibly.

## Required Permissions

### Core Permissions

#### `tabs`
**Required for**: Tab management tools (16 tools)
**Tools**: open-browser-tab, close-browser-tabs, get-list-of-open-tabs, discard-tab, reload-tab, duplicate-tab, set-tab-zoom, get-tab-zoom, mute-tab, unmute-tab, navigate-tab-back, navigate-tab-forward, print-tab, select-multiple-tabs, group-browser-tabs, reorder-browser-tabs
**Why**: Essential for all tab operations including creating, closing, querying, and modifying tabs.

#### `history`
**Required for**: get-browser-recent-history
**Why**: Enables reading the browser's history to search for previously visited pages.

#### `storage`
**Required for**: get-storage-data, set-storage-data, and extension configuration
**Why**: Stores extension settings, tool enablement, domain deny list, and audit logs.

#### `tabGroups`
**Required for**: group-browser-tabs
**Why**: Allows organizing tabs into tab groups.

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

#### `alarms`
**Required for**: Scheduled task tools (3 tools)
**Tools**: create-scheduled-task, list-scheduled-tasks, cancel-scheduled-task
**Why**: Enables scheduling tasks that run at specific times or intervals.

### Network & Monitoring Permissions

#### `webRequest` and `webRequestBlocking`
**Required for**: Network monitoring tools (4 tools)
**Tools**: start-network-monitoring, stop-network-monitoring, get-network-logs, clear-network-logs
**Why**: Allows intercepting and logging HTTP requests and responses.

### Content & ActiveTab Permissions

#### `activeTab`
**Required for**: Content extraction tools (6 tools)
**Tools**: get-tab-web-content, find-highlight-in-browser-tab, extract-tables, extract-forms, extract-links, extract-images, extract-structured-data
**Why**: Provides temporary access to the active tab's content when the user is viewing that tab. This permission is granted on-demand when the user interacts with the extension.

## Optional Permissions

#### `*://*/*`
**Required for**: Interacting with web page content on arbitrary domains.
**Why**: Allows the extension to run scripts and extract content from any website. Can be granted globally via the options page or per-domain when a tool requests it.

#### `find`
**Required for**: find-highlight-in-browser-tab
**Why**: Allows finding and highlighting text in tabs. Requested at runtime via the options page.

#### `trialML`
**Required for**: ML API tools (5 tools)
**Tools**: ml-summarize-page, ml-classify-text, ml-answer-question, ml-extract-entities, ml-translate-text
**Why**: Enables access to Firefox's experimental on-device AI/ML capabilities (`browser.trial.ml`, Firefox 134+) for local processing. These tools use the browser's built-in AI features and do not send data to external servers. This permission is optional and must be requested at runtime. If it is not granted or the API is unavailable, the ML tools fall back to heuristic text analysis.

**Note**: Firefox `trial.ml` allows only one ML engine per extension at a time and has no delete or task-switch API. Only the first ML task used in an extension session gets ML results; using a different ML tool in the same session falls back to heuristics until the extension reloads (or the engine is evicted). The `trial.ml` / `trialML` API is experimental and may change or be removed in future Firefox versions.

## Top-Level Manifest Keys

#### `commands`
The extension declares keyboard shortcuts via the top-level `commands` key in `manifest.json`. `commands` is **not** a permission, but it defines the keyboard shortcuts that can be dynamically bound by the `register-keyboard-shortcut` tool.

## Permission Usage Summary

| Category | Permission | Tool Count |
|----------|------------|------------|
| Core | tabs | 16 |
| Core | tabGroups | 1 |
| Core | history | 1 |
| Core | storage | 2 |
| Data | bookmarks | 5 |
| Data | downloads | 4 |
| Data | cookies | 3 |
| Automation | alarms | 3 |
| Network | webRequest, webRequestBlocking | 4 |
| AI | trialML (optional, Firefox 134+) | 5 |
| Content | activeTab | 6 |
| **Total** | | **64 tools** |

> Note: Total is 65 tools when counting all unique MCP tools. Some tools span multiple permissions.

## Security & Privacy

- All permissions are declared in the extension manifest and visible to users during installation
- The extension uses a local-only WebSocket connection - no data leaves your machine
- Content access requires explicit user consent per domain
- An audit log tracks all tool usage
- All tool permissions can be individually enabled/disabled in the extension settings

## Disabling Tools

Users can disable individual tools or categories via the extension's options page. Disabling a tool prevents its associated permission from being used for that specific functionality.

