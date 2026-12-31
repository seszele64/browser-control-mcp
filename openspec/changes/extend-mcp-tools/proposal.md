# Proposal: extend-mcp-tools

## Intent

The Browser Control MCP currently has limited tool coverage (8 tools) focused on basic tab operations, history, and content retrieval. To enable more powerful browser automation workflows including DOM interaction, keyboard shortcuts, advanced tab management, window control, on-device ML, and network monitoring, the MCP needs significant tool expansion using Firefox WebExtensions APIs.

## Scope

This change adds 57 new MCP tools across 12 priority categories, implementing Firefox WebExtensions API capabilities through the existing WebSocket communication channel between the MCP server and Firefox extension.

- **New tools**: 57 new MCP tools (scripting, keyboard shortcuts, advanced tab control, window management, ML API, network monitoring, scheduled tasks, storage, bookmarks, downloads, cookies, content extraction)
- **Extension commands**: New extension-side command handlers for each new tool
- **Protocol extensions**: New message types for commands requiring additional data structures
- **Zod schemas**: New parameter validation schemas for each tool

## Capabilities

### New Capabilities

- `scripting-api`: DOM interaction tools (click-element, fill-input, scroll-to-element, execute-script, highlight-element, extract-element-text, extract-element-attribute, simulate-keypress)
- `keyboard-shortcuts`: Custom keyboard shortcut registration and management (register-keyboard-shortcut, list-registered-shortcuts)
- `advanced-tab-control`: Tab lifecycle and state management (discard-tab, reload-tab, duplicate-tab, set-tab-zoom, get-tab-zoom, mute-tab, unmute-tab, navigate-tab-back, navigate-tab-forward, print-tab, select-multiple-tabs)
- `window-management`: Browser window operations (create-window, get-window-list, update-window, close-window, move-tab-to-window)
- `ml-api`: Firefox 134+ on-device ML capabilities (summarize-page, classify-text, answer-question, extract-entities, translate-text)
- `network-monitoring`: HTTP request/response tracking (start-network-monitoring, stop-network-monitoring, get-network-logs, clear-network-logs)
- `scheduled-tasks`: Alarm-based task scheduling (create-scheduled-task, list-scheduled-tasks, cancel-scheduled-task)
- `storage-data`: Extension storage management (get-storage-data, set-storage-data)
- `bookmarks`: Bookmark management (create-bookmark, get-bookmarks, search-bookmarks, update-bookmark, delete-bookmark)
- `downloads`: Download management (start-download, get-downloads, cancel-download, open-download)
- `cookies`: Cookie management (get-cookies, set-cookie, delete-cookie)
- `advanced-content-extraction`: Enhanced content extraction (extract-tables, extract-forms, extract-links, extract-images, extract-structured-data)

### Modified Capabilities

- None - all new capabilities are additive

## Impact

This change expands the MCP from 8 tools to 57 tools (a 7x increase), significantly broadening automation capabilities:
- **MCP Server**: New tool definitions in `mcp-server/server.ts` with Zod schemas
- **Browser API**: New command types in `mcp-server/browser-api.ts`
- **Extension**: New command handlers in extension, manifest permission updates
- **Protocol**: New message types in `common/server-messages.ts` and `common/extension-messages.ts`
