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

export interface WindowCreatedExtensionMessage extends ExtensionMessageBase {
  resource: "window-created";
  windowId: number;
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
  | WindowCreatedExtensionMessage
  | WindowListExtensionMessage
  | WindowUpdatedExtensionMessage
  | WindowClosedExtensionMessage
  | TabMovedToWindowExtensionMessage;

export interface ExtensionError {
  correlationId: string;
  errorMessage: string;
}