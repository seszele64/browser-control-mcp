/**
 * Configuration management for Browser Control MCP extension
 */

import { ServerMessageRequest } from "@browser-control-mcp/common/server-messages";

const DEFAULT_WS_PORT = 8089;
const AUDIT_LOG_SIZE_LIMIT = 100; // Maximum number of audit log entries to keep

// Define all available tools with their IDs and descriptions
export interface ToolInfo {
  id: string;
  name: string;
  description: string;
}

export const AVAILABLE_TOOLS: ToolInfo[] = [
  {
    id: "open-browser-tab",
    name: "Open Browser Tab",
    description: "Allows the MCP server to open new browser tabs"
  },
  {
    id: "close-browser-tabs",
    name: "Close Browser Tabs",
    description: "Allows the MCP server to close browser tabs"
  },
  {
    id: "get-list-of-open-tabs",
    name: "Get List of Open Tabs",
    description: "Allows the MCP server to get a list of all open tabs"
  },
  {
    id: "get-recent-browser-history",
    name: "Get Recent Browser History",
    description: "Allows the MCP server to access your recent browsing history"
  },
  {
    id: "get-tab-web-content",
    name: "Get Tab Web Content",
    description: "Allows the MCP server to read the content of web pages"
  },
  {
    id: "reorder-browser-tabs",
    name: "Reorder/Group Browser Tabs",
    description: "Allows the MCP server to reorder/group your browser tabs"
  },
  {
    id: "find-highlight-in-browser-tab",
    name: "Find and Highlight in Browser Tab",
    description: "Allows the MCP server to search for and highlight text in web pages"
  },
  // Scripting API Tools
  {
    id: "scripting-click-element",
    name: "Click Element",
    description: "Allows the MCP server to click elements on web pages"
  },
  {
    id: "scripting-fill-input",
    name: "Fill Input",
    description: "Allows the MCP server to fill input fields on web pages"
  },
  {
    id: "scripting-scroll-to-element",
    name: "Scroll to Element",
    description: "Allows the MCP server to scroll to elements on web pages"
  },
  {
    id: "scripting-execute-script",
    name: "Execute Script",
    description: "Allows the MCP server to execute arbitrary JavaScript in web pages"
  },
  {
    id: "scripting-highlight-element",
    name: "Highlight Element",
    description: "Allows the MCP server to visually highlight elements on web pages"
  },
  {
    id: "scripting-extract-element-text",
    name: "Extract Element Text",
    description: "Allows the MCP server to extract text content from elements"
  },
  {
    id: "scripting-extract-element-attribute",
    name: "Extract Element Attribute",
    description: "Allows the MCP server to extract attributes from elements"
  },
  {
    id: "scripting-simulate-keypress",
    name: "Simulate Keypress",
    description: "Allows the MCP server to simulate keyboard input"
  },
  // Keyboard Shortcuts Tools
  {
    id: "register-keyboard-shortcut",
    name: "Register Keyboard Shortcut",
    description: "Allows the MCP server to register keyboard shortcuts (Firefox limitation: shortcuts must be predefined in manifest)"
  },
  {
    id: "list-registered-shortcuts",
    name: "List Registered Shortcuts",
    description: "Allows the MCP server to list all registered keyboard shortcuts"
  },
  // Advanced Tab Control Tools
  {
    id: "discard-browser-tab",
    name: "Discard Browser Tab",
    description: "Allows the MCP server to discard (unload from memory) browser tabs"
  },
  {
    id: "reload-browser-tab",
    name: "Reload Browser Tab",
    description: "Allows the MCP server to reload browser tabs"
  },
  {
    id: "duplicate-browser-tab",
    name: "Duplicate Browser Tab",
    description: "Allows the MCP server to duplicate browser tabs"
  },
  {
    id: "set-tab-zoom",
    name: "Set Tab Zoom",
    description: "Allows the MCP server to set zoom level for browser tabs"
  },
  {
    id: "get-tab-zoom",
    name: "Get Tab Zoom",
    description: "Allows the MCP server to get zoom level for browser tabs"
  },
  {
    id: "mute-browser-tab",
    name: "Mute Browser Tab",
    description: "Allows the MCP server to mute audio in browser tabs"
  },
  {
    id: "unmute-browser-tab",
    name: "Unmute Browser Tab",
    description: "Allows the MCP server to unmute audio in browser tabs"
  },
  {
    id: "navigate-tab-back",
    name: "Navigate Tab Back",
    description: "Allows the MCP server to navigate back in browser tab history"
  },
  {
    id: "navigate-tab-forward",
    name: "Navigate Tab Forward",
    description: "Allows the MCP server to navigate forward in browser tab history"
  },
  {
    id: "print-browser-tab",
    name: "Print Browser Tab",
    description: "Allows the MCP server to print browser tabs"
  },
  {
    id: "select-multiple-tabs",
    name: "Select Multiple Tabs",
    description: "Allows the MCP server to select/highlight multiple tabs at once"
  },
  // Window Management Tools
  {
    id: "create-browser-window",
    name: "Create Browser Window",
    description: "Allows the MCP server to create new browser windows"
  },
  {
    id: "get-window-list",
    name: "Get Window List",
    description: "Allows the MCP server to get a list of all open windows"
  },
  {
    id: "update-browser-window",
    name: "Update Browser Window",
    description: "Allows the MCP server to update window properties (position, size, state)"
  },
  {
    id: "close-browser-window",
    name: "Close Browser Window",
    description: "Allows the MCP server to close browser windows"
  },
  {
    id: "move-tab-to-window",
    name: "Move Tab to Window",
    description: "Allows the MCP server to move tabs between windows"
  },
  // ML API Tools
  {
    id: "ml-summarize-page",
    name: "ML Summarize Page",
    description: "Uses Firefox ML API to summarize web page content using local AI"
  },
  {
    id: "ml-classify-text",
    name: "ML Classify Text",
    description: "Uses Firefox ML API to classify text into categories using local AI"
  },
  {
    id: "ml-answer-question",
    name: "ML Answer Question",
    description: "Uses Firefox ML API to answer questions based on context using local AI"
  },
  {
    id: "ml-extract-entities",
    name: "ML Extract Entities",
    description: "Uses Firefox ML API to extract named entities from text using local AI"
  },
  {
    id: "ml-translate-text",
    name: "ML Translate Text",
    description: "Uses Firefox ML API to translate text using local AI"
  },
  // Network Monitoring Tools
  {
    id: "start-network-monitoring",
    name: "Start Network Monitoring",
    description: "Start monitoring HTTP requests/responses in a browser tab using webRequest API"
  },
  {
    id: "stop-network-monitoring",
    name: "Stop Network Monitoring",
    description: "Stop network monitoring session and return total request count"
  },
  {
    id: "get-network-logs",
    name: "Get Network Logs",
    description: "Retrieve captured network request/response logs with pagination"
  },
  {
    id: "clear-network-logs",
    name: "Clear Network Logs",
    description: "Clear captured network logs for a monitoring session"
  },
  // Scheduled Tasks Tools
  {
    id: "create-scheduled-task",
    name: "Create Scheduled Task",
    description: "Create a scheduled task that runs at a specified time using Firefox's alarms API"
  },
  {
    id: "list-scheduled-tasks",
    name: "List Scheduled Tasks",
    description: "List all scheduled tasks"
  },
  {
    id: "cancel-scheduled-task",
    name: "Cancel Scheduled Task",
    description: "Cancel a scheduled task by name"
  },
  // Storage & Data Tools
  {
    id: "get-storage-data",
    name: "Get Storage Data",
    description: "Get data from the browser extension storage"
  },
  {
    id: "set-storage-data",
    name: "Set Storage Data",
    description: "Set data in the browser extension storage"
  },
  // Bookmark Management Tools
  {
    id: "create-bookmark",
    name: "Create Bookmark",
    description: "Create a new bookmark in the browser"
  },
  {
    id: "get-bookmarks",
    name: "Get Bookmarks",
    description: "Get bookmarks by ID or retrieve the full bookmark tree"
  },
  {
    id: "search-bookmarks",
    name: "Search Bookmarks",
    description: "Search bookmarks by query string (matches title/URL)"
  },
  {
    id: "update-bookmark",
    name: "Update Bookmark",
    description: "Update bookmark properties (title, URL)"
  },
  {
    id: "delete-bookmark",
    name: "Delete Bookmark",
    description: "Delete a bookmark or folder (with children)"
  },
  // Download Management Tools
  {
    id: "start-download",
    name: "Start Download",
    description: "Start a download from a URL with optional filename and save location"
  },
  {
    id: "get-downloads",
    name: "Get Downloads",
    description: "Get download information by ID or list all downloads with status"
  },
  {
    id: "cancel-download",
    name: "Cancel Download",
    description: "Cancel an active download (cannot cancel already completed downloads)"
  },
  {
    id: "open-download",
    name: "Open Download",
    description: "Open a downloaded file with the default application"
  },
  // Cookie Management Tools
  {
    id: "get-cookies",
    name: "Get Cookies",
    description: "Get cookies for a URL with optional filters (name, secure, httpOnly, sameSite)"
  },
  {
    id: "set-cookie",
    name: "Set Cookie",
    description: "Set a cookie with URL, name, value, and optional attributes (expires, secure, httpOnly, sameSite, path)"
  },
  {
    id: "delete-cookie",
    name: "Delete Cookie",
    description: "Delete a cookie by URL and name"
  },
  // Content Extraction Tools
  {
    id: "extract-tables",
    name: "Extract Tables",
    description: "Extract table data from web pages including headers, rows, and optional captions"
  },
  {
    id: "extract-forms",
    name: "Extract Forms",
    description: "Extract form structure and values including fields, names, types, values, and action URL"
  },
  {
    id: "extract-links",
    name: "Extract Links",
    description: "Extract all links from a page or section including href, text, title, and external status"
  },
  {
    id: "extract-images",
    name: "Extract Images",
    description: "Extract image information including source, alt text, dimensions, and title"
  },
  {
    id: "extract-structured-data",
    name: "Extract Structured Data",
    description: "Extract JSON-LD and microdata (schema.org) structured data from web pages"
  }
];

// Map command names to tool IDs
export const COMMAND_TO_TOOL_ID: Record<ServerMessageRequest["cmd"], string> = {
  "open-tab": "open-browser-tab",
  "close-tabs": "close-browser-tabs",
  "get-tab-list": "get-list-of-open-tabs",
  "get-browser-recent-history": "get-recent-browser-history",
  "get-tab-content": "get-tab-web-content",
  "reorder-tabs": "reorder-browser-tabs",
  "find-highlight": "find-highlight-in-browser-tab",
  "group-tabs": "reorder-browser-tabs",
  // Scripting API Commands
  "click-element": "scripting-click-element",
  "fill-input": "scripting-fill-input",
  "scroll-to-element": "scripting-scroll-to-element",
  "execute-script": "scripting-execute-script",
  "highlight-element": "scripting-highlight-element",
  "extract-element-text": "scripting-extract-element-text",
  "extract-element-attribute": "scripting-extract-element-attribute",
  "simulate-keypress": "scripting-simulate-keypress",
  // Keyboard Shortcuts Commands
  "register-keyboard-shortcut": "register-keyboard-shortcut",
  "list-registered-shortcuts": "list-registered-shortcuts",
  // Advanced Tab Control Commands
  "discard-tab": "discard-browser-tab",
  "reload-tab": "reload-browser-tab",
  "duplicate-tab": "duplicate-browser-tab",
  "set-tab-zoom": "set-tab-zoom",
  "get-tab-zoom": "get-tab-zoom",
  "mute-tab": "mute-browser-tab",
  "unmute-tab": "unmute-browser-tab",
  "navigate-tab-back": "navigate-tab-back",
  "navigate-tab-forward": "navigate-tab-forward",
  "print-tab": "print-browser-tab",
  "select-multiple-tabs": "select-multiple-tabs",
  // Window Management Commands
  "create-window": "create-browser-window",
  "get-window-list": "get-window-list",
  "update-window": "update-browser-window",
  "close-window": "close-browser-window",
  "move-tab-to-window": "move-tab-to-window",
  // ML API Commands
  "summarize-page": "ml-summarize-page",
  "classify-text": "ml-classify-text",
  "answer-question": "ml-answer-question",
  "extract-entities": "ml-extract-entities",
  "translate-text": "ml-translate-text",
  // Network Monitoring Commands
  "start-network-monitoring": "start-network-monitoring",
  "stop-network-monitoring": "stop-network-monitoring",
  "get-network-logs": "get-network-logs",
  "clear-network-logs": "clear-network-logs",
  // Scheduled Tasks Commands
  "create-scheduled-task": "create-scheduled-task",
  "list-scheduled-tasks": "list-scheduled-tasks",
  "cancel-scheduled-task": "cancel-scheduled-task",
  // Storage & Data Commands
  "get-storage-data": "get-storage-data",
  "set-storage-data": "set-storage-data",
  // Bookmark Commands
  "create-bookmark": "create-bookmark",
  "get-bookmarks": "get-bookmarks",
  "search-bookmarks": "search-bookmarks",
  "update-bookmark": "update-bookmark",
  "delete-bookmark": "delete-bookmark",
  // Download Commands
  "start-download": "start-download",
  "get-downloads": "get-downloads",
  "cancel-download": "cancel-download",
  "open-download": "open-download",
  // Cookie Commands
  "get-cookies": "get-cookies",
  "set-cookie": "set-cookie",
  "delete-cookie": "delete-cookie",
  // Content Extraction Commands
  "extract-tables": "extract-tables",
  "extract-forms": "extract-forms",
  "extract-links": "extract-links",
  "extract-images": "extract-images",
  "extract-structured-data": "extract-structured-data",
};

// Storage schema for tool settings
export interface ToolSettings {
  [toolId: string]: boolean;
}

// Audit log entry interface
export interface AuditLogEntry {
  toolId: string;
  command: string;
  timestamp: number;
  url?: string;
}

// Extended config interface
export interface ExtensionConfig {
  secret: string;
  toolSettings?: ToolSettings;
  domainDenyList?: string[];
  ports: number[];
  auditLog?: AuditLogEntry[];
}

/**
 * Gets the default tool settings (all enabled)
 */
export function getDefaultToolSettings(): ToolSettings {
  const settings: ToolSettings = {};
  AVAILABLE_TOOLS.forEach(tool => {
    settings[tool.id] = true;
  });
  return settings;
}

/**
 * Gets the extension configuration from storage
 * @returns A Promise that resolves with the extension configuration
 */
export async function getConfig(): Promise<ExtensionConfig> {
  const configObj = await browser.storage.local.get("config");
  const config: ExtensionConfig = configObj.config || { secret: "" };
  
  // Initialize toolSettings if it doesn't exist
  if (!config.toolSettings) {
    config.toolSettings = getDefaultToolSettings();
  }

  if (!config.ports) {
    config.ports = [DEFAULT_WS_PORT];
  }
  
  return config;
}

/**
 * Saves the extension configuration to storage
 * @param config The configuration to save
 * @returns A Promise that resolves when the configuration is saved
 */
export async function saveConfig(config: ExtensionConfig): Promise<void> {
  await browser.storage.local.set({ config });
}

/**
 * Gets the secret from storage
 * @returns A Promise that resolves with the secret
 */
export async function getSecret(): Promise<string> {
  const config = await getConfig();
  return config.secret;
}

/**
 * Generates a new secret and saves it to storage
 * @returns A Promise that resolves with the new secret
 */
export async function generateSecret(): Promise<string> {
  const config = await getConfig();
  config.secret = crypto.randomUUID();
  await saveConfig(config);
  return config.secret;
}

/**
 * Checks if a tool is enabled
 * @param toolId The ID of the tool to check
 * @returns A Promise that resolves with true if the tool is enabled, false otherwise
 */
export async function isToolEnabled(toolId: string): Promise<boolean> {
  const config = await getConfig();
  // Default to true if not explicitly set to false
  return config.toolSettings?.[toolId] !== false;
}

/**
 * Checks if a command is allowed based on the tool permissions
 * @param command The command to check
 * @returns A Promise that resolves with true if the command is allowed, false otherwise
 */
export async function isCommandAllowed(command: ServerMessageRequest["cmd"]): Promise<boolean> {
  const toolId = COMMAND_TO_TOOL_ID[command];
  if (!toolId) {
    console.error(`Unknown command: ${command}`);
    return false;
  }
  return isToolEnabled(toolId);
}

/**
 * Sets the enabled status of a tool
 * @param toolId The ID of the tool to update
 * @param enabled Whether the tool should be enabled
 * @returns A Promise that resolves when the setting is saved
 */
export async function setToolEnabled(toolId: string, enabled: boolean): Promise<void> {
  const config = await getConfig();
  
  // Update the setting
  if (!config.toolSettings) {
    config.toolSettings = getDefaultToolSettings();
  }
  config.toolSettings[toolId] = enabled;
  
  // Save back to storage
  await saveConfig(config);
}

/**
 * Gets all tool settings
 * @returns A Promise that resolves with the current tool settings
 */
export async function getAllToolSettings(): Promise<ToolSettings> {
  const config = await getConfig();
  return config.toolSettings || getDefaultToolSettings();
}

/**
 * Gets the domain deny list
 * @returns A Promise that resolves with the domain deny list
 */
export async function getDomainDenyList(): Promise<string[]> {
  const config = await getConfig();
  return config.domainDenyList || [];
}

/**
 * Sets the domain deny list
 * @param domains Array of domains to deny
 * @returns A Promise that resolves when the setting is saved
 */
export async function setDomainDenyList(domains: string[]): Promise<void> {
  const config = await getConfig();
  config.domainDenyList = domains;
  await saveConfig(config);
}

/**
 * Checks if a domain is in the deny list
 * @param url The URL to check
 * @returns A Promise that resolves with true if the domain is in the deny list, false otherwise
 */
export async function isDomainInDenyList(url: string): Promise<boolean> {
  try {
    // Extract the domain from the URL
    const urlObj = new URL(url);
    const domain = urlObj.hostname;
    
    // Get the deny list
    const denyList = await getDomainDenyList();
    
    // Check if the domain is in the deny list
    return denyList.some(deniedDomain => 
      domain.toLowerCase() === deniedDomain.toLowerCase() || 
      domain.toLowerCase().endsWith(`.${deniedDomain.toLowerCase()}`)
    );
  } catch (error) {
    console.error(`Error checking domain in deny list: ${error}`);
    // If there's an error parsing the URL, return false
    return false;
  }
}

/**
 * Gets the WebSocket ports list
 * @returns A Promise that resolves with the ports list
 */
export async function getPorts(): Promise<number[]> {
  const config = await getConfig();
  return config.ports || [DEFAULT_WS_PORT];
}

/**
 * Sets the WebSocket ports list
 * @param ports Array of port numbers
 * @returns A Promise that resolves when the setting is saved
 */
export async function setPorts(ports: number[]): Promise<void> {
  const config = await getConfig();
  config.ports = ports;
  await saveConfig(config);
}

/**
 * Adds an entry to the audit log
 * @param entry The audit log entry to add
 * @returns A Promise that resolves when the entry is saved
 */
export async function addAuditLogEntry(entry: AuditLogEntry): Promise<void> {
  const config = await getConfig();
  
  if (!config.auditLog) {
    config.auditLog = [];
  }
  
  // Add the new entry at the beginning
  config.auditLog.unshift(entry);
  
  // Keep only the last AUDIT_LOG_SIZE_LIMIT entries
  if (config.auditLog.length > AUDIT_LOG_SIZE_LIMIT) {
    config.auditLog = config.auditLog.slice(0, AUDIT_LOG_SIZE_LIMIT);
  }
  
  await saveConfig(config);
}

/**
 * Gets the audit log entries
 * @returns A Promise that resolves with the audit log entries
 */
export async function getAuditLog(): Promise<AuditLogEntry[]> {
  const config = await getConfig();
  return config.auditLog || [];
}

/**
 * Clears the audit log
 * @returns A Promise that resolves when the audit log is cleared
 */
export async function clearAuditLog(): Promise<void> {
  const config = await getConfig();
  config.auditLog = [];
  await saveConfig(config);
}

/**
 * Gets the tool name by tool ID
 * @param toolId The tool ID to look up
 * @returns The tool name or the tool ID if not found
 */
export function getToolNameById(toolId: string): string {
  const tool = AVAILABLE_TOOLS.find(t => t.id === toolId);
  return tool ? tool.name : toolId;
}
