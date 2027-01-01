import WebSocket from "ws";
import type {
  ExtensionMessage,
  BrowserTab,
  BrowserHistoryItem,
  ServerMessage,
  TabContentExtensionMessage,
  ServerMessageRequest,
  ExtensionError,
  BrowserWindow,
  NetworkLog,
  BookmarkNode,
  DownloadInfo,
  CookieInfo,
  TableData,
  FormData,
  LinkData,
  ImageData,
  StructuredData,
} from "@browser-control-mcp/common";
import { isPortInUse } from "./util";
import * as crypto from "crypto";

const WS_DEFAULT_PORT = 8089;
const EXTENSION_RESPONSE_TIMEOUT_MS = 1000;
// ML commands may download a model on first use (minutes), so they get a much
// longer response timeout than ordinary browser commands.
const ML_EXTENSION_RESPONSE_TIMEOUT_MS = 600000;

interface ExtensionRequestResolver<T extends ExtensionMessage["resource"]> {
  resource: T;
  resolve: (value: Extract<ExtensionMessage, { resource: T }>) => void;
  reject: (reason?: string) => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

export class BrowserAPI {
  private ws: WebSocket | null = null;
  private wsServer: WebSocket.Server | null = null;
  private sharedSecret: string | null = null;

  // Map to persist the request to the extension. It maps the request correlationId
  // to a resolver, fulfulling a promise created when sending a message to the extension.
  private extensionRequestMap: Map<
    string,
    ExtensionRequestResolver<ExtensionMessage["resource"]>
  > = new Map();

  async init() {
    const { secret, port } = readConfig();
    if (!secret) {
      throw new Error(
        "EXTENSION_SECRET env var missing. See the extension's options page."
      );
    }
    this.sharedSecret = secret;

    if (await isPortInUse(port)) {
      throw new Error(
        `Configured port ${port} is already in use. Please configure a different port.`
      );
    }

    // Unless running in a container, bind to localhost only
    const host = process.env.CONTAINERIZED ? "0.0.0.0" : "localhost";

    this.wsServer = new WebSocket.Server({
      host,
      port,
    });

    console.error(`Starting WebSocket server on ${host}:${port}`);
    this.wsServer.on("connection", async (connection) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        console.error(
          "Warning: New WebSocket connection replacing an existing open connection. " +
            "Only one Browser Control extension should connect at a time."
        );
      }

      this.ws = connection;
      console.error("WebSocket connection established on port", port);

      connection.on("message", (message) => {
        let decoded;
        try {
          decoded = JSON.parse(message.toString());
        } catch (e) {
          console.error("Failed to parse WebSocket message:", e);
          return;
        }

        if (isErrorMessage(decoded)) {
          this.handleExtensionError(decoded);
          return;
        }
        const signature = this.createSignature(JSON.stringify(decoded.payload));
        if (signature !== decoded.signature) {
          console.error("Invalid message signature");
          const correlationId = decoded.payload?.correlationId;
          if (correlationId !== undefined) {
            const resolver = this.extensionRequestMap.get(correlationId);
            if (resolver) {
              clearTimeout(resolver.timeoutId);
              this.extensionRequestMap.delete(correlationId);
              resolver.reject("Invalid message signature");
            }
          }
          return;
        }
        this.handleDecodedExtensionMessage(decoded.payload);
      });

      connection.on("close", (code, reason) => {
        console.error(
          `WebSocket connection closed (code: ${code}, reason: ${reason.toString() || "none"}) on port ${port}`
        );
        if (this.ws === connection) {
          this.ws = null;
          this.rejectAllPendingRequests(
            `WebSocket connection closed (code: ${code})`
          );
        }
      });

      connection.on("error", (error) => {
        console.error("WebSocket connection error:", error.message);
        // Do not reject pending requests here; the 'close' event will always follow
        // and handle cleanup to avoid double-rejection.
      });
    });
    this.wsServer.on("error", (error) => {
      console.error("WebSocket server error:", error);
    });
  }

  close() {
    this.rejectAllPendingRequests("Server is shutting down");
    if (this.ws) {
      this.ws.removeAllListeners("message");
      this.ws.removeAllListeners("close");
      this.ws.close();
      this.ws = null;
    }
    this.wsServer?.close();
  }

  private rejectAllPendingRequests(reason: string) {
    for (const [, resolver] of this.extensionRequestMap) {
      clearTimeout(resolver.timeoutId);
      resolver.reject(reason);
    }
    this.extensionRequestMap.clear();
  }

  getSelectedPort() {
    return this.wsServer?.options.port;
  }

  async openTab(url: string): Promise<number | undefined> {
    const correlationId = this.sendMessageToExtension({
      cmd: "open-tab",
      url,
    });
    const message = await this.waitForResponse(correlationId, "opened-tab-id");
    return message.tabId;
  }

  async closeTabs(tabIds: number[]) {
    const correlationId = this.sendMessageToExtension({
      cmd: "close-tabs",
      tabIds,
    });
    await this.waitForResponse(correlationId, "tabs-closed");
  }

  async getTabList(): Promise<BrowserTab[]> {
    const correlationId = this.sendMessageToExtension({
      cmd: "get-tab-list",
    });
    const message = await this.waitForResponse(correlationId, "tabs");
    return message.tabs;
  }

  async getBrowserRecentHistory(
    searchQuery?: string
  ): Promise<BrowserHistoryItem[]> {
    const correlationId = this.sendMessageToExtension({
      cmd: "get-browser-recent-history",
      searchQuery,
    });
    const message = await this.waitForResponse(correlationId, "history");
    return message.historyItems;
  }

  async getTabContent(
    tabId: number,
    offset: number
  ): Promise<TabContentExtensionMessage> {
    const correlationId = this.sendMessageToExtension({
      cmd: "get-tab-content",
      tabId,
      offset,
    });
    return await this.waitForResponse(correlationId, "tab-content");
  }

  async reorderTabs(tabOrder: number[]): Promise<number[]> {
    const correlationId = this.sendMessageToExtension({
      cmd: "reorder-tabs",
      tabOrder,
    });
    const message = await this.waitForResponse(correlationId, "tabs-reordered");
    return message.tabOrder;
  }

  async findHighlight(tabId: number, queryPhrase: string): Promise<number> {
    const correlationId = this.sendMessageToExtension({
      cmd: "find-highlight",
      tabId,
      queryPhrase,
    });
    const message = await this.waitForResponse(
      correlationId,
      "find-highlight-result"
    );
    return message.noOfResults;
  }

  async groupTabs(
    tabIds: number[],
    isCollapsed: boolean,
    groupColor: string,
    groupTitle: string
  ): Promise<number> {
    const correlationId = this.sendMessageToExtension({
      cmd: "group-tabs",
      tabIds,
      isCollapsed,
      groupColor,
      groupTitle,
    });
    const message = await this.waitForResponse(correlationId, "new-tab-group");
    return message.groupId;
  }

  // ============ Phase 1: Scripting API ============

  async clickElement(tabId: number, selector: string, waitForNavigation?: boolean): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "click-element",
      tabId,
      selector,
      waitForNavigation,
    });
    const message = await this.waitForResponse(correlationId, "click-element-result");
    return { success: message.success };
  }

  async fillInput(tabId: number, selector: string, value: string, clearFirst?: boolean): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "fill-input",
      tabId,
      selector,
      value,
      clearFirst,
    });
    const message = await this.waitForResponse(correlationId, "fill-input-result");
    return { success: message.success };
  }

  async scrollToElement(
    tabId: number,
    selector: string,
    scrollPosition?: "start" | "center" | "end" | "nearest",
    smoothScroll?: boolean
  ): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "scroll-to-element",
      tabId,
      selector,
      scrollPosition,
      smoothScroll,
    });
    const message = await this.waitForResponse(correlationId, "scroll-to-element-result");
    return { success: message.success };
  }

  async executeScript(tabId: number, script: string, args?: any[]): Promise<any> {
    const correlationId = this.sendMessageToExtension({
      cmd: "execute-script",
      tabId,
      script,
      args,
    });
    const message = await this.waitForResponse(correlationId, "execute-script-result");
    return message.result;
  }

  async highlightElement(
    tabId: number,
    selector: string,
    color?: string,
    duration?: number
  ): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "highlight-element",
      tabId,
      selector,
      color,
      duration,
    });
    const message = await this.waitForResponse(correlationId, "highlight-element-result");
    return { success: message.success };
  }

  async extractElementText(tabId: number, selector: string, multiple?: boolean): Promise<string[]> {
    const correlationId = this.sendMessageToExtension({
      cmd: "extract-element-text",
      tabId,
      selector,
      multiple,
    });
    const message = await this.waitForResponse(correlationId, "extract-element-text-result");
    return message.texts;
  }

  async extractElementAttribute(
    tabId: number,
    selector: string,
    attribute: string,
    multiple?: boolean
  ): Promise<string[]> {
    const correlationId = this.sendMessageToExtension({
      cmd: "extract-element-attribute",
      tabId,
      selector,
      attribute,
      multiple,
    });
    const message = await this.waitForResponse(correlationId, "extract-element-attribute-result");
    return message.values;
  }

  async simulateKeypress(
    tabId: number,
    key: string,
    modifiers?: ("ctrl" | "alt" | "shift" | "meta")[],
    focusElement?: string
  ): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "simulate-keypress",
      tabId,
      key,
      modifiers,
      focusElement,
    });
    const message = await this.waitForResponse(correlationId, "simulate-keypress-result");
    return { success: message.success };
  }

  // ============ Phase 2: Keyboard Shortcuts ============

  async registerKeyboardShortcut(
    name: string,
    shortcut: string,
    description?: string
  ): Promise<{
    success: boolean;
    name: string;
    shortcut: string;
    error?: string;
    note?: string;
  }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "register-keyboard-shortcut",
      name,
      shortcut,
      description,
    });
    const message = await this.waitForResponse(correlationId, "register-keyboard-shortcut-result");
    const result: {
      success: boolean;
      name: string;
      shortcut: string;
      error?: string;
      note?: string;
    } = {
      success: message.success,
      name: message.name ?? name,
      shortcut: message.shortcut ?? shortcut,
    };
    if (message.error !== undefined) {
      result.error = message.error;
    }
    if (message.note !== undefined) {
      result.note = message.note;
    }
    return result;
  }

  async listRegisteredShortcuts(): Promise<{ name: string; shortcut: string; description: string }[]> {
    const correlationId = this.sendMessageToExtension({
      cmd: "list-registered-shortcuts",
    });
    const message = await this.waitForResponse(correlationId, "list-registered-shortcuts-result");
    return message.shortcuts;
  }

  // ============ Phase 3: Advanced Tab Control ============

  async discardTab(tabId: number): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "discard-tab",
      tabId,
    });
    await this.waitForResponse(correlationId, "tab-discarded");
    return { success: true };
  }

  async reloadTab(tabId: number, bypassCache?: boolean): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "reload-tab",
      tabId,
      bypassCache,
    });
    await this.waitForResponse(correlationId, "tab-reloaded");
    return { success: true };
  }

  async duplicateTab(tabId: number): Promise<{ newTabId: number }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "duplicate-tab",
      tabId,
    });
    const message = await this.waitForResponse(correlationId, "tab-duplicated");
    return { newTabId: message.newTabId };
  }

  async setTabZoom(tabId: number, zoomFactor: number): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "set-tab-zoom",
      tabId,
      zoomFactor,
    });
    await this.waitForResponse(correlationId, "tab-zoom-set");
    return { success: true };
  }

  async getTabZoom(tabId: number): Promise<{ zoomFactor: number }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "get-tab-zoom",
      tabId,
    });
    const message = await this.waitForResponse(correlationId, "tab-zoom-got");
    return { zoomFactor: message.zoomFactor };
  }

  async muteTab(tabId: number): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "mute-tab",
      tabId,
    });
    await this.waitForResponse(correlationId, "tab-muted");
    return { success: true };
  }

  async unmuteTab(tabId: number): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "unmute-tab",
      tabId,
    });
    await this.waitForResponse(correlationId, "tab-unmuted");
    return { success: true };
  }

  async navigateTabBack(tabId: number): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "navigate-tab-back",
      tabId,
    });
    await this.waitForResponse(correlationId, "tab-navigated-back");
    return { success: true };
  }

  async navigateTabForward(tabId: number): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "navigate-tab-forward",
      tabId,
    });
    await this.waitForResponse(correlationId, "tab-navigated-forward");
    return { success: true };
  }

  async printTab(
    tabId: number,
    printOptions?: {
      silent?: boolean;
      printBackground?: boolean;
      horizontal?: boolean;
      shrinkToFit?: boolean;
      scope?: "content" | "selection";
    }
  ): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "print-tab",
      tabId,
      printOptions,
    });
    await this.waitForResponse(correlationId, "tab-printed");
    return { success: true };
  }

  async selectMultipleTabs(tabIds: number[], activeTabId?: number): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "select-multiple-tabs",
      tabIds,
      activeTabId,
    });
    await this.waitForResponse(correlationId, "multiple-tabs-selected");
    return { success: true };
  }

  // ============ Phase 4: Window Management ============

  async createWindow(options?: {
    url?: string[];
    width?: number;
    height?: number;
    left?: number;
    top?: number;
    focused?: boolean;
    incognito?: boolean;
    type?: "normal" | "popup";
  }): Promise<{ windowId: number; tabIds: number[] }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "create-window",
      ...options,
    });
    const message = await this.waitForResponse(correlationId, "window-created");
    return { windowId: message.windowId, tabIds: message.tabIds };
  }

  async getWindowList(populate?: boolean, windowTypes?: string[]): Promise<BrowserWindow[]> {
    const correlationId = this.sendMessageToExtension({
      cmd: "get-window-list",
      populate,
      windowTypes,
    });
    const message = await this.waitForResponse(correlationId, "window-list");
    return message.windows;
  }

  async updateWindow(
    windowId: number,
    options?: {
      left?: number;
      top?: number;
      width?: number;
      height?: number;
      focused?: boolean;
      state?: "normal" | "minimized" | "maximized" | "fullscreen";
    }
  ): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "update-window",
      windowId,
      ...options,
    });
    await this.waitForResponse(correlationId, "window-updated");
    return { success: true };
  }

  async closeWindow(windowId: number): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "close-window",
      windowId,
    });
    await this.waitForResponse(correlationId, "window-closed");
    return { success: true };
  }

  async moveTabToWindow(tabId: number, windowId: number, index?: number): Promise<{ success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "move-tab-to-window",
      tabId,
      windowId,
      index,
    });
    await this.waitForResponse(correlationId, "tab-moved-to-window");
    return { success: true };
  }

  // ============ Phase 6: ML API ============

  async summarizePage(tabId: number, maxLength?: number): Promise<{ summary: string; tabId: number }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "summarize-page",
      tabId,
      maxLength,
    });
    const message = await this.waitForResponse(
      correlationId,
      "page-summarized",
      ML_EXTENSION_RESPONSE_TIMEOUT_MS
    );
    return { summary: message.summary, tabId: message.tabId };
  }

  async classifyText(text: string, categories: string[]): Promise<{ category: string; confidence: number; allResults: Array<{ category: string; confidence: number }> }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "classify-text",
      text,
      categories,
    });
    const message = await this.waitForResponse(
      correlationId,
      "text-classified",
      ML_EXTENSION_RESPONSE_TIMEOUT_MS
    );
    return { 
      category: message.category, 
      confidence: message.confidence, 
      allResults: message.allResults 
    };
  }

  async answerQuestion(context: string, question: string): Promise<{ answer: string; confidence?: number }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "answer-question",
      context,
      question,
    });
    const message = await this.waitForResponse(
      correlationId,
      "question-answered",
      ML_EXTENSION_RESPONSE_TIMEOUT_MS
    );
    return { answer: message.answer, confidence: message.confidence };
  }

  async extractEntities(text: string, entityTypes?: string[]): Promise<{ entities: Array<{ text: string; type: string; confidence?: number }> }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "extract-entities",
      text,
      entityTypes,
    });
    const message = await this.waitForResponse(
      correlationId,
      "entities-extracted",
      ML_EXTENSION_RESPONSE_TIMEOUT_MS
    );
    return { entities: message.entities };
  }

  async translateText(text: string, targetLanguage: string, sourceLanguage?: string): Promise<{ translatedText: string; sourceLanguage: string; targetLanguage: string }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "translate-text",
      text,
      targetLanguage,
      sourceLanguage,
    });
    const message = await this.waitForResponse(
      correlationId,
      "text-translated",
      ML_EXTENSION_RESPONSE_TIMEOUT_MS
    );
    return { 
      translatedText: message.translatedText, 
      sourceLanguage: message.sourceLanguage, 
      targetLanguage: message.targetLanguage 
    };
  }

  // ============ Phase 7: Network Monitoring ============

  async startNetworkMonitoring(
    tabId: number,
    filters?: { urlPatterns?: string[]; resourceTypes?: string[] }
  ): Promise<{ monitoringId: string; tabId: number }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "start-network-monitoring",
      tabId,
      filters,
    });
    const message = await this.waitForResponse(correlationId, "network-monitoring-started");
    return { monitoringId: message.monitoringId, tabId: message.tabId };
  }

  async stopNetworkMonitoring(monitoringId: string): Promise<{ monitoringId: string; totalRequests: number }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "stop-network-monitoring",
      monitoringId,
    });
    const message = await this.waitForResponse(correlationId, "network-monitoring-stopped");
    return { monitoringId: message.monitoringId, totalRequests: message.totalRequests };
  }

  async getNetworkLogs(
    monitoringId: string,
    limit?: number,
    offset?: number
  ): Promise<{ monitoringId: string; logs: NetworkLog[]; total: number; hasMore: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "get-network-logs",
      monitoringId,
      limit,
      offset,
    });
    const message = await this.waitForResponse(correlationId, "network-logs");
    return { 
      monitoringId: message.monitoringId, 
      logs: message.logs, 
      total: message.total, 
      hasMore: message.hasMore 
    };
  }

  async clearNetworkLogs(monitoringId: string): Promise<{ monitoringId: string; clearedCount: number }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "clear-network-logs",
      monitoringId,
    });
    const message = await this.waitForResponse(correlationId, "network-logs-cleared");
    return { monitoringId: message.monitoringId, clearedCount: message.clearedCount };
  }

  // ============ Phase 8: Scheduled Tasks ============

  async createScheduledTask(
    name: string,
    delayInMinutes?: number,
    periodInMinutes?: number,
    when?: number
  ): Promise<{ name: string; scheduledTime: number; periodInMinutes?: number }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "create-scheduled-task",
      name,
      delayInMinutes,
      periodInMinutes,
      when,
    });
    const message = await this.waitForResponse(correlationId, "scheduled-task-created");
    return { 
      name: message.name, 
      scheduledTime: message.scheduledTime, 
      periodInMinutes: message.periodInMinutes 
    };
  }

  async listScheduledTasks(): Promise<{ name: string; scheduledTime: number; periodInMinutes?: number }[]> {
    const correlationId = this.sendMessageToExtension({
      cmd: "list-scheduled-tasks",
    });
    const message = await this.waitForResponse(correlationId, "scheduled-tasks-list");
    return message.tasks;
  }

  async cancelScheduledTask(name: string): Promise<{ name: string; success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "cancel-scheduled-task",
      name,
    });
    const message = await this.waitForResponse(correlationId, "scheduled-task-cancelled");
    return { name: message.name, success: message.success };
  }

  // ============ Phase 9: Storage & Data ============

  async getStorageData(
    keys?: string[],
    storageArea?: "local" | "sync" | "session"
  ): Promise<{ data: Record<string, unknown>; storageArea: string }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "get-storage-data",
      keys,
      storageArea,
    });
    const message = await this.waitForResponse(correlationId, "storage-data-retrieved");
    return { data: message.data, storageArea: message.storageArea };
  }

  async setStorageData(
    data: Record<string, unknown>,
    storageArea?: "local" | "sync" | "session"
  ): Promise<{ keys: string[]; storageArea: string }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "set-storage-data",
      data,
      storageArea,
    });
    const message = await this.waitForResponse(correlationId, "storage-data-set");
    return { keys: message.keys, storageArea: message.storageArea };
  }

  // ============ Phase 10: Bookmarks ============

  async createBookmark(
    url: string,
    title: string,
    parentId?: string
  ): Promise<{ bookmark: BookmarkNode }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "create-bookmark",
      url,
      title,
      parentId,
    });
    const message = await this.waitForResponse(correlationId, "bookmark-created");
    return { bookmark: message.bookmark };
  }

  async getBookmarks(id?: string): Promise<{ bookmarks: BookmarkNode[] }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "get-bookmarks",
      id,
    });
    const message = await this.waitForResponse(correlationId, "bookmarks-retrieved");
    return { bookmarks: message.bookmarks };
  }

  async searchBookmarks(query: string): Promise<{ query: string; results: BookmarkNode[] }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "search-bookmarks",
      query,
    });
    const message = await this.waitForResponse(correlationId, "bookmarks-search-results");
    return { query: message.query, results: message.results };
  }

  async updateBookmark(
    id: string,
    title?: string,
    url?: string
  ): Promise<{ id: string }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "update-bookmark",
      id,
      title,
      url,
    });
    const message = await this.waitForResponse(correlationId, "bookmark-updated");
    return { id: message.id };
  }

  async deleteBookmark(id: string): Promise<{ id: string }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "delete-bookmark",
      id,
    });
    const message = await this.waitForResponse(correlationId, "bookmark-deleted");
    return { id: message.id };
  }

  // ============ Phase 11: Downloads ============

  async startDownload(
    url: string,
    filename?: string,
    saveAs?: boolean,
    conflictAction?: "uniquify" | "overwrite" | "prompt"
  ): Promise<{ download: DownloadInfo }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "start-download",
      url,
      filename,
      saveAs,
      conflictAction,
    });
    const message = await this.waitForResponse(correlationId, "download-started");
    return { download: message.download };
  }

  async getDownloads(
    downloadId?: number,
    query?: {
      state?: "in_progress" | "interrupted" | "complete";
      orderBy?: string;
    }
  ): Promise<{ downloads: DownloadInfo[] }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "get-downloads",
      downloadId,
      query,
    });
    const message = await this.waitForResponse(correlationId, "downloads-retrieved");
    return { downloads: message.downloads };
  }

  async cancelDownload(downloadId: number): Promise<{ downloadId: number; success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "cancel-download",
      downloadId,
    });
    const message = await this.waitForResponse(correlationId, "download-cancelled");
    return { downloadId: message.downloadId, success: message.success };
  }

  async openDownload(downloadId: number): Promise<{ downloadId: number }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "open-download",
      downloadId,
    });
    const message = await this.waitForResponse(correlationId, "download-opened");
    return { downloadId: message.downloadId };
  }

  // ============ Phase 12: Cookies ============

  async getCookies(
    url: string,
    name?: string,
    secure?: boolean,
    httpOnly?: boolean,
    sameSite?: "no_restriction" | "lax" | "strict"
  ): Promise<{ url: string; cookies: CookieInfo[] }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "get-cookies",
      url,
      name,
      secure,
      httpOnly,
      sameSite,
    });
    const message = await this.waitForResponse(correlationId, "cookies-retrieved");
    return { url: message.url, cookies: message.cookies };
  }

  async setCookie(
    url: string,
    name: string,
    value: string,
    expirationDate?: number,
    secure?: boolean,
    httpOnly?: boolean,
    sameSite?: "no_restriction" | "lax" | "strict",
    path?: string
  ): Promise<{ url: string; name: string; value: string }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "set-cookie",
      url,
      name,
      value,
      expirationDate,
      secure,
      httpOnly,
      sameSite,
      path,
    });
    const message = await this.waitForResponse(correlationId, "cookie-set");
    return { url: message.url, name: message.name, value: message.value };
  }

  async deleteCookie(url: string, name: string): Promise<{ url: string; name: string; success: boolean }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "delete-cookie",
      url,
      name,
    });
    const message = await this.waitForResponse(correlationId, "cookie-deleted");
    return { url: message.url, name: message.name, success: message.success };
  }

  // ============ Phase 13: Content Extraction ============

  async extractTables(tabId: number, selector?: string): Promise<{ tabId: number; tables: TableData[] }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "extract-tables",
      tabId,
      selector,
    });
    const message = await this.waitForResponse(correlationId, "tables-extracted");
    return { tabId: message.tabId, tables: message.tables };
  }

  async extractForms(tabId: number, selector?: string): Promise<{ tabId: number; forms: FormData[] }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "extract-forms",
      tabId,
      selector,
    });
    const message = await this.waitForResponse(correlationId, "forms-extracted");
    return { tabId: message.tabId, forms: message.forms };
  }

  async extractLinks(tabId: number, selector?: string): Promise<{ tabId: number; links: LinkData[] }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "extract-links",
      tabId,
      selector,
    });
    const message = await this.waitForResponse(correlationId, "links-extracted");
    return { tabId: message.tabId, links: message.links };
  }

  async extractImages(tabId: number, selector?: string): Promise<{ tabId: number; images: ImageData[] }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "extract-images",
      tabId,
      selector,
    });
    const message = await this.waitForResponse(correlationId, "images-extracted");
    return { tabId: message.tabId, images: message.images };
  }

  async extractStructuredData(tabId: number): Promise<{ tabId: number; data: StructuredData[] }> {
    const correlationId = this.sendMessageToExtension({
      cmd: "extract-structured-data",
      tabId,
    });
    const message = await this.waitForResponse(correlationId, "structured-data-extracted");
    return { tabId: message.tabId, data: message.data };
  }

  private createSignature(payload: string): string {
    if (!this.sharedSecret) {
      throw new Error("Shared secret not initialized");
    }
    const hmac = crypto.createHmac("sha256", this.sharedSecret);
    hmac.update(payload);
    return hmac.digest("hex");
  }

  private sendMessageToExtension(message: ServerMessage): string {
    if (!this.ws) {
      throw new Error(
        "Firefox extension is not connected. " +
          "Ensure the Browser Control extension is installed and the MCP server is running."
      );
    }
    if (this.ws.readyState !== WebSocket.OPEN) {
      throw new Error(
        `Firefox extension disconnected (socket state: ${this.ws.readyState}). ` +
          "The extension should reconnect automatically within a few seconds. " +
          "Please retry your request."
      );
    }

    const correlationId = Math.random().toString(36).substring(2);
    const req: ServerMessageRequest = { ...message, correlationId };
    const payload = JSON.stringify(req);
    const signature = this.createSignature(payload);
    const signedMessage = {
      payload: req,
      signature: signature,
    };

    // Send the signed message to the extension
    this.ws.send(JSON.stringify(signedMessage));

    return correlationId;
  }

  private handleDecodedExtensionMessage(decoded: ExtensionMessage) {
    const { correlationId } = decoded;
    const resolver = this.extensionRequestMap.get(correlationId);
    if (!resolver) {
      console.error("No pending request for correlationId:", correlationId);
      return;
    }
    const { resolve, resource } = resolver;
    if (resource !== decoded.resource) {
      console.error("Resource mismatch:", resource, decoded.resource);
      return;
    }
    clearTimeout(resolver.timeoutId);
    this.extensionRequestMap.delete(correlationId);
    resolve(decoded);
  }

  private handleExtensionError(decoded: ExtensionError) {
    const { correlationId, errorMessage } = decoded;
    const resolver = this.extensionRequestMap.get(correlationId);
    if (!resolver) {
      console.error("No pending request for correlationId:", correlationId);
      return;
    }
    clearTimeout(resolver.timeoutId);
    this.extensionRequestMap.delete(correlationId);
    resolver.reject(errorMessage);
  }

  private async waitForResponse<T extends ExtensionMessage["resource"]>(
    correlationId: string,
    resource: T,
    timeoutMs: number = EXTENSION_RESPONSE_TIMEOUT_MS
  ): Promise<Extract<ExtensionMessage, { resource: T }>> {
    return new Promise<Extract<ExtensionMessage, { resource: T }>>(
      (resolve, reject) => {
        const timeoutId = setTimeout(() => {
          this.extensionRequestMap.delete(correlationId);
          reject("Timed out waiting for response");
        }, timeoutMs);
        this.extensionRequestMap.set(correlationId, {
          resolve: resolve as (value: ExtensionMessage) => void,
          resource,
          reject,
          timeoutId,
        });
      }
    );
  }
}

function readConfig() {
  return {
    secret: process.env.EXTENSION_SECRET,
    port: process.env.EXTENSION_PORT
      ? parseInt(process.env.EXTENSION_PORT, 10)
      : WS_DEFAULT_PORT,
  };
}

export function isErrorMessage(message: any): message is ExtensionError {
  return (
    message.errorMessage !== undefined && message.correlationId !== undefined
  );
}
