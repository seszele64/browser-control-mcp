# Manual Testing Guide - Browser Control MCP

This guide provides comprehensive instructions for manually testing the Browser Control MCP server and Firefox extension. It covers setup, testing individual tools, test scenarios by category, debugging tips, and a complete verification checklist.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Setup & Build](#setup--build)
3. [Loading the Extension in Firefox](#loading-the-extension-in-firefox)
4. [Testing Individual Tools](#testing-individual-tools)
5. [Test Scenarios by Category](#test-scenarios-by-category)
6. [Debugging Tips](#debugging-tips)
7. [Verification Checklist](#verification-checklist)

---

## Prerequisites

### Software Requirements

- **Node.js**: Version 18 or higher
- **npm**: Version 9 or higher (or pnpm)
- **Firefox**: Version 109 or higher (for WebExtensions support)
- **Git**: For cloning the repository

### Verify Installation

```bash
# Check Node.js version
node --version
# Expected: v18.x.x or higher

# Check npm version
npm --version
# Expected: 9.x.x or higher

# Check Firefox version
firefox --version
# Expected: 109 or higher
```

---

## Setup & Build

### Step 1: Clone and Install Dependencies

```bash
# Clone the repository
git clone https://github.com/eyalzh/browser-control-mcp.git
cd browser-control-mcp

# Install all dependencies
npm install
```

This will install dependencies for both the MCP server and the Firefox extension.

### Step 2: Build the Project

```bash
# Build both MCP server and Firefox extension
npm run build
```

Expected output:
```
> browser-control-mcp@1.5.0 build
> nx run-many --target=build --all --parallel

✔  Building mcp-server
✔  Building firefox-extension
```

### Build Outputs

After building, you will find:

| Component | Location |
|-----------|----------|
| MCP Server | `mcp-server/dist/server.js` |
| Extension Config | `firefox-extension/extension/extension-config.js` |
| Extension Background | `firefox-extension/extension/background.js` |

### Step 3: Verify the Build

```bash
# Verify MCP server was built
ls -la mcp-server/dist/
# Expected: server.js and supporting files

# Verify extension was built
ls -la firefox-extension/extension/
# Expected: manifest.json, background.js, extension-config.js
```

---

## Loading the Extension in Firefox

### Method 1: Temporary Add-on (Development)

1. Open Firefox and navigate to `about:debugging`
2. Click on **This Firefox** in the left sidebar
3. Click **Load Temporary Add-on...**
4. Navigate to `browser-control-mcp/firefox-extension/extension/`
5. Select `manifest.json`

The extension will load temporarily. Note that temporary add-ons are removed when Firefox closes.

### Method 2: Permanent Add-on Installation

1. Navigate to [Browser Control MCP on addons.mozilla.org](https://addons.mozilla.org/en-US/firefox/addon/browser-control-mcp/)
2. Click **Add to Firefox**
3. Follow the installation prompts

### Configuring the Extension

1. After installation, go to `about:addons`
2. Find **Browser Control MCP** in your extensions list
3. Click the **Settings** (gear icon) next to it
4. Note the **Extension Secret** - you will need this for the MCP server configuration
5. Copy the secret to your clipboard

### Starting the MCP Server

```bash
# Start the MCP server with the extension secret
cd browser-control-mcp
EXTENSION_SECRET=<your-secret-here> node mcp-server/dist/server.js
```

Expected output:
```
Starting WebSocket server on localhost:8089
```

### Verifying Connection

1. Open Firefox and ensure the extension is loaded
2. Check the extension popup or options page for connection status
3. The server should show: "WebSocket connection established on port 8089"

---

## Testing Individual Tools

### Testing via Browser Console

You can test extension functionality directly in the Firefox console:

1. Open Firefox and navigate to any website
2. Open Developer Tools (F12 or Ctrl+Shift+I)
3. Go to the **Console** tab
4. Test basic extension APIs:

```javascript
// Test tab access
browser.tabs.query({ currentWindow: true })
  .then(tabs => console.log("Tabs:", tabs));

// Test opening a new tab
browser.tabs.create({ url: "https://example.com" })
  .then(tab => console.log("Created tab:", tab.id));
```

### Testing MCP Server Tools via Command Line

You can test MCP tools directly using the MCP server's stdio interface. Create a test script:

```bash
# Create a test client script
cat > /tmp/test-mcp.js << 'EOF'
const { spawn } = require('child_process');

const server = spawn('node', ['mcp-server/dist/server.js'], {
  env: {
    ...process.env,
    EXTENSION_SECRET: 'your-secret-here',
    EXTENSION_PORT: '8089'
  },
  cwd: '/path/to/browser-control-mcp'
});

server.stdout.on('data', (data) => {
  console.log('Server output:', data.toString());
});

server.stderr.on('data', (data) => {
  console.error('Server error:', data.toString());
});

// Send JSON-RPC request to list tools
const request = {
  jsonrpc: '2.0',
  id: 1,
  method: 'tools/list',
  params: {}
};

setTimeout(() => {
  server.stdin.write(JSON.stringify(request) + '\n');
}, 2000);
EOF
```

### Verifying WebSocket Communication

Test WebSocket connectivity between the MCP server and extension:

```bash
# Test WebSocket connection using wscat
npm install -g wscat

# Connect to the WebSocket server
wscat -c ws://localhost:8089

# You should see connection established messages
```

### Testing with curl (simulating MCP calls)

While you can't directly test MCP with curl (it uses JSON-RPC over stdio), you can verify the server is running:

```bash
# Check if the server is listening on the port
netstat -tlnp | grep 8089
# or
ss -tlnp | grep 8089
```

---

## Test Scenarios by Category

### Category 1: Basic Tab Operations

These tests verify fundamental tab management functionality.

#### Test 1.1: Open Browser Tab

**Tool**: `open-browser-tab`

**Test Steps**:
1. Ensure the extension and MCP server are running
2. Use the tool with a URL parameter:
   ```json
   {
     "name": "open-browser-tab",
     "arguments": { "url": "https://www.example.com" }
   }
   ```

**Expected Result**: A new tab opens with the specified URL, and the response contains the tab ID.

**Verification**:
```bash
# Check open tabs
# Expected: New tab with example.com should be visible in Firefox
```

#### Test 1.2: Close Browser Tabs

**Tool**: `close-browser-tabs`

**Test Steps**:
1. Note a tab ID from the previous test (e.g., tab ID 2)
2. Use the tool:
   ```json
   {
     "name": "close-browser-tabs",
     "arguments": { "tabIds": [2] }
   }
   ```

**Expected Result**: The specified tab closes.

#### Test 1.3: Get List of Open Tabs

**Tool**: `get-list-of-open-tabs`

**Test Steps**:
```json
{
  "name": "get-list-of-open-tabs",
  "arguments": { "offset": 0, "limit": 10 }
}
```

**Expected Result**: Returns a list of all open tabs with IDs, URLs, titles, and last accessed times.

#### Test 1.4: Reorder Browser Tabs

**Tool**: `reorder-browser-tabs`

**Test Steps**:
```json
{
  "name": "reorder-browser-tabs",
  "arguments": { "tabOrder": [3, 1, 2] }
}
```

**Expected Result**: Tabs are reordered according to the specified array.

---

### Category 2: Window Management

#### Test 2.1: Create Window

**Tool**: `create-window`

**Test Steps**:
```json
{
  "name": "create-window",
  "arguments": {
    "url": ["https://example.com"],
    "width": 1024,
    "height": 768,
    "focused": true
  }
}
```

**Expected Result**: A new browser window opens with the specified URL and dimensions.

#### Test 2.2: Get Window List

**Tool**: `get-window-list`

**Test Steps**:
```json
{
  "name": "get-window-list",
  "arguments": { "populate": true }
}
```

**Expected Result**: Returns all windows with their IDs, types, sizes, positions, and tab counts.

#### Test 2.3: Update Window

**Tool**: `update-window`

**Test Steps**:
```json
{
  "name": "update-window",
  "arguments": {
    "windowId": 1,
    "width": 1920,
    "height": 1080,
    "focused": true
  }
}
```

**Expected Result**: Window resizes and gains focus.

#### Test 2.4: Close Window

**Tool**: `close-window`

**Test Steps**:
```json
{
  "name": "close-window",
  "arguments": { "windowId": 2 }
}
```

**Expected Result**: The specified window closes.

#### Test 2.5: Move Tab to Window

**Tool**: `move-tab-to-window`

**Test Steps**:
```json
{
  "name": "move-tab-to-window",
  "arguments": {
    "tabId": 5,
    "windowId": 1,
    "index": 0
  }
}
```

**Expected Result**: The tab moves to the specified window at the given position.

---

### Category 3: Content Extraction

#### Test 3.1: Extract Tables

**Tool**: `extract-tables`

**Test Steps**:
1. Navigate to a page with tables (e.g., https://en.wikipedia.org/wiki/List_of_countries_by_population)
2. Get the tab ID
3. Use the tool:
   ```json
   {
     "name": "extract-tables",
     "arguments": { "tabId": 1 }
   }
   ```

**Expected Result**: Returns array of tables with headers and rows.

#### Test 3.2: Extract Links

**Tool**: `extract-links`

**Test Steps**:
```json
{
  "name": "extract-links",
  "arguments": { "tabId": 1 }
}
```

**Expected Result**: Returns all links with href, text, title, and external status.

#### Test 3.3: Extract Forms

**Tool**: `extract-forms`

**Test Steps**:
```json
{
  "name": "extract-forms",
  "arguments": { "tabId": 1 }
}
```

**Expected Result**: Returns all forms with action, method, and field information.

#### Test 3.4: Extract Images

**Tool**: `extract-images`

**Test Steps**:
```json
{
  "name": "extract-images",
  "arguments": { "tabId": 1 }
}
```

**Expected Result**: Returns all images with src, alt, dimensions, and title.

---

### Category 4: Bookmarks

#### Test 4.1: Create Bookmark

**Tool**: `create-bookmark`

**Test Steps**:
```json
{
  "name": "create-bookmark",
  "arguments": {
    "url": "https://example.com",
    "title": "Example Site"
  }
}
```

**Expected Result**: Bookmark is created and returned with an ID.

#### Test 4.2: Search Bookmarks

**Tool**: `search-bookmarks`

**Test Steps**:
```json
{
  "name": "search-bookmarks",
  "arguments": { "query": "example" }
}
```

**Expected Result**: Returns matching bookmarks.

#### Test 4.3: Get Bookmarks

**Tool**: `get-bookmarks`

**Test Steps**:
```json
{
  "name": "get-bookmarks",
  "arguments": {}
}
```

**Expected Result**: Returns the full bookmark tree.

#### Test 4.4: Update Bookmark

**Tool**: `update-bookmark`

**Test Steps**:
```json
{
  "name": "update-bookmark",
  "arguments": {
    "id": "<bookmark-id>",
    "title": "New Title"
  }
}
```

**Expected Result**: Bookmark is updated.

#### Test 4.5: Delete Bookmark

**Tool**: `delete-bookmark`

**Test Steps**:
```json
{
  "name": "delete-bookmark",
  "arguments": { "id": "<bookmark-id>" }
}
```

**Expected Result**: Bookmark is deleted.

---

### Category 5: Downloads

#### Test 5.1: Start Download

**Tool**: `start-download`

**Test Steps**:
```json
{
  "name": "start-download",
  "arguments": {
    "url": "https://example.com/file.pdf",
    "filename": "document.pdf"
  }
}
```

**Expected Result**: Download starts and returns a download ID.

#### Test 5.2: Get Downloads

**Tool**: `get-downloads`

**Test Steps**:
```json
{
  "name": "get-downloads",
  "arguments": {}
}
```

**Expected Result**: Returns list of downloads with states and progress.

#### Test 5.3: Cancel Download

**Tool**: `cancel-download`

**Test Steps**:
```json
{
  "name": "cancel-download",
  "arguments": { "downloadId": 1 }
}
```

**Expected Result**: The specified download is cancelled.

#### Test 5.4: Open Download

**Tool**: `open-download`

**Test Steps**:
```json
{
  "name": "open-download",
  "arguments": { "downloadId": 1 }
}
```

**Expected Result**: The downloaded file opens with its default application.

---

### Category 6: Cookies

#### Test 6.1: Get Cookies

**Tool**: `get-cookies`

**Test Steps**:
```json
{
  "name": "get-cookies",
  "arguments": { "url": "https://example.com" }
}
```

**Expected Result**: Returns all cookies for the specified domain.

#### Test 6.2: Set Cookie

**Tool**: `set-cookie`

**Test Steps**:
```json
{
  "name": "set-cookie",
  "arguments": {
    "url": "https://example.com",
    "name": "test_cookie",
    "value": "test_value",
    "expirationDate": 1735689600
  }
}
```

**Expected Result**: Cookie is set and returned.

#### Test 6.3: Delete Cookie

**Tool**: `delete-cookie`

**Test Steps**:
```json
{
  "name": "delete-cookie",
  "arguments": {
    "url": "https://example.com",
    "name": "test_cookie"
  }
}
```

**Expected Result**: Cookie is deleted.

---

### Category 7: Scheduled Tasks (Alarms)

#### Test 7.1: Create Scheduled Task

**Tool**: `create-scheduled-task`

**Test Steps**:
```json
{
  "name": "create-scheduled-task",
  "arguments": {
    "name": "test-alarm",
    "delayInMinutes": 1
  }
}
```

**Expected Result**: Task is scheduled and returns the scheduled time.

#### Test 7.2: List Scheduled Tasks

**Tool**: `list-scheduled-tasks`

**Test Steps**:
```json
{
  "name": "list-scheduled-tasks",
  "arguments": {}
}
```

**Expected Result**: Returns all scheduled tasks.

#### Test 7.3: Cancel Scheduled Task

**Tool**: `cancel-scheduled-task`

**Test Steps**:
```json
{
  "name": "cancel-scheduled-task",
  "arguments": { "name": "test-alarm" }
}
```

**Expected Result**: The task is cancelled.

---

### Category 8: Network Monitoring

#### Test 8.1: Start Network Monitoring

**Tool**: `start-network-monitoring`

**Test Steps**:
```json
{
  "name": "start-network-monitoring",
  "arguments": {
    "tabId": 1,
    "filters": {
      "resourceTypes": ["xmlhttprequest", "script"]
    }
  }
}
```

**Expected Result**: Monitoring starts and returns a monitoring ID.

#### Test 8.2: Get Network Logs

**Tool**: `get-network-logs`

**Test Steps**:
```json
{
  "name": "get-network-logs",
  "arguments": {
    "monitoringId": "<monitoring-id>",
    "limit": 50
  }
}
```

**Expected Result**: Returns captured network requests.

#### Test 8.3: Stop Network Monitoring

**Tool**: `stop-network-monitoring`

**Test Steps**:
```json
{
  "name": "stop-network-monitoring",
  "arguments": { "monitoringId": "<monitoring-id>" }
}
```

**Expected Result**: Monitoring stops.

#### Test 8.4: Clear Network Logs

**Tool**: `clear-network-logs`

**Test Steps**:
```json
{
  "name": "clear-network-logs",
  "arguments": { "monitoringId": "<monitoring-id>" }
}
```

**Expected Result**: Logs are cleared.

---

### Category 9: Advanced Tab Control

#### Test 9.1: Discard Tab

**Tool**: `discard-tab`

**Test Steps**:
```json
{
  "name": "discard-tab",
  "arguments": { "tabId": 1 }
}
```

**Expected Result**: Tab is discarded (content unloaded to save memory).

#### Test 9.2: Reload Tab

**Tool**: `reload-tab`

**Test Steps**:
```json
{
  "name": "reload-tab",
  "arguments": { "tabId": 1, "bypassCache": true }
}
```

**Expected Result**: Tab reloads, bypassing cache.

#### Test 9.3: Duplicate Tab

**Tool**: `duplicate-tab`

**Test Steps**:
```json
{
  "name": "duplicate-tab",
  "arguments": { "tabId": 1 }
}
```

**Expected Result**: A new tab with the same URL is created.

#### Test 9.4: Set Tab Zoom

**Tool**: `set-tab-zoom`

**Test Steps**:
```json
{
  "name": "set-tab-zoom",
  "arguments": { "tabId": 1, "zoomFactor": 1.5 }
}
```

**Expected Result**: Tab zoom is set to 150%.

#### Test 9.5: Get Tab Zoom

**Tool**: `get-tab-zoom`

**Test Steps**:
```json
{
  "name": "get-tab-zoom",
  "arguments": { "tabId": 1 }
}
```

**Expected Result**: Returns the current zoom level.

#### Test 9.6: Mute/Unmute Tab

**Tools**: `mute-tab`, `unmute-tab`

**Test Steps**:
```json
{
  "name": "mute-tab",
  "arguments": { "tabId": 1 }
}
```

**Expected Result**: Tab audio is muted.

#### Test 9.7: Navigate Back/Forward

**Tools**: `navigate-tab-back`, `navigate-tab-forward`

**Test Steps**:
```json
{
  "name": "navigate-tab-back",
  "arguments": { "tabId": 1 }
}
```

**Expected Result**: Browser navigates back in history.

---

### Category 10: Scripting & DOM Manipulation

#### Test 10.1: Click Element

**Tool**: `click-element`

**Test Steps**:
```json
{
  "name": "click-element",
  "arguments": {
    "tabId": 1,
    "selector": "#submit-button"
  }
}
```

**Expected Result**: The element is clicked.

#### Test 10.2: Fill Input

**Tool**: `fill-input`

**Test Steps**:
```json
{
  "name": "fill-input",
  "arguments": {
    "tabId": 1,
    "selector": "input[name='email']",
    "value": "test@example.com"
  }
}
```

**Expected Result**: Input field is filled with the value.

#### Test 10.3: Scroll to Element

**Tool**: `scroll-to-element`

**Test Steps**:
```json
{
  "name": "scroll-to-element",
  "arguments": {
    "tabId": 1,
    "selector": "#comments-section",
    "scrollPosition": "center"
  }
}
```

**Expected Result**: Page scrolls to bring element into view.

#### Test 10.4: Execute Script

**Tool**: `execute-script`

**Test Steps**:
```json
{
  "name": "execute-script",
  "arguments": {
    "tabId": 1,
    "script": "document.title"
  }
}
```

**Expected Result**: Script executes and returns the result.

#### Test 10.5: Extract Element Text

**Tool**: `extract-element-text`

**Test Steps**:
```json
{
  "name": "extract-element-text",
  "arguments": {
    "tabId": 1,
    "selector": "h1",
    "multiple": true
  }
}
```

**Expected Result**: Returns text content from matching elements.

#### Test 10.6: Extract Element Attribute

**Tool**: `extract-element-attribute`

**Test Steps**:
```json
{
  "name": "extract-element-attribute",
  "arguments": {
    "tabId": 1,
    "selector": "a",
    "attribute": "href",
    "multiple": true
  }
}
```

**Expected Result**: Returns attribute values from matching elements.

---

## Debugging Tips

### Browser Extension Developer Tools

#### Accessing Extension Logs

1. Open Firefox and navigate to `about:debugging`
2. Find **Browser Control MCP** under Extensions
3. Click **Inspect** to open the extension's background script console
4. View console logs for extension behavior

#### Monitoring WebSocket Messages

In the extension's background console:

```javascript
// Add this to see incoming messages
browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Received message:', message);
});
```

### WebSocket Connection Debugging

#### Common Issues and Solutions

| Issue | Cause | Solution |
|-------|-------|----------|
| Connection refused | Extension not loaded | Reload extension in `about:debugging` |
| Invalid signature | Secret mismatch | Verify EXTENSION_SECRET matches |
| Port in use | Another instance running | Check process on port 8089 |
| Timeout errors | Network issues | Check firewall settings |

#### Debugging WebSocket Messages

Add logging to the MCP server:

```typescript
// In browser-api.ts, add console.log statements
this.ws.on('message', (message) => {
  console.error('Received:', message.toString());
});
```

### Common Issues and Solutions

#### Issue 1: Extension Not Connecting

**Symptoms**: Server shows no connection, timeout errors

**Solution**:
1. Check extension is loaded in Firefox
2. Verify the secret is correct
3. Ensure port 8089 is not blocked

#### Issue 2: Permission Errors

**Symptoms**: "Permission denied" errors in responses

**Solution**:
1. Open extension options in `about:addons`
2. Enable required permissions
3. Reload the extension

#### Issue 3: Content Script Not Injecting

**Symptoms**: Scripting tools fail with "Host permission required"

**Solution**:
1. Ensure the page has been visited at least once
2. Check the extension has permission for that domain
3. Try using `activeTab` permission tools instead

### Using Firefox's Built-in Tools

#### Inspector for CSS Selectors

1. Press F12 to open Developer Tools
2. Click the inspector icon (top-left)
3. Click on any element to see its CSS selector
4. Right-click → Copy → Copy selector

#### Network Monitor

1. Press F12 → Network tab
2. Filter by type (XHR, JS, etc.)
3. See request/response details

---

## Verification Checklist

Use this checklist to verify all 65 tools are working correctly.

### Tab Management (16 tools)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 1 | open-browser-tab | `{"name":"open-browser-tab","arguments":{"url":"https://example.com"}}` | New tab opens | [ ] |
| 2 | close-browser-tabs | `{"name":"close-browser-tabs","arguments":{"tabIds":[2]}}` | Tab closes | [ ] |
| 3 | get-list-of-open-tabs | `{"name":"get-list-of-open-tabs","arguments":{}}` | Returns tab list | [ ] |
| 4 | group-browser-tabs | `{"name":"group-browser-tabs","arguments":{"tabIds":[1,2],"groupTitle":"Test"}}` | Group created | [ ] |
| 5 | reorder-browser-tabs | `{"name":"reorder-browser-tabs","arguments":{"tabOrder":[2,1]}}` | Tabs reordered | [ ] |
| 6 | discard-tab | `{"name":"discard-tab","arguments":{"tabId":1}}` | Tab discarded | [ ] |
| 7 | reload-tab | `{"name":"reload-tab","arguments":{"tabId":1}}` | Tab reloads | [ ] |
| 8 | duplicate-tab | `{"name":"duplicate-tab","arguments":{"tabId":1}}` | Tab duplicated | [ ] |
| 9 | set-tab-zoom | `{"name":"set-tab-zoom","arguments":{"tabId":1,"zoomFactor":1.5}}` | Zoom changed | [ ] |
| 10 | get-tab-zoom | `{"name":"get-tab-zoom","arguments":{"tabId":1}}` | Returns zoom level | [ ] |
| 11 | mute-tab | `{"name":"mute-tab","arguments":{"tabId":1}}` | Tab muted | [ ] |
| 12 | unmute-tab | `{"name":"unmute-tab","arguments":{"tabId":1}}` | Tab unmuted | [ ] |
| 13 | navigate-tab-back | `{"name":"navigate-tab-back","arguments":{"tabId":1}}` | Navigates back | [ ] |
| 14 | navigate-tab-forward | `{"name":"navigate-tab-forward","arguments":{"tabId":1}}` | Navigates forward | [ ] |
| 15 | print-tab | `{"name":"print-tab","arguments":{"tabId":1}}` | Print dialog opens | [ ] |
| 16 | select-multiple-tabs | `{"name":"select-multiple-tabs","arguments":{"tabIds":[1,2]}}` | Tabs selected | [ ] |

### Window Management (5 tools)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 17 | create-window | `{"name":"create-window","arguments":{"url":["https://example.com"]}}` | Window created | [ ] |
| 18 | get-window-list | `{"name":"get-window-list","arguments":{}}` | Returns window list | [ ] |
| 19 | update-window | `{"name":"update-window","arguments":{"windowId":1,"width":800}}` | Window updated | [ ] |
| 20 | close-window | `{"name":"close-window","arguments":{"windowId":2}}` | Window closes | [ ] |
| 21 | move-tab-to-window | `{"name":"move-tab-to-window","arguments":{"tabId":1,"windowId":1}}` | Tab moved | [ ] |

### Content Extraction - Basic (2 tools)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 22 | get-tab-web-content | `{"name":"get-tab-web-content","arguments":{"tabId":1}}` | Returns content | [ ] |
| 23 | find-highlight-in-browser-tab | `{"name":"find-highlight-in-browser-tab","arguments":{"tabId":1,"queryPhrase":"test"}}` | Highlights text | [ ] |

### Content Extraction - Scripting (8 tools)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 24 | click-element | `{"name":"click-element","arguments":{"tabId":1,"selector":"button"}}` | Element clicked | [ ] |
| 25 | fill-input | `{"name":"fill-input","arguments":{"tabId":1,"selector":"input","value":"test"}}` | Input filled | [ ] |
| 26 | scroll-to-element | `{"name":"scroll-to-element","arguments":{"tabId":1,"selector":"#footer"}}` | Scrolls to element | [ ] |
| 27 | execute-script | `{"name":"execute-script","arguments":{"tabId":1,"script":"1+1"}}` | Script executes | [ ] |
| 28 | highlight-element | `{"name":"highlight-element","arguments":{"tabId":1,"selector":"h1"}}` | Element highlighted | [ ] |
| 29 | extract-element-text | `{"name":"extract-element-text","arguments":{"tabId":1,"selector":"p"}}` | Text extracted | [ ] |
| 30 | extract-element-attribute | `{"name":"extract-element-attribute","arguments":{"tabId":1,"selector":"a","attribute":"href"}}` | Attribute extracted | [ ] |
| 31 | simulate-keypress | `{"name":"simulate-keypress","arguments":{"tabId":1,"key":"Enter"}}` | Key pressed | [ ] |

### Content Extraction - Advanced (5 tools)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 32 | extract-tables | `{"name":"extract-tables","arguments":{"tabId":1}}` | Tables extracted | [ ] |
| 33 | extract-forms | `{"name":"extract-forms","arguments":{"tabId":1}}` | Forms extracted | [ ] |
| 34 | extract-links | `{"name":"extract-links","arguments":{"tabId":1}}` | Links extracted | [ ] |
| 35 | extract-images | `{"name":"extract-images","arguments":{"tabId":1}}` | Images extracted | [ ] |
| 36 | extract-structured-data | `{"name":"extract-structured-data","arguments":{"tabId":1}}` | JSON-LD extracted | [ ] |

### History (1 tool)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 37 | get-recent-browser-history | `{"name":"get-recent-browser-history","arguments":{}}` | Returns history | [ ] |

### Bookmarks (5 tools)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 38 | create-bookmark | `{"name":"create-bookmark","arguments":{"url":"https://example.com","title":"Test"}}` | Bookmark created | [ ] |
| 39 | get-bookmarks | `{"name":"get-bookmarks","arguments":{}}` | Returns bookmarks | [ ] |
| 40 | search-bookmarks | `{"name":"search-bookmarks","arguments":{"query":"test"}}` | Search results | [ ] |
| 41 | update-bookmark | `{"name":"update-bookmark","arguments":{"id":"<id>","title":"New"}}` | Bookmark updated | [ ] |
| 42 | delete-bookmark | `{"name":"delete-bookmark","arguments":{"id":"<id>"}}` | Bookmark deleted | [ ] |

### Downloads (4 tools)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 43 | start-download | `{"name":"start-download","arguments":{"url":"https://example.com/file"}}` | Download starts | [ ] |
| 44 | get-downloads | `{"name":"get-downloads","arguments":{}}` | Returns downloads | [ ] |
| 45 | cancel-download | `{"name":"cancel-download","arguments":{"downloadId":1}}` | Download cancelled | [ ] |
| 46 | open-download | `{"name":"open-download","arguments":{"downloadId":1}}` | File opened | [ ] |

### Cookies (3 tools)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 47 | get-cookies | `{"name":"get-cookies","arguments":{"url":"https://example.com"}}` | Returns cookies | [ ] |
| 48 | set-cookie | `{"name":"set-cookie","arguments":{"url":"https://example.com","name":"test","value":"val"}}` | Cookie set | [ ] |
| 49 | delete-cookie | `{"name":"delete-cookie","arguments":{"url":"https://example.com","name":"test"}}` | Cookie deleted | [ ] |

### Storage (2 tools)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 50 | get-storage-data | `{"name":"get-storage-data","arguments":{}}` | Returns storage | [ ] |
| 51 | set-storage-data | `{"name":"set-storage-data","arguments":{"data":{"key":"value"}}}` | Data stored | [ ] |

### ML API - Firefox 134+ (5 tools)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 52 | ml-summarize-page | `{"name":"ml-summarize-page","arguments":{"tabId":1}}` | Summary generated | [ ] |
| 53 | ml-classify-text | `{"name":"ml-classify-text","arguments":{"text":"test","categories":["a","b"]}}` | Text classified | [ ] |
| 54 | ml-answer-question | `{"name":"ml-answer-question","arguments":{"context":"info","question":"what?"}}` | Question answered | [ ] |
| 55 | ml-extract-entities | `{"name":"ml-extract-entities","arguments":{"text":"John lives in NYC"}}` | Entities extracted | [ ] |
| 56 | ml-translate-text | `{"name":"ml-translate-text","arguments":{"text":"hello","targetLanguage":"es"}}` | Text translated | [ ] |

### ML API Behaviour Checks (Firefox 134+)

These checks cover (1) one-engine-per-extension behaviour, (2) first-run downloads and fallback behaviour, and (3) entity-type support.

| # | Check | Test Steps | Expected Result | Verified |
|---|-------|------------|-----------------|----------|
| M1 | First-run model download completes with extended timeout | In a fresh extension session with `trialML` granted, call `ml-translate-text` with `{"text":"hello","targetLanguage":"es"}` | Request does not time out while the translation model downloads (roughly 0.6–0.95 GB quantized); translation result returns once download finishes | [ ] |
| M2 | Second ML task in same session falls back gracefully | In the same session after M1 (or after any other ML tool has run), call a different ML tool, e.g. `ml-classify-text` | No repeated errors; request returns a heuristic result and succeeds until the extension reloads (or the engine is evicted) | [ ] |
| M3 | Classify honors caller categories | Call `ml-classify-text` with `{"text":"This is a technical article","categories":["technology","sports"]}` | Result contains only categories from the request (no category outside the request) | [ ] |
| M4 | Translate honors 2-letter language codes | Call `ml-translate-text` with `{"text":"hello","targetLanguage":"es","sourceLanguage":"en"}` | Request accepted with 2-letter m2m100 codes and returns translated text | [ ] |
| M5 | Fallback when trial ML is unavailable | Test on Firefox without `browser.trial.ml`, or with the optional `trialML` permission not granted, then call any `ml-*` tool | No options page opens; heuristic result is returned | [ ] |
| M6 | Entity types with ML engine active | Start a fresh/reloaded extension session, then invoke `ml-extract-entities` FIRST with `{"text":"Email a@b.com on 2026-01-01","entityTypes":["date","email"]}` | Request succeeds with an empty `entities` list from the ML path (the ML model only emits person, location, organization, miscellaneous; `date`/`email` appear only via heuristic fallback when ML is unavailable). Note: if another ML task already ran in the session, the one-engine limit makes `ensureTrialMlEngine("token-classification")` return null and the heuristic fallback may return date/email entities instead | [ ] |

### Keyboard Shortcuts (2 tools)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 57 | register-keyboard-shortcut | `{"name":"register-keyboard-shortcut","arguments":{"name":"test","shortcut":"Ctrl+Shift+T"}}` | Success text reports caller name `test` and normalized shortcut, registered in one of the 5 manifest slots (`shortcut-1`…`shortcut-5`). Registering a 6th shortcut (or a duplicate name / conflicting shortcut) fails with an MCP error result with the reason | [ ] |
| 58 | list-registered-shortcuts | `{"name":"list-registered-shortcuts","arguments":{}}` | MCP text lines list only actually registered shortcuts (includes `test: Ctrl+Shift+T`; no description segment when empty; no placeholder manifest commands) | [ ] |

**Shortcut activation check:** After registering, press the shortcut (`Ctrl+Shift+T`) and confirm the extension console logs the activation with its caller name and slot. There is no MCP callback/event parameter in this version.

### Scheduled Tasks (3 tools)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 59 | create-scheduled-task | `{"name":"create-scheduled-task","arguments":{"name":"test","delayInMinutes":1}}` | Task created | [ ] |
| 60 | list-scheduled-tasks | `{"name":"list-scheduled-tasks","arguments":{}}` | Returns tasks | [ ] |
| 61 | cancel-scheduled-task | `{"name":"cancel-scheduled-task","arguments":{"name":"test"}}` | Task cancelled | [ ] |

### Network Monitoring (4 tools)

| # | Tool | Test Command | Expected Result | Verified |
|---|------|-------------|-----------------|----------|
| 62 | start-network-monitoring | `{"name":"start-network-monitoring","arguments":{"tabId":1}}` | Monitoring started | [ ] |
| 63 | stop-network-monitoring | `{"name":"stop-network-monitoring","arguments":{"monitoringId":"<id>"}}` | Monitoring stopped | [ ] |
| 64 | get-network-logs | `{"name":"get-network-logs","arguments":{"monitoringId":"<id>"}}` | Returns logs | [ ] |
| 65 | clear-network-logs | `{"name":"clear-network-logs","arguments":{"monitoringId":"<id>"}}` | Logs cleared | [ ] |

---

## Additional Resources

- [Mozilla WebExtensions Documentation](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions)
- [MCP SDK Documentation](https://modelcontextprotocol.io/)
- [Firefox Add-on Developer Guide](https://extensionworkshop.com/)

---

## Troubleshooting

### Server Won't Start

1. Check Node.js version: `node --version` (need 18+)
2. Verify build completed: `ls mcp-server/dist/`
3. Check port availability: `lsof -i :8089`

### Extension Not Responding

1. Reload extension in `about:debugging`
2. Check background console for errors
3. Verify secret matches between extension and server

### Tools Return Errors

1. Check extension has required permissions
2. Verify tab/window IDs are valid
3. Review background console logs

---

*This testing guide was created for Browser Control MCP version 1.6.0*
