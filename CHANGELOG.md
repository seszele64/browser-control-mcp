# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.6.0] - 2025-03-07

### Added

This release introduces 65 new MCP browser automation tools across 13 categories, significantly expanding the capabilities of the Browser Control MCP server.

#### Tab Management (16 tools)

- `open-browser-tab` - Open a new browser tab with optional URL
- `close-browser-tabs` - Close one or more browser tabs
- `get-list-of-open-tabs` - Retrieve all currently open tabs
- `group-browser-tabs` - Organize tabs into groups
- `reorder-browser-tabs` - Change the order of tabs within a window
- `discard-tab` - Discard a tab to free up memory
- `reload-tab` - Reload a specific tab
- `duplicate-tab` - Create a copy of an existing tab
- `set-tab-zoom` - Set zoom level for a specific tab
- `get-tab-zoom` - Get the current zoom level of a tab
- `mute-tab` - Mute audio in a specific tab
- `unmute-tab` - Unmute audio in a specific tab
- `navigate-tab-back` - Navigate back in a tab's history
- `navigate-tab-forward` - Navigate forward in a tab's history
- `print-tab` - Trigger print dialog for a tab
- `select-multiple-tabs` - Select multiple tabs for batch operations

#### Window Management (5 tools)

- `create-window` - Create a new browser window
- `get-window-list` - List all open browser windows
- `update-window` - Update window properties (size, position, etc.)
- `close-window` - Close a browser window
- `move-tab-to-window` - Move a tab to a different window

#### Content Extraction - Basic (2 tools)

- `get-tab-web-content` - Extract raw web content from a tab
- `find-highlight-in-browser-tab` - Find and highlight text in a page

#### Content Extraction - Scripting (8 tools)

- `click-element` - Click on a DOM element
- `fill-input` - Fill input fields with text
- `scroll-to-element` - Scroll to a specific element
- `execute-script` - Execute custom JavaScript in a page
- `highlight-element` - Visually highlight a DOM element
- `extract-element-text` - Extract text content from an element
- `extract-element-attribute` - Get attribute values from an element
- `simulate-keypress` - Simulate keyboard key presses

#### Content Extraction - Advanced (5 tools)

- `extract-tables` - Extract data from HTML tables
- `extract-forms` - Extract form definitions and values
- `extract-links` - Extract all hyperlinks from a page
- `extract-images` - Extract image URLs and metadata
- `extract-structured-data` - Extract JSON-LD and structured data

#### History (1 tool)

- `get-recent-browser-history` - Retrieve browsing history

#### Bookmarks (5 tools)

- `create-bookmark` - Create a new bookmark
- `get-bookmarks` - Retrieve saved bookmarks
- `search-bookmarks` - Search through bookmarks
- `update-bookmark` - Update bookmark properties
- `delete-bookmark` - Remove a bookmark

#### Downloads (4 tools)

- `start-download` - Initiate a file download
- `get-downloads` - List download history
- `cancel-download` - Cancel an active download
- `open-download` - Open a downloaded file

#### Cookies (3 tools)

- `get-cookies` - Retrieve cookies for a domain
- `set-cookie` - Set a cookie for a domain
- `delete-cookie` - Remove a cookie

#### Storage (2 tools)

- `get-storage-data` - Get localStorage/sessionStorage data
- `set-storage-data` - Set localStorage/sessionStorage data

#### ML API - Firefox 134+ (5 tools)

- `ml-summarize-page` - Use Firefox's built-in ML to summarize page content
- `ml-classify-text` - Classify text using Firefox ML API
- `ml-answer-question` - Answer questions about page content
- `ml-extract-entities` - Extract named entities from text
- `ml-translate-text` - Translate text using Firefox ML API

#### Keyboard Shortcuts (2 tools)

- `register-keyboard-shortcut` - Register custom keyboard shortcuts
- `list-registered-shortcuts` - List all registered shortcuts

#### Scheduled Tasks (3 tools)

- `create-scheduled-task` - Schedule a task to run later
- `list-scheduled-tasks` - List all scheduled tasks
- `cancel-scheduled-task` - Cancel a scheduled task

#### Network Monitoring (4 tools)

- `start-network-monitoring` - Start monitoring network requests
- `stop-network-monitoring` - Stop network monitoring
- `get-network-logs` - Retrieve captured network logs
- `clear-network-logs` - Clear network monitoring logs

### Documentation

- Updated README with comprehensive tool documentation
- Added API reference for all 65 new tools
- Included usage examples for complex operations
- Added migration guide for users upgrading from previous versions

### Testing

- Added unit tests for all new MCP tools
- Implemented integration tests for cross-tool workflows
- Added browser automation tests for each tool category
- Created mock tests for Firefox-specific ML APIs

## [1.5.0] - 2024-XX-XX

### Added

- Initial release of Browser Control MCP server
- WebSocket-based browser automation for Firefox
- Core tab and window management functionality

---

The full changelog history is available at [https://github.com/your-repo/browser-control-mcp/releases](https://github.com/your-repo/browser-control-mcp/releases)
