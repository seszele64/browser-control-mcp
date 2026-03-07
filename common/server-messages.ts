export interface ServerMessageBase {
  cmd: string;
}

export interface OpenTabServerMessage extends ServerMessageBase {
  cmd: "open-tab";
  url: string;
}

export interface CloseTabsServerMessage extends ServerMessageBase {
  cmd: "close-tabs";
  tabIds: number[];
}

export interface GetTabListServerMessage extends ServerMessageBase {
  cmd: "get-tab-list";
}

export interface GetBrowserRecentHistoryServerMessage extends ServerMessageBase {
  cmd: "get-browser-recent-history";
  searchQuery?: string;
}

export interface GetTabContentServerMessage extends ServerMessageBase {
  cmd: "get-tab-content";
  tabId: number;
  offset?: number;
}

export interface ReorderTabsServerMessage extends ServerMessageBase {
  cmd: "reorder-tabs";
  tabOrder: number[];
}

export interface FindHighlightServerMessage extends ServerMessageBase {
  cmd: "find-highlight";
  tabId: number;
  queryPhrase: string;
}

export interface GroupTabsServerMessage extends ServerMessageBase {
  cmd: "group-tabs";
  tabIds: number[];
  isCollapsed: boolean;
  groupColor: string;
  groupTitle: string;
}

// Scripting API Command Types

export interface ClickElementServerMessage extends ServerMessageBase {
  cmd: "click-element";
  tabId: number;
  selector: string;
  waitForNavigation?: boolean;
}

export interface FillInputServerMessage extends ServerMessageBase {
  cmd: "fill-input";
  tabId: number;
  selector: string;
  value: string;
  clearFirst?: boolean;
}

export interface ScrollToElementServerMessage extends ServerMessageBase {
  cmd: "scroll-to-element";
  tabId: number;
  selector: string;
  scrollPosition?: "start" | "center" | "end" | "nearest";
  smoothScroll?: boolean;
}

export interface ExecuteScriptServerMessage extends ServerMessageBase {
  cmd: "execute-script";
  tabId: number;
  script: string;
  args?: unknown[];
}

export interface HighlightElementServerMessage extends ServerMessageBase {
  cmd: "highlight-element";
  tabId: number;
  selector: string;
  color?: string;
  duration?: number;
}

export interface ExtractElementTextServerMessage extends ServerMessageBase {
  cmd: "extract-element-text";
  tabId: number;
  selector: string;
  multiple?: boolean;
}

export interface ExtractElementAttributeServerMessage extends ServerMessageBase {
  cmd: "extract-element-attribute";
  tabId: number;
  selector: string;
  attribute: string;
  multiple?: boolean;
}

export interface SimulateKeypressServerMessage extends ServerMessageBase {
  cmd: "simulate-keypress";
  tabId: number;
  key: string;
  modifiers?: ("ctrl" | "alt" | "shift" | "meta")[];
  focusElement?: string;
}

// Keyboard Shortcuts Command Types

export interface RegisterKeyboardShortcutServerMessage extends ServerMessageBase {
  cmd: "register-keyboard-shortcut";
  name: string;
  shortcut: string;
  description?: string;
}

export interface ListRegisteredShortcutsServerMessage extends ServerMessageBase {
  cmd: "list-registered-shortcuts";
}

// Advanced Tab Control Command Types

export interface DiscardTabServerMessage extends ServerMessageBase {
  cmd: "discard-tab";
  tabId: number;
}

export interface ReloadTabServerMessage extends ServerMessageBase {
  cmd: "reload-tab";
  tabId: number;
  bypassCache?: boolean;
}

export interface DuplicateTabServerMessage extends ServerMessageBase {
  cmd: "duplicate-tab";
  tabId: number;
}

export interface SetTabZoomServerMessage extends ServerMessageBase {
  cmd: "set-tab-zoom";
  tabId: number;
  zoomFactor: number;
}

export interface GetTabZoomServerMessage extends ServerMessageBase {
  cmd: "get-tab-zoom";
  tabId: number;
}

export interface MuteTabServerMessage extends ServerMessageBase {
  cmd: "mute-tab";
  tabId: number;
}

export interface UnmuteTabServerMessage extends ServerMessageBase {
  cmd: "unmute-tab";
  tabId: number;
}

export interface NavigateTabBackServerMessage extends ServerMessageBase {
  cmd: "navigate-tab-back";
  tabId: number;
}

export interface NavigateTabForwardServerMessage extends ServerMessageBase {
  cmd: "navigate-tab-forward";
  tabId: number;
}

export interface PrintTabServerMessage extends ServerMessageBase {
  cmd: "print-tab";
  tabId: number;
  printOptions?: {
    silent?: boolean;
    printBackground?: boolean;
    horizontal?: boolean;
    shrinkToFit?: boolean;
    scope?: "content" | "selection";
  };
}

export interface SelectMultipleTabsServerMessage extends ServerMessageBase {
  cmd: "select-multiple-tabs";
  tabIds: number[];
  activeTabId?: number;
}

// Window Management Command Types

export interface CreateWindowServerMessage extends ServerMessageBase {
  cmd: "create-window";
  url?: string[];
  width?: number;
  height?: number;
  left?: number;
  top?: number;
  focused?: boolean;
  incognito?: boolean;
  type?: "normal" | "popup";
}

export interface GetWindowListServerMessage extends ServerMessageBase {
  cmd: "get-window-list";
  populate?: boolean;
  windowTypes?: string[];
}

export interface UpdateWindowServerMessage extends ServerMessageBase {
  cmd: "update-window";
  windowId: number;
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  focused?: boolean;
  state?: "normal" | "minimized" | "maximized" | "fullscreen";
}

export interface CloseWindowServerMessage extends ServerMessageBase {
  cmd: "close-window";
  windowId: number;
}

export interface MoveTabToWindowServerMessage extends ServerMessageBase {
  cmd: "move-tab-to-window";
  tabId: number;
  windowId: number;
  index?: number;
}

// ============ Phase 6: ML API Command Types ============

export interface SummarizePageServerMessage extends ServerMessageBase {
  cmd: "summarize-page";
  tabId: number;
  maxLength?: number;
}

export interface ClassifyTextServerMessage extends ServerMessageBase {
  cmd: "classify-text";
  text: string;
  categories: string[];
}

export interface AnswerQuestionServerMessage extends ServerMessageBase {
  cmd: "answer-question";
  context: string;
  question: string;
}

export interface ExtractEntitiesServerMessage extends ServerMessageBase {
  cmd: "extract-entities";
  text: string;
  entityTypes?: string[];
}

export interface TranslateTextServerMessage extends ServerMessageBase {
  cmd: "translate-text";
  text: string;
  targetLanguage: string;
  sourceLanguage?: string;
}

// ============ Phase 7: Network Monitoring Command Types ============

export interface StartNetworkMonitoringServerMessage extends ServerMessageBase {
  cmd: "start-network-monitoring";
  tabId: number;
  filters?: {
    urlPatterns?: string[];
    resourceTypes?: string[];
  };
}

export interface StopNetworkMonitoringServerMessage extends ServerMessageBase {
  cmd: "stop-network-monitoring";
  monitoringId: string;
}

export interface GetNetworkLogsServerMessage extends ServerMessageBase {
  cmd: "get-network-logs";
  monitoringId: string;
  limit?: number;
  offset?: number;
}

export interface ClearNetworkLogsServerMessage extends ServerMessageBase {
  cmd: "clear-network-logs";
  monitoringId: string;
}

// ============ Phase 8: Scheduled Tasks Command Types ============

export interface CreateScheduledTaskServerMessage extends ServerMessageBase {
  cmd: "create-scheduled-task";
  name: string;
  delayInMinutes?: number;
  periodInMinutes?: number;
  when?: number;
}

export interface ListScheduledTasksServerMessage extends ServerMessageBase {
  cmd: "list-scheduled-tasks";
}

export interface CancelScheduledTaskServerMessage extends ServerMessageBase {
  cmd: "cancel-scheduled-task";
  name: string;
}

// ============ Phase 9: Storage & Data Command Types ============

export interface GetStorageDataServerMessage extends ServerMessageBase {
  cmd: "get-storage-data";
  keys?: string[];
  storageArea?: "local" | "sync" | "session";
}

export interface SetStorageDataServerMessage extends ServerMessageBase {
  cmd: "set-storage-data";
  data: Record<string, unknown>;
  storageArea?: "local" | "sync" | "session";
}

// ============ Phase 10: Bookmarks Command Types ============

export interface CreateBookmarkServerMessage extends ServerMessageBase {
  cmd: "create-bookmark";
  url: string;
  title: string;
  parentId?: string;
}

export interface GetBookmarksServerMessage extends ServerMessageBase {
  cmd: "get-bookmarks";
  id?: string;
}

export interface SearchBookmarksServerMessage extends ServerMessageBase {
  cmd: "search-bookmarks";
  query: string;
}

export interface UpdateBookmarkServerMessage extends ServerMessageBase {
  cmd: "update-bookmark";
  id: string;
  title?: string;
  url?: string;
}

export interface DeleteBookmarkServerMessage extends ServerMessageBase {
  cmd: "delete-bookmark";
  id: string;
}

// ============ Phase 11: Downloads Command Types ============

export interface StartDownloadServerMessage extends ServerMessageBase {
  cmd: "start-download";
  url: string;
  filename?: string;
  saveAs?: boolean;
  conflictAction?: "uniquify" | "overwrite" | "prompt";
}

export interface GetDownloadsServerMessage extends ServerMessageBase {
  cmd: "get-downloads";
  downloadId?: number;
  query?: {
    state?: "in_progress" | "interrupted" | "complete";
    orderBy?: string;
  };
}

export interface CancelDownloadServerMessage extends ServerMessageBase {
  cmd: "cancel-download";
  downloadId: number;
}

export interface OpenDownloadServerMessage extends ServerMessageBase {
  cmd: "open-download";
  downloadId: number;
}

// ============ Phase 12: Cookies Command Types ============

export interface GetCookiesServerMessage extends ServerMessageBase {
  cmd: "get-cookies";
  url: string;
  name?: string;
  secure?: boolean;
  httpOnly?: boolean;
  sameSite?: "no_restriction" | "lax" | "strict";
}

export interface SetCookieServerMessage extends ServerMessageBase {
  cmd: "set-cookie";
  url: string;
  name: string;
  value: string;
  expirationDate?: number;
  secure?: boolean;
  httpOnly?: boolean;
  sameSite?: "no_restriction" | "lax" | "strict";
  path?: string;
}

export interface DeleteCookieServerMessage extends ServerMessageBase {
  cmd: "delete-cookie";
  url: string;
  name: string;
}

// ============ Phase 13: Content Extraction Command Types ============

export interface ExtractTablesServerMessage extends ServerMessageBase {
  cmd: "extract-tables";
  tabId: number;
  selector?: string;
}

export interface ExtractFormsServerMessage extends ServerMessageBase {
  cmd: "extract-forms";
  tabId: number;
  selector?: string;
}

export interface ExtractLinksServerMessage extends ServerMessageBase {
  cmd: "extract-links";
  tabId: number;
  selector?: string;
}

export interface ExtractImagesServerMessage extends ServerMessageBase {
  cmd: "extract-images";
  tabId: number;
  selector?: string;
}

export interface ExtractStructuredDataServerMessage extends ServerMessageBase {
  cmd: "extract-structured-data";
  tabId: number;
}

export type ServerMessage =
  | OpenTabServerMessage
  | CloseTabsServerMessage
  | GetTabListServerMessage
  | GetBrowserRecentHistoryServerMessage
  | GetTabContentServerMessage
  | ReorderTabsServerMessage
  | FindHighlightServerMessage
  | GroupTabsServerMessage
  | ClickElementServerMessage
  | FillInputServerMessage
  | ScrollToElementServerMessage
  | ExecuteScriptServerMessage
  | HighlightElementServerMessage
  | ExtractElementTextServerMessage
  | ExtractElementAttributeServerMessage
  | SimulateKeypressServerMessage
  | RegisterKeyboardShortcutServerMessage
  | ListRegisteredShortcutsServerMessage
  // Advanced Tab Control
  | DiscardTabServerMessage
  | ReloadTabServerMessage
  | DuplicateTabServerMessage
  | SetTabZoomServerMessage
  | GetTabZoomServerMessage
  | MuteTabServerMessage
  | UnmuteTabServerMessage
  | NavigateTabBackServerMessage
  | NavigateTabForwardServerMessage
  | PrintTabServerMessage
  // Window Management
  | CreateWindowServerMessage
  | GetWindowListServerMessage
  | UpdateWindowServerMessage
  | CloseWindowServerMessage
  | MoveTabToWindowServerMessage
  | SelectMultipleTabsServerMessage
  // ML API
  | SummarizePageServerMessage
  | ClassifyTextServerMessage
  | AnswerQuestionServerMessage
  | ExtractEntitiesServerMessage
  | TranslateTextServerMessage
  // Network Monitoring
  | StartNetworkMonitoringServerMessage
  | StopNetworkMonitoringServerMessage
  | GetNetworkLogsServerMessage
  | ClearNetworkLogsServerMessage
  // Scheduled Tasks
  | CreateScheduledTaskServerMessage
  | ListScheduledTasksServerMessage
  | CancelScheduledTaskServerMessage
  // Storage & Data
  | GetStorageDataServerMessage
  | SetStorageDataServerMessage
  // Bookmarks
  | CreateBookmarkServerMessage
  | GetBookmarksServerMessage
  | SearchBookmarksServerMessage
  | UpdateBookmarkServerMessage
  | DeleteBookmarkServerMessage
  // Downloads
  | StartDownloadServerMessage
  | GetDownloadsServerMessage
  | CancelDownloadServerMessage
  | OpenDownloadServerMessage
  // Cookies
  | GetCookiesServerMessage
  | SetCookieServerMessage
  | DeleteCookieServerMessage
  // Content Extraction
  | ExtractTablesServerMessage
  | ExtractFormsServerMessage
  | ExtractLinksServerMessage
  | ExtractImagesServerMessage
  | ExtractStructuredDataServerMessage;

export type ServerMessageRequest = ServerMessage & { correlationId: string };
