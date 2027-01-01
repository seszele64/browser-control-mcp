# Browser Control MCP - Architecture

**Version:** 1.6.0

## Overview

Browser Control MCP is a Model Context Protocol (MCP) server paired with a Firefox extension that provides AI assistants with comprehensive browser automation capabilities. The system enables AI clients like Claude Desktop to control Firefox browser operations through 65 MCP tools, spanning tab management, content extraction, scripting, window control, and more.

The architecture follows a three-tier design: an AI client communicates with an MCP server via JSON-RPC over stdio, which then relays commands to a Firefox extension via WebSocket, where actual browser operations are executed using WebExtension APIs.

---

## System Overview

### What the System Does

The Browser Control MCP system enables AI assistants to interact with a Firefox browser programmatically. It provides a comprehensive set of tools for:

- **Tab Management**: Open, close, reorder, group, discard, duplicate tabs
- **Content Extraction**: Get web page content, extract links, images, tables, forms, structured data
- **DOM Interaction**: Click elements, fill inputs, scroll, highlight, execute custom scripts
- **Window Control**: Create, update, close windows; move tabs between windows
- **Browser Features**: History access, bookmarks, cookies, downloads
- **Advanced Features**: ML-powered page summarization, network monitoring, scheduled tasks
- **Keyboard Shortcuts**: Register and manage global keyboard shortcuts

### Main Components

| Component | Location | Purpose |
|-----------|----------|---------|
| MCP Server | `mcp-server/` | JSON-RPC server implementing MCP protocol |
| Common Module | `common/` | Shared type definitions and message types |
| Firefox Extension | `firefox-extension/` | Browser-side tool implementation |
| Build System | `nx` monorepo | Orchestrates builds across packages |

### Data Flow Overview

```
┌─────────────────────┐      JSON-RPC (stdio)       ┌─────────────────────┐
│   AI Client         │  ─────────────────────────▶  │   MCP Server        │
│ (Claude Desktop)    │                             │   (Node.js)         │
└─────────────────────┘                             └──────────┬──────────┘
                                                               │
                                                               │ WebSocket
                                                               │ (port 8089)
                                                               ▼
                                                       ┌─────────────────────┐
                                                       │  Firefox Extension │
                                                       │  (Background)      │
                                                       └──────────┬──────────┘
                                                                  │
                                                                  │ WebExtensions API
                                                                  ▼
                                                       ┌─────────────────────┐
                                                       │   Firefox Browser   │
                                                       └─────────────────────┘
```

### Security Model

The system implements multiple layers of security:

1. **Local-Only Communication**: WebSocket server binds to localhost only (unless containerized), preventing remote connections
2. **Shared Secret Authentication**: Extension and server share a secret key (EXTENSION_SECRET) used for HMAC-SHA256 message signing
3. **Permission-Based Tool Access**: Each tool can be individually enabled/disabled through the extension's options page
4. **Domain Deny List**: Users can specify domains that tools cannot operate on
5. **Audit Logging**: All tool invocations are logged with timestamps, tool ID, command, and URL
6. **User Consent**: ActiveTab permission required for some operations, ensuring user context

---

## Component Architecture

### MCP Server (`mcp-server/`)

**Purpose:** JSON-RPC server implementing the Model Context Protocol

**Entry Point:** `server.ts`

The MCP server acts as a bridge between AI clients and the Firefox extension. It:

1. Initializes the MCP SDK's `McpServer` class
2. Registers all 65 tools with their schemas using Zod for parameter validation
3. Creates a `BrowserAPI` instance that manages WebSocket communication
4. Connects to a `StdioServerTransport` for AI client communication
5. Handles graceful shutdown when stdin closes

**Key Modules:**

| Module | Purpose |
|--------|---------|
| `server.ts` | Main entry point, tool definitions, MCP server initialization |
| `browser-api.ts` | WebSocket client, message routing, response handling |
| `util.ts` | Utility functions (port checking) |

**Communication:**
- **Input**: JSON-RPC over stdio from AI client
- **Output**: WebSocket messages to Firefox extension on port 8089
- **Build Output**: `dist/server.js`

**Dependencies:**
- `@modelcontextprotocol/sdk`: MCP protocol implementation
- `ws`: WebSocket server
- `dayjs`: Date/time formatting
- `@browser-control-mcp/common`: Shared types

---

### Common Module (`common/`)

**Purpose:** Shared type definitions and message contracts

**Location:** `common/`

The common module defines all TypeScript interfaces and types used by both the MCP server and Firefox extension, ensuring type-safe communication between components.

**Key Exports:**

| File | Purpose |
|------|---------|
| `server-messages.ts` | Command types sent from MCP server to extension |
| `extension-messages.ts` | Response types sent from extension to MCP server |
| `index.ts` | Re-exports all types |

**Message Type Structure:**

```typescript
// Server message (to extension)
interface ServerMessageRequest {
  cmd: string;           // Command identifier
  correlationId: string; // For request-response matching
  // ... command-specific parameters
}

// Extension message (to server)
interface ExtensionMessage {
  resource: string;      // Response type identifier
  correlationId: string; // Matches the request
  // ... response-specific data
}
```

---

### Firefox Extension (`firefox-extension/`)

**Purpose:** Browser-side tool implementation using WebExtension APIs

**Structure:**

```
firefox-extension/
├── background.ts       # Background script - WebSocket client, message handling
├── client.ts           # WebSocket client with reconnection logic
├── message-handler.ts  # Command routing and execution
├── extension-config.ts  # Tool registry, configuration, audit logging
├── auth.ts             # HMAC signature generation/validation
├── options.ts           # Options page UI logic
├── options.html        # Options page HTML
├── manifest.json       # Extension manifest (v2)
└── dist/               # Built JavaScript files
```

**Build Output:**
- `dist/background.js` (~115KB bundled)
- `dist/options.js`

**Permissions (13 types: 10 required, 3 optional):**

| Permission | Purpose |
|------------|---------|
| `tabs` | Access and modify browser tabs |
| `tabGroups` | Create and manage tab groups |
| `history` | Read browser history |
| `storage` | Extension local storage |
| `webRequest` | Monitor network requests |
| `webRequestBlocking` | Block/modify requests |
| `alarms` | Scheduled tasks |
| `bookmarks` | Read/write bookmarks |
| `downloads` | Manage downloads |
| `cookies` | Read/write cookies |
| `trialML` (optional) | Firefox ML API (Firefox 134+) |
| `find` (optional) | Find and highlight text in tabs |
| `*://*/*` (optional) | Access content on arbitrary domains |

**Manifest `commands` key (not a permission):** Keyboard shortcuts are declared via the top-level `commands` key in `manifest.json`, which defines five slots (`shortcut-1`…`shortcut-5`) allocated by `register-keyboard-shortcut`. `commands` is not a permission.

**Trial ML note:** The optional `trialML` permission gates Firefox's experimental `trial.ml` API (Firefox 134+, `browser.trial.ml`). It allows only one ML engine per extension at a time and exposes no delete or task-switch API: ML handlers track the first task used in a session, and a different ML task falls back to heuristics until the extension reloads (or the engine is evicted). `ml-classify-text` uses the `zero-shot-classification` task and `ml-translate-text` uses `Xenova/m2m100_418M` (`modelHub: "huggingface"`, `dtype: "q8"`), whose first use downloads model files. The `trial.ml` / `trialML` API is experimental and may change or be removed in future Firefox versions.

---

## Communication Flow

### Message Flow Diagram

```
┌──────────────┐     JSON-RPC      ┌──────────────┐     WebSocket     ┌──────────────┐
│   AI Client  │ ───────────────▶ │  MCP Server  │ ───────────────▶  │  Extension   │
│              │   tool/call      │              │  {cmd, params}   │              │
│              │                  │              │                  │              │
│              │ ◀─────────────── │              │ ◀─────────────── │              │
└──────────────┘   tool/result    └──────────────┘   {resource, ...} └──────────────┘
```

### Detailed Communication Steps

#### 1. Connection Establishment

1. **Extension Startup**: Extension loads, reads config from storage, generates secret if needed
2. **WebSocket Connect**: Extension connects to `ws://localhost:8089`
3. **Server Startup**: MCP server starts WebSocket server on configured port
4. **Handshake**: Connection established, ready for messages

#### 2. Tool Execution Flow

```
1. AI Client sends JSON-RPC request:
   {
     "jsonrpc": "2.0",
     "id": 1,
     "method": "tools/call",
     "params": {
       "name": "open-browser-tab",
       "arguments": { "url": "https://example.com" }
     }
   }

2. MCP Server validates and routes:
   - Validates input using Zod schema
   - Looks up tool handler
   - Calls BrowserAPI method (e.g., browserApi.openTab())

3. BrowserAPI sends WebSocket message:
   {
     "cmd": "open-tab",
     "url": "https://example.com",
     "correlationId": "abc123"
   }

4. Extension receives and processes:
   - Validates message signature (HMAC)
   - Checks tool is enabled
   - Adds audit log entry
   - Executes browser API call

5. Extension responds:
   {
     "resource": "opened-tab-id",
     "correlationId": "abc123",
     "tabId": 123
   }

6. BrowserAPI resolves promise, MCP returns result to AI
```

### Authentication Flow

```
Server                                    Extension
  │                                           │
  │  ←────── Connection Start ────────────    │
  │                                           │
  │  Every message includes:                   │
  │  {                                        │
  │    payload: {...},                        │
  │    signature: HMAC-SHA256(payload, secret)│
  │  }                                        │
  │                                           │
  │  Both sides verify signature before       │
  │  accepting messages                       │
```

### Connection Lifecycle

1. **Init**: Extension starts, reads config, generates secret if needed
2. **Connect**: WebSocket connection established to MCP server
3. **Active**: Messages flow bidirectionally with correlation IDs
4. **Reconnect**: If connection drops, extension automatically reconnects (2-second interval)
5. **Close**: On stdin close, MCP server shuts down gracefully

### Error Handling

| Error Type | Handling |
|------------|----------|
| Invalid signature | Message rejected, error sent to other party |
| Timeout | 1-second timeout for extension responses |
| Command disabled | Error message with tool name |
| Extension error | Error propagated back to AI client |

---

## Tool Execution Flow

### Complete Tool Execution Sequence

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ Step 1: AI Client Request                                                  │
└─────────────────────────────────────────────────────────────────────────────┘
   Claude Desktop sends JSON-RPC: tools/call
   
┌─────────────────────────────────────────────────────────────────────────────┐
│ Step 2: MCP Server Validation                                              │
└─────────────────────────────────────────────────────────────────────────────┘
   - Validate tool name exists
   - Validate parameters against Zod schema
   - Create BrowserAPI request with correlation ID
   
┌─────────────────────────────────────────────────────────────────────────────┐
│ Step 3: WebSocket Message Creation                                         │
└─────────────────────────────────────────────────────────────────────────────┘
   - Create server message: { cmd, ...params, correlationId }
   - Generate HMAC-SHA256 signature
   - Wrap in envelope: { payload, signature }
   - Send via WebSocket
   
┌─────────────────────────────────────────────────────────────────────────────┐
│ Step 4: Extension Message Reception                                        │
└─────────────────────────────────────────────────────────────────────────────┘
   - Parse JSON from WebSocket message
   - Verify HMAC signature matches
   - Extract correlation ID
   
┌─────────────────────────────────────────────────────────────────────────────┐
│ Step 5: Extension Authorization                                            │
└─────────────────────────────────────────────────────────────────────────────┘
   - Map command to tool ID
   - Check if tool is enabled in settings
   - Check domain against deny list (if applicable)
   - Add audit log entry
   
┌─────────────────────────────────────────────────────────────────────────────┐
│ Step 6: Browser API Execution                                              │
└─────────────────────────────────────────────────────────────────────────────┘
   - Route to appropriate handler in message-handler.ts
   - Execute WebExtension API call
   - Handle success/failure
   
┌─────────────────────────────────────────────────────────────────────────────┐
│ Step 7: Response Creation                                                  │
└─────────────────────────────────────────────────────────────────────────────┘
   - Create extension message: { resource, correlationId, ...data }
   - Generate HMAC signature
   - Send via WebSocket
   
┌─────────────────────────────────────────────────────────────────────────────┐
│ Step 8: MCP Server Response Resolution                                     │
└─────────────────────────────────────────────────────────────────────────────┘
   - Match correlation ID to pending request
   - Resolve promise with response data
   - Return JSON-RPC response to AI client
```

---

## Security Architecture

### Security Boundaries

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        AI Client (Claude Desktop)                          │
└─────────────────────────────────────────────────────────────────────────────┘
                                     │ JSON-RPC (stdio)
                                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                     MCP Server (Node.js Process)                           │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │ - Tool registration & validation                                    │   │
│  │ - Zod schema validation                                             │   │
│  │ - WebSocket server (localhost:8089)                                │   │
│  │ - HMAC message signing                                              │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                     │ WebSocket (localhost)
                                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                     Firefox Extension                                      │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │ - Message signature verification                                    │   │
│  │ - Tool enable/disable checks                                        │   │
│  │ - Domain deny list enforcement                                      │   │
│  │ - Audit logging                                                     │   │
│  │ - WebExtension API calls                                            │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                     │ WebExtensions API
                                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                     Firefox Browser                                         │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Security Measures

| Measure | Implementation |
|---------|---------------|
| Local-only binding | WebSocket binds to `localhost` (or `0.0.0.0` if containerized) |
| Shared secret | 128-bit UUID stored in extension storage, passed via ENV |
| Message signing | HMAC-SHA256 on JSON payload |
| Tool permissions | Per-tool enable/disable in extension settings |
| Domain deny list | Configurable list of blocked domains |
| Audit logging | Last 100 tool invocations logged with timestamp, tool, command, URL |
| No external deps | Extension has no third-party dependencies |

### Configuration

```typescript
// Environment variables for MCP server
EXTENSION_SECRET=    // Required: shared secret from extension
EXTENSION_PORT=8089 // Optional: WebSocket port (default: 8089)
CONTAINERIZED=       // Optional: set to bind to 0.0.0.0 instead of localhost
```

---

## Data Models

### BrowserTab

```typescript
interface BrowserTab {
  id?: number;
  url?: string;
  title?: string;
  lastAccessed?: number;
}
```

### BrowserWindow

```typescript
interface BrowserWindow {
  id?: number;
  title?: string;
  url?: string;
  focused?: boolean;
  top?: number;
  left?: number;
  width?: number;
  height?: number;
  tabs?: BrowserTab[];
}
```

### Server Message Envelope

```typescript
interface ServerMessageRequest {
  cmd: string;           // Command identifier
  correlationId: string; // Request-response correlation
  [key: string]: any;    // Command-specific parameters
}

interface SignedMessage {
  payload: ServerMessageRequest;
  signature: string;      // HMAC-SHA256 of JSON.stringify(payload)
}
```

### Extension Message Envelope

```typescript
interface ExtensionMessage {
  resource: string;       // Response type identifier
  correlationId: string;  // Matches request
  [key: string]: any;    // Response-specific data
}

interface SignedExtensionMessage {
  payload: ExtensionMessage;
  signature: string;      // HMAC-SHA256
}

interface ExtensionError {
  correlationId: string;
  errorMessage: string;
}
```

### Tool Definition Structure

```typescript
interface ToolInfo {
  id: string;           // Unique identifier
  name: string;         // Display name
  description: string;  // User-facing description
}

interface ToolSettings {
  [toolId: string]: boolean;  // true = enabled, false = disabled
}
```

### Configuration Schema

```typescript
interface ExtensionConfig {
  secret: string;              // HMAC shared secret
  toolSettings?: ToolSettings; // Per-tool enable/disable
  domainDenyList?: string[];   // Blocked domains
  ports: number[];             // WebSocket ports to connect
  auditLog?: AuditLogEntry[];  // Last 100 invocations
}

interface AuditLogEntry {
  toolId: string;
  command: string;
  timestamp: number;
  url?: string;
}
```

---

## Build System

### Monorepo Structure

The project uses nx for monorepo management:

```
browser-control-mcp/
├── package.json           # Root package (nx workspace)
├── mcp-server/           # MCP server package
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── server.ts
│       ├── browser-api.ts
│       └── util.ts
├── common/              # Shared types package
│   ├── package.json
│   └── src/
│       ├── index.ts
│       ├── server-messages.ts
│       └── extension-messages.ts
├── firefox-extension/  # Firefox extension package
│   ├── package.json
│   ├── tsconfig.json
│   ├── manifest.json
│   └── src/
│       ├── background.ts
│       ├── client.ts
│       ├── message-handler.ts
│       ├── extension-config.ts
│       └── ...
└── nx.json
```

### Build Commands

| Command | Purpose |
|---------|---------|
| `npm install` | Install all dependencies |
| `npm run build` | Build all packages in parallel |
| `nx build mcp-server` | Build MCP server only |
| `nx build firefox-extension` | Build extension only |

### Build Outputs

| Package | Output | Size |
|---------|--------|------|
| MCP Server | `mcp-server/dist/server.js` | ~50KB |
| Firefox Extension | `firefox-extension/dist/background.js` | ~115KB |
| Firefox Extension | `firefox-extension/dist/options.js` | ~30KB |

### Build Tools

| Tool | Purpose |
|------|---------|
| `nx` | Monorepo orchestration |
| `tsc` | TypeScript compilation for MCP server |
| `esbuild` | Bundling for Firefox extension |

---

## Extension Architecture

### Manifest (v2)

The extension uses Manifest V2 with the following key configuration:

```json
{
  "manifest_version": 2,
  "name": "Browser Control MCP",
  "version": "1.5.0",
  "browser_specific_settings": {
    "gecko": {
      "strict_min_version": "134.0"
    }
  },
  "permissions": [
    "tabs", "tabGroups", "history", "storage",
    "webRequest", "webRequestBlocking",
    "alarms", "bookmarks", "downloads", "cookies"
  ],
  "optional_permissions": [
    "*://*/*", "find", "trialML"
  ],
  "commands": {
    "shortcut-1": { "description": "Dynamic keyboard shortcut 1 (configurable via register-keyboard-shortcut)" },
    "shortcut-2": { "description": "Dynamic keyboard shortcut 2 (configurable via register-keyboard-shortcut)" },
    "shortcut-3": { "description": "Dynamic keyboard shortcut 3 (configurable via register-keyboard-shortcut)" },
    "shortcut-4": { "description": "Dynamic keyboard shortcut 4 (configurable via register-keyboard-shortcut)" },
    "shortcut-5": { "description": "Dynamic keyboard shortcut 5 (configurable via register-keyboard-shortcut)" }
  },
  "background": {
    "scripts": ["dist/background.js"]
  },
  "options_ui": {
    "page": "options.html"
  }
}
```

### Background Script Lifecycle

1. **Extension Load**: `background.ts` executes on extension startup
2. **Config Check**: Reads config from `browser.storage.local`
3. **Secret Generation**: If no secret exists, generates UUID and opens options page
4. **WebSocket Connect**: For each configured port, creates WebSocket client
5. **Message Handling**: Registers listener for incoming messages
6. **Reconnection**: Automatic reconnection on connection loss (2-second interval)

### Content Script Injection

Content scripts are not permanently injected. Instead, the extension uses the `scripting` API to execute scripts on-demand:

```typescript
// Example: Execute script in tab
await browser.tabs.executeScript(tabId, {
  code: `document.querySelector('${selector}').click();`
});
```

### Options Page

The options page (`options.html` + `options.ts`) provides:

- Display of the generated secret (for MCP server configuration)
- WebSocket port configuration
- Per-tool enable/disable toggles
- Domain deny list management
- Audit log viewer
- Clear audit log button

---

## Testing Architecture

### Test Framework

| Framework | Purpose |
|-----------|---------|
| Jest | Test runner |
| ts-jest | TypeScript support |
| jest-environment-jsdom | Browser API mocking |

### Test Structure

```
firefox-extension/
├── __tests__/
│   ├── setup.ts          # Test setup and mocks
│   └── message-handler.test.ts
├── jest.config.js
└── tsconfig.test.json
```

### Testing Approach

1. **Unit Tests**: Test individual handlers in message-handler.ts
2. **Mock Browser APIs**: Use jest-environment-jsdom to mock WebExtension APIs
3. **Message Flow Tests**: Test command → handler → response cycle

### Test Example

```typescript
// Mock browser API
global.browser = {
  tabs: {
    create: jest.fn().mockResolvedValue({ id: 123 }),
    query: jest.fn().mockResolvedValue([{ id: 1, url: 'https://example.com' }])
  },
  // ... other APIs
};

// Test handler
const handler = new MessageHandler(mockClient);
await handler.handleDecodedMessage({
  cmd: 'open-tab',
  url: 'https://example.com',
  correlationId: 'test-123'
});

expect(browser.tabs.create).toHaveBeenCalledWith({ url: 'https://example.com' });
```

---

## Diagrams

### System Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              AI Client                                      │
│                          (Claude Desktop)                                   │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      │ JSON-RPC (stdio)
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                            MCP Server                                       │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  McpServer (SDK)                                                    │   │
│  │  - Tool registry (65 tools)                                         │   │
│  │  - Zod validation                                                   │   │
│  │  - Stdio transport                                                  │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  BrowserAPI                                                         │   │
│  │  - WebSocket client                                                │   │
│  │  - HMAC signing                                                    │   │
│  │  - Request/response correlation                                   │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      │ WebSocket (localhost:8089)
                                      │ HMAC-signed messages
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          Firefox Extension                                   │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  WebsocketClient                                                    │   │
│  │  - Connection management                                           │   │
│  │  - Auto-reconnect                                                  │   │
│  │  - Signature verification                                         │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  MessageHandler                                                    │   │
│  │  - Command routing                                                │   │
│  │  - Permission checking                                            │   │
│  │  - Audit logging                                                  │   │
│  │  - 65 command handlers                                            │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Extension Config                                                  │   │
│  │  - Tool settings                                                   │   │
│  │  - Domain deny list                                               │   │
│  │  - Audit log                                                      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      │ WebExtension APIs
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           Firefox Browser                                    │
│  - Tabs, Windows, History                                                  │
│  - Bookmarks, Downloads, Cookies                                            │
│  - Scripting, webRequest                                                   │
│  - ML APIs (Firefox 134+)                                                  │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Message Flow Sequence

```
AI Client              MCP Server              Extension              Browser
   │                      │                       │                      │
   │──tool/call─────────▶│                       │                      │
   │                     │──{cmd, params}───────▶│                      │
   │                     │   (HMAC signed)       │──browser.tabs.*─────▶│
   │                     │                       │                      │
   │                     │                       │◀───result────────────│
   │                     │◀──{resource, data}───│                      │
   │                     │   (HMAC signed)       │                      │
   │◀──result───────────│                       │                      │
   │                     │                       │                      │
```

### Security Boundary Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              Trusted Zone                                    │
│                                                                             │
│   ┌──────────────┐    ┌──────────────┐    ┌──────────────┐                │
│   │ Claude       │    │ MCP Server   │    │ Extension    │                │
│   │ Desktop     │───▶│ (localhost)  │───▶│ (verified)   │                │
│   └──────────────┘    └──────┬───────┘    └──────────────┘                │
│                              │                                               │
│                     HMAC-SHA256                                             │
│                     Signature                                               │
└──────────────────────────────┼──────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           Security Controls                                 │
│                                                                             │
│  - EXTENSION_SECRET environment variable                                    │
│  - Per-tool enable/disable settings                                         │
│  - Domain deny list                                                         │
│  - Audit logging (100 entries)                                              │
│  - localhost-only binding                                                   │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Development Guide

### Local Development Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Build the project:**
   ```bash
   npm run build
   ```

3. **Configure Firefox:**
   - Navigate to `about:debugging`
   - Click "Load Temporary Add-on"
   - Select `firefox-extension/manifest.json`

4. **Configure MCP Server:**
   ```bash
   export EXTENSION_SECRET=<secret-from-extension-options>
   cd mcp-server
   npm start
   ```

5. **Configure Claude Desktop:**
   Add to `claude_desktop_config.json`:
   ```json
   {
     "mcpServers": {
       "browser-control": {
         "command": "node",
         "args": ["/path/to/mcp-server/dist/server.js"],
         "env": {
           "EXTENSION_SECRET": "<your-secret>"
         }
       }
     }
   }
   ```

### Debugging Techniques

| Issue | Debug Approach |
|-------|----------------|
| Connection refused | Check port 8089 not in use, firewall settings |
| Invalid signature | Verify EXTENSION_SECRET matches in both places |
| Tool not working | Check tool enabled in extension options |
| Extension not loading | Check for JavaScript errors in `about:debugging` |

### Adding New Tools

1. **Define message types** in `common/server-messages.ts` and `common/extension-messages.ts`
2. **Add tool handler** in `firefox-extension/message-handler.ts`
3. **Register tool** in `firefox-extension/extension-config.ts`
4. **Add tool definition** in `mcp-server/server.ts`
5. **Add BrowserAPI method** in `mcp-server/browser-api.ts`

### Testing Procedures

```bash
# Run extension tests
cd firefox-extension
npm test

# Run server build
cd mcp-server
npm run build

# Full build
npm run build
```

---

## Tool Categories (65 Total)

| Phase | Category | Tools |
|-------|----------|-------|
| 1 | Basic Tab Operations | open-browser-tab, close-browser-tabs, get-list-of-open-tabs, get-recent-browser-history, get-tab-web-content, reorder-browser-tabs, find-highlight-in-browser-tab, group-browser-tabs |
| 2 | Scripting API | click-element, fill-input, scroll-to-element, execute-script, highlight-element, extract-element-text, extract-element-attribute, simulate-keypress |
| 3 | Keyboard Shortcuts | register-keyboard-shortcut, list-registered-shortcuts |
| 4 | Advanced Tab Control | discard-tab, reload-tab, duplicate-tab, set-tab-zoom, get-tab-zoom, mute-tab, unmute-tab, navigate-tab-back, navigate-tab-forward, print-tab, select-multiple-tabs |
| 5 | Window Management | create-window, get-window-list, update-window, close-window, move-tab-to-window |
| 6 | ML API | ml-summarize-page, ml-classify-text, ml-answer-question, ml-extract-entities, ml-translate-text |
| 7 | Network Monitoring | start-network-monitoring, stop-network-monitoring, get-network-logs, clear-network-logs |
| 8 | Scheduled Tasks | create-scheduled-task, list-scheduled-tasks, cancel-scheduled-task |
| 9 | Storage | get-storage-data, set-storage-data |
| 10 | Bookmarks | create-bookmark, get-bookmarks, search-bookmarks, update-bookmark, delete-bookmark |
| 11 | Downloads | start-download, get-downloads, cancel-download, open-download |
| 12 | Cookies | get-cookies, set-cookie, delete-cookie |
| 13 | Content Extraction | extract-tables, extract-forms, extract-links, extract-images, extract-structured-data |

---

## Appendix: File Reference

### Key Source Files

| File | Description |
|------|-------------|
| [`mcp-server/server.ts`](mcp-server/server.ts) | Main MCP server with all tool definitions |
| [`mcp-server/browser-api.ts`](mcp-server/browser-api.ts) | WebSocket communication layer |
| [`common/server-messages.ts`](common/server-messages.ts) | Server→Extension message types |
| [`common/extension-messages.ts`](common/extension-messages.ts) | Extension→Server message types |
| [`firefox-extension/background.ts`](firefox-extension/background.ts) | Extension entry point |
| [`firefox-extension/client.ts`](firefox-extension/client.ts) | WebSocket client with reconnection |
| [`firefox-extension/message-handler.ts`](firefox-extension/message-handler.ts) | Command routing (65 handlers) |
| [`firefox-extension/extension-config.ts`](firefox-extension/extension-config.ts) | Tool registry and configuration |
| [`firefox-extension/auth.ts`](firefox-extension/auth.ts) | HMAC signature utilities |
| [`firefox-extension/manifest.json`](firefox-extension/manifest.json) | Extension manifest |
