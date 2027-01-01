# Browser Control MCP - Extended Tool Schemas Specification

## Document Overview

This specification defines comprehensive MCP tool schemas for extending the Browser Control MCP project with new Firefox WebExtensions API capabilities. The design is based on the existing architecture which uses:
- A WebSocket connection between MCP server and Firefox extension
- Signed messages for secure communication
- Command-based request/response pattern
- Permission-based tool enablement

---

## Table of Contents

1. [Current State Analysis](#current-state-analysis)
2. [Tool Categories Overview](#tool-categories-overview)
3. [Priority 1: Scripting API](#priority-1-scripting-api)
4. [Priority 2: Keyboard Shortcuts](#priority-2-keyboard-shortcuts)
5. [Priority 3: Advanced Tab Control](#priority-3-advanced-tab-control)
6. [Priority 4: Window Management](#priority-4-window-management)
7. [Priority 5: ML API (Local AI)](#priority-5-ml-api-local-ai)
8. [Priority 6: Network Monitoring](#priority-6-network-monitoring)
9. [Priority 7: Scheduled Tasks](#priority-7-scheduled-tasks)
10. [Priority 8: Storage & Data](#priority-8-storage--data)
11. [Priority 9: Bookmarks](#priority-9-bookmarks)
12. [Priority 10: Downloads](#priority-10-downloads)
13. [Priority 11: Cookies](#priority-11-cookies)
14. [Priority 12: Advanced Content Extraction](#priority-12-advanced-content-extraction)
15. [Permission Manifest](#permission-manifest)
16. [Implementation Notes](#implementation-notes)
17. [Usage Patterns](#usage-patterns)

---

## Current State Analysis

### Existing Architecture

The project uses a three-component architecture:

1. **MCP Server** (`mcp-server/server.ts`): Defines MCP tools using Zod schemas, sends commands to extension
2. **Browser API** (`mcp-server/browser-api.ts`): WebSocket client that communicates with extension
3. **Firefox Extension**: Receives commands, executes WebExtensions APIs, returns responses

### Current Tools (8 tools)

| Tool Name | Command | Permissions |
|-----------|---------|-------------|
| open-browser-tab | `open-tab` | `tabs` |
| close-browser-tabs | `close-tabs` | `tabs` |
| get-list-of-open-tabs | `get-tab-list` | `tabs` |
| get-recent-browser-history | `get-browser-recent-history` | `history` |
| get-tab-web-content | `get-tab-content` | `tabs`, host permissions |
| reorder-browser-tabs | `reorder-tabs` | `tabs` |
| find-highlight-in-browser-tab | `find-highlight` | `tabs`, `find` |
| group-browser-tabs | `group-tabs` | `tabs`, `tabGroups` |

### Communication Protocol

**Server → Extension Messages** (`common/server-messages.ts`):
```typescript
interface ServerMessageRequest {
  cmd: string;
  correlationId: string;
  // ... command-specific fields
}
```

**Extension → Server Messages** (`common/extension-messages.ts`):
```typescript
interface ExtensionMessageBase {
  resource: string;
  correlationId: string;
}
```

---

## Tool Categories Overview

| Priority | Category | # Tools | Key APIs |
|----------|----------|---------|----------|
| 1 | Scripting API | 8 | `tabs.executeScript`, `scripting` |
| 2 | Keyboard Shortcuts | 2 | `commands` manifest key (not a permission) |
| 3 | Advanced Tab Control | 12 | `tabs` (discard, reload, duplicate, zoom, mute, navigate, print) |
| 4 | Window Management | 5 | `windows` |
| 5 | ML API | 5 | `trialML` (Firefox 134+) |
| 6 | Network Monitoring | 4 | `webRequest` |
| 7 | Scheduled Tasks | 3 | `alarms` |
| 8 | Storage & Data | 3 | `storage` |
| 9 | Bookmarks | 5 | `bookmarks` |
| 10 | Downloads | 4 | `downloads` |
| 11 | Cookies | 3 | `cookies` |
| 12 | Advanced Content Extraction | 5 | `tabs.executeScript` |
| **Total** | | **59** | |

---

## Priority 1: Scripting API

### Category: DOM Interaction & Automation

These tools enable browser automation through the Firefox Scripting API and content script injection.

---

### Tool: click-element

Click a clickable element (button, link, etc.) identified by a CSS selector.

```json
{
  "name": "click-element",
  "description": "Click an element on a web page by CSS selector (buttons, links, or any clickable elements)",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab containing the element"
    },
    "selector": {
      "type": "string",
      "required": true,
      "description": "CSS selector identifying the element to click"
    },
    "waitForNavigation": {
      "type": "boolean",
      "required": false,
      "default": false,
      "description": "Wait for page navigation after click"
    },
    "timeout": {
      "type": "number",
      "required": false,
      "default": 30000,
      "description": "Timeout in milliseconds to wait for element"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "clickedElement": { "type": "string", "description": "Description of clicked element" },
      "navigationOccurred": { "type": "boolean" }
    }
  },
  "example": {
    "tabId": 1,
    "selector": "#submit-button",
    "waitForNavigation": true
  },
  "errors": [
    "Element not found: No element matches selector",
    "Element not clickable: Element is obscured or disabled",
    "Tab not found: Invalid tab ID",
    "Permission denied: Host permission required for this page"
  ],
  "permissions": ["scripting", "tabs"]
}
```

---

### Tool: fill-input

Fill an input field, textarea, or contentEditable element with text.

```json
{
  "name": "fill-input",
  "description": "Fill form input fields with text content",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab containing the input"
    },
    "selector": {
      "type": "string",
      "required": true,
      "description": "CSS selector for the input element"
    },
    "value": {
      "type": "string",
      "required": true,
      "description": "Text value to fill into the input"
    },
    "clearFirst": {
      "type": "boolean",
      "required": false,
      "default": true,
      "description": "Clear the input before filling"
    },
    "triggerEvents": {
      "type": "boolean",
      "required": false,
      "default": true,
      "description": "Trigger input/change events after filling"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "elementType": { "type": "string" },
      "valueSet": { "type": "string" }
    }
  },
  "example": {
    "tabId": 1,
    "selector": "input[name='email']",
    "value": "user@example.com",
    "triggerEvents": true
  },
  "errors": [
    "Element not found: No element matches selector",
    "Element not editable: Cannot fill this element type",
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["scripting", "tabs"]
}
```

---

### Tool: scroll-to-element

Scroll the page to bring a specific element into view.

```json
{
  "name": "scroll-to-element",
  "description": "Scroll the page to position a specific element in the viewport",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to scroll"
    },
    "selector": {
      "type": "string",
      "required": true,
      "description": "CSS selector for the target element"
    },
    "scrollPosition": {
      "type": "string",
      "required": false,
      "enum": ["center", "start", "end"],
      "default": "center",
      "description": "Where to position the element in the viewport"
    },
    "smoothScroll": {
      "type": "boolean",
      "required": false,
      "default": false,
      "description": "Use smooth scrolling animation"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "elementPosition": { "type": "object", "description": "Element's position after scroll" }
    }
  },
  "example": {
    "tabId": 1,
    "selector": "#comments-section",
    "scrollPosition": "start",
    "smoothScroll": true
  },
  "errors": [
    "Element not found: No element matches selector",
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["scripting", "tabs"]
}
```

---

### Tool: execute-script

Execute arbitrary JavaScript code in the context of a web page.

```json
{
  "name": "execute-script",
  "description": "Execute custom JavaScript code in the context of a web page",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to execute script in"
    },
    "script": {
      "type": "string",
      "required": true,
      "description": "JavaScript code to execute"
    },
    "returnResult": {
      "type": "boolean",
      "required": false,
      "default": true,
      "description": "Return the result of the script execution"
    },
    "injectMode": {
      "type": "string",
      "required": false,
      "enum": ["document_idle", "document_start", "document_end"],
      "default": "document_idle",
      "description": "When to inject the script"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "result": { "type": "any", "description": "Return value from script" },
      "error": { "type": "string", "description": "Error message if failed" }
    }
  },
  "example": {
    "tabId": 1,
    "script": "document.title",
    "returnResult": true
  },
  "errors": [
    "Script execution failed: Error message",
    "Tab not found: Invalid tab ID",
    "Permission denied: Host permission required"
  ],
  "permissions": ["scripting", "tabs", "host permissions"]
}
```

---

### Tool: highlight-element

Visually highlight an element on the page (for debugging or user attention).

```json
{
  "name": "highlight-element",
  "description": "Add a visual highlight overlay to an element on the page",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab containing the element"
    },
    "selector": {
      "type": "string",
      "required": true,
      "description": "CSS selector for the element to highlight"
    },
    "color": {
      "type": "string",
      "required": false,
      "default": "yellow",
      "description": "Highlight color (yellow, red, green, blue, cyan, magenta)"
    },
    "duration": {
      "type": "number",
      "required": false,
      "default": 3000,
      "description": "Duration to keep highlight in milliseconds (0 = permanent until removed)"
    },
    "borderWidth": {
      "type": "number",
      "required": false,
      "default": 3,
      "description": "Border width in pixels"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "highlightId": { "type": "string", "description": "ID to use for removing highlight" }
    }
  },
  "example": {
    "tabId": 1,
    "selector": ".important-button",
    "color": "red",
    "duration": 5000
  },
  "errors": [
    "Element not found: No element matches selector",
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["scripting", "tabs"]
}
```

---

### Tool: extract-element-text

Extract text content from one or more elements.

```json
{
  "name": "extract-element-text",
  "description": "Extract text content from elements matching a CSS selector",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to extract from"
    },
    "selector": {
      "type": "string",
      "required": true,
      "description": "CSS selector for elements to extract text from"
    },
    "multiple": {
      "type": "boolean",
      "required": false,
      "default": false,
      "description": "Extract from all matching elements (returns array) or just the first"
    },
    "trim": {
      "type": "boolean",
      "required": false,
      "default": true,
      "description": "Trim whitespace from extracted text"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "text": {
        "type": "array",
        "items": { "type": "string" },
        "description": "Extracted text(s)"
      },
      "count": { "type": "number", "description": "Number of elements matched" }
    }
  },
  "example": {
    "tabId": 1,
    "selector": "article h2",
    "multiple": true
  },
  "errors": [
    "No elements found: Selector matched no elements",
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["scripting", "tabs"]
}
```

---

### Tool: extract-element-attribute

Extract attribute values from elements.

```json
{
  "name": "extract-element-attribute",
  "description": "Extract attribute values from elements matching a CSS selector",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to extract from"
    },
    "selector": {
      "type": "string",
      "required": true,
      "description": "CSS selector for elements"
    },
    "attribute": {
      "type": "string",
      "required": true,
      "description": "Name of the attribute to extract (e.g., href, src, data-id)"
    },
    "multiple": {
      "type": "boolean",
      "required": false,
      "default": false,
      "description": "Extract from all matching elements"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "attributes": {
        "type": "array",
        "items": { "type": "string" },
        "description": "Extracted attribute values"
      },
      "count": { "type": "number" }
    }
  },
  "example": {
    "tabId": 1,
    "selector": "a.external",
    "attribute": "href",
    "multiple": true
  },
  "errors": [
    "No elements found: Selector matched no elements",
    "Attribute not found: Element does not have this attribute",
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["scripting", "tabs"]
}
```

---

### Tool: simulate-keypress

Simulate keyboard key presses and combinations.

```json
{
  "name": "simulate-keypress",
  "description": "Simulate keyboard key presses, including modifier combinations",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to send keypress to"
    },
    "key": {
      "type": "string",
      "required": true,
      "description": "Key to press (e.g., 'Enter', 'a', 'Escape', 'F1')"
    },
    "modifiers": {
      "type": "array",
      "required": false,
      "items": { "type": "string", "enum": ["Control", "Alt", "Shift", "Meta", "Ctrl"] },
      "description": "Modifier keys to hold while pressing"
    },
    "repeat": {
      "type": "number",
      "required": false,
      "default": 1,
      "description": "Number of times to repeat the keypress"
    },
    "focusElement": {
      "type": "string",
      "required": false,
      "description": "CSS selector to focus before keypress (optional)"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "keyPressed": { "type": "string" }
    }
  },
  "example": {
    "tabId": 1,
    "key": "s",
    "modifiers": ["Control"],
    "repeat": 1
  },
  "errors": [
    "Tab not found: Invalid tab ID",
    "Focus failed: Could not focus element"
  ],
  "permissions": ["scripting", "tabs"]
}
```

---

## Priority 2: Keyboard Shortcuts

### Category: Command Registration & Management

---

### Tool: register-keyboard-shortcut

Register a custom keyboard shortcut using an available manifest command slot. The extension reserves five manifest slots (`shortcut-1`…`shortcut-5`); at most 5 shortcuts can be active at once, and registration fails when slots are full, the name is duplicate, or the shortcut conflicts. The MCP text result reports success, the caller name, and the normalized shortcut; failures return an MCP error result with the reason. Pressing a registered shortcut logs its caller name and slot in the extension console; there is no MCP callback or event parameter in this version.

```json
{
  "name": "register-keyboard-shortcut",
  "description": "Register a custom keyboard shortcut bound to an available manifest command slot",
  "parameters": {
    "name": {
      "type": "string",
      "required": true,
      "description": "Unique name for this shortcut"
    },
    "shortcut": {
      "type": "string",
      "required": true,
      "description": "Keyboard shortcut (e.g., 'Ctrl+Shift+P', 'F12', 'Alt+Left')"
    },
    "description": {
      "type": "string",
      "required": false,
      "description": "Description of what the shortcut does"
    }
  },
  "returns": {
    "type": "string",
    "description": "MCP text result reporting success, the caller name, and the normalized shortcut; failures return an MCP error result with the reason"
  },
  "example": {
    "name": "quick-screenshot",
    "shortcut": "Ctrl+Shift+S",
    "description": "Take a screenshot of current page"
  },
  "errors": [
    "Shortcut already exists: This shortcut is already registered",
    "Invalid shortcut: The shortcut format is invalid",
    "Conflict: Shortcut conflicts with browser or other extension",
    "Slots full: All 5 manifest shortcut slots are in use"
  ],
  "permissions": []
}
```

---

### Tool: list-registered-shortcuts

List all registered keyboard shortcuts. The MCP text result lists only shortcuts actually registered to a manifest slot (no placeholder manifest commands).

```json
{
  "name": "list-registered-shortcuts",
  "description": "Get a list of all registered keyboard shortcuts",
  "parameters": {},
  "returns": {
    "type": "string",
    "description": "MCP text lines with name, shortcut, and description for each shortcut actually registered to a manifest slot (no placeholder manifest commands)"
  },
  "example": {},
  "errors": [],
  "permissions": []
}
```

---

## Priority 3: Advanced Tab Control

### Category: Tab Lifecycle & State Management

---

### Tool: discard-tab

Discard a tab to free memory (unloads tab content).

```json
{
  "name": "discard-tab",
  "description": "Discard a tab to free up memory. The tab remains open but its content is unloaded.",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to discard"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "tabId": { "type": "number" }
    }
  },
  "example": {
    "tabId": 5
  },
  "errors": [
    "Tab not found: Invalid tab ID",
    "Discard failed: Cannot discard the active tab"
  ],
  "permissions": ["tabs"]
}
```

---

### Tool: reload-tab

Reload a tab (with optional cache bypass).

```json
{
  "name": "reload-tab",
  "description": "Reload a browser tab, optionally bypassing the cache",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to reload"
    },
    "bypassCache": {
      "type": "boolean",
      "required": false,
      "default": false,
      "description": "Bypass browser cache when reloading"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "tabId": { "type": "number" }
    }
  },
  "example": {
    "tabId": 1,
    "bypassCache": true
  },
  "errors": [
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["tabs"]
}
```

---

### Tool: duplicate-tab

Create a duplicate of an existing tab.

```json
{
  "name": "duplicate-tab",
  "description": "Create a duplicate of an existing tab",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to duplicate"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "newTabId": { "type": "number" },
      "newTabUrl": { "type": "string" }
    }
  },
  "example": {
    "tabId": 1
  },
  "errors": [
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["tabs"]
}
```

---

### Tool: set-tab-zoom

Set the zoom level for a specific tab.

```json
{
  "name": "set-tab-zoom",
  "description": "Set the zoom level for a specific tab",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to zoom"
    },
    "zoomLevel": {
      "type": "number",
      "required": true,
      "description": "Zoom level (0 = 0%, 1 = 100%, 2 = 200%, 0.5 = 50%)"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "tabId": { "type": "number" },
      "newZoomLevel": { "type": "number" }
    }
  },
  "example": {
    "tabId": 1,
    "zoomLevel": 1.5
  },
  "errors": [
    "Tab not found: Invalid tab ID",
    "Zoom failed: Could not set zoom level"
  ],
  "permissions": ["tabs", "zoom"]
}
```

---

### Tool: get-tab-zoom

Get the current zoom level of a tab.

```json
{
  "name": "get-tab-zoom",
  "description": "Get the current zoom level of a specific tab",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to get zoom level for"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "tabId": { "type": "number" },
      "zoomLevel": { "type": "number" }
    }
  },
  "example": {
    "tabId": 1
  },
  "errors": [
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["tabs", "zoom"]
}
```

---

### Tool: mute-tab

Mute audio in a specific tab.

```json
{
  "name": "mute-tab",
  "description": "Mute audio in a specific tab",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to mute"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "tabId": { "type": "number" }
    }
  },
  "example": {
    "tabId": 1
  },
  "errors": [
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["tabs"]
}
```

---

### Tool: unmute-tab

Unmute audio in a specific tab.

```json
{
  "name": "unmute-tab",
  "description": "Unmute audio in a specific tab",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to unmute"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "tabId": { "type": "number" }
    }
  },
  "example": {
    "tabId": 1
  },
  "errors": [
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["tabs"]
}
```

---

### Tool: navigate-tab-back

Navigate back in browser history for a tab.

```json
{
  "name": "navigate-tab-back",
  "description": "Navigate back in the browser history for a specific tab",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to navigate back"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "newUrl": { "type": "string" }
    }
  },
  "example": {
    "tabId": 1
  },
  "errors": [
    "Tab not found: Invalid tab ID",
    "No history: Cannot go back, at beginning of history"
  ],
  "permissions": ["tabs"]
}
```

---

### Tool: navigate-tab-forward

Navigate forward in browser history for a tab.

```json
{
  "name": "navigate-tab-forward",
  "description": "Navigate forward in the browser history for a specific tab",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to navigate forward"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "newUrl": { "type": "string" }
    }
  },
  "example": {
    "tabId": 1
  },
  "errors": [
    "Tab not found: Invalid tab ID",
    "No history: Cannot go forward, at end of history"
  ],
  "permissions": ["tabs"]
}
```

---

### Tool: print-tab

Print the contents of a tab.

```json
{
  "name": "print-tab",
  "description": "Print the contents of a specific tab",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to print"
    },
    "printOptions": {
      "type": "object",
      "required": false,
      "properties": {
        "silent": { "type": "boolean", "default": false },
        "printBackground": { "type": "boolean", "default": true },
        "landscape": { "type": "boolean", "default": false },
        "pageSize": { "type": "string", "default": "A4" }
      }
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" }
    }
  },
  "example": {
    "tabId": 1,
    "printOptions": {
      "printBackground": true,
      "landscape": true
    }
  },
  "errors": [
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["tabs", "printerProvider"]
}
```

---

### Tool: select-multiple-tabs

Select or activate multiple tabs.

```json
{
  "name": "select-multiple-tabs",
  "description": "Select multiple tabs (useful for batch operations)",
  "parameters": {
    "tabIds": {
      "type": "array",
      "items": { "type": "number" },
      "required": true,
      "description": "Array of tab IDs to select"
    },
    "activeTabId": {
      "type": "number",
      "required": false,
      "description": "Tab to make active among selected tabs"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "selectedCount": { "type": "number" }
    }
  },
  "example": {
    "tabIds": [1, 2, 3],
    "activeTabId": 2
  },
  "errors": [
    "Some tabs not found: One or more tab IDs invalid"
  ],
  "permissions": ["tabs"]
}
```

---

## Priority 4: Window Management

### Category: Browser Window Operations

---

### Tool: create-window

Create a new browser window with optional tabs.

```json
{
  "name": "create-window",
  "description": "Create a new browser window, optionally with tabs",
  "parameters": {
    "urls": {
      "type": "array",
      "items": { "type": "string" },
      "required": false,
      "description": "URLs to open in new tabs (one per tab)"
    },
    "incognito": {
      "type": "boolean",
      "required": false,
      "default": false,
      "description": "Create a private/incognito window"
    },
    "focused": {
      "type": "boolean",
      "required": false,
      "default": true,
      "description": "Focus the new window"
    },
    "left": {
      "type": "number",
      "required": false,
      "description": "Window left position in pixels"
    },
    "top": {
      "type": "number",
      "required": false,
      "description": "Window top position in pixels"
    },
    "width": {
      "type": "number",
      "required": false,
      "default": 1200,
      "description": "Window width in pixels"
    },
    "height": {
      "type": "number",
      "required": false,
      "default": 800,
      "description": "Window height in pixels"
    },
    "type": {
      "type": "string",
      "required": false,
      "enum": ["normal", "popup", "panel", "devtools"],
      "default": "normal",
      "description": "Type of window to create"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "windowId": { "type": "number" },
      "tabIds": { "type": "array", "items": { "type": "number" } }
    }
  },
  "example": {
    "urls": ["https://example.com", "https://news.example.com"],
    "width": 1400,
    "height": 900,
    "focused": true
  },
  "errors": [
    "Invalid URL: One or more URLs are invalid",
    "Permission denied: Cannot create incognito window without permission"
  ],
  "permissions": ["tabs", "windows"]
}
```

---

### Tool: get-window-list

Get a list of all open windows.

```json
{
  "name": "get-window-list",
  "description": "Get a list of all open browser windows",
  "parameters": {
    "windowType": {
      "type": "string",
      "required": false,
      "enum": ["normal", "popup", "panel", "devtools", "app"],
      "description": "Filter by window type"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "windows": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": { "type": "number" },
            "type": { "type": "string" },
            "focused": { "type": "boolean" },
            "top": { "type": "number" },
            "left": { "type": "number" },
            "width": { "type": "number" },
            "height": { "type": "number" },
            "tabs": { "type": "array", "items": { "type": "object" } }
          }
        }
      }
    }
  },
  "example": {
    "windowType": "normal"
  },
  "errors": [],
  "permissions": ["windows", "tabs"]
}
```

---

### Tool: update-window

Update window properties (resize, move, minimize, maximize, focus).

```json
{
  "name": "update-window",
  "description": "Update properties of an existing window",
  "parameters": {
    "windowId": {
      "type": "number",
      "required": true,
      "description": "The ID of the window to update"
    },
    "left": {
      "type": "number",
      "required": false,
      "description": "New left position"
    },
    "top": {
      "type": "number",
      "required": false,
      "description": "New top position"
    },
    "width": {
      "type": "number",
      "required": false,
      "description": "New width"
    },
    "height": {
      "type": "number",
      "required": false,
      "description": "New height"
    },
    "focused": {
      "type": "boolean",
      "required": false,
      "description": "Bring window to front"
    },
    "state": {
      "type": "string",
      "required": false,
      "enum": ["normal", "minimized", "maximized", "fullscreen"],
      "description": "Window state"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "windowId": { "type": "number" }
    }
  },
  "example": {
    "windowId": 1,
    "width": 1920,
    "height": 1080,
    "focused": true
  },
  "errors": [
    "Window not found: Invalid window ID"
  ],
  "permissions": ["windows"]
}
```

---

### Tool: close-window

Close a browser window.

```json
{
  "name": "close-window",
  "description": "Close a browser window",
  "parameters": {
    "windowId": {
      "type": "number",
      "required": true,
      "description": "The ID of the window to close"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" }
    }
  },
  "example": {
    "windowId": 1
  },
  "errors": [
    "Window not found: Invalid window ID",
    "Cannot close: Cannot close the last window"
  ],
  "permissions": ["windows"]
}
```

---

### Tool: move-tab-to-window

Move a tab to a different window.

```json
{
  "name": "move-tab-to-window",
  "description": "Move a tab from its current window to another window",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to move"
    },
    "windowId": {
      "type": "number",
      "required": true,
      "description": "Target window ID"
    },
    "insertIndex": {
      "type": "number",
      "required": false,
      "description": "Position in the new window's tab strip"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "newTabId": { "type": "number" },
      "newWindowId": { "type": "number" }
    }
  },
  "example": {
    "tabId": 5,
    "windowId": 2,
    "insertIndex": 0
  },
  "errors": [
    "Tab not found: Invalid tab ID",
    "Window not found: Invalid window ID"
  ],
  "permissions": ["tabs", "windows"]
}
```

---

## Priority 5: ML API (Local AI)

### Category: Firefox 134+ On-Device Machine Learning

**Note**: These tools require Firefox 134+ and utilize the experimental `trial.ml` API for on-device machine learning. The API may have limited availability and capabilities.

---

### Tool: summarize-page

Generate a summary of the current page content using local ML.

```json
{
  "name": "summarize-page",
  "description": "Generate a summary of the page content using Firefox's on-device ML (Firefox 134+)",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to summarize"
    },
    "maxLength": {
      "type": "number",
      "required": false,
      "default": 500,
      "description": "Maximum length of summary in characters (10-500, default: 500); whole sentences are kept while they fit, a sentence that would overflow is dropped, and only a first sentence longer than the limit is hard-truncated to maxLength characters"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "summary": { "type": "string" },
      "modelUsed": { "type": "string" }
    }
  },
  "example": {
    "tabId": 1,
    "maxLength": 200
  },
  "errors": [
    "Tab not found: Invalid tab ID",
    "ML not available: This Firefox version does not support ML API",
    "Content extraction failed: Could not extract page content",
    "Summarization failed: ML processing failed"
  ],
  "permissions": ["tabs", "trialML"]
}
```

---

### Tool: classify-text

Classify text content into categories using local ML.

```json
{
  "name": "classify-text",
  "description": "Classify text into categories using local ML model",
  "parameters": {
    "text": {
      "type": "string",
      "required": true,
      "description": "Text to classify"
    },
    "categories": {
      "type": "array",
      "items": { "type": "string" },
      "required": true,
      "description": "Possible categories to classify into"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "classification": {
        "type": "object",
        "properties": {
          "category": { "type": "string" },
          "confidence": { "type": "number" }
        }
      }
    }
  },
  "example": {
    "text": "This is a news article about technology",
    "categories": ["news", "sports", "technology", "entertainment"]
  },
  "errors": not available: This [
    "ML Firefox version does not support ML API",
    "Classification failed: ML processing failed"
  ],
  "permissions": ["trialML"]
}
```

---

### Tool: answer-question

Answer a question based on provided context using local ML.

```json
{
  "name": "answer-question",
  "description": "Answer a question based on provided context using local ML",
  "parameters": {
    "context": {
      "type": "string",
      "required": true,
      "description": "Context/background information to answer from"
    },
    "question": {
      "type": "string",
      "required": true,
      "description": "Question to answer"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "answer": { "type": "string" },
      "confidence": { "type": "number" }
    }
  },
  "example": {
    "context": "The meeting is scheduled for 3pm tomorrow in conference room B",
    "question": "When is the meeting?"
  },
  "errors": [
    "ML not available: This Firefox version does not support ML API",
    "Answer failed: ML processing failed"
  ],
  "permissions": ["trialML"]
}
```

---

### Tool: extract-entities

Extract named entities (people, places, organizations, miscellaneous) from text.

```json
{
  "name": "extract-entities",
  "description": "Extract named entities from text using local ML",
  "parameters": {
    "text": {
      "type": "string",
      "required": true,
      "description": "Text to extract entities from"
    },
    "entityTypes": {
      "type": "array",
      "items": { "type": "string" },
      "required": false,
      "description": "Types of entities to extract. ML token classification emits person, location, organization, miscellaneous (PER/LOC/ORG/MISC); date and email are recognized only by the heuristic fallback when ML is unavailable (with an active ML engine, requesting only unsupported types returns an empty entities list)"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "entities": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "text": { "type": "string" },
            "type": { "type": "string" },
            "confidence": { "type": "number" }
          }
        }
      }
    }
  },
  "example": {
    "text": "John Smith visited Paris last week to meet with Microsoft executives",
    "entityTypes": ["person", "location", "organization"]
  },
  "errors": [
    "ML not available: This Firefox version does not support ML API",
    "Extraction failed: ML processing failed"
  ],
  "permissions": ["trialML"]
}
```

---

### Tool: translate-text

Translate text between languages using local ML.

```json
{
  "name": "translate-text",
  "description": "Translate text between languages using local ML",
  "parameters": {
    "text": {
      "type": "string",
      "required": true,
      "description": "Text to translate"
    },
    "sourceLanguage": {
      "type": "string",
      "required": false,
      "description": "Source language code (2-letter m2m100 code, accepted case-insensitively; omit this field for auto-detect)"
    },
    "targetLanguage": {
      "type": "string",
      "required": true,
      "description": "Target language code (2-letter m2m100 code, accepted case-insensitively and normalized to lowercase; e.g., 'en', 'es', 'fr', 'de')"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "translatedText": { "type": "string" },
      "detectedLanguage": { "type": "string" }
    }
  },
  "example": {
    "text": "Hello world",
    "targetLanguage": "es"
  },
  "errors": [
    "ML not available: This Firefox version does not support ML API",
    "Translation failed: ML processing failed",
    "Unsupported language: Language pair not supported"
  ],
  "permissions": ["trialML"]
}
```

---

## Priority 6: Network Monitoring

### Category: HTTP Request/Response Tracking

---

### Tool: start-network-monitoring

Start capturing network requests.

```json
{
  "name": "start-network-monitoring",
  "description": "Start capturing network requests in a tab",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to monitor"
    },
    "filters": {
      "type": "object",
      "required": false,
      "properties": {
        "urlPatterns": {
          "type": "array",
          "items": { "type": "string" },
          "description": "URL patterns to capture (e.g., '*.json', '*://api.*')"
        },
        "resourceTypes": {
          "type": "array",
          "items": { "type": "string" },
          "description": "Resource types to capture (xmlhttprequest, script, image, etc.)"
        }
      }
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "monitoringId": { "type": "string" }
    }
  },
  "example": {
    "tabId": 1,
    "filters": {
      "resourceTypes": ["xmlhttprequest", "fetch"]
    }
  },
  "errors": [
    "Tab not found: Invalid tab ID",
    "Already monitoring: Network monitoring already active for this tab"
  ],
  "permissions": ["webRequest", "webRequestBlocking", "tabs"]
}
```

---

### Tool: stop-network-monitoring

Stop capturing network requests.

```json
{
  "name": "stop-network-monitoring",
  "description": "Stop capturing network requests",
  "parameters": {
    "monitoringId": {
      "type": "string",
      "required": true,
      "description": "The monitoring session ID returned from start-network-monitoring"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" }
    }
  },
  "example": {
    "monitoringId": "abc-123"
  },
  "errors": [
    "Monitoring not found: Invalid monitoring ID"
  ],
  "permissions": ["webRequest"]
}
```

---

### Tool: get-network-logs

Get captured network request logs.

```json
{
  "name": "get-network-logs",
  "description": "Get captured network request logs",
  "parameters": {
    "monitoringId": {
      "type": "string",
      "required": true,
      "description": "The monitoring session ID"
    },
    "limit": {
      "type": "number",
      "required": false,
      "default": 100,
      "description": "Maximum number of requests to return"
    },
    "offset": {
      "type": "number",
      "required": false,
      "default": 0,
      "description": "Offset for pagination"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "requests": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "requestId": { "type": "string" },
            "url": { "type": "string" },
            "method": { "type": "string" },
            "statusCode": { "type": "number" },
            "responseHeaders": { "type": "object" },
            "requestHeaders": { "type": "object" },
            "timestamp": { "type": "number" }
          }
        }
      },
      "total": { "type": "number" }
    }
  },
  "example": {
    "monitoringId": "abc-123",
    "limit": 50
  },
  "errors": [
    "Monitoring not found: Invalid monitoring ID"
  ],
  "permissions": ["webRequest"]
}
```

---

### Tool: clear-network-logs

Clear captured network logs.

```json
{
  "name": "clear-network-logs",
  "description": "Clear captured network request logs",
  "parameters": {
    "monitoringId": {
      "type": "string",
      "required": true,
      "description": "The monitoring session ID to clear"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" }
    }
  },
  "example": {
    "monitoringId": "abc-123"
  },
  "errors": [],
  "permissions": ["webRequest"]
}
```

---

## Priority 7: Scheduled Tasks

### Category: Alarm/Task Scheduling

---

### Tool: create-scheduled-task

Create a scheduled task (alarm) that can trigger actions.

```json
{
  "name": "create-scheduled-task",
  "description": "Create a scheduled task that fires at specified intervals or times",
  "parameters": {
    "name": {
      "type": "string",
      "required": true,
      "description": "Unique name for this task"
    },
    "delayInMinutes": {
      "type": "number",
      "required": false,
      "description": "Delay in minutes before first trigger"
    },
    "periodInMinutes": {
      "type": "number",
      "required": false,
      "description": "Repeat interval in minutes (if not specified, fires once)"
    },
    "when": {
      "type": "number",
      "required": false,
      "description": "Unix timestamp for exact trigger time (alternative to delayInMinutes)"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "taskName": { "type": "string" },
      "scheduledTime": { "type": "number" }
    }
  },
  "example": {
    "name": "refresh-data",
    "delayInMinutes": 5,
    "periodInMinutes": 30
  },
  "errors": [
    "Task already exists: A task with this name already exists",
    "Invalid timing: Must specify either delayInMinutes or when"
  ],
  "permissions": ["alarms"]
}
```

---

### Tool: list-scheduled-tasks

List all scheduled tasks.

```json
{
  "name": "list-scheduled-tasks",
  "description": "Get a list of all scheduled tasks",
  "parameters": {},
  "returns": {
    "type": "object",
    "properties": {
      "tasks": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "name": { "type": "string" },
            "scheduledTime": { "type": "number" },
            "periodInMinutes": { "type": "number" }
          }
        }
      }
    }
  },
  "example": {},
  "errors": [],
  "permissions": ["alarms"]
}
```

---

### Tool: cancel-scheduled-task

Cancel a scheduled task.

```json
{
  "name": "cancel-scheduled-task",
  "description": "Cancel a scheduled task",
  "parameters": {
    "name": {
      "type": "string",
      "required": true,
      "description": "Name of the task to cancel"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" }
    }
  },
  "example": {
    "name": "refresh-data"
  },
  "errors": [
    "Task not found: No task with this name exists"
  ],
  "permissions": ["alarms"]
}
```

---

## Priority 8: Storage & Data

### Category: Extension Local Storage

---

### Tool: get-storage-data

Get data from extension storage.

```json
{
  "name": "get-storage-data",
  "description": "Get data from extension's local or sync storage",
  "parameters": {
    "keys": {
      "type": "array",
      "items": { "type": "string" },
      "required": false,
      "description": "Keys to retrieve (all if not specified)"
    },
    "storageArea": {
      "type": "string",
      "required": false,
      "enum": ["local", "sync", "session"],
      "default": "local",
      "description": "Storage area to use"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "data": { "type": "object" }
    }
  },
  "example": {
    "keys": ["userPreferences", "lastVisited"],
    "storageArea": "local"
  },
  "errors": [],
  "permissions": ["storage"]
}
```

---

### Tool: set-storage-data

Set data in extension storage.

```json
{
  "name": "set-storage-data",
  "description": "Set data in extension's local or sync storage",
  "parameters": {
    "data": {
      "type": "object",
      "required": true,
      "description": "Key-value pairs to store"
    },
    "storageArea": {
      "type": "string",
      "required": false,
      "enum": ["local", "sync", "session"],
      "default": "local",
      "description": "Storage area to use"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" }
    }
  },
  "example": {
    "data": {
      "userPreferences": { "theme": "dark", "language": "en" },
      "lastVisited": "2024-01-15"
    },
    "storageArea": "local"
  },
  "errors": [],
  "permissions": ["storage"]
}
```

---

### Tool: clear-storage-data

Clear data from extension storage.

```json
{
  "name": "clear-storage-data",
  "description": "Clear data from extension storage",
  "parameters": {
    "storageArea": {
      "type": "string",
      "required": false,
      "enum": ["local", "sync", "session"],
      "default": "local",
      "description": "Storage area to clear"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" }
    }
  },
  "example": {
    "storageArea": "local"
  },
  "errors": [],
  "permissions": ["storage"]
}
```

---

## Priority 9: Bookmarks

### Category: Bookmark Management

---

### Tool: create-bookmark

Create a new bookmark.

```json
{
  "name": "create-bookmark",
  "description": "Create a new bookmark",
  "parameters": {
    "url": {
      "type": "string",
      "required": true,
      "description": "URL to bookmark"
    },
    "title": {
      "type": "string",
      "required": false,
      "description": "Bookmark title (uses page title if not provided)"
    },
    "parentId": {
      "type": "string",
      "required": false,
      "description": "Parent folder ID (bookmarks bar if not specified)"
    },
    "index": {
      "type": "number",
      "required": false,
      "description": "Position within parent folder"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "bookmarkId": { "type": "string" }
    }
  },
  "example": {
    "url": "https://example.com",
    "title": "Example Site",
    "parentId": "toolbar_____"
  },
  "errors": [
    "Invalid URL: URL is invalid",
    "Permission denied: Cannot create bookmark in this location"
  ],
  "permissions": ["bookmarks"]
}
```

---

### Tool: get-bookmarks

Get bookmarks from a folder or all bookmarks.

```json
{
  "name": "get-bookmarks",
  "description": "Get bookmarks, optionally from a specific folder",
  "parameters": {
    "parentId": {
      "type": "string",
      "required": false,
      "description": "Folder ID to get bookmarks from (root if not specified)"
    },
    "recursive": {
      "type": "boolean",
      "required": false,
      "default": false,
      "description": "Get nested bookmarks recursively"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "bookmarks": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": { "type": "string" },
            "title": { "type": "string" },
            "url": { "type": "string" },
            "parentId": { "type": "string" },
            "type": { "type": "string" }
          }
        }
      }
    }
  },
  "example": {
    "parentId": "toolbar_____",
    "recursive": true
  },
  "errors": [
    "Folder not found: Invalid parent folder ID"
  ],
  "permissions": ["bookmarks"]
}
```

---

### Tool: search-bookmarks

Search bookmarks by title or URL.

```json
{
  "name": "search-bookmarks",
  "description": "Search bookmarks by title or URL",
  "parameters": {
    "query": {
      "type": "string",
      "required": true,
      "description": "Search query"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "bookmarks": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": { "type": "string" },
            "title": { "type": "string" },
            "url": { "type": "string" }
          }
        }
      }
    }
  },
  "example": {
    "query": "example"
  },
  "errors": [],
  "permissions": ["bookmarks"]
}
```

---

### Tool: update-bookmark

Update an existing bookmark.

```json
{
  "name": "update-bookmark",
  "description": "Update an existing bookmark's properties",
  "parameters": {
    "bookmarkId": {
      "type": "string",
      "required": true,
      "description": "ID of the bookmark to update"
    },
    "title": {
      "type": "string",
      "required": false,
      "description": "New title"
    },
    "url": {
      "type": "string",
      "required": false,
      "description": "New URL"
    },
    "parentId": {
      "type": "string",
      "required": false,
      "description": "New parent folder"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" }
    }
  },
  "example": {
    "bookmarkId": "ABCD1234",
    "title": "New Title",
    "parentId": "menu_____"
  },
  "errors": [
    "Bookmark not found: Invalid bookmark ID"
  ],
  "permissions": ["bookmarks"]
}
```

---

### Tool: delete-bookmark

Delete a bookmark.

```json
{
  "name": "delete-bookmark",
  "description": "Delete a bookmark or folder",
  "parameters": {
    "bookmarkId": {
      "type": "string",
      "required": true,
      "description": "ID of the bookmark to delete"
    },
    "recursive": {
      "type": "boolean",
      "required": false,
      "default": false,
      "description": "Delete children if folder"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" }
    }
  },
  "example": {
    "bookmarkId": "ABCD1234",
    "recursive": true
  },
  "errors": [
    "Bookmark not found: Invalid bookmark ID"
  ],
  "permissions": ["bookmarks"]
}
```

---

## Priority 10: Downloads

### Category: Download Management

---

### Tool: download-file

Initiate a file download.

```json
{
  "name": "download-file",
  "description": "Start a file download",
  "parameters": {
    "url": {
      "type": "string",
      "required": true,
      "description": "URL to download"
    },
    "filename": {
      "type": "string",
      "required": false,
      "description": "Filename to save as"
    },
    "saveAs": {
      "type": "boolean",
      "required": false,
      "default": false,
      "description": "Show save dialog"
    },
    "conflictAction": {
      "type": "string",
      "required": false,
      "enum": ["uniquify", "overwrite", "prompt"],
      "default": "uniquify",
      "description": "Action if file exists"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "downloadId": { "type": "number" }
    }
  },
  "example": {
    "url": "https://example.com/file.pdf",
    "filename": "document.pdf",
    "conflictAction": "uniquify"
  },
  "errors": [
    "Invalid URL: URL is invalid or unsupported",
    "Permission denied: Cannot download to this location"
  ],
  "permissions": ["downloads", "downloads.open"]
}
```

---

### Tool: get-downloads

Get list of downloads.

```json
{
  "name": "get-downloads",
  "description": "Get list of downloads",
  "parameters": {
    "query": {
      "type": "object",
      "required": false,
      "properties": {
        "startedBefore": { "type": "number" },
        "startedAfter": { "type": "number" },
        "endedBefore": { "type": "number" },
        "endedAfter": { "type": "number" },
        "limit": { "type": "number", "default": 100 }
      }
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "downloads": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": { "type": "number" },
            "url": { "type": "string" },
            "filename": { "type": "string" },
            "state": { "type": "string" },
            "progress": { "type": "number" },
            "totalBytes": { "type": "number" },
            "bytesReceived": { "type": "number" }
          }
        }
      }
    }
  },
  "example": {
    "query": { "limit": 50 }
  },
  "errors": [],
  "permissions": ["downloads"]
}
```

---

### Tool: cancel-download

Cancel an active download.

```json
{
  "name": "cancel-download",
  "description": "Cancel an active download",
  "parameters": {
    "downloadId": {
      "type": "number",
      "required": true,
      "description": "ID of the download to cancel"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" }
    }
  },
  "example": {
    "downloadId": 123
  },
  "errors": [
    "Download not found: Invalid download ID"
  ],
  "permissions": ["downloads"]
}
```

---

### Tool: open-download

Open a downloaded file.

```json
{
  "name": "open-download",
  "description": "Open a downloaded file with its default application",
  "parameters": {
    "downloadId": {
      "type": "number",
      "required": true,
      "description": "ID of the downloaded file"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" }
    }
  },
  "example": {
    "downloadId": 123
  },
  "errors": [
    "Download not found: Invalid download ID",
    "File not found: The downloaded file no longer exists"
  ],
  "permissions": ["downloads", "downloads.open"]
}
```

---

## Priority 11: Cookies

### Category: Cookie Management

---

### Tool: get-cookies

Get cookies for a specific domain or all cookies.

```json
{
  "name": "get-cookies",
  "description": "Get cookies for a domain or all cookies",
  "parameters": {
    "url": {
      "type": "string",
      "required": false,
      "description": "Domain to get cookies for (all cookies if not specified)"
    },
    "name": {
      "type": "string",
      "required": false,
      "description": "Specific cookie name to retrieve"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "cookies": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "name": { "type": "string" },
            "value": { "type": "string" },
            "domain": { "type": "string" },
            "path": { "type": "string" },
            "secure": { "type": "boolean" },
            "httpOnly": { "type": "boolean" },
            "expirationDate": { "type": "number" }
          }
        }
      }
    }
  },
  "example": {
    "url": "https://example.com"
  },
  "errors": [],
  "permissions": ["cookies"]
}
```

---

### Tool: set-cookie

Set a cookie.

```json
{
  "name": "set-cookie",
  "description": "Set a cookie",
  "parameters": {
    "url": {
      "type": "string",
      "required": true,
      "description": "Domain for the cookie"
    },
    "name": {
      "type": "string",
      "required": true,
      "description": "Cookie name"
    },
    "value": {
      "type": "string",
      "required": true,
      "description": "Cookie value"
    },
    "domain": {
      "type": "string",
      "required": false,
      "description": "Cookie domain"
    },
    "path": {
      "type": "string",
      "required": false,
      "default": "/",
      "description": "Cookie path"
    },
    "secure": {
      "type": "boolean",
      "required": false,
      "default": false,
      "description": "Secure cookie flag"
    },
    "httpOnly": {
      "type": "boolean",
      "required": false,
      "default": false,
      "description": "HttpOnly flag"
    },
    "expirationDate": {
      "type": "number",
      "required": false,
      "description": "Unix timestamp for expiration"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" }
    }
  },
  "example": {
    "url": "https://example.com",
    "name": "session_id",
    "value": "abc123",
    "expirationDate": 1735689600
  },
  "errors": [
    "Invalid URL: Invalid domain"
  ],
  "permissions": ["cookies"]
}
```

---

### Tool: delete-cookie

Delete a cookie.

```json
{
  "name": "delete-cookie",
  "description": "Delete a specific cookie",
  "parameters": {
    "url": {
      "type": "string",
      "required": true,
      "description": "Domain of the cookie"
    },
    "name": {
      "type": "string",
      "required": true,
      "description": "Cookie name to delete"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" }
    }
  },
  "example": {
    "url": "https://example.com",
    "name": "session_id"
  },
  "errors": [
    "Cookie not found: No cookie with this name"
  ],
  "permissions": ["cookies"]
}
```

---

## Priority 12: Advanced Content Extraction

### Category: Structured Data Extraction

---

### Tool: extract-structured-data

Extract structured data from JSON-LD, Schema.org, or microdata.

```json
{
  "name": "extract-structured-data",
  "description": "Extract structured data (JSON-LD, Schema.org, microdata) from a page",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to extract from"
    },
    "schemaTypes": {
      "type": "array",
      "items": { "type": "string" },
      "required": false,
      "description": "Schema types to extract (e.g., 'Product', 'Article', 'Person')"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "structuredData": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "type": { "type": "string" },
            "data": { "type": "object" },
            "format": { "type": "string", "enum": ["json-ld", "microdata", "rdfa"] }
          }
        }
      }
    }
  },
  "example": {
    "tabId": 1,
    "schemaTypes": ["Product", "Article"]
  },
  "errors": [
    "Tab not found: Invalid tab ID",
    "No structured data found: Page contains no structured data"
  ],
  "permissions": ["scripting", "tabs"]
}
```

---

### Tool: extract-all-links

Extract all links from a page.

```json
{
  "name": "extract-all-links",
  "description": "Extract all links from a page with metadata",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to extract from"
    },
    "filterHttps": {
      "type": "boolean",
      "required": false,
      "default": true,
      "description": "Filter to only HTTPS links"
    },
    "deduplicate": {
      "type": "boolean",
      "required": false,
      "default": true,
      "description": "Remove duplicate URLs"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "links": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "url": { "type": "string" },
            "text": { "type": "string" },
            "title": { "type": "string" },
            "rel": { "type": "string" },
            "target": { "type": "string" }
          }
        }
      },
      "count": { "type": "number" }
    }
  },
  "example": {
    "tabId": 1,
    "filterHttps": true,
    "deduplicate": true
  },
  "errors": [
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["scripting", "tabs"]
}
```

---

### Tool: extract-all-images

Extract all images from a page.

```json
{
  "name": "extract-all-images",
  "description": "Extract all images from a page with metadata",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to extract from"
    },
    "includeInline": {
      "type": "boolean",
      "required": false,
      "default": true,
      "description": "Include inline images (data URIs)"
    },
    "minWidth": {
      "type": "number",
      "required": false,
      "description": "Minimum image width filter"
    },
    "minHeight": {
      "type": "number",
      "required": false,
      "description": "Minimum image height filter"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "images": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "src": { "type": "string" },
            "alt": { "type": "string" },
            "width": { "type": "number" },
            "height": { "type": "number" },
            "title": { "type": "string" }
          }
        }
      },
      "count": { "type": "number" }
    }
  },
  "example": {
    "tabId": 1,
    "includeInline": false,
    "minWidth": 100
  },
  "errors": [
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["scripting", "tabs"]
}
```

---

### Tool: extract-forms

Extract all forms from a page.

```json
{
  "name": "extract-forms",
  "description": "Extract all forms from a page with their fields",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to extract from"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "forms": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": { "type": "string" },
            "action": { "type": "string" },
            "method": { "type": "string" },
            "fields": {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "name": { "type": "string" },
                  "type": { "type": "string" },
                  "label": { "type": "string" },
                  "required": { "type": "boolean" },
                  "options": { "type": "array", "items": { "type": "string" } }
                }
              }
            }
          }
        }
      },
      "count": { "type": "number" }
    }
  },
  "example": {
    "tabId": 1
  },
  "errors": [
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["scripting", "tabs"]
}
```

---

### Tool: extract-tables

Extract all tables from a page.

```json
{
  "name": "extract-tables",
  "description": "Extract all tables from a page as structured data",
  "parameters": {
    "tabId": {
      "type": "number",
      "required": true,
      "description": "The ID of the tab to extract from"
    },
    "includeHeaders": {
      "type": "boolean",
      "required": false,
      "default": true,
      "description": "Include table headers as column names"
    }
  },
  "returns": {
    "type": "object",
    "properties": {
      "success": { "type": "boolean" },
      "tables": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": { "type": "string" },
            "caption": { "type": "string" },
            "headers": { "type": "array", "items": { "type": "string" } },
            "rows": {
              "type": "array",
              "items": { "type": "array", "items": { "type": "string" } }
            }
          }
        }
      },
      "count": { "type": "number" }
    }
  },
  "example": {
    "tabId": 1,
    "includeHeaders": true
  },
  "errors": [
    "Tab not found: Invalid tab ID"
  ],
  "permissions": ["scripting", "tabs"]
}
```

---

## Permission Manifest

### Complete manifest.json Permissions List

```json
{
  "manifest_version": 2,
  "permissions": [
    "tabs",
    "tabGroups",
    "history",
    "storage",
    "scripting",
    "commands",
    "windows",
    "alarms",
    "bookmarks",
    "downloads",
    "cookies",
    "webRequest",
    "webRequestBlocking",
    "zoom",
    "printerProvider"
  ],
  "optional_permissions": [
    "*://*/*",
    "find",
    "downloads.open",
    "activeTab",
    "trialML"
  ],
  "host_permissions": [
    "*://*/*"
  ]
}
```

### Required Permissions by Category

| Category | Required Permissions |
|----------|---------------------|
| Scripting API | `scripting`, `tabs`, host permissions |
| Keyboard Shortcuts | None (`commands` is a top-level manifest key, not a permission) |
| Advanced Tab Control | `tabs`, `zoom` |
| Window Management | `windows`, `tabs` |
| ML API | `trialML` (optional); `tabs` for summarize-page |
| Network Monitoring | `webRequest`, `webRequestBlocking`, `tabs` |
| Scheduled Tasks | `alarms` |
| Storage & Data | `storage` |
| Bookmarks | `bookmarks` |
| Downloads | `downloads`, `downloads.open` |
| Cookies | `cookies` |
| Advanced Content Extraction | `scripting`, `tabs` |

---

## Implementation Notes

### Architecture Patterns

1. **Command Pattern**: Each MCP tool maps to a command sent via WebSocket
2. **Message Types**: Extend `ServerMessageRequest` and `ExtensionMessage` unions
3. **Permission Checks**: Add checks in `extension-config.ts` COMMAND_TO_TOOL_ID mapping

### File Structure Changes

```
mcp-server/
├── server.ts              # Add new tool definitions
├── browser-api.ts         # Add new API methods for commands
├── types/
│   ├── scripting.ts       # New: Scripting API types
│   ├── windows.ts         # New: Window management types
│   ├── downloads.ts       # New: Download types
│   └── ...

common/
├── server-messages.ts     # Add new ServerMessage types
├── extension-messages.ts  # Add new ExtensionMessage types

firefox-extension/
├── message-handler.ts     # Add new command handlers
├── background.ts          # Add new background listeners
├── extension-config.ts    # Add tool definitions
└── manifest.json          # Update permissions
```

### Error Handling

- All commands should handle timeout scenarios (default: 10s for long-running operations)
- Use consistent error message format across all tools
- Include correlation ID in all error responses

### Security Considerations

1. **Permission Gating**: All new tools require user permission configuration
2. **Host Permissions**: Many tools require host permissions for specific domains
3. **Audit Logging**: All tool executions should be logged
4. **Input Validation**: Sanitize all CSS selectors and URLs

---

## Usage Patterns

### Common Workflows

#### 1. Form Automation
```
get-tab-content → fill-input → click-element → get-tab-content (verify)
```

#### 2. Data Extraction Pipeline
```
extract-all-links → extract-element-text (multiple) → extract-structured-data
```

#### 3. Tab Session Management
```
get-list-of-open-tabs → discard-tab (unused) → create-window (new workspace)
```

#### 4. Network Debugging
```
start-network-monitoring → navigate-tab-back → get-network-logs → stop-network-monitoring
```

#### 5. Bookmark Sync Workflow
```
search-bookmarks → create-bookmark → get-bookmarks (verify)
```

#### 6. Download Management
```
download-file → get-downloads (track progress) → open-download (when complete)
```

#### 7. Page Analysis with ML
```
get-tab-content → summarize-page → extract-entities → classify-text
```

---

## Implementation Priority Recommendation

| Phase | Tools | Rationale |
|-------|-------|-----------|
| Phase 1 | Scripting API (8) | Core automation - highest value |
| Phase 2 | Advanced Tab Control (12) | Improves browser management |
| Phase 3 | Window Management (5) | Workspace organization |
| Phase 4 | Storage & Data (3) | Foundation for persistence |
| Phase 5 | Bookmarks (5) | Common use case |
| Phase 6 | Downloads (4) | File handling |
| Phase 7 | Cookies (3) | Session management |
| Phase 8 | Network Monitoring (4) | Debugging |
| Phase 9 | Scheduled Tasks (3) | Automation |
| Phase 10 | Keyboard Shortcuts (2) | Quick actions |
| Phase 11 | Advanced Content Extraction (5) | Data harvesting |
| Phase 12 | ML API (5) | Firefox 134+ only, experimental |

---

## Document Version

- **Version**: 1.0
- **Created**: 2024
- **Status**: Specification for Implementation
