# Design: extend-mcp-tools

## Context

The Browser Control MCP project enables Claude to control Firefox through a WebSocket connection between an MCP server and a Firefox extension. Currently, only 8 basic tools exist focused on tab operations, history, and content retrieval.

This design addresses extending the MCP with 57 new tools across 12 priority categories, leveraging Firefox WebExtensions APIs for advanced browser automation.

### Current Architecture

The existing three-component architecture:
1. **MCP Server** (`mcp-server/server.ts`): Defines MCP tools with Zod schemas, sends commands to extension
2. **Browser API** (`mcp-server/browser-api.ts`): WebSocket client for extension communication
3. **Firefox Extension**: Receives commands, executes WebExtensions APIs, returns responses

### Communication Protocol

Server → Extension messages use signed commands in `common/server-messages.ts`:
```typescript
interface ServerMessageRequest {
  cmd: string;
  correlationId: string;
  // ... command-specific fields
}
```

Extension → Server responses use `common/extension-messages.ts`:
```typescript
interface ExtensionMessageBase {
  resource: string;
  correlationId: string;
}
```

## Goals / Non-Goals

**Goals:**
- Add 57 new MCP tools across 12 priority categories
- Implement Firefox WebExtensions API bindings via existing WebSocket channel
- Maintain security model (signed messages, permission-based access)
- Support progressive implementation (priority-based rollout)
- Ensure backward compatibility with existing 8 tools

**Non-Goals:**
- Chrome/Chromium browser support (Firefox-only)
- Real-time bidirectional events (one-way command/response only)
- Browser extension UI customization beyond tool functionality
- Cloud ML integration (Firefox on-device ML only)

## Decisions

### D1: Staged Implementation by Priority

**Decision**: Implement tools in priority order (Priority 1 first, Priority 12 last)

**Rationale**: 
- Priority 1 (Scripting API) provides highest value for automation
- Allows testing and validation at each stage
- Reduces risk of large concurrent changes

**Alternatives Considered**:
- Parallel implementation: Too risky, harder to test
- Random order: Doesn't respect dependencies between tools

---

### D2: Extension Manifest Permission Model

**Decision**: Tools require corresponding Firefox extension permissions, enabled via `optional_permissions` in manifest

**Rationale**:
- Follows Firefox security model
- Users can enable permissions as needed
- Clear permission → tool mapping

**Alternatives Considered**:
- All permissions at once: Security risk, harder to review
- Runtime permission requests: Adds complexity, not all APIs support it

---

### D3: ML API Version Gating

**Decision**: ML tools check Firefox version (133+) at runtime and return clear error if unsupported

**Rationale**:
- Firefox 133 introduced experimental ML API
- Allows graceful degradation on older versions
- Clear error messaging for users

**Alternatives Considered**:
- Always fail: Poor UX
- Hide ML tools: Doesn't help users understand why

---

### D4: Command Naming Convention

**Decision**: Use kebab-case command names matching tool names (e.g., `click-element`)

**Rationale**:
- Consistent with MCP tool naming convention
- Easy to map between server and extension
- Avoids case sensitivity issues

---

### D5: Network Monitoring Session Model

**Decision**: Network monitoring uses explicit start/stop with session IDs, stores logs in extension memory

**Rationale**:
- Allows pagination of large request logs
- Session cleanup prevents memory leaks
- Supports multiple concurrent monitoring sessions

**Alternatives Considered**:
- Always-on monitoring: Performance impact, too much data
- Persistent storage: Complexity, privacy concerns

---

## Risks / Trade-offs

### R1: Large Number of New Commands

**Risk**: 57 new commands create complexity in implementation and testing

**Mitigation**: 
- Implement in priority order
- Create shared handler utilities for common patterns
- Add integration tests per capability

---

### R2: WebExtensions API Availability

**Risk**: Some Firefox WebExtensions APIs may have platform restrictions or require specific Firefox versions

**Mitigation**:
- Check API availability before execution
- Return clear error messages
- Document API requirements per tool

---

### R3: Content Script Injection Security

**Risk**: Script injection tools require host permissions, could be misused

**Mitigation**:
- Require explicit host permissions
- Log script executions for audit
- Consider sandbox mode for sensitive operations

---

### R4: Memory Usage with Network Monitoring

**Risk**: Long-running network monitoring could consume significant memory

**Mitigation**:
- Session-based cleanup
- Configurable log limits
- Clear warning when logs exceed threshold

---

### R5: ML API Stability

**Risk**: Firefox ML API is experimental and may change

**Mitigation**:
- Version gating (Firefox 133+)
- Try/catch around ML calls
- Graceful degradation message

---

## Migration Plan

1. **Phase 1** (Foundation + Priority 1): Scripting API
   - Set up project structure for new tools
   - Update manifest permissions (scripting, activeTab)
   - Add command handlers to extension for DOM interaction tools
   - Add tool definitions to MCP server (click-element, fill-input, scroll-to-element, execute-script, highlight-element, extract-element-text, extract-element-attribute, simulate-keypress)

2. **Phase 2** (Priority 2-3): Keyboard Shortcuts + Advanced Tab Control
   - Add keyboard shortcut registration (register-keyboard-shortcut, list-registered-shortcuts)
   - Implement tab lifecycle tools (discard-tab, reload-tab, duplicate-tab, set-tab-zoom, get-tab-zoom, mute-tab, unmute-tab, navigate-tab-back, navigate-tab-forward, print-tab, select-multiple-tabs)

3. **Phase 3** (Priority 4-6): Window Management + ML API + Network Monitoring
   - Add window operations (create-window, get-window-list, update-window, close-window, move-tab-to-window)
   - Implement ML tools with version gating (summarize-page, classify-text, answer-question, extract-entities, translate-text)
   - Add network monitoring with session model (start-network-monitoring, stop-network-monitoring, get-network-logs, clear-network-logs)

4. **Phase 4** (Priority 7-12): Storage, Bookmarks, Downloads, Cookies, Scheduled Tasks, Content Extraction
   - Storage management (get-storage-data, set-storage-data)
   - Bookmark operations (create-bookmark, get-bookmarks, search-bookmarks, update-bookmark, delete-bookmark)
   - Download management (start-download, get-downloads, cancel-download, open-download)
   - Cookie operations (get-cookies, set-cookie, delete-cookie)
   - Scheduled tasks (create-scheduled-task, list-scheduled-tasks, cancel-scheduled-task)
   - Advanced content extraction (extract-tables, extract-forms, extract-links, extract-images, extract-structured-data)

---

## Open Questions

### Q1: Should ML tools fall back to server-side processing?

**Question**: If Firefox ML API is unavailable, should the MCP server attempt to call an external ML service?

**Status**: Not in scope - keep ML as Firefox-only for privacy and simplicity

---

### Q2: How to handle extension updates during long-running operations?

**Question**: If a user updates the extension while network monitoring is active, what happens?

**Status**: Need to define cleanup behavior - currently undefined

---

### Q3: Performance limits for script execution?

**Question**: Should there be timeout limits on execute-script, and what should they be?

**Status**: Use 30-second default timeout, make configurable
