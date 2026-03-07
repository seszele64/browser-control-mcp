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
  | ListRegisteredShortcutsServerMessage;

export type ServerMessageRequest = ServerMessage & { correlationId: string };
