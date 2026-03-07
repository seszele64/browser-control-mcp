export interface ExtensionMessageBase {
  resource: string;
  correlationId: string;
}

export interface TabContentExtensionMessage extends ExtensionMessageBase {
  resource: "tab-content";
  tabId: number;
  fullText: string;
  isTruncated: boolean;
  totalLength: number;
  links: { url: string; text: string }[];
}

export interface BrowserTab {
  id?: number;
  url?: string;
  title?: string;
  lastAccessed?: number;
}

export interface TabsExtensionMessage extends ExtensionMessageBase {
  resource: "tabs";
  tabs: BrowserTab[];
}

export interface OpenedTabIdExtensionMessage extends ExtensionMessageBase {
  resource: "opened-tab-id";
  tabId: number | undefined;
}

export interface BrowserHistoryItem {
  url?: string;
  title?: string;
  lastVisitTime?: number;
}

export interface BrowserHistoryExtensionMessage extends ExtensionMessageBase {
  resource: "history";

  historyItems: BrowserHistoryItem[];
}

export interface ReorderedTabsExtensionMessage extends ExtensionMessageBase {
  resource: "tabs-reordered";
  tabOrder: number[];
}

export interface FindHighlightExtensionMessage extends ExtensionMessageBase {
  resource: "find-highlight-result";
  noOfResults: number;
}

export interface TabsClosedExtensionMessage extends ExtensionMessageBase {
  resource: "tabs-closed";
}

export interface TabGroupCreatedExtensionMessage extends ExtensionMessageBase {
  resource: "new-tab-group";
  groupId: number;
}

// Keyboard Shortcuts Extension Messages

export interface RegisteredShortcut {
  name: string;
  shortcut: string;
  description: string;
}

export interface RegisterKeyboardShortcutResultExtensionMessage extends ExtensionMessageBase {
  resource: "register-keyboard-shortcut-result";
  name: string;
  shortcut: string;
  success: boolean;
  error?: string;
  note?: string;
}

export interface ListRegisteredShortcutsResultExtensionMessage extends ExtensionMessageBase {
  resource: "list-registered-shortcuts-result";
  shortcuts: RegisteredShortcut[];
}

// Window Management Extension Messages

export interface BrowserWindow {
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

export interface WindowListExtensionMessage extends ExtensionMessageBase {
  resource: "window-list";
  windows: BrowserWindow[];
}

export interface WindowUpdatedExtensionMessage extends ExtensionMessageBase {
  resource: "window-updated";
  windowId: number;
}

export interface WindowClosedExtensionMessage extends ExtensionMessageBase {
  resource: "window-closed";
  windowId: number;
}

export interface TabMovedToWindowExtensionMessage extends ExtensionMessageBase {
  resource: "tab-moved-to-window";
  tabId: number;
  windowId: number;
}

// ============ Phase 1: Scripting API Extension Messages ============

export interface ClickElementResultExtensionMessage extends ExtensionMessageBase {
  resource: "click-element-result";
  success: boolean;
}

export interface FillInputResultExtensionMessage extends ExtensionMessageBase {
  resource: "fill-input-result";
  success: boolean;
}

export interface ScrollToElementResultExtensionMessage extends ExtensionMessageBase {
  resource: "scroll-to-element-result";
  success: boolean;
}

export interface ExecuteScriptResultExtensionMessage extends ExtensionMessageBase {
  resource: "execute-script-result";
  result: any;
}

export interface HighlightElementResultExtensionMessage extends ExtensionMessageBase {
  resource: "highlight-element-result";
  success: boolean;
}

export interface ExtractElementTextResultExtensionMessage extends ExtensionMessageBase {
  resource: "extract-element-text-result";
  texts: string[];
}

export interface ExtractElementAttributeResultExtensionMessage extends ExtensionMessageBase {
  resource: "extract-element-attribute-result";
  values: string[];
}

export interface SimulateKeypressResultExtensionMessage extends ExtensionMessageBase {
  resource: "simulate-keypress-result";
  success: boolean;
}

// ============ Phase 3: Advanced Tab Control Extension Messages ============

export interface TabDiscardedExtensionMessage extends ExtensionMessageBase {
  resource: "tab-discarded";
  tabId: number;
}

export interface TabReloadedExtensionMessage extends ExtensionMessageBase {
  resource: "tab-reloaded";
  tabId: number;
}

export interface TabDuplicatedExtensionMessage extends ExtensionMessageBase {
  resource: "tab-duplicated";
  tabId: number;
  newTabId: number;
}

export interface TabZoomSetExtensionMessage extends ExtensionMessageBase {
  resource: "tab-zoom-set";
  tabId: number;
  zoomFactor: number;
}

export interface TabZoomGotExtensionMessage extends ExtensionMessageBase {
  resource: "tab-zoom-got";
  tabId: number;
  zoomFactor: number;
}

export interface TabMutedExtensionMessage extends ExtensionMessageBase {
  resource: "tab-muted";
  tabId: number;
}

export interface TabUnmutedExtensionMessage extends ExtensionMessageBase {
  resource: "tab-unmuted";
  tabId: number;
}

export interface TabNavigatedBackExtensionMessage extends ExtensionMessageBase {
  resource: "tab-navigated-back";
  tabId: number;
}

export interface TabNavigatedForwardExtensionMessage extends ExtensionMessageBase {
  resource: "tab-navigated-forward";
  tabId: number;
}

export interface TabPrintedExtensionMessage extends ExtensionMessageBase {
  resource: "tab-printed";
  tabId: number;
}

export interface MultipleTabsSelectedExtensionMessage extends ExtensionMessageBase {
  resource: "multiple-tabs-selected";
  tabIds: number[];
}

export interface WindowCreatedWithTabsExtensionMessage extends ExtensionMessageBase {
  resource: "window-created";
  windowId: number;
  tabIds: number[];
}

// ============ Phase 6: ML API Extension Messages ============

export interface PageSummarizedExtensionMessage extends ExtensionMessageBase {
  resource: "page-summarized";
  summary: string;
  tabId: number;
}

export interface TextClassifiedExtensionMessage extends ExtensionMessageBase {
  resource: "text-classified";
  category: string;
  confidence: number;
  allResults: Array<{ category: string; confidence: number }>;
}

export interface QuestionAnsweredExtensionMessage extends ExtensionMessageBase {
  resource: "question-answered";
  answer: string;
  confidence?: number;
}

export interface EntitiesExtractedExtensionMessage extends ExtensionMessageBase {
  resource: "entities-extracted";
  entities: Array<{ text: string; type: string; confidence?: number }>;
}

export interface TextTranslatedExtensionMessage extends ExtensionMessageBase {
  resource: "text-translated";
  translatedText: string;
  sourceLanguage: string;
  targetLanguage: string;
}

// ============ Phase 7: Network Monitoring Extension Messages ============

export interface NetworkLog {
  requestId: string;
  url: string;
  method: string;
  statusCode?: number;
  requestHeaders?: Record<string, string>;
  responseHeaders?: Record<string, string>;
  timestamp: number;
  resourceType?: string;
}

export interface NetworkMonitoringStartedExtensionMessage extends ExtensionMessageBase {
  resource: "network-monitoring-started";
  monitoringId: string;
  tabId: number;
}

export interface NetworkMonitoringStoppedExtensionMessage extends ExtensionMessageBase {
  resource: "network-monitoring-stopped";
  monitoringId: string;
  totalRequests: number;
}

export interface NetworkLogsExtensionMessage extends ExtensionMessageBase {
  resource: "network-logs";
  monitoringId: string;
  logs: NetworkLog[];
  total: number;
  hasMore: boolean;
}

export interface NetworkLogsClearedExtensionMessage extends ExtensionMessageBase {
  resource: "network-logs-cleared";
  monitoringId: string;
  clearedCount: number;
}

// ============ Phase 8: Scheduled Tasks Extension Messages ============

export interface ScheduledTaskInfo {
  name: string;
  scheduledTime: number;
  periodInMinutes?: number;
}

export interface ScheduledTaskCreatedExtensionMessage extends ExtensionMessageBase {
  resource: "scheduled-task-created";
  name: string;
  scheduledTime: number;
  periodInMinutes?: number;
}

export interface ScheduledTasksListExtensionMessage extends ExtensionMessageBase {
  resource: "scheduled-tasks-list";
  tasks: ScheduledTaskInfo[];
}

export interface ScheduledTaskCancelledExtensionMessage extends ExtensionMessageBase {
  resource: "scheduled-task-cancelled";
  name: string;
  success: boolean;
}

// ============ Phase 9: Storage & Data Extension Messages ============

export interface StorageDataRetrievedExtensionMessage extends ExtensionMessageBase {
  resource: "storage-data-retrieved";
  data: Record<string, unknown>;
  storageArea: string;
}

export interface StorageDataSetExtensionMessage extends ExtensionMessageBase {
  resource: "storage-data-set";
  keys: string[];
  storageArea: string;
}

// ============ Phase 10: Bookmarks Extension Messages ============

export interface BookmarkNode {
  id: string;
  title: string;
  url?: string;
  parentId?: string;
  index?: number;
  dateAdded?: number;
  type?: "bookmark" | "folder";
  children?: BookmarkNode[];
}

export interface BookmarkCreatedExtensionMessage extends ExtensionMessageBase {
  resource: "bookmark-created";
  bookmark: BookmarkNode;
}

export interface BookmarksRetrievedExtensionMessage extends ExtensionMessageBase {
  resource: "bookmarks-retrieved";
  bookmarks: BookmarkNode[];
}

export interface BookmarksSearchResultsExtensionMessage extends ExtensionMessageBase {
  resource: "bookmarks-search-results";
  query: string;
  results: BookmarkNode[];
}

export interface BookmarkUpdatedExtensionMessage extends ExtensionMessageBase {
  resource: "bookmark-updated";
  id: string;
}

export interface BookmarkDeletedExtensionMessage extends ExtensionMessageBase {
  resource: "bookmark-deleted";
  id: string;
}

// ============ Phase 11: Downloads Extension Messages ============

export interface DownloadInfo {
  id: number;
  url: string;
  filename: string;
  state: "in_progress" | "interrupted" | "complete";
  bytesReceived: number;
  totalBytes: number;
  startTime: string;
  endTime?: string;
  exists?: boolean;
}

export interface DownloadStartedExtensionMessage extends ExtensionMessageBase {
  resource: "download-started";
  download: DownloadInfo;
}

export interface DownloadsRetrievedExtensionMessage extends ExtensionMessageBase {
  resource: "downloads-retrieved";
  downloads: DownloadInfo[];
}

export interface DownloadCancelledExtensionMessage extends ExtensionMessageBase {
  resource: "download-cancelled";
  downloadId: number;
  success: boolean;
}

export interface DownloadOpenedExtensionMessage extends ExtensionMessageBase {
  resource: "download-opened";
  downloadId: number;
}

// ============ Phase 12: Cookies Extension Messages ============

export interface CookieInfo {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite: "no_restriction" | "lax" | "strict";
  expirationDate?: number;
  storeId: string;
}

export interface CookiesRetrievedExtensionMessage extends ExtensionMessageBase {
  resource: "cookies-retrieved";
  url: string;
  cookies: CookieInfo[];
}

export interface CookieSetExtensionMessage extends ExtensionMessageBase {
  resource: "cookie-set";
  url: string;
  name: string;
  value: string;
}

export interface CookieDeletedExtensionMessage extends ExtensionMessageBase {
  resource: "cookie-deleted";
  url: string;
  name: string;
  success: boolean;
}

// ============ Phase 13: Content Extraction Messages ============

export interface TableData {
  headers: string[];
  rows: string[][];
  caption?: string;
}

export interface FormField {
  name: string;
  type: string;
  value?: string;
  label?: string;
  required?: boolean;
  options?: Array<{ value: string; label: string }>;
}

export interface FormData {
  action?: string;
  method?: string;
  fields: FormField[];
}

export interface LinkData {
  href: string;
  text: string;
  title?: string;
  isExternal?: boolean;
}

export interface ImageData {
  src: string;
  alt?: string;
  width?: number;
  height?: number;
  title?: string;
}

export interface StructuredData {
  type: "json-ld" | "microdata";
  data: unknown;
}

export interface TablesExtractedExtensionMessage extends ExtensionMessageBase {
  resource: "tables-extracted";
  tabId: number;
  tables: TableData[];
}

export interface FormsExtractedExtensionMessage extends ExtensionMessageBase {
  resource: "forms-extracted";
  tabId: number;
  forms: FormData[];
}

export interface LinksExtractedExtensionMessage extends ExtensionMessageBase {
  resource: "links-extracted";
  tabId: number;
  links: LinkData[];
}

export interface ImagesExtractedExtensionMessage extends ExtensionMessageBase {
  resource: "images-extracted";
  tabId: number;
  images: ImageData[];
}

export interface StructuredDataExtractedExtensionMessage extends ExtensionMessageBase {
  resource: "structured-data-extracted";
  tabId: number;
  data: StructuredData[];
}

export type ExtensionMessage =
  | TabContentExtensionMessage
  | TabsExtensionMessage
  | OpenedTabIdExtensionMessage
  | BrowserHistoryExtensionMessage
  | ReorderedTabsExtensionMessage
  | FindHighlightExtensionMessage
  | TabsClosedExtensionMessage
  | TabGroupCreatedExtensionMessage
  | RegisterKeyboardShortcutResultExtensionMessage
  | ListRegisteredShortcutsResultExtensionMessage
  | WindowListExtensionMessage
  | WindowUpdatedExtensionMessage
  | WindowClosedExtensionMessage
  | TabMovedToWindowExtensionMessage
  | ClickElementResultExtensionMessage
  | FillInputResultExtensionMessage
  | ScrollToElementResultExtensionMessage
  | ExecuteScriptResultExtensionMessage
  | HighlightElementResultExtensionMessage
  | ExtractElementTextResultExtensionMessage
  | ExtractElementAttributeResultExtensionMessage
  | SimulateKeypressResultExtensionMessage
  | TabDiscardedExtensionMessage
  | TabReloadedExtensionMessage
  | TabDuplicatedExtensionMessage
  | TabZoomSetExtensionMessage
  | TabZoomGotExtensionMessage
  | TabMutedExtensionMessage
  | TabUnmutedExtensionMessage
  | TabNavigatedBackExtensionMessage
  | TabNavigatedForwardExtensionMessage
  | TabPrintedExtensionMessage
  | MultipleTabsSelectedExtensionMessage
  | WindowCreatedWithTabsExtensionMessage
  // ML API
  | PageSummarizedExtensionMessage
  | TextClassifiedExtensionMessage
  | QuestionAnsweredExtensionMessage
  | EntitiesExtractedExtensionMessage
  | TextTranslatedExtensionMessage
  // Network Monitoring
  | NetworkMonitoringStartedExtensionMessage
  | NetworkMonitoringStoppedExtensionMessage
  | NetworkLogsExtensionMessage
  | NetworkLogsClearedExtensionMessage
  // Scheduled Tasks
  | ScheduledTaskCreatedExtensionMessage
  | ScheduledTasksListExtensionMessage
  | ScheduledTaskCancelledExtensionMessage
  // Storage & Data
  | StorageDataRetrievedExtensionMessage
  | StorageDataSetExtensionMessage
  // Bookmarks
  | BookmarkCreatedExtensionMessage
  | BookmarksRetrievedExtensionMessage
  | BookmarksSearchResultsExtensionMessage
  | BookmarkUpdatedExtensionMessage
  | BookmarkDeletedExtensionMessage
  // Downloads
  | DownloadStartedExtensionMessage
  | DownloadsRetrievedExtensionMessage
  | DownloadCancelledExtensionMessage
  | DownloadOpenedExtensionMessage
  // Cookies
  | CookiesRetrievedExtensionMessage
  | CookieSetExtensionMessage
  | CookieDeletedExtensionMessage
  // Content Extraction
  | TablesExtractedExtensionMessage
  | FormsExtractedExtensionMessage
  | LinksExtractedExtensionMessage
  | ImagesExtractedExtensionMessage
  | StructuredDataExtractedExtensionMessage;

export interface ExtensionError {
  correlationId: string;
  errorMessage: string;
}