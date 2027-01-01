# Browser Control MCP - API Reference

**Version:** 1.6.0

The Browser Control MCP (Model Context Protocol) server enables AI assistants like Claude to control a Firefox browser through a WebSocket connection to a Firefox extension. This provides comprehensive browser automation capabilities including tab management, content extraction, downloads, bookmarks, cookies, and more.

---

## Overview

### Communication Protocol

The MCP server communicates with Claude Code via **JSON-RPC over stdio** using the Model Context Protocol SDK. The server acts as an MCP server that receives tool call requests and returns results.

Internal communication between the MCP server and the Firefox extension occurs via **WebSocket** on a configurable port (default: 8089).

```
Claude Code <---> MCP Server <---> WebSocket <---> Firefox Extension <---> Browser
```

### Authentication

All WebSocket communication between the MCP server and Firefox extension is authenticated using HMAC-SHA256 signatures. The extension must be configured with a shared secret via the `EXTENSION_SECRET` environment variable.

### Tool Naming Convention

All MCP tools follow the naming convention `mcp_browser_<action>` or simply `<action>` depending on the context. In the MCP protocol, tools are invoked by their name as defined in the server (e.g., `open-browser-tab`, `click-element`, etc.).

---

## Common Types

### BrowserTab

Represents a browser tab.

| Field | Type | Description |
|-------|------|-------------|
| `id` | number | Unique tab identifier |
| `url` | string | Current URL of the tab |
| `title` | string | Page title |
| `lastAccessed` | number | Unix timestamp of last access |

### BrowserWindow

Represents a browser window.

| Field | Type | Description |
|-------|------|-------------|
| `id` | number | Unique window identifier |
| `title` | string | Window title |
| `url` | string | Active tab URL |
| `focused` | boolean | Whether window has focus |
| `top` | number | Y position in pixels |
| `left` | number | X position in pixels |
| `width` | number | Window width in pixels |
| `height` | number | Window height in pixels |
| `tabs` | BrowserTab[] | Array of tabs (when populated) |

### BookmarkNode

Represents a bookmark or folder.

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | Unique bookmark identifier |
| `title` | string | Bookmark/title of folder |
| `url` | string? | URL (null for folders) |
| `parentId` | string? | Parent folder ID |
| `index` | number | Position in parent |
| `dateAdded` | number | Creation timestamp |
| `type` | "bookmark" \| "folder" | Node type |
| `children` | BookmarkNode[] | Child nodes |

### DownloadInfo

Represents a download item.

| Field | Type | Description |
|-------|------|-------------|
| `id` | number | Unique download ID |
| `url` | string | Source URL |
| `filename` | string | Local filename |
| `state` | "in_progress" \| "interrupted" \| "complete" | Download state |
| `bytesReceived` | number | Bytes downloaded |
| `totalBytes` | number | Total file size |
| `startTime` | string | Start timestamp (ISO) |
| `endTime` | string? | Completion timestamp |
| `exists` | boolean? | Whether file exists |

### CookieInfo

Represents an HTTP cookie.

| Field | Type | Description |
|-------|------|-------------|
| `name` | string | Cookie name |
| `value` | string | Cookie value |
| `domain` | string | Domain attribute |
| `path` | string | Path attribute |
| `secure` | boolean | Secure flag |
| `httpOnly` | boolean | HTTP-only flag |
| `sameSite` | "no_restriction" \| "lax" \| "strict" | SameSite policy |
| `expirationDate` | number? | Expiration (Unix timestamp) |
| `storeId` | string | Cookie store ID |

### NetworkLog

Represents a captured network request.

| Field | Type | Description |
|-------|------|-------------|
| `requestId` | string | Unique request identifier |
| `url` | string | Request URL |
| `method` | string | HTTP method |
| `statusCode` | number? | Response status code |
| `requestHeaders` | Record<string, string> | Request headers |
| `responseHeaders` | Record<string, string> | Response headers |
| `timestamp` | number | Request timestamp |
| `resourceType` | string? | Resource type |

### TableData

Represents extracted table data.

| Field | Type | Description |
|-------|------|-------------|
| `headers` | string[] | Column headers |
| `rows` | string[][] | Table rows |
| `caption` | string? | Table caption |

### FormData

Represents an extracted form.

| Field | Type | Description |
|-------|------|-------------|
| `action` | string? | Form action URL |
| `method` | string? | HTTP method |
| `fields` | FormField[] | Form fields |

### LinkData

Represents an extracted link.

| Field | Type | Description |
|-------|------|-------------|
| `href` | string | Link URL |
| `text` | string | Link text |
| `title` | string? | Link title |
| `isExternal` | boolean? | Whether link is external |

### ImageData

Represents an extracted image.

| Field | Type | Description |
|-------|------|-------------|
| `src` | string | Image source URL |
| `alt` | string? | Alt text |
| `width` | number? | Image width |
| `height` | number? | Image height |
| `title` | string? | Image title |

### Response Format

All tool responses follow the MCP response format:

```json
{
  "content": [
    {
      "type": "text",
      "text": "Response message",
      "isError": false
    }
  ]
}
```

### Error Responses

Errors are returned as text content with `isError: true`:

```json
{
  "content": [
    {
      "type": "text",
      "text": "Error: Description of what went wrong",
      "isError": true
    }
  ]
}
```

---

## Tool Reference by Category

### 1. Tab Management

#### open-browser-tab

Open a new browser tab with the specified URL.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `url` | string | Yes | URL to open in the new tab |

**Response:** Text confirmation with tab ID

**Example:**
```json
// Request
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "open-browser-tab",
    "arguments": {
      "url": "https://example.com"
    }
  }
}

// Response
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [{
      "type": "text",
      "text": "https://example.com opened in tab id 42"
    }]
  }
}
```

**Errors:**
- Invalid URL format

---

#### close-browser-tabs

Close browser tabs by their IDs.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabIds` | number[] | Yes | Array of tab IDs to close |

**Response:** Text confirmation

**Example:**
```json
{
  "params": {
    "name": "close-browser-tabs",
    "arguments": {
      "tabIds": [42, 43, 44]
    }
  }
}
```

---

#### get-list-of-open-tabs

Get the list of open tabs with pagination support.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `offset` | number | No | Starting index (default: 0) |
| `limit` | number | No | Max tabs to return (default: 100, max: 500) |

**Response:** List of tabs with IDs, URLs, titles, and last accessed times

**Example:**
```json
{
  "params": {
    "name": "get-list-of-open-tabs",
    "arguments": {
      "offset": 0,
      "limit": 10
    }
  }
}
```

---

#### get-tab-web-content

Get full text content and links from a webpage by tab ID. Supports pagination for large documents.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID to extract content from |
| `offset` | number | No | Character offset for pagination (default: 0) |

**Response:** Full text content, links array, and truncation hints if applicable

**Example:**
```json
{
  "params": {
    "name": "get-tab-web-content",
    "arguments": {
      "tabId": 42,
      "offset": 0
    }
  }
}
```

**Notes:**
- The tool returns all page text content along with extracted links
- For large pages, use the `offset` parameter to retrieve content in chunks
- A hint is included when content is truncated, suggesting the next offset value

---

#### reorder-browser-tabs

Change the order of open browser tabs.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabOrder` | number[] | Yes | Array of tab IDs in desired order |

**Response:** Confirmation with new tab order

**Example:**
```json
{
  "params": {
    "name": "reorder-browser-tabs",
    "arguments": {
      "tabOrder": [3, 1, 2, 4]
    }
  }
}
```

---

#### find-highlight-in-browser-tab

Find and highlight text in a browser tab.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID to search in |
| `queryPhrase` | string | Yes | Text to find and highlight |

**Response:** Number of matches found and highlighted

**Example:**
```json
{
  "params": {
    "name": "find-highlight-in-browser-tab",
    "arguments": {
      "tabId": 42,
      "queryPhrase": "documentation"
    }
  }
}
```

---

#### group-browser-tabs

Organize tabs into a new tab group.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabIds` | number[] | Yes | Array of tab IDs to group |
| `isCollapsed` | boolean | No | Whether group is collapsed (default: false) |
| `groupColor` | string | No | Color: grey, blue, red, yellow, green, pink, purple, cyan, orange (default: grey) |
| `groupTitle` | string | No | Title for the group (default: "New Group") |

**Response:** Confirmation with group ID

**Example:**
```json
{
  "params": {
    "name": "group-browser-tabs",
    "arguments": {
      "tabIds": [1, 2, 3],
      "isCollapsed": false,
      "groupColor": "blue",
      "groupTitle": "Research"
    }
  }
}
```

---

#### discard-tab

Discard a tab to free up memory. The tab will be reloaded when selected.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID to discard |

**Response:** Success/failure confirmation

**Example:**
```json
{
  "params": {
    "name": "discard-tab",
    "arguments": {
      "tabId": 42
    }
  }
}
```

---

#### reload-tab

Reload a browser tab.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID to reload |
| `bypassCache` | boolean | No | Bypass cache when reloading |

**Response:** Success confirmation

**Example:**
```json
{
  "params": {
    "name": "reload-tab",
    "arguments": {
      "tabId": 42,
      "bypassCache": true
    }
  }
}
```

---

#### duplicate-tab

Duplicate a browser tab.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID to duplicate |

**Response:** New tab ID

**Example:**
```json
{
  "params": {
    "name": "duplicate-tab",
    "arguments": {
      "tabId": 42
    }
  }
}
```

---

#### set-tab-zoom

Set zoom level for a browser tab.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |
| `zoomFactor` | number | Yes | Zoom factor (0.1 = 10%, 1.0 = 100%, 5.0 = 500%) |

**Response:** Success confirmation with zoom level

**Example:**
```json
{
  "params": {
    "name": "set-tab-zoom",
    "arguments": {
      "tabId": 42,
      "zoomFactor": 1.5
    }
  }
}
```

**Constraints:** Zoom factor must be between 0.1 and 5.0

---

#### get-tab-zoom

Get zoom level for a browser tab.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |

**Response:** Current zoom level as percentage

**Example:**
```json
{
  "params": {
    "name": "get-tab-zoom",
    "arguments": {
      "tabId": 42
    }
  }
}
```

---

#### mute-tab

Mute audio in a browser tab.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID to mute |

**Response:** Success confirmation

**Example:**
```json
{
  "params": {
    "name": "mute-tab",
    "arguments": {
      "tabId": 42
    }
  }
}
```

---

#### unmute-tab

Unmute audio in a browser tab.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID to unmute |

**Response:** Success confirmation

**Example:**
```json
{
  "params": {
    "name": "unmute-tab",
    "arguments": {
      "tabId": 42
    }
  }
}
```

---

#### navigate-tab-back

Navigate back in browser history.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |

**Response:** Success confirmation

**Example:**
```json
{
  "params": {
    "name": "navigate-tab-back",
    "arguments": {
      "tabId": 42
    }
  }
}
```

---

#### navigate-tab-forward

Navigate forward in browser history.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |

**Response:** Success confirmation

**Example:**
```json
{
  "params": {
    "name": "navigate-tab-forward",
    "arguments": {
      "tabId": 42
    }
  }
}
```

---

#### print-tab

Print a browser tab.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID to print |
| `printOptions` | object | No | Print configuration |
| `printOptions.silent` | boolean | No | Print silently without dialog |
| `printOptions.printBackground` | boolean | No | Print background colors |
| `printOptions.horizontal` | boolean | No | Use horizontal layout |
| `printOptions.shrinkToFit` | boolean | No | Shrink content to fit page |
| `printOptions.scope` | "content" \| "selection" | No | Print scope |

**Response:** Success confirmation

**Example:**
```json
{
  "params": {
    "name": "print-tab",
    "arguments": {
      "tabId": 42,
      "printOptions": {
        "silent": true,
        "printBackground": true
      }
    }
  }
}
```

---

#### select-multiple-tabs

Select multiple tabs for multi-tab operations.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabIds` | number[] | Yes | Array of tab IDs to select |
| `activeTabId` | number | No | Tab to make active |

**Response:** Success confirmation

**Example:**
```json
{
  "params": {
    "name": "select-multiple-tabs",
    "arguments": {
      "tabIds": [1, 2, 3],
      "activeTabId": 2
    }
  }
}
```

---

### 2. Window Management

#### create-window

Create a new browser window.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `url` | string[] | No | URLs to open in the new window |
| `width` | number | No | Window width in pixels |
| `height` | number | No | Window height in pixels |
| `left` | number | No | Window left position in pixels |
| `top` | number | No | Window top position in pixels |
| `focused` | boolean | No | Focus the new window |
| `incognito` | boolean | No | Open in private/incognito mode |
| `type` | "normal" \| "popup" | No | Window type |

**Response:** Window ID and array of tab IDs

**Example:**
```json
{
  "params": {
    "name": "create-window",
    "arguments": {
      "url": ["https://example.com"],
      "width": 1024,
      "height": 768,
      "focused": true
    }
  }
}
```

---

#### get-window-list

Get list of browser windows.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `populate` | boolean | No | Include tabs in each window |
| `windowTypes` | string[] | No | Filter by window types (normal, popup, etc.) |

**Response:** Array of windows with their properties

**Example:**
```json
{
  "params": {
    "name": "get-window-list",
    "arguments": {
      "populate": true
    }
  }
}
```

---

#### update-window

Update browser window properties.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `windowId` | number | Yes | The window ID to update |
| `left` | number | No | New left position in pixels |
| `top` | number | No | New top position in pixels |
| `width` | number | No | New width in pixels |
| `height` | number | No | New height in pixels |
| `focused` | boolean | No | Focus the window |
| `state` | "normal" \| "minimized" \| "maximized" \| "fullscreen" | No | Window state |

**Response:** Success confirmation

**Example:**
```json
{
  "params": {
    "name": "update-window",
    "arguments": {
      "windowId": 1,
      "width": 1280,
      "height": 800,
      "state": "maximized"
    }
  }
}
```

---

#### close-window

Close a browser window.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `windowId` | number | Yes | The window ID to close |

**Response:** Success confirmation

**Example:**
```json
{
  "params": {
    "name": "close-window",
    "arguments": {
      "windowId": 1
    }
  }
}
```

---

#### move-tab-to-window

Move a tab to a different window.

**Permissions:** `tabs`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID to move |
| `windowId` | number | Yes | The target window ID |
| `index` | number | No | Position in the new window's tab strip |

**Response:** Success confirmation

**Example:**
```json
{
  "params": {
    "name": "move-tab-to-window",
    "arguments": {
      "tabId": 42,
      "windowId": 1,
      "index": 0
    }
  }
}
```

---

### 3. Content Extraction - Basic

#### get-recent-browser-history

Get recent browser history entries.

**Permissions:** `history`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `searchQuery` | string | No | Filter by query string |

**Response:** Array of history items with URLs, titles, and visit times

**Example:**
```json
{
  "params": {
    "name": "get-recent-browser-history",
    "arguments": {
      "searchQuery": "example"
    }
  }
}
```

---

### 4. Content Extraction - Scripting

#### click-element

Click an element in a browser tab by CSS selector.

**Permissions:** `scripting`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |
| `selector` | string | Yes | CSS selector for the element |
| `waitForNavigation` | boolean | No | Wait for navigation after click |

**Response:** Success/failure confirmation

**Example:**
```json
{
  "params": {
    "name": "click-element",
    "arguments": {
      "tabId": 42,
      "selector": "#submit-button",
      "waitForNavigation": true
    }
  }
}
```

---

#### fill-input

Fill an input field by CSS selector.

**Permissions:** `scripting`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |
| `selector` | string | Yes | CSS selector for the input |
| `value` | string | Yes | Value to fill |
| `clearFirst` | boolean | No | Clear input before filling |

**Response:** Success/failure confirmation

**Example:**
```json
{
  "params": {
    "name": "fill-input",
    "arguments": {
      "tabId": 42,
      "selector": "input[name='username']",
      "value": "johndoe",
      "clearFirst": true
    }
  }
}
```

---

#### scroll-to-element

Scroll an element into view.

**Permissions:** `scripting`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |
| `selector` | string | Yes | CSS selector for the element |
| `scrollPosition` | "start" \| "center" \| "end" \| "nearest" | No | Position to align element |
| `smoothScroll` | boolean | No | Enable smooth scrolling |

**Response:** Success/failure confirmation

**Example:**
```json
{
  "params": {
    "name": "scroll-to-element",
    "arguments": {
      "tabId": 42,
      "selector": "#footer",
      "scrollPosition": "start",
      "smoothScroll": true
    }
  }
}
```

---

#### execute-script

Execute custom JavaScript in a browser tab.

**Permissions:** `scripting`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |
| `script` | string | Yes | JavaScript code to execute |
| `args` | any[] | No | Arguments to pass to script |

**Response:** Script execution result

**Example:**
```json
{
  "params": {
    "name": "execute-script",
    "arguments": {
      "tabId": 42,
      "script": "return document.title;",
      "args": []
    }
  }
}
```

**Notes:**
- The script runs in the context of the page
- Return values are serialized to JSON

---

#### highlight-element

Highlight an element temporarily.

**Permissions:** `scripting`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |
| `selector` | string | Yes | CSS selector for the element |
| `color` | string | No | Highlight color (e.g., 'red', '#ff0000') |
| `duration` | number | No | Duration in ms (default: 2000) |

**Response:** Success/failure confirmation

**Example:**
```json
{
  "params": {
    "name": "highlight-element",
    "arguments": {
      "tabId": 42,
      "selector": ".important",
      "color": "yellow",
      "duration": 3000
    }
  }
}
```

---

#### extract-element-text

Extract text content from elements.

**Permissions:** `scripting`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |
| `selector` | string | Yes | CSS selector for elements |
| `multiple` | boolean | No | Extract from multiple elements |

**Response:** Array of text strings

**Example:**
```json
{
  "params": {
    "name": "extract-element-text",
    "arguments": {
      "tabId": 42,
      "selector": "h2",
      "multiple": true
    }
  }
}
```

---

#### extract-element-attribute

Extract attribute values from elements.

**Permissions:** `scripting`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |
| `selector` | string | Yes | CSS selector for elements |
| `attribute` | string | Yes | Attribute name to extract |
| `multiple` | boolean | No | Extract from multiple elements |

**Response:** Array of attribute values

**Example:**
```json
{
  "params": {
    "name": "extract-element-attribute",
    "arguments": {
      "tabId": 42,
      "selector": "a",
      "attribute": "href",
      "multiple": true
    }
  }
}
```

---

#### simulate-keypress

Simulate keyboard key press.

**Permissions:** `scripting`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |
| `key` | string | Yes | Key to press (e.g., 'Enter', 'Escape', 'a') |
| `modifiers` | ("ctrl" \| "alt" \| "shift" \| "meta")[] | No | Modifier keys to hold |
| `focusElement` | string | No | CSS selector to focus first |

**Response:** Success/failure confirmation

**Example:**
```json
{
  "params": {
    "name": "simulate-keypress",
    "arguments": {
      "tabId": 42,
      "key": "Enter",
      "modifiers": ["ctrl"],
      "focusElement": "input[type='text']"
    }
  }
}
```

---

### 5. Content Extraction - Advanced

#### extract-tables

Extract table data from web pages.

**Permissions:** `scripting`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |
| `selector` | string | No | CSS selector for specific tables |

**Response:** Array of tables with headers, rows, and captions

**Example:**
```json
{
  "params": {
    "name": "extract-tables",
    "arguments": {
      "tabId": 42,
      "selector": "table.data"
    }
  }
}
```

---

#### extract-forms

Extract form structure and values.

**Permissions:** `scripting`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |
| `selector` | string | No | CSS selector for specific forms |

**Response:** Array of forms with action, method, and fields

**Example:**
```json
{
  "params": {
    "name": "extract-forms",
    "arguments": {
      "tabId": 42
    }
  }
}
```

---

#### extract-links

Extract all links from a page.

**Permissions:** `scripting`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |
| `selector` | string | No | CSS selector for specific container |

**Response:** Array of links with href, text, title, and external status

**Example:**
```json
{
  "params": {
    "name": "extract-links",
    "arguments": {
      "tabId": 42,
      "selector": "nav a"
    }
  }
}
```

---

#### extract-images

Extract image information.

**Permissions:** `scripting`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |
| `selector` | string | No | CSS selector for specific container |

**Response:** Array of images with src, alt, dimensions, and title

**Example:**
```json
{
  "params": {
    "name": "extract-images",
    "arguments": {
      "tabId": 42,
      "selector": ".gallery img"
    }
  }
}
```

---

#### extract-structured-data

Extract JSON-LD and microdata structured data.

**Permissions:** `scripting`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID |

**Response:** Array of structured data with type and parsed data

**Example:**
```json
{
  "params": {
    "name": "extract-structured-data",
    "arguments": {
      "tabId": 42
    }
  }
}
```

---

### 6. History

#### get-recent-browser-history

(Already documented in Section 3 - Content Extraction - Basic)

---

### 7. Bookmarks

#### create-bookmark

Create a new bookmark.

**Permissions:** `bookmarks`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `url` | string | Yes | URL of the bookmark |
| `title` | string | Yes | Title of the bookmark |
| `parentId` | string | No | Parent folder ID |

**Response:** Created bookmark with ID

**Example:**
```json
{
  "params": {
    "name": "create-bookmark",
    "arguments": {
      "url": "https://example.com",
      "title": "Example Site",
      "parentId": "folder123"
    }
  }
}
```

---

#### get-bookmarks

Get bookmarks by ID or full tree.

**Permissions:** `bookmarks`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `id` | string | No | Bookmark ID to retrieve (omit for full tree) |

**Response:** Array of bookmark nodes

**Example:**
```json
{
  "params": {
    "name": "get-bookmarks",
    "arguments": {}
  }
}
```

---

#### search-bookmarks

Search bookmarks by query.

**Permissions:** `bookmarks`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `query` | string | Yes | Search query string |

**Response:** Matching bookmarks

**Example:**
```json
{
  "params": {
    "name": "search-bookmarks",
    "arguments": {
      "query": "documentation"
    }
  }
}
```

---

#### update-bookmark

Update bookmark properties.

**Permissions:** `bookmarks`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `id` | string | Yes | Bookmark ID to update |
| `title` | string | No | New title |
| `url` | string | No | New URL |

**Response:** Updated bookmark ID

**Example:**
```json
{
  "params": {
    "name": "update-bookmark",
    "arguments": {
      "id": "bookmark123",
      "title": "New Title"
    }
  }
}
```

**Note:** At least one of title or url is required

---

#### delete-bookmark

Delete a bookmark or folder.

**Permissions:** `bookmarks`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `id` | string | Yes | Bookmark or folder ID to delete |

**Response:** Deleted bookmark ID

**Example:**
```json
{
  "params": {
    "name": "delete-bookmark",
    "arguments": {
      "id": "bookmark123"
    }
  }
}
```

---

### 8. Downloads

#### start-download

Start a download from URL.

**Permissions:** `downloads`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `url` | string | Yes | URL to download |
| `filename` | string | No | Suggested filename |
| `saveAs` | boolean | No | Show save dialog |
| `conflictAction` | "uniquify" \| "overwrite" \| "prompt" | No | Action when file exists |

**Response:** Download info with ID, state, and progress

**Example:**
```json
{
  "params": {
    "name": "start-download",
    "arguments": {
      "url": "https://example.com/file.pdf",
      "filename": "document.pdf",
      "saveAs": true
    }
  }
}
```

---

#### get-downloads

Get downloads with optional filters.

**Permissions:** `downloads`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `downloadId` | number | No | Specific download ID |
| `query` | object | No | Query options |
| `query.state` | "in_progress" \| "interrupted" \| "complete" | No | Filter by state |
| `query.orderBy` | string | No | Field to order by |

**Response:** Array of download items

**Example:**
```json
{
  "params": {
    "name": "get-downloads",
    "arguments": {
      "query": {
        "state": "complete",
        "orderBy": "-startTime"
      }
    }
  }
}
```

---

#### cancel-download

Cancel a download in progress.

**Permissions:** `downloads`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `downloadId` | number | Yes | ID of download to cancel |

**Response:** Confirmation

**Example:**
```json
{
  "params": {
    "name": "cancel-download",
    "arguments": {
      "downloadId": 123
    }
  }
}
```

---

#### open-download

Open a downloaded file.

**Permissions:** `downloads`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `downloadId` | number | Yes | ID of download to open |

**Response:** Confirmation

**Example:**
```json
{
  "params": {
    "name": "open-download",
    "arguments": {
      "downloadId": 123
    }
  }
}
```

---

### 9. Cookies

#### get-cookies

Get cookies for a URL.

**Permissions:** `cookies`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `url` | string | Yes | URL to get cookies for |
| `name` | string | No | Filter by cookie name |
| `secure` | boolean | No | Filter by secure flag |
| `httpOnly` | boolean | No | Filter by httpOnly flag |
| `sameSite` | "no_restriction" \| "lax" \| "strict" | No | Filter by sameSite |

**Response:** Array of cookies

**Example:**
```json
{
  "params": {
    "name": "get-cookies",
    "arguments": {
      "url": "https://example.com"
    }
  }
}
```

---

#### set-cookie

Set a cookie.

**Permissions:** `cookies`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `url` | string | Yes | URL the cookie belongs to |
| `name` | string | Yes | Cookie name |
| `value` | string | Yes | Cookie value |
| `expirationDate` | number | No | Expiration as Unix timestamp (seconds) |
| `secure` | boolean | No | Cookie only over HTTPS |
| `httpOnly` | boolean | No | Cookie inaccessible to JavaScript |
| `sameSite` | "no_restriction" \| "lax" \| "strict" | No | SameSite policy |
| `path` | string | No | Cookie path |

**Response:** Confirmation with cookie details

**Example:**
```json
{
  "params": {
    "name": "set-cookie",
    "arguments": {
      "url": "https://example.com",
      "name": "session_id",
      "value": "abc123",
      "expirationDate": 1735689600,
      "secure": true
    }
  }
}
```

---

#### delete-cookie

Delete a cookie.

**Permissions:** `cookies`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `url` | string | Yes | URL the cookie belongs to |
| `name` | string | Yes | Cookie name to delete |

**Response:** Success/failure confirmation

**Example:**
```json
{
  "params": {
    "name": "delete-cookie",
    "arguments": {
      "url": "https://example.com",
      "name": "session_id"
    }
  }
}
```

---

### 10. Storage

#### get-storage-data

Get data from extension storage.

**Permissions:** `storage`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `keys` | string[] | No | Specific keys to retrieve |
| `storageArea` | "local" \| "sync" \| "session" | No | Storage area (default: local) |

**Response:** Key-value pairs from storage

**Example:**
```json
{
  "params": {
    "name": "get-storage-data",
    "arguments": {
      "keys": ["user_preferences", "theme"],
      "storageArea": "sync"
    }
  }
}
```

---

#### set-storage-data

Set data in extension storage.

**Permissions:** `storage`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `data` | Record<string, unknown> | Yes | Data to store |
| `storageArea` | "local" \| "sync" \| "session" | No | Storage area (default: local) |

**Response:** Array of stored keys

**Example:**
```json
{
  "params": {
    "name": "set-storage-data",
    "arguments": {
      "data": {
        "theme": "dark",
        "notifications": true
      },
      "storageArea": "local"
    }
  }
}
```

---

### 11. ML API

**Note:** ML API tools use Firefox's experimental on-device AI capabilities via `browser.trial.ml` (Firefox 134+). The `trialML` optional permission must be granted at runtime; if it is not granted or the API is unavailable, the tools fall back to heuristic text analysis.

**Behaviour notes:**
- **One engine per extension**: Firefox `trial.ml` allows only one ML engine per extension at a time and has no delete or task-switch API. Only the first ML task used in an extension session gets ML results; using a different ML tool in the same session falls back to heuristics until the extension reloads (or the engine is evicted).
- **First-run downloads and timeout**: First use downloads model files (the quantized `m2m100` translation model is roughly 0.6–0.95 GB) and may take minutes. ML (`ml-*`) MCP requests use an extended timeout to allow the first download, while other requests keep the short timeout.
- **Experimental**: The Firefox `trial.ml` / `trialML` API is experimental and may change or be removed in future Firefox versions.

#### ml-summarize-page

Summarize web page content using Firefox's local ML API.

**Permissions:** `tabs`, `trialML`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID to summarize |
| `maxLength` | number | No | Max summary length in characters (10-500, default: 500); whole sentences are kept while they fit, a sentence that would overflow is dropped, and only a first sentence longer than maxLength is hard-truncated |

**Response:** Summary text

**Example:**
```json
{
  "params": {
    "name": "ml-summarize-page",
    "arguments": {
      "tabId": 42,
      "maxLength": 300
    }
  }
}
```

**Requirements:** Firefox 134+

---

#### ml-classify-text

Classify text into categories using on-device ML.

**Permissions:** `trialML`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `text` | string | Yes | Text to classify |
| `categories` | string[] | Yes | Categories (minimum 2) |

**Response:** Category with confidence score and all results

**Note:** Uses the `zero-shot-classification` task so the caller-supplied `categories` are honored (results are limited to the requested categories).

**Example:**
```json
{
  "params": {
    "name": "ml-classify-text",
    "arguments": {
      "text": "This is a technical article about programming",
      "categories": ["technology", "sports", "entertainment", "news"]
    }
  }
}
```

**Requirements:** Firefox 134+

---

#### ml-answer-question

Answer questions using on-device ML.

**Permissions:** `trialML`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `context` | string | Yes | Context text to base answer on |
| `question` | string | Yes | Question to answer |

**Response:** Answer with confidence score

**Example:**
```json
{
  "params": {
    "name": "ml-answer-question",
    "arguments": {
      "context": "The meeting is scheduled for 3pm tomorrow in conference room B.",
      "question": "When is the meeting?"
    }
  }
}
```

**Requirements:** Firefox 134+

---

#### ml-extract-entities

Extract named entities from text.

**Permissions:** `trialML`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `text` | string | Yes | Text to extract from |
| `entityTypes` | ("person" \| "location" \| "organization" \| "miscellaneous" \| "date" \| "email")[] | No | Types to extract |

**Response:** Extracted entities grouped by type

**Note:** The ML token-classification model emits only `person`, `location`, `organization`, and `miscellaneous` (`PER`/`LOC`/`ORG`/`MISC`). `date` and `email` are recognized only by the heuristic fallback when ML is unavailable; with an ML engine active, requesting only unsupported entity types (e.g. `["date"]` or `["email"]`) returns an empty `entities` list.

**Example:**
```json
{
  "params": {
    "name": "ml-extract-entities",
    "arguments": {
      "text": "John Smith works at Acme Corp in New York since January 2020",
      "entityTypes": ["person", "location", "organization"]
    }
  }
}
```

**Requirements:** Firefox 134+

---

#### ml-translate-text

Translate text using on-device ML.

**Permissions:** `trialML`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `text` | string | Yes | Text to translate |
| `targetLanguage` | string | Yes | 2-letter m2m100 language code (accepted case-insensitively; e.g., 'es', 'fr') |
| `sourceLanguage` | string | No | 2-letter m2m100 language code (accepted case-insensitively); omit this field for auto-detect |

**Response:** Translated text with source/target languages

**Note:** Creates the translation engine with `Xenova/m2m100_418M` (`modelHub: "huggingface"`, `dtype: "q8"`) and accepts 2-letter m2m100 language codes (case-insensitive, normalized to lowercase; omit `sourceLanguage` for auto-detect). The first use downloads model files (roughly 0.6–0.95 GB quantized) and may take minutes; `ml-*` requests use an extended timeout to allow the first download.

**Example:**
```json
{
  "params": {
    "name": "ml-translate-text",
    "arguments": {
      "text": "Hello, how are you?",
      "targetLanguage": "es",
      "sourceLanguage": "en"
    }
  }
}
```

**Requirements:** Firefox 134+

---

### 12. Keyboard Shortcuts

#### register-keyboard-shortcut

Register a global keyboard shortcut.

**Permissions:** None (`commands` is a top-level manifest key, not a permission)

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `name` | string | Yes | Caller-supplied shortcut identifier |
| `shortcut` | string | Yes | Key combination (e.g., 'Ctrl+Shift+P') |
| `description` | string | No | Description of action |

**Response:** MCP text result reporting `success`, the caller `name`, and the normalized `shortcut`; failures return an MCP error result with the reason

**Notes:**
- Firefox requires commands to be predefined in the manifest. The extension reserves five manifest slots (`shortcut-1`…`shortcut-5`) and allocates them to caller-supplied shortcut names; at most 5 shortcuts can be active at once.
- Registration fails when all slots are in use, the name already exists, or the shortcut conflicts with another command; failures are reported as MCP error results with the reason.
- Pressing a registered shortcut logs its caller name and slot in the extension console. There is no MCP callback or event parameter in this version.

**Example:**
```json
{
  "params": {
    "name": "register-keyboard-shortcut",
    "arguments": {
      "name": "open-settings",
      "shortcut": "Ctrl+Shift+S",
      "description": "Open browser settings"
    }
  }
}
```

---

#### list-registered-shortcuts

List all registered global shortcuts.

**Permissions:** None (`commands` is a top-level manifest key, not a permission)

**Parameters:** None

**Response:** MCP text lines with `name`, `shortcut`, and optional `description` for each shortcut actually registered (placeholder manifest commands are not listed)

**Example:**
```json
{
  "params": {
    "name": "list-registered-shortcuts",
    "arguments": {}
  }
}
```

---

### 13. Scheduled Tasks

#### create-scheduled-task

Create a scheduled task using Firefox's alarms API.

**Permissions:** `alarms`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `name` | string | Yes | Unique task name |
| `delayInMinutes` | number | No* | Delay in minutes (min: 0.5) |
| `periodInMinutes` | number | No | Repeat interval in minutes |
| `when` | number | No* | Unix timestamp (ms) for execution |

**Note:** At least one of `delayInMinutes` or `when` is required

**Response:** Task creation confirmation with scheduled time

**Example:**
```json
{
  "params": {
    "name": "create-scheduled-task",
    "arguments": {
      "name": "daily-backup",
      "delayInMinutes": 60,
      "periodInMinutes": 1440
    }
  }
}
```

---

#### list-scheduled-tasks

List all scheduled tasks.

**Permissions:** `alarms`

**Parameters:** None

**Response:** Array of scheduled tasks

**Example:**
```json
{
  "params": {
    "name": "list-scheduled-tasks",
    "arguments": {}
  }
}
```

---

#### cancel-scheduled-task

Cancel a scheduled task.

**Permissions:** `alarms`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `name` | string | Yes | Task name to cancel |

**Response:** Success/failure confirmation

**Example:**
```json
{
  "params": {
    "name": "cancel-scheduled-task",
    "arguments": {
      "name": "daily-backup"
    }
  }
}
```

---

### 14. Network Monitoring

#### start-network-monitoring

Start monitoring HTTP requests in a tab.

**Permissions:** `webRequest`, `webRequestBlocking`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tabId` | number | Yes | The tab ID to monitor |
| `filters` | object | No | Request filters |
| `filters.urlPatterns` | string[] | No | URL patterns to match |
| `filters.resourceTypes` | string[] | No | Resource types to capture |

**Response:** Monitoring session ID

**Example:**
```json
{
  "params": {
    "name": "start-network-monitoring",
    "arguments": {
      "tabId": 42,
      "filters": {
        "urlPatterns": ["*://api.example.com/*"],
        "resourceTypes": ["xmlhttprequest", "fetch"]
      }
    }
  }
}
```

---

#### stop-network-monitoring

Stop a network monitoring session.

**Permissions:** `webRequest`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `monitoringId` | string | Yes | Session ID from start-network-monitoring |

**Response:** Total requests captured

**Example:**
```json
{
  "params": {
    "name": "stop-network-monitoring",
    "arguments": {
      "monitoringId": "abc123"
    }
  }
}
```

---

#### get-network-logs

Retrieve captured network logs.

**Permissions:** `webRequest`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `monitoringId` | string | Yes | Session ID |
| `limit` | number | No | Max logs (1-500, default: 100) |
| `offset` | number | No | Starting offset (default: 0) |

**Response:** Network logs with pagination info

**Example:**
```json
{
  "params": {
    "name": "get-network-logs",
    "arguments": {
      "monitoringId": "abc123",
      "limit": 50,
      "offset": 0
    }
  }
}
```

---

#### clear-network-logs

Clear captured logs without stopping monitoring.

**Permissions:** `webRequest`

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `monitoringId` | string | Yes | Session ID |

**Response:** Number of logs cleared

**Example:**
```json
{
  "params": {
    "name": "clear-network-logs",
    "arguments": {
      "monitoringId": "abc123"
    }
  }
}
```

---

## Error Codes

### Standard MCP Error Codes

| Code | Name | Description |
|------|------|-------------|
| `-32600` | Invalid Request | Invalid JSON-RPC request format |
| `-32601` | Method Not Found | Tool name not recognized |
| `-32602` | Invalid Params | Parameters fail validation |
| `-32603` | Internal Error | Internal server error |

### Extension-Specific Errors

| Error | Description |
|-------|-------------|
| `WebSocket is not open` | Connection to Firefox extension not established |
| `Timed out waiting for response` | Extension did not respond in time |
| `PERMISSION_DENIED` | Required browser permission not granted |
| `Invalid message signature` | HMAC authentication failed |

### Permission Errors

When a required permission is missing, tools return:

```json
{
  "content": [{
    "type": "text",
    "text": "Error: Permission denied for required permission: [permission-name]",
    "isError": true
  }]
}
```

---

## Rate Limiting & Best Practices

### General Guidance

1. **Batch Related Operations**: Use `select-multiple-tabs` for multi-tab operations instead of individual calls
2. **Pagination**: Use offset/limit parameters when working with large datasets (tabs, history, network logs)
3. **Content Extraction**: For large pages, use `get-tab-web-content` with offsets rather than scripting extraction
4. **Network Monitoring**: Use URL patterns to filter only relevant requests

### Performance Tips

- **Tab Management**: Use `discard-tab` to free memory for unused tabs
- **Content Extraction**: Use CSS selectors to target specific elements instead of extracting everything
- **Storage**: Use `storageArea: "sync"` for cross-device user preferences
- **Downloads**: Use `conflictAction: "uniquify"` to avoid prompts

### Error Handling

- Always check for `isError: true` in responses
- Implement retry logic for transient failures
- Use timeouts for long-running operations
- Handle missing permissions gracefully

### Recommended Workflows

**Tab Discovery:**
```json
// Get all tabs first
{ "name": "get-list-of-open-tabs", "arguments": {} }

// Then interact with specific tab
{ "name": "get-tab-web-content", "arguments": { "tabId": 42 } }
```

**Form Automation:**
```json
// Fill form
{ "name": "fill-input", "arguments": { "tabId": 42, "selector": "input#email", "value": "user@example.com", "clearFirst": true } }

// Submit
{ "name": "click-element", "arguments": { "tabId": 42, "selector": "button[type='submit']", "waitForNavigation": true } }
```

**Network Analysis:**
```json
// Start monitoring
{ "name": "start-network-monitoring", "arguments": { "tabId": 42, "filters": { "urlPatterns": ["*://api.*"] } } }

// Perform actions...

// Stop and get logs
{ "name": "stop-network-monitoring", "arguments": { "monitoringId": "..." } }
{ "name": "get-network-logs", "arguments": { "monitoringId": "..." } }
```

---

## Related Documentation

- [README](../README.md) - Project overview and setup
- [Extension Documentation](../firefox-extension/README.md) - Firefox extension details
- [OpenSpec Workflow](./AGENTS.md) - Development workflow
