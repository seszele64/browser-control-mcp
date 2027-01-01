# Tasks: extend-mcp-tools

## 1. Foundation & Shared Infrastructure

- [x] 1.1 Update Firefox extension manifest with new permissions (scripting, commands, webRequest, alarms, storage, bookmarks, downloads, cookies, trialML)
- [x] 1.2 Add new command types to common/server-messages.ts
- [N/A] 1.3 Add new message handlers to common/extension-messages.ts
- [x] 1.4 Create shared utility functions for permission checking in extension
- [x] 1.5 Create error handling middleware for new command types

## 2. Priority 1: Scripting API (8 tools)

- [x] 2.1 Implement click-element command in extension
- [x] 2.2 Implement fill-input command in extension
- [x] 2.3 Implement scroll-to-element command in extension
- [x] 2.4 Implement execute-script command in extension
- [x] 2.5 Implement highlight-element command in extension
- [x] 2.6 Implement extract-element-text command in extension
- [x] 2.7 Implement extract-element-attribute command in extension
- [x] 2.8 Implement simulate-keypress command in extension
- [x] 2.9 Add Zod schemas for all 8 scripting tools in mcp-server/server.ts
- [x] 2.10 Add command dispatch for scripting commands in mcp-server/browser-api.ts

## 3. Priority 2: Keyboard Shortcuts (2 tools)

- [x] 3.1 Implement register-keyboard-shortcut command in extension
- [x] 3.2 Implement list-registered-shortcuts command in extension
- [x] 3.3 Add Zod schemas for keyboard shortcut tools in mcp-server/server.ts
- [x] 3.4 Add command dispatch for keyboard shortcut commands in mcp-server/browser-api.ts

## 4. Priority 3: Advanced Tab Control (11 tools)

- [x] 4.1 Implement discard-tab command in extension
- [x] 4.2 Implement reload-tab command in extension
- [x] 4.3 Implement duplicate-tab command in extension
- [x] 4.4 Implement set-tab-zoom command in extension
- [x] 4.5 Implement get-tab-zoom command in extension
- [x] 4.6 Implement mute-tab command in extension
- [x] 4.7 Implement unmute-tab command in extension
- [x] 4.8 Implement navigate-tab-back command in extension
- [x] 4.9 Implement navigate-tab-forward command in extension
- [x] 4.10 Implement print-tab command in extension
- [x] 4.11 Implement select-multiple-tabs command in extension
- [x] 4.12 Add Zod schemas for all 11 tab control tools in mcp-server/server.ts
- [x] 4.13 Add command dispatch for tab control commands in mcp-server/browser-api.ts

## 5. Priority 4: Window Management (5 tools)

- [x] 5.1 Implement create-window command in extension
- [x] 5.2 Implement get-window-list command in extension
- [x] 5.3 Implement update-window command in extension
- [x] 5.4 Implement close-window command in extension
- [x] 5.5 Implement move-tab-to-window command in extension
- [x] 5.6 Add Zod schemas for all 5 window management tools in mcp-server/server.ts
- [x] 5.7 Add command dispatch for window management commands in mcp-server/browser-api.ts

## 6. Priority 5: ML API - Local AI (5 tools)

- [x] 6.1 Add Firefox version checking for ML API availability
- [x] 6.2 Implement summarize-page command in extension
- [x] 6.3 Implement classify-text command in extension
- [x] 6.4 Implement answer-question command in extension
- [x] 6.5 Implement extract-entities command in extension
- [x] 6.6 Implement translate-text command in extension
- [x] 6.7 Add Zod schemas for all 5 ML tools in mcp-server/server.ts
- [x] 6.8 Add command dispatch for ML commands in mcp-server/browser-api.ts
- [x] 6.9 Add graceful error handling for Firefox versions < 134

## 7. Priority 6: Network Monitoring (4 tools)

- [x] 7.1 Implement session-based monitoring infrastructure in extension
- [x] 7.2 Implement start-network-monitoring command in extension
- [x] 7.3 Implement stop-network-monitoring command in extension
- [x] 7.4 Implement get-network-logs command in extension
- [x] 7.5 Implement clear-network-logs command in extension
- [x] 7.6 Add Zod schemas for all 4 network monitoring tools in mcp-server/server.ts
- [x] 7.7 Add command dispatch for network monitoring commands in mcp-server/browser-api.ts

## 8. Priority 7: Scheduled Tasks (3 tools)

- [x] 8.1 Implement create-scheduled-task command in extension
- [x] 8.2 Implement list-scheduled-tasks command in extension
- [x] 8.3 Implement cancel-scheduled-task command in extension
- [x] 8.4 Add Zod schemas for all 3 scheduled task tools in mcp-server/server.ts
- [x] 8.5 Add command dispatch for scheduled task commands in mcp-server/browser-api.ts

## 9. Priority 8: Storage & Data (2 tools)

- [x] 9.1 Implement get-storage-data command in extension
- [x] 9.2 Implement set-storage-data command in extension
- [x] 9.3 Add Zod schemas for storage tools in mcp-server/server.ts
- [x] 9.4 Add command dispatch for storage commands in mcp-server/browser-api.ts

## 10. Priority 9: Bookmarks (5 tools)

- [x] 10.1 Implement create-bookmark command in extension
- [x] 10.2 Implement get-bookmarks command in extension
- [x] 10.3 Implement search-bookmarks command in extension
- [x] 10.4 Implement update-bookmark command in extension
- [x] 10.5 Implement delete-bookmark command in extension
- [x] 10.6 Add Zod schemas for all 5 bookmark tools in mcp-server/server.ts
- [x] 10.7 Add command dispatch for bookmark commands in mcp-server/browser-api.ts

## 11. Priority 10: Downloads (4 tools)

- [x] 11.1 Implement start-download command in extension
- [x] 11.2 Implement get-downloads command in extension
- [x] 11.3 Implement cancel-download command in extension
- [x] 11.4 Implement open-download command in extension
- [x] 11.5 Add Zod schemas for all 4 download tools in mcp-server/server.ts
- [x] 11.6 Add command dispatch for download commands in mcp-server/browser-api.ts

## 12. Priority 11: Cookies (3 tools)

- [x] 12.1 Implement get-cookies command in extension
- [x] 12.2 Implement set-cookie command in extension
- [x] 12.3 Implement delete-cookie command in extension
- [x] 12.4 Add Zod schemas for all 3 cookie tools in mcp-server/server.ts
- [x] 12.5 Add command dispatch for cookie commands in mcp-server/browser-api.ts

## 13. Priority 12: Advanced Content Extraction (5 tools)

- [x] 13.1 Implement extract-tables command in extension
- [x] 13.2 Implement extract-forms command in extension
- [x] 13.3 Implement extract-links command in extension
- [x] 13.4 Implement extract-images command in extension
- [x] 13.5 Implement extract-structured-data command in extension
- [x] 13.6 Add Zod schemas for all 5 content extraction tools in mcp-server/server.ts
- [x] 13.7 Add command dispatch for content extraction commands in mcp-server/browser-api.ts

## 14. Testing & Documentation

- [x] 14.1 Add integration tests for each priority category
- [x] 14.2 Update README with new tool documentation
- [x] 14.3 Add permission requirements documentation
- [x] 14.4 Create example usage scripts for key tools
- [x] 14.5 Test end-to-end workflows with Claude Code
