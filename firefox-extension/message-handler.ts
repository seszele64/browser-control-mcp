import type { ServerMessageRequest } from "@browser-control-mcp/common";
import { WebsocketClient } from "./client";
import { isCommandAllowed, isDomainInDenyList, COMMAND_TO_TOOL_ID, addAuditLogEntry } from "./extension-config";
import type { NetworkLog } from "@browser-control-mcp/common/extension-messages";

const MAX_NETWORK_LOGS = 1000;

/** Options accepted by `browser.trial.ml.runEngine` in addition to `args`. */
type TrialMlRunOptions = Record<string, unknown>;

/** Request object accepted by `browser.trial.ml.runEngine`. */
type TrialMlRequest = {
  args: unknown[];
  options?: TrialMlRunOptions;
};

/** Options accepted by `browser.trial.ml.createEngine`. */
type TrialMlCreateOptions = {
  taskName: string;
  modelHub?: string;
  modelId?: string;
  dtype?: string;
};

/** Optional engine creation options (everything except `taskName`). */
type TrialMlEngineOptions = Omit<TrialMlCreateOptions, "taskName">;

/** Subset of the Firefox `trial.ml` API (Firefox 134+) used by the ML handlers. */
type TrialMlApi = {
  createEngine: (request: TrialMlCreateOptions) => Promise<unknown>;
  runEngine: (request: TrialMlRequest) => Promise<unknown>;
};

/** Engine handle carrying the state token owned when the engine was resolved. */
type TrialMlEngineHandle = {
  api: TrialMlApi;
  token: symbol;
};

/** Manifest command names available for dynamically registered shortcuts. */
const SHORTCUT_SLOTS = [
  "shortcut-1",
  "shortcut-2",
  "shortcut-3",
  "shortcut-4",
  "shortcut-5",
] as const;

/** Storage entry for a registered keyboard shortcut. */
type StoredShortcutEntry = {
  shortcut: string;
  description: string;
  registeredAt?: number;
  slot?: string;
  /** Legacy entries from before manifest slots were used. */
  pending?: boolean;
};

export class MessageHandler {
  private client: WebsocketClient;

  // Task name of the trial ML engine that has already been created. The API
  // stores a single engine internally per extension; creating another one
  // while one exists throws "Engine already created", and there is no API to
  // delete or switch the engine.
  private trialMlEngineTask: string | null = null;
  // In-flight createEngine call, so concurrent callers share one creation.
  private trialMlEnginePromise: Promise<void> | null = null;
  // Task name we have already warned about when it cannot be created because a
  // different engine exists (one-engine limit), to avoid log spam.
  private trialMlEngineMismatchTask: string | null = null;
  // Task whose engine was still believed to exist when `runEngine` rejected.
  // Used to recover the cached engine task if a later `createEngine` reports
  // "Engine already created" (one engine per extension cannot be replaced).
  private trialMlRecoverableTask: string | null = null;
  // Ownership token for the current engine state. Requests capture it in an
  // engine handle so a stale `runEngine` rejection cannot clear newer state.
  private trialMlEngineToken: symbol | null = null;

  // Serializes keyboard shortcut registration so slot allocation and storage
  // updates cannot interleave between concurrent requests.
  private shortcutRegistrationQueue: Promise<void> = Promise.resolve();
  
  // Network monitoring sessions
  private activeMonitoringSessions: Map<string, {
    tabId: number;
    logs: NetworkLog[];
    listener: (details: browser.webRequest._OnBeforeRequestDetails) => void;
    responseListener: (details: browser.webRequest._OnResponseStartedDetails) => void;
    filters: { urlPatterns?: string[]; resourceTypes?: string[] };
  }> = new Map();
  
  // Tab close listener for cleanup
  private tabCloseListener: ((tabId: number) => void) | null = null;

  constructor(client: WebsocketClient) {
    this.client = client;
    
    // Set up alarm listener to handle fired alarms
    browser.alarms.onAlarm.addListener((alarm) => {
      this.handleAlarmFired(alarm.name);
    });

    // Set up command listener for registered keyboard shortcuts
    if (typeof browser.commands?.onCommand?.addListener === "function") {
      browser.commands.onCommand.addListener((command) => {
        this.handleKeyboardShortcutCommand(command).catch((error) => {
          console.error("Failed to handle keyboard shortcut command:", error);
        });
      });
    }
  }

  public async handleDecodedMessage(req: ServerMessageRequest): Promise<void> {
    const isAllowed = await isCommandAllowed(req.cmd);
    if (!isAllowed) {
      throw new Error(`Command '${req.cmd}' is disabled in extension settings`);
    }

    this.addAuditLogForReq(req).catch((error) => {
      console.error("Failed to add audit log entry:", error);
    });

    switch (req.cmd) {
      case "open-tab":
        await this.openUrl(req.correlationId, req.url);
        break;
      case "close-tabs":
        await this.closeTabs(req.correlationId, req.tabIds);
        break;
      case "get-tab-list":
        await this.sendTabs(req.correlationId);
        break;
      case "get-browser-recent-history":
        await this.sendRecentHistory(req.correlationId, req.searchQuery);
        break;
      case "get-tab-content":
        await this.sendTabsContent(req.correlationId, req.tabId, req.offset);
        break;
      case "reorder-tabs":
        await this.reorderTabs(req.correlationId, req.tabOrder);
        break;
      case "find-highlight":
        await this.findAndHighlightText(
          req.correlationId,
          req.tabId,
          req.queryPhrase
        );
        break;
      case "group-tabs":
        await this.groupTabs(
          req.correlationId,
          req.tabIds,
          req.isCollapsed,
          req.groupColor as browser.tabGroups.Color,
          req.groupTitle
        );
        break;
      // Scripting API Commands
      case "click-element":
        await this.clickElement(
          req.correlationId,
          req.tabId,
          req.selector,
          req.waitForNavigation
        );
        break;
      case "fill-input":
        await this.fillInput(
          req.correlationId,
          req.tabId,
          req.selector,
          req.value,
          req.clearFirst
        );
        break;
      case "scroll-to-element":
        await this.scrollToElement(
          req.correlationId,
          req.tabId,
          req.selector,
          req.scrollPosition,
          req.smoothScroll
        );
        break;
      case "execute-script":
        await this.executeScript(
          req.correlationId,
          req.tabId,
          req.script,
          req.args
        );
        break;
      case "highlight-element":
        await this.highlightElement(
          req.correlationId,
          req.tabId,
          req.selector,
          req.color,
          req.duration
        );
        break;
      case "extract-element-text":
        await this.extractElementText(
          req.correlationId,
          req.tabId,
          req.selector,
          req.multiple
        );
        break;
      case "extract-element-attribute":
        await this.extractElementAttribute(
          req.correlationId,
          req.tabId,
          req.selector,
          req.attribute,
          req.multiple
        );
        break;
      case "simulate-keypress":
        await this.simulateKeypress(
          req.correlationId,
          req.tabId,
          req.key,
          req.modifiers,
          req.focusElement
        );
        break;
      // Keyboard Shortcuts Commands
      case "register-keyboard-shortcut":
        await this.registerKeyboardShortcut(
          req.correlationId,
          req.name,
          req.shortcut,
          req.description
        );
        break;
      case "list-registered-shortcuts":
        await this.listRegisteredShortcuts(req.correlationId);
        break;
      // Advanced Tab Control Commands
      case "discard-tab":
        await this.discardTab(req.correlationId, req.tabId);
        break;
      case "reload-tab":
        await this.reloadTab(req.correlationId, req.tabId, req.bypassCache);
        break;
      case "duplicate-tab":
        await this.duplicateTab(req.correlationId, req.tabId);
        break;
      case "set-tab-zoom":
        await this.setTabZoom(req.correlationId, req.tabId, req.zoomFactor);
        break;
      case "get-tab-zoom":
        await this.getTabZoom(req.correlationId, req.tabId);
        break;
      case "mute-tab":
        await this.muteTab(req.correlationId, req.tabId);
        break;
      case "unmute-tab":
        await this.unmuteTab(req.correlationId, req.tabId);
        break;
      case "navigate-tab-back":
        await this.navigateTabBack(req.correlationId, req.tabId);
        break;
      case "navigate-tab-forward":
        await this.navigateTabForward(req.correlationId, req.tabId);
        break;
      case "print-tab":
        await this.printTab(req.correlationId, req.tabId, req.printOptions);
        break;
      case "select-multiple-tabs":
        await this.selectMultipleTabs(req.correlationId, req.tabIds, req.activeTabId);
        break;
      // Window Management Commands
      case "create-window":
        await this.createWindow(
          req.correlationId,
          req.url,
          req.width,
          req.height,
          req.left,
          req.top,
          req.focused,
          req.incognito,
          req.type
        );
        break;
      case "get-window-list":
        await this.getWindowList(req.correlationId, req.populate, req.windowTypes);
        break;
      case "update-window":
        await this.updateWindow(
          req.correlationId,
          req.windowId,
          req.left,
          req.top,
          req.width,
          req.height,
          req.focused,
          req.state
        );
        break;
      case "close-window":
        await this.closeWindow(req.correlationId, req.windowId);
        break;
      case "move-tab-to-window":
        await this.moveTabToWindow(req.correlationId, req.tabId, req.windowId, req.index);
        break;
      // ML API Commands
      case "summarize-page":
        await this.summarizePage(req.correlationId, req.tabId, req.maxLength);
        break;
      case "classify-text":
        await this.classifyText(req.correlationId, req.text, req.categories);
        break;
      case "answer-question":
        await this.answerQuestion(req.correlationId, req.context, req.question);
        break;
      case "extract-entities":
        await this.extractEntities(req.correlationId, req.text, req.entityTypes);
        break;
      case "translate-text":
        await this.translateText(req.correlationId, req.text, req.targetLanguage, req.sourceLanguage);
        break;
      // Network Monitoring Commands
      case "start-network-monitoring":
        await this.startNetworkMonitoring(req.correlationId, req.tabId, req.filters);
        break;
      case "stop-network-monitoring":
        await this.stopNetworkMonitoring(req.correlationId, req.monitoringId);
        break;
      case "get-network-logs":
        await this.getNetworkLogs(req.correlationId, req.monitoringId, req.limit, req.offset);
        break;
      case "clear-network-logs":
        await this.clearNetworkLogs(req.correlationId, req.monitoringId);
        break;
      // Scheduled Tasks Commands
      case "create-scheduled-task":
        await this.createScheduledTask(
          req.correlationId,
          req.name,
          req.delayInMinutes,
          req.periodInMinutes,
          req.when
        );
        break;
      case "list-scheduled-tasks":
        await this.listScheduledTasks(req.correlationId);
        break;
      case "cancel-scheduled-task":
        await this.cancelScheduledTask(req.correlationId, req.name);
        break;
      // Storage & Data Commands
      case "get-storage-data":
        await this.getStorageData(
          req.correlationId,
          req.keys,
          req.storageArea
        );
        break;
      case "set-storage-data":
        await this.setStorageData(
          req.correlationId,
          req.data,
          req.storageArea
        );
        break;
      // Bookmark Commands
      case "create-bookmark":
        await this.createBookmark(
          req.correlationId,
          req.url,
          req.title,
          req.parentId
        );
        break;
      case "get-bookmarks":
        await this.getBookmarks(
          req.correlationId,
          req.id
        );
        break;
      case "search-bookmarks":
        await this.searchBookmarks(
          req.correlationId,
          req.query
        );
        break;
      case "update-bookmark":
        await this.updateBookmark(
          req.correlationId,
          req.id,
          req.title,
          req.url
        );
        break;
      case "delete-bookmark":
        await this.deleteBookmark(
          req.correlationId,
          req.id
        );
        break;
      // Download Commands
      case "start-download":
        await this.startDownload(
          req.correlationId,
          req.url,
          req.filename,
          req.saveAs,
          req.conflictAction
        );
        break;
      case "get-downloads":
        await this.getDownloads(
          req.correlationId,
          req.downloadId,
          req.query
        );
        break;
      case "cancel-download":
        await this.cancelDownload(
          req.correlationId,
          req.downloadId
        );
        break;
      case "open-download":
        await this.openDownload(
          req.correlationId,
          req.downloadId
        );
        break;
      // Cookie Commands
      case "get-cookies":
        await this.getCookies(
          req.correlationId,
          req.url,
          req.name,
          req.secure,
          req.httpOnly,
          req.sameSite
        );
        break;
      case "set-cookie":
        await this.setCookie(
          req.correlationId,
          req.url,
          req.name,
          req.value,
          req.expirationDate,
          req.secure,
          req.httpOnly,
          req.sameSite,
          req.path
        );
        break;
      case "delete-cookie":
        await this.deleteCookie(
          req.correlationId,
          req.url,
          req.name
        );
        break;
      // Content Extraction Commands
      case "extract-tables":
        await this.extractTables(
          req.correlationId,
          req.tabId,
          req.selector
        );
        break;
      case "extract-forms":
        await this.extractForms(
          req.correlationId,
          req.tabId,
          req.selector
        );
        break;
      case "extract-links":
        await this.extractLinks(
          req.correlationId,
          req.tabId,
          req.selector
        );
        break;
      case "extract-images":
        await this.extractImages(
          req.correlationId,
          req.tabId,
          req.selector
        );
        break;
      case "extract-structured-data":
        await this.extractStructuredData(
          req.correlationId,
          req.tabId
        );
        break;
      default:
        const _exhaustiveCheck: never = req;
        console.error("Invalid message received:", req);
    }
  }

  private async addAuditLogForReq(req: ServerMessageRequest) {
    // Get the URL in context (either from param or from the tab)
    let contextUrl: string | undefined;
    if ("url" in req && req.url) {
      contextUrl = req.url;
    }
    if ("tabId" in req) {
      try {
        const tab = await browser.tabs.get(req.tabId);
        contextUrl = tab.url;
      } catch (error) {
        console.error("Failed to get tab URL for audit log:", error);
      }
    }

    const toolId = COMMAND_TO_TOOL_ID[req.cmd];
    const auditEntry = {
      toolId,
      command: req.cmd,
      timestamp: Date.now(),
      url: contextUrl
    };
    
    await addAuditLogEntry(auditEntry);
  }

  private async openUrl(correlationId: string, url: string): Promise<void> {
    if (!url.startsWith("https://")) {
      console.error("Invalid URL:", url);
      throw new Error("Invalid URL");
    }

    if (await isDomainInDenyList(url)) {
      throw new Error("Domain in user defined deny list");
    }

    const tab = await browser.tabs.create({
      url,
    });

    await this.client.sendResourceToServer({
      resource: "opened-tab-id",
      correlationId,
      tabId: tab.id,
    });
  }

  private async closeTabs(
    correlationId: string,
    tabIds: number[]
  ): Promise<void> {
    await browser.tabs.remove(tabIds);
    await this.client.sendResourceToServer({
      resource: "tabs-closed",
      correlationId,
    });
  }

  private async sendTabs(correlationId: string): Promise<void> {
    const tabs = await browser.tabs.query({});
    await this.client.sendResourceToServer({
      resource: "tabs",
      correlationId,
      tabs,
    });
  }

  private async sendRecentHistory(
    correlationId: string,
    searchQuery: string | null = null
  ): Promise<void> {
    const historyItems = await browser.history.search({
      text: searchQuery ?? "", // Search for all URLs (empty string matches everything)
      maxResults: 200, // Limit to 200 results
      startTime: 0, // Search from the beginning of time
    });
    const filteredHistoryItems = historyItems.filter((item) => {
      return !!item.url;
    });
    await this.client.sendResourceToServer({
      resource: "history",
      correlationId,
      historyItems: filteredHistoryItems,
    });
  }

  // Check that the user has granted permission to access the URL's domain.
  // This will open the options page with a URL parameter to request permission
  // and throw an error to indicate that the request cannot proceed until permission is granted.
  private async checkForUrlPermission(url: string | undefined): Promise<void> {
    if (url) {
      const origin = new URL(url).origin;
      const granted = await browser.permissions.contains({
        origins: [`${origin}/*`],
      });

      if (!granted) {
        // Open the options page with a URL parameter to request permission:
        const optionsUrl = browser.runtime.getURL("options.html");
        const urlWithParams = `${optionsUrl}?requestUrl=${encodeURIComponent(
          url
        )}`;

        await browser.tabs.create({ url: urlWithParams });
        throw new Error(
          `The user has not yet granted permission to access the domain "${origin}". A dialog is now being opened to request permission. If the user grants permission, you can try the request again.`
        );
      }
    }
  }

  private async checkForGlobalPermission(permissions: string[]): Promise<void> {
    const granted = await browser.permissions.contains({
      permissions,
    });

    if (!granted) {
      // Open the options page with a URL parameter to request permission:
      const optionsUrl = browser.runtime.getURL("options.html");
      const urlWithParams = `${optionsUrl}?requestPermissions=${encodeURIComponent(
        JSON.stringify(permissions)
      )}`;

      await browser.tabs.create({ url: urlWithParams });
      throw new Error(
        `The user has not yet granted permission for the following operations: ${permissions.join(
          ", "
        )}. A dialog is now being opened to request permission. If the user grants permission, you can try the request again.`
      );
    }
  }

  /**
   * Feature-detect the Firefox trial ML API. Returns null when the API is not
   * available in this Firefox version, so callers can fall back to heuristics.
   */
  private getTrialMlApi(): TrialMlApi | null {
    const trialMl = (browser as any).trial?.ml;
    if (
      typeof trialMl?.createEngine !== "function" ||
      typeof trialMl?.runEngine !== "function"
    ) {
      return null;
    }
    return trialMl as TrialMlApi;
  }

  /**
   * Check whether the optional `trialML` permission has been granted.
   * Never throws and never opens UI, so ML handlers can fall back instead.
   */
  private async hasTrialMlPermission(): Promise<boolean> {
    try {
      return await browser.permissions.contains({ permissions: ["trialML"] });
    } catch (error) {
      console.error("Failed to check trialML permission:", error);
      return false;
    }
  }

  private getTrialMlEngineHandle(trialMl: TrialMlApi): TrialMlEngineHandle {
    if (!this.trialMlEngineToken) {
      this.trialMlEngineToken = Symbol("trialMlEngine");
    }
    return { api: trialMl, token: this.trialMlEngineToken };
  }

  /**
   * Ensure a trial ML engine exists for the given task.
   *
   * `trial.ml.createEngine` takes a request object and resolves to undefined:
   * the engine is stored inside the API, and creating another engine while one
   * exists throws "Engine already created". There is one engine per extension
   * and no API to delete or switch it, so a request for a different task than
   * the cached one is refused without calling `createEngine`. Returns an engine
   * handle when an engine for `taskName` is ready, or null when ML is
   * unavailable, not permitted, a different task owns the engine, or engine
   * creation failed.
   */
  private async ensureTrialMlEngine(
    taskName: string,
    createOptions?: TrialMlEngineOptions
  ): Promise<TrialMlEngineHandle | null> {
    const trialMl = this.getTrialMlApi();
    if (!trialMl) {
      return null;
    }
    if (!(await this.hasTrialMlPermission())) {
      return null;
    }
    if (this.trialMlEngineTask === taskName) {
      return this.getTrialMlEngineHandle(trialMl);
    }
    if (this.trialMlEngineTask !== null) {
      // One engine per extension; the cached engine cannot be replaced.
      if (this.trialMlEngineMismatchTask !== taskName) {
        console.warn(
          `trial ML engine already created for '${this.trialMlEngineTask}'; cannot switch to '${taskName}'.`
        );
        this.trialMlEngineMismatchTask = taskName;
      }
      return null;
    }
    if (this.trialMlEnginePromise) {
      try {
        await this.trialMlEnginePromise;
      } catch {
        return null;
      }
      return this.trialMlEngineTask === taskName
        ? this.getTrialMlEngineHandle(trialMl)
        : null;
    }

    const createPromise = (async () => {
      try {
        await trialMl.createEngine({ taskName, ...createOptions });
        this.trialMlEngineTask = taskName;
        this.trialMlEngineMismatchTask = null;
        this.trialMlRecoverableTask = null;
        this.trialMlEngineToken = Symbol("trialMlEngine");
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error);
        if (/already created/i.test(message) && this.trialMlRecoverableTask) {
          // The engine for the previously failed task still exists; restore
          // its cached task instead of retrying createEngine forever.
          const recoveredTask = this.trialMlRecoverableTask;
          this.trialMlEngineTask = recoveredTask;
          this.trialMlEngineMismatchTask = null;
          this.trialMlRecoverableTask = null;
          this.trialMlEngineToken = Symbol("trialMlEngine");
          if (recoveredTask !== taskName) {
            console.warn(
              `trial ML engine still exists for '${recoveredTask}'; cannot create '${taskName}'.`
            );
          }
        } else {
          console.error(
            `Failed to create trial ML engine for ${taskName}:`,
            error
          );
        }
      }
    })();
    this.trialMlEnginePromise = createPromise;
    try {
      await createPromise;
      return this.trialMlEngineTask === taskName
        ? this.getTrialMlEngineHandle(trialMl)
        : null;
    } finally {
      if (this.trialMlEnginePromise === createPromise) {
        this.trialMlEnginePromise = null;
      }
    }
  }

  /**
   * Run a request against the trial ML engine. Any rejection is logged and
   * resets the cached engine state (the engine may have been evicted/failed),
   * returning null so callers can fall back to heuristics without throwing.
   * State is only cleared when the handle's token still owns current state, so
   * a stale rejection cannot clobber a newer engine or in-flight creation.
   */
  private async runTrialMlEngine(
    handle: TrialMlEngineHandle,
    request: TrialMlRequest
  ): Promise<unknown | null> {
    try {
      return await handle.api.runEngine(request);
    } catch (error) {
      console.error("trial ML runEngine failed, using fallback:", error);
      if (this.trialMlEngineToken === handle.token) {
        if (this.trialMlEngineTask !== null) {
          this.trialMlRecoverableTask = this.trialMlEngineTask;
        }
        this.trialMlEngineTask = null;
        this.trialMlEnginePromise = null;
        this.trialMlEngineMismatchTask = null;
        this.trialMlEngineToken = null;
      }
      return null;
    }
  }

  /**
   * Normalize a `runEngine` result into item list. Pipeline results may be a
   * single object, an array, or a plain string.
   */
  private toTrialMlItems(result: unknown): unknown[] {
    if (result === null || result === undefined) {
      return [];
    }
    return Array.isArray(result) ? result : [result];
  }

  /**
   * Summarization result → string (`summary_text` or plain string).
   */
  private extractTrialMlSummary(result: unknown): string | null {
    for (const item of this.toTrialMlItems(result)) {
      if (typeof item === "string" && item.trim().length > 0) {
        return item;
      }
      if (item && typeof item === "object") {
        const record = item as Record<string, unknown>;
        const text = record.summary_text ?? record.summaryText ?? record.text;
        if (typeof text === "string" && text.trim().length > 0) {
          return text;
        }
      }
    }
    return null;
  }

  /**
   * Text-classification results → `{ category, confidence }` list.
   *
   * Accepts the zero-shot-classification output (`{ labels, scores }`, also
   * when wrapped in an array) as well as `{ category, confidence }` /
   * `{ label, score }` objects. Only labels present in `categories`
   * (case-insensitive) with a numeric score are kept, mapped back to the
   * caller-supplied category name. Returns null when no valid label/score pairs
   * remain so callers can fall back to heuristics.
   */
  private normalizeTrialMlClassifications(
    result: unknown,
    categories: string[]
  ): Array<{ category: string; confidence: number }> | null {
    const categoriesByLower = new Map<string, string>();
    for (const category of categories) {
      categoriesByLower.set(category.toLowerCase(), category);
    }

    const classifications: Array<{ category: string; confidence: number }> = [];
    for (const item of this.toTrialMlItems(result)) {
      if (!item || typeof item !== "object") {
        continue;
      }
      const record = item as Record<string, unknown>;

      if (record.labels !== undefined && record.scores !== undefined) {
        const labels = Array.isArray(record.labels)
          ? record.labels
          : [record.labels];
        const scores = Array.isArray(record.scores)
          ? record.scores
          : [record.scores];
        const count = Math.min(labels.length, scores.length);
        for (let i = 0; i < count; i++) {
          const label = labels[i];
          const score = scores[i];
          if (typeof label !== "string") {
            continue;
          }
          const category = categoriesByLower.get(label.toLowerCase());
          if (!category) {
            continue;
          }
          if (typeof score !== "number" || !Number.isFinite(score)) {
            continue;
          }
          classifications.push({ category, confidence: score });
        }
        continue;
      }

      const rawCategory = record.category ?? record.label;
      if (typeof rawCategory !== "string") {
        continue;
      }
      const category = categoriesByLower.get(rawCategory.toLowerCase());
      if (!category) {
        continue;
      }
      const confidence = record.score ?? record.confidence;
      if (typeof confidence !== "number" || !Number.isFinite(confidence)) {
        continue;
      }
      classifications.push({ category, confidence });
    }
    return classifications.length > 0 ? classifications : null;
  }

  /**
   * Question-answering result → `{ answer, confidence }`
   * (`answer` and `score`/`confidence`).
   */
  private normalizeTrialMlAnswer(
    result: unknown
  ): { answer: string; confidence?: number } | null {
    for (const item of this.toTrialMlItems(result)) {
      if (typeof item === "string" && item.trim().length > 0) {
        return { answer: item };
      }
      if (item && typeof item === "object") {
        const record = item as Record<string, unknown>;
        const answer = record.answer ?? record.text;
        if (typeof answer === "string" && answer.trim().length > 0) {
          const score = record.score ?? record.confidence;
          return {
            answer,
            confidence:
              typeof score === "number" && Number.isFinite(score)
                ? score
                : undefined,
          };
        }
      }
    }
    return null;
  }

  /**
   * Canonicalize an entity type label: strip BIO prefixes, lowercase, and map
   * common NER label abbreviations (PER/LOC/ORG/MISC) to readable names.
   */
  private canonicalizeEntityType(raw: string): string {
    const stripped = raw.replace(/^(?:(?:SU|[BIESU])-)+/i, "").toLowerCase();
    const aliases: Record<string, string> = {
      per: "person",
      pers: "person",
      loc: "location",
      org: "organization",
      misc: "miscellaneous",
    };
    return aliases[stripped] ?? stripped;
  }

  /**
   * Token-classification results → `{ text, type, confidence }` entities.
   * Consecutive tokens of the same entity type are merged (joining WordPiece
   * continuations like "##ing" without a space); `entity_group`/`entity`,
   * `word`/`text` and `score`/`confidence` are all accepted. `entityTypes`
   * filters the entities by canonical type. Returns null when the result
   * contains no usable tokens so callers can fall back to heuristics.
   */
  private normalizeTrialMlEntities(
    result: unknown,
    entityTypes?: string[]
  ): Array<{ text: string; type: string; confidence?: number }> | null {
    const requestedTypes =
      entityTypes !== undefined
        ? entityTypes.map((t) => this.canonicalizeEntityType(t))
        : null;
    const entities: Array<{ text: string; type: string; confidence?: number }> =
      [];

    let sawToken = false;
    let currentText = "";
    let currentType = "";
    let currentScores: number[] = [];

    const flushEntity = () => {
      const text = currentText.replace(/\s+/g, " ").trim();
      if (text && (!requestedTypes || requestedTypes.includes(currentType))) {
        const entity: { text: string; type: string; confidence?: number } = {
          text,
          type: currentType,
        };
        if (currentScores.length > 0) {
          entity.confidence =
            currentScores.reduce((a, b) => a + b, 0) / currentScores.length;
        }
        entities.push(entity);
      }
      currentText = "";
      currentType = "";
      currentScores = [];
    };

    for (const item of this.toTrialMlItems(result)) {
      if (!item || typeof item !== "object") {
        continue;
      }
      const record = item as Record<string, unknown>;
      const word = record.word ?? record.text;
      if (typeof word !== "string") {
        continue;
      }
      sawToken = true;
      const rawType = record.entity_group ?? record.entity ?? record.type;
      if (typeof rawType !== "string" || rawType === "O") {
        flushEntity();
        continue;
      }
      const type = this.canonicalizeEntityType(rawType);
      // A token beginning with B-, S-, U-, or SU- starts a new entity even when
      // the canonical type matches the previous one. A bare (unprefixed)
      // entry, as emitted by aggregated `entity_group`, is a complete entity
      // by itself unless it is a WordPiece continuation.
      const hasBioPrefix = /^(?:(?:SU|[BIESU])-)+/i.test(rawType);
      const startsNewEntity = /^(?:SU|[BSU])-/i.test(rawType);
      const isWordPieceContinuation = word.startsWith("##");
      const isBareEntity = !hasBioPrefix && !isWordPieceContinuation;
      if (
        currentType !== "" &&
        (type !== currentType || startsNewEntity || isBareEntity)
      ) {
        flushEntity();
      }
      currentType = type;
      if (currentText.length === 0) {
        currentText = word.replace(/^##/, "");
      } else if (word.startsWith("##")) {
        // WordPiece continuation: attach to the previous word without a space.
        currentText += word.slice(2);
      } else {
        currentText += ` ${word}`;
      }
      const score = record.score ?? record.confidence;
      if (typeof score === "number" && Number.isFinite(score)) {
        currentScores.push(score);
      }
    }
    flushEntity();

    return sawToken ? entities : null;
  }

  /**
   * Translation result → string (`translation_text` or plain string).
   */
  private extractTrialMlTranslation(result: unknown): string | null {
    for (const item of this.toTrialMlItems(result)) {
      if (typeof item === "string" && item.trim().length > 0) {
        return item;
      }
      if (item && typeof item === "object") {
        const record = item as Record<string, unknown>;
        const text =
          record.translation_text ?? record.translationText ?? record.text;
        if (typeof text === "string" && text.trim().length > 0) {
          return text;
        }
      }
    }
    return null;
  }

  private async sendTabsContent(
    correlationId: string,
    tabId: number,
    offset?: number
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    const MAX_CONTENT_LENGTH = 50_000;
    const results = await browser.tabs.executeScript(tabId, {
      code: `
      (function () {
        function getLinks() {
          const linkElements = document.querySelectorAll('a[href]');
          return Array.from(linkElements).map(el => ({
            url: el.href,
            text: el.innerText.trim() || el.getAttribute('aria-label') || el.getAttribute('title') || ''
          })).filter(link => link.text !== '' && link.url.startsWith('https://') && !link.url.includes('#'));
        }

        function getTextContent() {
          let isTruncated = false;
          let text = document.body.innerText.substring(${Number(offset) || 0});
          if (text.length > ${MAX_CONTENT_LENGTH}) {
            text = text.substring(0, ${MAX_CONTENT_LENGTH});
            isTruncated = true;
          }
          return {
            text, isTruncated
          }
        }

        const textContent = getTextContent();

        return {
          links: getLinks(),
          fullText: textContent.text,
          isTruncated: textContent.isTruncated,
          totalLength: document.body.innerText.length
        };
      })();
    `,
    });
    const { isTruncated, fullText, links, totalLength } = results[0];
    await this.client.sendResourceToServer({
      resource: "tab-content",
      tabId,
      correlationId,
      isTruncated,
      fullText,
      links,
      totalLength,
    });
  }

  private async reorderTabs(
    correlationId: string,
    tabOrder: number[]
  ): Promise<void> {
    // Reorder the tabs sequentially
    for (let newIndex = 0; newIndex < tabOrder.length; newIndex++) {
      const tabId = tabOrder[newIndex];
      await browser.tabs.move(tabId, { index: newIndex });
    }
    await this.client.sendResourceToServer({
      resource: "tabs-reordered",
      correlationId,
      tabOrder,
    });
  }

  private async findAndHighlightText(
    correlationId: string,
    tabId: number,
    queryPhrase: string
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);

    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForGlobalPermission(["find"]);

    const findResults = await browser.find.find(queryPhrase, {
      tabId,
      caseSensitive: true,
    });

    // If there are results, highlight them
    if (findResults.count > 0) {
      // But first, activate the tab. In firefox, this would also enable
      // auto-scrolling to the highlighted result.
      await browser.tabs.update(tabId, { active: true });
      browser.find.highlightResults({
        tabId,
      });
    }

    await this.client.sendResourceToServer({
      resource: "find-highlight-result",
      correlationId,
      noOfResults: findResults.count,
    });
  }

  private async groupTabs(
    correlationId: string,
    tabIds: number[],
    isCollapsed: boolean,
    groupColor: browser.tabGroups.Color,
    groupTitle: string
  ): Promise<void> {
    const groupId = await browser.tabs.group({
      tabIds,
    });

    let tabGroup = await browser.tabGroups.update(groupId, {
      collapsed: isCollapsed,
      color: groupColor,
      title: groupTitle,
    });

    await this.client.sendResourceToServer({
      resource: "new-tab-group",
      correlationId,
      groupId: tabGroup.id,
    });
  }

  // ============================================
  // Scripting API Implementation
  // ============================================

  private async clickElement(
    correlationId: string,
    tabId: number,
    selector: string,
    waitForNavigation?: boolean
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    // Get URL before click for navigation tracking
    const urlBefore = tab.url;

    const results = await browser.tabs.executeScript(tabId, {
      code: `
        (function() {
          const element = document.querySelector('${selector.replace(/'/g, "\\'")}');
          if (!element) {
            throw new Error('Element not found: ${selector}');
          }
          
          // Get element description
          const tagName = element.tagName.toLowerCase();
          const id = element.id || '';
          const className = element.className || '';
          const textSnippet = (element.textContent || '').substring(0, 100).trim();
          
          element.click();
          
          return { 
            success: true,
            elementDescription: {
              tagName,
              id,
              className,
              textSnippet
            }
          };
        })();
      `,
    });

    let navigationOccurred = false;
    if (waitForNavigation) {
      await new Promise<void>((resolve) => {
        const listener = (changedTabId: number, changeInfo: browser.tabs.TabChangeInfo) => {
          if (changedTabId === tabId && changeInfo.status === "complete") {
            browser.tabs.onUpdated.removeListener(listener);
            resolve();
          }
        };
        browser.tabs.onUpdated.addListener(listener);
        // Timeout after 30 seconds
        setTimeout(() => {
          browser.tabs.onUpdated.removeListener(listener);
          resolve();
        }, 30000);
      });

      // Check if URL changed after navigation
      const tabAfter = await browser.tabs.get(tabId);
      navigationOccurred = urlBefore !== tabAfter.url;
    }

    await this.client.sendResourceToServer({
      resource: "click-element-result",
      correlationId,
      success: results[0]?.success ?? false,
      navigationOccurred,
      elementDescription: results[0]?.elementDescription,
    });
  }

  private async fillInput(
    correlationId: string,
    tabId: number,
    selector: string,
    value: string,
    clearFirst?: boolean
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    const escapedValue = value.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\n/g, "\\n");
    const results = await browser.tabs.executeScript(tabId, {
      code: `
        (function() {
          const element = document.querySelector('${selector.replace(/'/g, "\\'")}');
          if (!element) {
            throw new Error('Element not found: ${selector}');
          }
          
          // Check if element is input, textarea, select, or contentEditable
          const isInput = element instanceof HTMLInputElement;
          const isTextArea = element instanceof HTMLTextAreaElement;
          const isSelect = element instanceof HTMLSelectElement;
          const isContentEditable = element.isContentEditable;
          
          if (!isInput && !isTextArea && !isSelect && !isContentEditable) {
            throw new Error('Element is not an input, textarea, select, or contentEditable element');
          }
          
          ${clearFirst ? "if (isContentEditable) { element.textContent = ''; } else { element.value = ''; }" : ""}
          
          if (isContentEditable) {
            element.textContent = '${escapedValue}';
          } else {
            element.value = '${escapedValue}';
          }
          
          // Trigger input and change events
          element.dispatchEvent(new InputEvent('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
          
          return { success: true };
        })();
      `,
    });

    await this.client.sendResourceToServer({
      resource: "fill-input-result",
      correlationId,
      success: results[0]?.success ?? false,
    });
  }

  private async scrollToElement(
    correlationId: string,
    tabId: number,
    selector: string,
    scrollPosition: "start" | "center" | "end" | "nearest" = "start",
    smoothScroll?: boolean
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    const results = await browser.tabs.executeScript(tabId, {
      code: `
        (function() {
          const element = document.querySelector('${selector.replace(/'/g, "\\'")}');
          if (!element) {
            throw new Error('Element not found: ${selector}');
          }
          element.scrollIntoView({
            block: '${scrollPosition}',
            behavior: ${smoothScroll ? "'smooth'" : "'auto'"}
          });
          return { success: true };
        })();
      `,
    });

    await this.client.sendResourceToServer({
      resource: "scroll-to-element-result",
      correlationId,
      success: results[0]?.success ?? false,
    });
  }

  private async executeScript(
    correlationId: string,
    tabId: number,
    script: string,
    args?: unknown[]
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    // Always use browser.tabs.executeScript with serialized args to run in page context
    let results: unknown[];
    try {
      if (args && args.length > 0) {
        // Serialize args to run in page context via executeScript
        const serializedArgs = JSON.stringify(args);
        const wrappedScript = `
          (function(args) {
            ${script}
          })(${serializedArgs})
        `;
        results = await browser.tabs.executeScript(tabId, {
          code: wrappedScript,
        });
      } else {
        // Execute directly without args
        results = await browser.tabs.executeScript(tabId, {
          code: script,
        });
      }
    } catch (error) {
      throw new Error(`Script execution failed: ${error}`);
    }

    await this.client.sendResourceToServer({
      resource: "execute-script-result",
      correlationId,
      result: results[0],
    });
  }

  private async highlightElement(
    correlationId: string,
    tabId: number,
    selector: string,
    color: string = "#ffff00",
    duration: number = 2000
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    const results = await browser.tabs.executeScript(tabId, {
      code: `
        (function() {
          const element = document.querySelector('${selector.replace(/'/g, "\\'")}');
          if (!element) {
            throw new Error('Element not found: ${selector}');
          }
          
          // Get element's position
          const rect = element.getBoundingClientRect();
          const scrollX = window.scrollX;
          const scrollY = window.scrollY;
          
          // Create highlight overlay
          const overlay = document.createElement('div');
          overlay.id = 'mcp-highlight-overlay-' + Date.now();
          
          // Only add animation when duration > 0 (temporary highlight)
          // When duration is 0, keep highlight permanent
          const isPermanent = ${duration} <= 0;
          const animationStyle = !isPermanent ? \`animation: mcp-highlight-fade ${duration}ms ease-out forwards;\` : '';
          
          overlay.style.cssText = \`
            position: absolute;
            left: \${rect.left + scrollX}px;
            top: \${rect.top + scrollY}px;
            width: \${rect.width}px;
            height: \${rect.height}px;
            background-color: ${color};
            opacity: 0.5;
            border: 2px solid ${color};
            border-radius: 2px;
            pointer-events: none;
            z-index: 999999;
            \${animationStyle}
          \`;
          
          // Add animation keyframes only if not permanent
          if (!isPermanent && !document.getElementById('mcp-highlight-styles')) {
            const style = document.createElement('style');
            style.id = 'mcp-highlight-styles';
            style.textContent = \`
              @keyframes mcp-highlight-fade {
                0% { opacity: 0.7; }
                100% { opacity: 0; }
              }
            \`;
            document.head.appendChild(style);
          }
          
          document.body.appendChild(overlay);
          
          // Only add cleanup timeout when duration > 0
          ${duration > 0 ? `
          setTimeout(() => {
            overlay.remove();
          }, ${duration});
          ` : ''}
          
          return { success: true };
        })();
      `,
    });

    await this.client.sendResourceToServer({
      resource: "highlight-element-result",
      correlationId,
      success: results[0]?.success ?? false,
    });
  }

  private async extractElementText(
    correlationId: string,
    tabId: number,
    selector: string,
    multiple?: boolean
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    const results = await browser.tabs.executeScript(tabId, {
      code: `
        (function() {
          const elements = document.querySelectorAll('${selector.replace(/'/g, "\\'")}');
          if (elements.length === 0) {
            throw new Error('No elements found: ${selector}');
          }
          
          ${multiple 
            ? `return Array.from(elements).map(el => el.textContent?.trim() || '');`
            : `return elements[0].textContent?.trim() || '';`
          }
        })();
      `,
    });

    await this.client.sendResourceToServer({
      resource: "extract-element-text-result",
      correlationId,
      text: results[0],
    });
  }

  private async extractElementAttribute(
    correlationId: string,
    tabId: number,
    selector: string,
    attribute: string,
    multiple?: boolean
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    const results = await browser.tabs.executeScript(tabId, {
      code: `
        (function() {
          const elements = document.querySelectorAll('${selector.replace(/'/g, "\\'")}');
          if (elements.length === 0) {
            throw new Error('No elements found: ${selector}');
          }
          
          const attr = '${attribute}';
          ${multiple 
            ? `return Array.from(elements).map(el => el.getAttribute(attr));`
            : `return elements[0].getAttribute(attr);`
          }
        })();
      `,
    });

    await this.client.sendResourceToServer({
      resource: "extract-element-attribute-result",
      correlationId,
      attribute: results[0],
    });
  }

  private async simulateKeypress(
    correlationId: string,
    tabId: number,
    key: string,
    modifiers?: ("ctrl" | "alt" | "shift" | "meta")[],
    focusElement?: string
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    // Validate key to prevent code injection
    // Allow single characters (a-z, A-Z, 0-9, special chars) or known key names
    const knownKeys = [
      "Backspace", "Tab", "Enter", "Shift", "Control", "Alt", "CapsLock", "Escape",
      "Space", "PageUp", "PageDown", "End", "Home", "ArrowLeft", "ArrowUp",
      "ArrowRight", "ArrowDown", "Insert", "Delete", "F1", "F2", "F3", "F4",
      "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", "Meta", "Pause",
      "ScrollLock", "NumLock"
    ];
    
    // Check if key is a known key name or a single character
    const isKnownKey = knownKeys.includes(key);
    const isSingleChar = /^.$/u.test(key);
    
    if (!isKnownKey && !isSingleChar) {
      throw new Error(`Invalid key parameter: '${key}'. Key must be a single character or a known key name.`);
    }

    // Use validated key value in the script - safe since we validated
    const validatedKey = key;
    const results = await browser.tabs.executeScript(tabId, {
      code: `
        (function() {
          ${focusElement ? `
          const targetElement = document.querySelector('${focusElement.replace(/'/g, "\\'")}');
          if (targetElement) {
            targetElement.focus();
          }
          ` : ""}
          
          const eventInit = {
            key: '${validatedKey}',
            code: '${validatedKey}',
            bubbles: true,
            cancelable: true,
            ${modifiers?.includes("ctrl") ? "ctrlKey: true," : ""}
            ${modifiers?.includes("alt") ? "altKey: true," : ""}
            ${modifiers?.includes("shift") ? "shiftKey: true," : ""}
            ${modifiers?.includes("meta") ? "metaKey: true," : ""}
          };
          
          const keydownEvent = new KeyboardEvent('keydown', eventInit);
          const keyupEvent = new KeyboardEvent('keyup', eventInit);
          const keypressEvent = new KeyboardEvent('keypress', eventInit);
          
          const target = ${focusElement ? "targetElement" : "document.activeElement || document.body"};
          target.dispatchEvent(keydownEvent);
          target.dispatchEvent(keypressEvent);
          target.dispatchEvent(keyupEvent);
          
          return { success: true };
        })();
      `,
    });

    await this.client.sendResourceToServer({
      resource: "simulate-keypress-result",
      correlationId,
      success: results[0]?.success ?? false,
    });
  }

  // ============================================
  // Keyboard Shortcuts Implementation
  // ============================================

  /**
   * Validates a keyboard shortcut format
   * Valid formats: "Ctrl+Shift+Y", "Alt+PageUp", "F12", etc.
   */
  private isValidShortcutFormat(shortcut: string): boolean {
    // Valid modifier keys
    const validModifiers = ["Ctrl", "Control", "Alt", "Shift", "Meta", "Command"];
    
    // Parse the shortcut
    const parts = shortcut.split("+");
    
    if (parts.length === 0 || parts.length > 4) {
      return false;
    }

    // Check each part
    for (const part of parts) {
      const trimmed = part.trim();
      
      // Check if it's a modifier
      if (validModifiers.some(m => m.toLowerCase() === trimmed.toLowerCase())) {
        continue;
      }
      
      // Check if it's a function key (F1-F24)
      if (/^F\d{1,2}$/i.test(trimmed)) {
        continue;
      }
      
      // Check if it's a special key
      const specialKeys = [
        "Backspace", "Tab", "Enter", "Escape", "Space", "PageUp", "PageDown",
        "End", "Home", "ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown",
        "Insert", "Delete", "Pause", "ScrollLock", "NumLock"
      ];
      
      if (specialKeys.some(k => k.toLowerCase() === trimmed.toLowerCase())) {
        continue;
      }
      
      // Check if it's a single character (letter, digit, or symbol)
      if (/^.$/u.test(trimmed) || /^.[^a-zA-Z]$/u.test(trimmed)) {
        continue;
      }
      
      // If none of the above, it's invalid
      return false;
    }
    
    // Firefox requirement: Single letter or digit keys MUST have at least one modifier
    if (parts.length === 1 && /^[a-zA-Z0-9]$/.test(parts[0])) {
      return false;
    }
    
    return true;
  }

  /**
   * Normalizes a shortcut string to Firefox's expected format
   * e.g., "ctrl+shift+Y" -> "Ctrl+Shift+Y"
   */
  private normalizeShortcut(shortcut: string): string {
    const validModifiers: Record<string, string> = {
      "ctrl": "Ctrl",
      "control": "Ctrl",
      "alt": "Alt",
      "shift": "Shift",
      "meta": "Meta",
      "command": "Meta"
    };

    const validKeys: Record<string, string> = {
      "backspace": "Backspace",
      "tab": "Tab",
      "enter": "Enter",
      "escape": "Escape",
      "space": "Space",
      "pageup": "PageUp",
      "pagedown": "PageDown",
      "end": "End",
      "home": "Home",
      "arrowleft": "ArrowLeft",
      "arrowup": "ArrowUp",
      "arrowright": "ArrowRight",
      "arrowdown": "ArrowDown",
      "insert": "Insert",
      "delete": "Delete",
      "pause": "Pause",
      "scrolllock": "ScrollLock",
      "numlock": "NumLock"
    };

    const parts = shortcut.split("+").map(p => p.trim());
    const normalizedParts: string[] = [];

    for (const part of parts) {
      const lowerPart = part.toLowerCase();
      if (validModifiers[lowerPart]) {
        normalizedParts.push(validModifiers[lowerPart]);
      } else if (validKeys[lowerPart]) {
        normalizedParts.push(validKeys[lowerPart]);
      } else if (/^F\d{1,2}$/i.test(part)) {
        normalizedParts.push("F" + part.substring(1).toUpperCase());
      } else {
        // For single characters, keep the case as-is but uppercase letters
        normalizedParts.push(part.toUpperCase());
      }
    }

    return normalizedParts.join("+");
  }

  private enqueueShortcutRegistration<T>(
    operation: () => Promise<T>
  ): Promise<T> {
    const result = this.shortcutRegistrationQueue.then(operation, operation);
    // Keep the queue alive after failures so a rejected registration cannot
    // wedge subsequent calls.
    this.shortcutRegistrationQueue = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }

  private async registerKeyboardShortcut(
    correlationId: string,
    name: string,
    shortcut: string,
    description?: string
  ): Promise<void> {
    return this.enqueueShortcutRegistration(async () => {
      // Validate shortcut format
      if (!this.isValidShortcutFormat(shortcut)) {
        throw new Error(
          `Invalid shortcut format: '${shortcut}'. Valid examples: 'Ctrl+Shift+Y', 'Alt+PageUp', 'F12', 'Space'`
        );
      }

      // Normalize the shortcut to Firefox's expected format
      const normalizedShortcut = this.normalizeShortcut(shortcut);

      // Read registered shortcuts from storage
      const storage = await browser.storage.local.get("registeredShortcuts");
      const registeredShortcuts: Record<string, StoredShortcutEntry> =
        storage.registeredShortcuts || {};

      // Any entry that already owns a manifest slot blocks duplicate names,
      // regardless of `pending`. Legacy pending entries without a slot are
      // replaceable by a new registration.
      const existingEntry = registeredShortcuts[name];
      if (existingEntry && existingEntry.slot) {
        throw new Error(
          `Shortcut with name '${name}' already exists. Use a different name, or delete the stored shortcut entry before registering again.`
        );
      }

      // Determine which manifest slots are already assigned
      const usedSlots = new Set(
        Object.values(registeredShortcuts)
          .map((info) => info?.slot)
          .filter(
            (slot): slot is string =>
              typeof slot === "string" &&
              (SHORTCUT_SLOTS as readonly string[]).includes(slot)
          )
      );
      const slot = SHORTCUT_SLOTS.find((candidate) => !usedSlots.has(candidate));
      if (!slot) {
        await this.client.sendResourceToServer({
          resource: "register-keyboard-shortcut-result",
          correlationId,
          name,
          shortcut: normalizedShortcut,
          success: false,
          error: `No keyboard shortcut slots available: all manifest slots (${SHORTCUT_SLOTS[0]} to ${SHORTCUT_SLOTS[SHORTCUT_SLOTS.length - 1]}) are in use. Delete a stored shortcut entry to free a slot before registering a new one.`,
        });
        return;
      }

      // Check for shortcut conflict (same shortcut already used by another command)
      const existingCommands = await browser.commands.getAll();
      const conflict = existingCommands.find(
        (cmd) =>
          cmd.shortcut &&
          cmd.shortcut.toLowerCase() === normalizedShortcut.toLowerCase() &&
          cmd.name !== name &&
          cmd.name !== slot
      );

      if (conflict) {
        throw new Error(
          `Shortcut '${normalizedShortcut}' is already in use by command '${conflict.name}'. Use a different shortcut.`
        );
      }

      // Firefox only updates commands predefined in manifest.json. Assign a free
      // manifest slot (shortcut-1 .. shortcut-5) and map the caller's name to it.
      try {
        await browser.commands.update({
          name: slot,
          shortcut: normalizedShortcut,
          description: description
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await this.client.sendResourceToServer({
          resource: "register-keyboard-shortcut-result",
          correlationId,
          name,
          shortcut: normalizedShortcut,
          success: false,
          error: `Could not register shortcut '${normalizedShortcut}' on manifest slot '${slot}': ${message}`,
        });
        return;
      }

      // Store the caller name -> slot mapping for persistence and dispatch
      try {
        const storage = await browser.storage.local.get("registeredShortcuts");
        const updatedShortcuts: Record<string, StoredShortcutEntry> =
          storage.registeredShortcuts || {};

        updatedShortcuts[name] = {
          shortcut: normalizedShortcut,
          description: description || "",
          registeredAt: Date.now(),
          slot
        };

        await browser.storage.local.set({ registeredShortcuts: updatedShortcuts });
      } catch (error) {
        // Storage write failed after the command was bound: roll the slot back
        // so it is not left orphaned without a stored entry.
        try {
          await browser.commands.update({ name: slot, shortcut: "" });
        } catch (rollbackError) {
          console.error(
            `Failed to roll back keyboard shortcut slot '${slot}':`,
            rollbackError
          );
        }
        const message = error instanceof Error ? error.message : String(error);
        await this.client.sendResourceToServer({
          resource: "register-keyboard-shortcut-result",
          correlationId,
          name,
          shortcut: normalizedShortcut,
          success: false,
          error: `Could not register shortcut '${normalizedShortcut}' on manifest slot '${slot}': ${message}`,
        });
        return;
      }

      await this.client.sendResourceToServer({
        resource: "register-keyboard-shortcut-result",
        correlationId,
        name,
        shortcut: normalizedShortcut,
        success: true,
        note: "Shortcut registered. Note: Firefox requires shortcuts to be predefined in manifest.json for full functionality."
      });
    });
  }

  /**
   * Handle a `browser.commands.onCommand` event for a manifest shortcut slot.
   * Looks up the caller name mapped to that slot in storage; unknown commands
   * are ignored.
   */
  private async handleKeyboardShortcutCommand(command: string): Promise<void> {
    try {
      const storage = await browser.storage.local.get("registeredShortcuts");
      const registeredShortcuts: Record<string, StoredShortcutEntry> =
        storage.registeredShortcuts || {};
      const match = Object.entries(registeredShortcuts).find(
        ([, info]) => info && info.slot === command && !info.pending
      );
      if (!match) {
        return;
      }
      const [name] = match;
      console.info(`Keyboard shortcut triggered: ${name} (${command})`);
      try {
        await addAuditLogEntry({
          toolId: "keyboard-shortcut",
          command: `keyboard-shortcut:${name}`,
          timestamp: Date.now(),
        });
      } catch (error) {
        console.error(
          "Failed to add audit log entry for keyboard shortcut:",
          error
        );
      }
    } catch (error) {
      console.error("Failed to handle keyboard shortcut command:", error);
    }
  }

  private async listRegisteredShortcuts(correlationId: string): Promise<void> {
    try {
      // Get all commands defined in the extension
      const commands = await browser.commands.getAll();

      // Also get our tracked shortcuts from storage
      const storage = await browser.storage.local.get("registeredShortcuts");
      const registeredShortcuts: Record<string, StoredShortcutEntry> =
        storage.registeredShortcuts || {};

      // Only active entries assigned to a manifest slot are registered
      // shortcuts; unassigned manifest placeholders and legacy pending entries
      // are excluded.
      const shortcuts: Array<{
        name: string;
        shortcut: string;
        description: string;
      }> = [];
      for (const [name, info] of Object.entries(registeredShortcuts)) {
        if (!info || typeof info.slot !== "string" || !info.slot || info.pending) {
          continue;
        }
        const command = commands.find((cmd) => cmd.name === info.slot);
        shortcuts.push({
          name,
          shortcut: command?.shortcut || info.shortcut || "",
          // Prefer the caller's stored description, including an empty string
          // when the caller omitted it, over the generic manifest description.
          description:
            typeof info.description === "string"
              ? info.description
              : command?.description || "",
        });
      }

      await this.client.sendResourceToServer({
        resource: "list-registered-shortcuts-result",
        correlationId,
        shortcuts
      });
    } catch (error) {
      throw new Error(`Failed to list shortcuts: ${error}`);
    }
  }

  // ============================================
  // Advanced Tab Control Implementation
  // ============================================

  private async discardTab(correlationId: string, tabId: number): Promise<void> {
    let tab;
    try {
      tab = await browser.tabs.get(tabId);
    } catch (error) {
      throw new Error(`Tab ${tabId} not found`);
    }
    
    // Check if tab is active - cannot discard active tab
    if (tab.active) {
      throw new Error("Cannot discard the active tab");
    }
    
    // Use browser.tabs.discard to unload the tab from memory
    await browser.tabs.discard(tabId);
    
    await this.client.sendResourceToServer({
      resource: "tab-discarded",
      correlationId,
      success: true,
    });
  }

  private async reloadTab(
    correlationId: string, 
    tabId: number, 
    bypassCache?: boolean
  ): Promise<void> {
    try {
      await browser.tabs.get(tabId);
    } catch (error) {
      throw new Error(`Tab ${tabId} not found`);
    }
    
    await browser.tabs.reload(tabId, { bypassCache: bypassCache ?? false });
    
    await this.client.sendResourceToServer({
      resource: "tab-reloaded",
      correlationId,
      success: true,
    });
  }

  private async duplicateTab(correlationId: string, tabId: number): Promise<void> {
    try {
      await browser.tabs.get(tabId);
    } catch (error) {
      throw new Error(`Tab ${tabId} not found`);
    }
    
    const newTab = await browser.tabs.duplicate(tabId);
    
    await this.client.sendResourceToServer({
      resource: "tab-duplicated",
      correlationId,
      newTabId: newTab.id,
    });
  }

  private async setTabZoom(
    correlationId: string, 
    tabId: number, 
    zoomFactor: number
  ): Promise<void> {
    // Validate zoom factor (typical range is 0.1 to 5.0)
    if (typeof zoomFactor !== "number" || zoomFactor < 0.1 || zoomFactor > 5.0) {
      throw new Error("Invalid zoom factor. Must be a number between 0.1 and 5.0");
    }
    
    try {
      await browser.tabs.get(tabId);
    } catch (error) {
      throw new Error(`Tab ${tabId} not found`);
    }
    
    await browser.tabs.setZoom(tabId, zoomFactor);
    
    await this.client.sendResourceToServer({
      resource: "tab-zoom-set",
      correlationId,
      zoomFactor,
    });
  }

  private async getTabZoom(correlationId: string, tabId: number): Promise<void> {
    try {
      await browser.tabs.get(tabId);
    } catch (error) {
      throw new Error(`Tab ${tabId} not found`);
    }
    
    const zoomFactor = await browser.tabs.getZoom(tabId);
    
    await this.client.sendResourceToServer({
      resource: "tab-zoom-got",
      correlationId,
      zoomFactor,
    });
  }

  private async muteTab(correlationId: string, tabId: number): Promise<void> {
    try {
      await browser.tabs.get(tabId);
    } catch (error) {
      throw new Error(`Tab ${tabId} not found`);
    }
    
    await browser.tabs.update(tabId, { muted: true });
    
    await this.client.sendResourceToServer({
      resource: "tab-muted",
      correlationId,
      success: true,
    });
  }

  private async unmuteTab(correlationId: string, tabId: number): Promise<void> {
    try {
      await browser.tabs.get(tabId);
    } catch (error) {
      throw new Error(`Tab ${tabId} not found`);
    }
    
    await browser.tabs.update(tabId, { muted: false });
    
    await this.client.sendResourceToServer({
      resource: "tab-unmuted",
      correlationId,
      success: true,
    });
  }

  private async navigateTabBack(correlationId: string, tabId: number): Promise<void> {
    let tab;
    try {
      tab = await browser.tabs.get(tabId);
    } catch (error) {
      throw new Error(`Tab ${tabId} not found`);
    }
    
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error("Domain in tab URL is in the deny list");
    }
    await this.checkForUrlPermission(tab.url);
    
    // Check if we can go back in history - use browser.tabs.Tab type for canGoBack property
    const tabWithHistory = tab as browser.tabs.Tab & { canGoBack?: boolean };
    const canGoBack = tabWithHistory.canGoBack;
    if (!canGoBack) {
      throw new Error("Cannot navigate back - no history available");
    }
    
    await browser.tabs.goBack(tabId);
    
    // Get the updated URL after navigation
    const updatedTab = await browser.tabs.get(tabId);
    
    await this.client.sendResourceToServer({
      resource: "tab-navigated-back",
      correlationId,
      url: updatedTab.url,
    });
  }

  private async navigateTabForward(correlationId: string, tabId: number): Promise<void> {
    let tab;
    try {
      tab = await browser.tabs.get(tabId);
    } catch (error) {
      throw new Error(`Tab ${tabId} not found`);
    }
    
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error("Domain in tab URL is in the deny list");
    }
    await this.checkForUrlPermission(tab.url);
    
    // Check if we can go forward in history
    const tabWithHistory = tab as browser.tabs.Tab & { canGoForward?: boolean };
    const canGoForward = tabWithHistory.canGoForward;
    if (!canGoForward) {
      throw new Error("Cannot navigate forward - no forward history available");
    }
    
    await browser.tabs.goForward(tabId);
    
    // Get the updated URL after navigation
    const updatedTab = await browser.tabs.get(tabId);
    
    await this.client.sendResourceToServer({
      resource: "tab-navigated-forward",
      correlationId,
      url: updatedTab.url,
    });
  }

  private async printTab(
    correlationId: string, 
    tabId: number, 
    printOptions?: {
      silent?: boolean;
      printBackground?: boolean;
      horizontal?: boolean;
      shrinkToFit?: boolean;
      scope?: "content" | "selection";
    }
  ): Promise<void> {
    let tab;
    try {
      tab = await browser.tabs.get(tabId);
    } catch (error) {
      throw new Error(`Tab ${tabId} not found`);
    }
    
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error("Domain in tab URL is in the deny list");
    }
    await this.checkForUrlPermission(tab.url);
    
    // Use executeScript to call window.print() with options
    // Note: Most print options need to be set before calling print() via print() API
    // For Firefox, we can only control silent printing and printBackground
    
    const silent = printOptions?.silent ?? false;
    const printBackground = printOptions?.printBackground ?? false;
    
    await browser.tabs.executeScript(tabId, {
      code: `
        (function() {
          // Set print options before printing
          if (window.matchMedia) {
            window.matchMedia('print').addListener(function(mql) {
              if (mql.matches) {
                // Print is being triggered
              }
            });
          }
          
          // Use the printing-specific API to set options
          try {
            // These settings affect the print dialog
            window.print();
            return { success: true };
          } catch (error) {
            return { success: false, error: error.message };
          }
        })();
      `
    });
    
    await this.client.sendResourceToServer({
      resource: "tab-printed",
      correlationId,
      success: true,
    });
  }

  private async selectMultipleTabs(
    correlationId: string, 
    tabIds: number[], 
    activeTabId?: number
  ): Promise<void> {
    // Get the current window
    const windows = await browser.windows.getCurrent();
    const windowId = windows.id;
    
    if (!windowId) {
      throw new Error("No active window found");
    }
    
    // Validate that all tabIds exist
    const allTabs = await browser.tabs.query({ windowId });
    const validTabIds = tabIds.filter(id => allTabs.some(t => t.id === id));
    
    if (validTabIds.length === 0) {
      throw new Error("No valid tabs found to select");
    }
    
    // Validate activeTabId if provided
    if (activeTabId !== undefined) {
      try {
        await browser.tabs.get(activeTabId);
      } catch (error) {
        throw new Error(`Active tab ${activeTabId} not found`);
      }
    }
    
    // If activeTabId is specified, ensure it's in the list
    let finalActiveTabId: number | undefined;
    if (activeTabId && validTabIds.includes(activeTabId)) {
      finalActiveTabId = activeTabId;
    } else if (validTabIds.length > 0) {
      finalActiveTabId = validTabIds[0];
    }
    
    // Use browser.tabs.highlight to select multiple tabs
    await browser.tabs.highlight({
      tabs: validTabIds,
      windowId,
    });
    
    // Actually activate the finalActiveTabId
    if (finalActiveTabId) {
      await browser.tabs.update(finalActiveTabId, { active: true });
    }
    
    await this.client.sendResourceToServer({
      resource: "multiple-tabs-selected",
      correlationId,
      selectedCount: validTabIds.length,
      activeTabId: finalActiveTabId,
    });
  }

  // ============================================
  // Window Management Implementation
  // ============================================

  private async createWindow(
    correlationId: string,
    url?: string[],
    width?: number,
    height?: number,
    left?: number,
    top?: number,
    focused?: boolean,
    incognito?: boolean,
    type?: "normal" | "popup"
  ): Promise<void> {
    // Validate URLs if provided
    if (url && url.length > 0) {
      for (const u of url) {
        if (!u.startsWith("https://")) {
          throw new Error(`Invalid URL: ${u}. URLs must start with https://`);
        }
        if (await isDomainInDenyList(u)) {
          throw new Error(`Domain in user defined deny list: ${u}`);
        }
      }
    }

    const createData: browser.windows.CreateCreateDataType = {
      url,
      width,
      height,
      left,
      top,
      focused,
      incognito,
      type,
    };

    // Remove undefined values
    Object.keys(createData).forEach(key => {
      if (createData[key as keyof browser.windows.CreateCreateDataType] === undefined) {
        delete createData[key as keyof browser.windows.CreateCreateDataType];
      }
    });

    const newWindow = await browser.windows.create(createData);

    await this.client.sendResourceToServer({
      resource: "window-created",
      correlationId,
      windowId: newWindow.id!,
    });
  }

  private async getWindowList(
    correlationId: string,
    populate?: boolean,
    windowTypes?: string[]
  ): Promise<void> {
    const query: browser.windows.QueryQueryType = {
      populate,
      windowTypes: windowTypes as browser.windows.WindowType[],
    };

    // Remove undefined values
    Object.keys(query).forEach(key => {
      if (query[key as keyof browser.windows.QueryQueryType] === undefined) {
        delete query[key as keyof browser.windows.QueryQueryType];
      }
    });

    const windows = await browser.windows.getAll(query);

    await this.client.sendResourceToServer({
      resource: "window-list",
      correlationId,
      windows: windows.map(win => ({
        id: win.id,
        title: win.title,
        url: win.url,
        focused: win.focused,
        top: win.top,
        left: win.left,
        width: win.width,
        height: win.height,
        tabs: win.tabs?.map(tab => ({
          id: tab.id,
          url: tab.url,
          title: tab.title,
          lastAccessed: tab.lastAccessed,
        })),
      })),
    });
  }

  private async updateWindow(
    correlationId: string,
    windowId: number,
    left?: number,
    top?: number,
    width?: number,
    height?: number,
    focused?: boolean,
    state?: "normal" | "minimized" | "maximized" | "fullscreen"
  ): Promise<void> {
    // Check if window exists
    try {
      await browser.windows.get(windowId);
    } catch (error) {
      throw new Error(`Window ${windowId} not found`);
    }

    const updateData: browser.windows.UpdateUpdateInfoType = {
      left,
      top,
      width,
      height,
      focused,
      state,
    };

    // Remove undefined values
    Object.keys(updateData).forEach(key => {
      if (updateData[key as keyof browser.windows.UpdateUpdateInfoType] === undefined) {
        delete updateData[key as keyof browser.windows.UpdateUpdateInfoType];
      }
    });

    await browser.windows.update(windowId, updateData);

    await this.client.sendResourceToServer({
      resource: "window-updated",
      correlationId,
      windowId,
    });
  }

  private async closeWindow(
    correlationId: string,
    windowId: number
  ): Promise<void> {
    // Get all windows to check if this is the last window
    const allWindows = await browser.windows.getAll({ windowTypes: ["normal", "popup"] });
    
    if (allWindows.length <= 1) {
      throw new Error("Cannot close the last browser window");
    }

    // Check if window exists
    try {
      await browser.windows.get(windowId);
    } catch (error) {
      throw new Error(`Window ${windowId} not found`);
    }

    await browser.windows.remove(windowId);

    await this.client.sendResourceToServer({
      resource: "window-closed",
      correlationId,
      windowId,
    });
  }

  private async moveTabToWindow(
    correlationId: string,
    tabId: number,
    windowId: number,
    index?: number
  ): Promise<void> {
    // Check if tab exists
    let tab;
    try {
      tab = await browser.tabs.get(tabId);
    } catch (error) {
      throw new Error(`Tab ${tabId} not found`);
    }

    // Check if target window exists
    try {
      await browser.windows.get(windowId);
    } catch (error) {
      throw new Error(`Window ${windowId} not found`);
    }

    // Move the tab to the target window
    await browser.tabs.move(tabId, {
      windowId,
      index: index ?? -1, // Default to end of tab strip
    });

    await this.client.sendResourceToServer({
      resource: "tab-moved-to-window",
      correlationId,
      tabId,
      windowId,
    });
  }

  // ============================================
  // ML API Implementation
  // ============================================

  private async summarizePage(
    correlationId: string,
    tabId: number,
    maxLength?: number
  ): Promise<void> {
    // Get tab content
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error("Domain in tab URL is in the deny list");
    }
    await this.checkForUrlPermission(tab.url);

    // Get page content
    const results = await browser.tabs.executeScript(tabId, {
      code: `
        (function () {
          let text = document.body.innerText;
          // Clean up text: remove extra whitespace, newlines
          text = text.replace(/\\s+/g, ' ').trim();
          return text;
        })();
      `,
    });

    const pageText = results[0] || "";

    if (!pageText) {
      await this.client.sendResourceToServer({
        resource: "page-summarized",
        correlationId,
        summary: "No content available to summarize.",
        tabId,
      });
      return;
    }

    // Schema/docs default maxLength to 500; apply it to both ML and fallback
    // summaries so neither path can return an unbounded summary.
    const effectiveMaxLength =
      typeof maxLength === "number" && Number.isFinite(maxLength) && maxLength > 0
        ? maxLength
        : 500;

    let summary: string | null = null;

    // Try to use Firefox trial ML API when available and permitted,
    // otherwise fall back to simple extraction.
    const trialMl = await this.ensureTrialMlEngine("summarization");
    if (trialMl) {
      const result = await this.runTrialMlEngine(trialMl, { args: [pageText] });
      if (result !== null) {
        summary = this.extractTrialMlSummary(result);
        if (summary) {
          summary = this.limitSummaryToMaxLength(summary, effectiveMaxLength);
        }
      }
    }
    if (!summary) {
      // Fallback: use simple extraction
      summary = this.fallbackSummarize(pageText, effectiveMaxLength);
    }

    await this.client.sendResourceToServer({
      resource: "page-summarized",
      correlationId,
      summary,
      tabId,
    });
  }

  /**
   * Fallback summarization using text extraction
   */
  private fallbackSummarize(text: string, maxLength: number): string {
    return this.limitSummaryToMaxLength(text, maxLength);
  }

  /**
   * Limit a summary to `maxLength` characters. Text that already fits is
   * returned unchanged so punctuation (decimals, domains, quotes, ellipses) is
   * never rewritten. When trimming, sentences split only at real boundaries
   * (punctuation followed by whitespace, outside quotes) and keep their
   * original punctuation; kept sentences are joined with single spaces. Whole
   * sentences are kept only while the joined text fits the budget; if the first
   * sentence alone exceeds the budget, the original text is hard-truncated to
   * `maxLength` characters.
   */
  private limitSummaryToMaxLength(text: string, maxLength: number): string {
    const budget = Math.floor(maxLength);
    if (!Number.isFinite(budget) || budget <= 0) {
      return "";
    }
    if (text.length <= budget) {
      return text;
    }

    const sentences: string[] = [];
    // Quote protection only makes sense when quotes are balanced overall; an
    // unmatched opening quote would otherwise suppress every later boundary.
    const straightQuotes = (text.match(/"/g) || []).length;
    const openCurlyQuotes = (text.match(/\u201c/g) || []).length;
    const closeCurlyQuotes = (text.match(/\u201d/g) || []).length;
    const quotesBalanced =
      straightQuotes % 2 === 0 && openCurlyQuotes === closeCurlyQuotes;
    let start = 0;
    let inQuote = false;
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (quotesBalanced) {
        if (ch === '"') {
          inQuote = !inQuote;
        } else if (ch === "\u201c") {
          inQuote = true;
        } else if (ch === "\u201d") {
          inQuote = false;
        }
      }
      if ((!quotesBalanced || !inQuote) && (ch === "." || ch === "!" || ch === "?")) {
        let end = i + 1;
        while (end < text.length && /[.!?]/.test(text[end])) {
          end++;
        }
        if (end < text.length && /\s/.test(text[end])) {
          const segment = text.slice(start, end).trim();
          if (segment.length > 0) {
            sentences.push(segment);
          }
          start = end;
        }
        i = end;
        continue;
      }
      i++;
    }
    const tail = text.slice(start).trim();
    if (tail.length > 0) {
      sentences.push(tail);
    }

    const kept: string[] = [];
    for (const sentence of sentences) {
      // Reconstruct with the actual single-space separator so the fit check
      // matches the returned string length exactly.
      const candidate =
        kept.length === 0 ? sentence : `${kept.join(" ")} ${sentence}`;
      if (candidate.length <= budget) {
        kept.push(sentence);
      } else {
        break;
      }
    }
    if (kept.length > 0) {
      return kept.join(" ");
    }
    return text.slice(0, budget);
  }

  private async classifyText(
    correlationId: string,
    text: string,
    categories: string[]
  ): Promise<void> {
    let results: { category: string; confidence: number }[] | null = null;
    let category: string;
    let confidence: number;

    // Try to use Firefox trial ML API when available and permitted
    const trialMl = await this.ensureTrialMlEngine("zero-shot-classification");
    if (trialMl) {
      const mlResults = await this.runTrialMlEngine(trialMl, {
        args: [text, categories],
      });
      if (mlResults !== null) {
        results = this.normalizeTrialMlClassifications(
          mlResults,
          categories
        );
      }
    }
    if (!results) {
      // Fallback: keyword-based classification
      results = this.fallbackClassify(text, categories);
    }

    // Get top result
    const topResult = results.sort((a, b) => b.confidence - a.confidence)[0];
    category = topResult?.category || categories[0];
    confidence = topResult?.confidence || 0;

    await this.client.sendResourceToServer({
      resource: "text-classified",
      correlationId,
      category,
      confidence,
      allResults: results,
    });
  }

  /**
   * Fallback classification using keyword heuristics
   */
  private fallbackClassify(
    text: string,
    categories: string[]
  ): Array<{ category: string; confidence: number }> {
    const textLower = text.toLowerCase();
    const results: Array<{ category: string; confidence: number }> = [];

    for (const category of categories) {
      // Simple keyword matching
      const categoryKeywords: Record<string, string[]> = {
        "positive": ["good", "great", "excellent", "amazing", "wonderful", "best", "love", "like", "happy", "awesome"],
        "negative": ["bad", "terrible", "awful", "worst", "hate", "dislike", "sad", "angry", "horrible", "poor"],
        "neutral": ["okay", "fine", "average", "normal", "standard", "regular", "typical"],
        "technical": ["code", "software", "computer", "program", "algorithm", "system", "data", "api", "function"],
        "news": ["report", "breaking", "according to", "sources", "official", "announced", "government", "policy"],
        "sports": ["game", "team", "player", "score", "match", "won", "lost", "championship", "league"],
        "entertainment": ["movie", "music", "film", "show", "actor", "celebrity", "star", "song", "album"],
      };

      const keywords = categoryKeywords[category.toLowerCase()] || [category.toLowerCase()];
      let matchCount = 0;
      for (const keyword of keywords) {
        if (textLower.includes(keyword)) {
          matchCount++;
        }
      }

      const confidence = matchCount > 0 ? Math.min(matchCount / keywords.length, 1) : 0.1;
      results.push({ category, confidence });
    }

    // If no matches, return low confidence for first category
    if (results.every(r => r.confidence < 0.1)) {
      results[0].confidence = 0.3;
    }

    return results;
  }

  private async answerQuestion(
    correlationId: string,
    context: string,
    question: string
  ): Promise<void> {
    let answer: string | null = null;
    let confidence: number | undefined;

    // Try to use Firefox trial ML API when available and permitted
    const trialMl = await this.ensureTrialMlEngine("question-answering");
    if (trialMl) {
      // Transformers.js question-answering pipeline signature: (question, context)
      const result = await this.runTrialMlEngine(trialMl, {
        args: [question, context],
      });
      if (result !== null) {
        const normalized = this.normalizeTrialMlAnswer(result);
        if (normalized) {
          answer = normalized.answer;
          confidence = normalized.confidence;
        }
      }
    }
    if (!answer) {
      // Fallback: simple context keyword extraction
      answer = this.fallbackAnswerQuestion(context, question);
      confidence = undefined;
    }

    await this.client.sendResourceToServer({
      resource: "question-answered",
      correlationId,
      answer,
      confidence,
    });
  }

  /**
   * Fallback question answering using simple context matching.
   */
  private fallbackAnswerQuestion(context: string, question: string): string {
    const questionLower = question.toLowerCase();
    const sentences = context
      .replace(/\s+/g, " ")
      .split(/[.!?]+/)
      .map(s => s.trim())
      .filter(Boolean);

    // Try to find sentences that mention keywords from the question
    const questionWords = questionLower
      .split(/\W+/)
      .filter(w => w.length > 2);

    // Only take a sentence when it matches at least one question keyword, so
    // the "unable to determine" branch below stays reachable.
    let bestSentence = "";
    let bestScore = 0;
    for (const sentence of sentences) {
      const sentenceLower = sentence.toLowerCase();
      const score = questionWords.reduce((acc, word) => acc + (sentenceLower.includes(word) ? 1 : 0), 0);
      if (score > bestScore) {
        bestScore = score;
        bestSentence = sentence;
      }
    }

    if (!bestSentence) {
      return "Unable to determine an answer from the provided context.";
    }
    return bestSentence;
  }

  private async extractEntities(
    correlationId: string,
    text: string,
    entityTypes?: string[]
  ): Promise<void> {
    let entities: Array<{ text: string; type: string; confidence?: number }> | null = null;

    // Try to use Firefox trial ML API when available and permitted
    const trialMl = await this.ensureTrialMlEngine("token-classification");
    if (trialMl) {
      const result = await this.runTrialMlEngine(trialMl, { args: [text] });
      if (result !== null) {
        entities = this.normalizeTrialMlEntities(result, entityTypes);
      }
    }
    if (!entities) {
      // Fallback: regex-based entity extraction
      entities = this.fallbackExtractEntities(text, entityTypes);
    }

    await this.client.sendResourceToServer({
      resource: "entities-extracted",
      correlationId,
      entities,
    });
  }

  /**
   * Fallback entity extraction using regex patterns
   */
  private fallbackExtractEntities(
    text: string,
    entityTypes?: string[]
  ): Array<{ text: string; type: string; confidence?: number }> {
    const entities: Array<{ text: string; type: string; confidence?: number }> = [];
    const types = entityTypes || ["person", "location", "organization", "date", "email"];

    // Regex patterns for entity types
    const patterns: Record<string, RegExp> = {
      person: /\b[A-Z][a-z]+ [A-Z][a-z]+\b/g,
      location: /\b[A-Z][a-z]+ (Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Court|Ct|Way|Place|Pl)\b|\b[A-Z][a-z]+, [A-Z]{2}\b/g,
      organization: /\b[A-Z][a-z]+ (Inc|Corp|LLC|Ltd|Company|Co|Technologies|Tech|Solutions|Systems|Group|Partners)\b/g,
      date: /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}\b|\b\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b/g,
      email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
    };

    for (const type of types) {
      if (patterns[type]) {
        const matches = text.match(patterns[type]);
        if (matches) {
          for (const match of matches) {
            // Avoid duplicates
            if (!entities.some(e => e.text === match)) {
              entities.push({
                text: match,
                type,
                confidence: 0.7, // Lower confidence for regex-based extraction
              });
            }
          }
        }
      }
    }

    return entities;
  }

  private async translateText(
    correlationId: string,
    text: string,
    targetLanguage: string,
    sourceLanguage?: string
  ): Promise<void> {
    let translatedText: string | null = null;

    // m2m100 expects 2-letter language codes. Validate before creating the
    // engine so invalid codes fall back without touching trial.ml, then
    // normalize accepted codes to lowercase.
    const languageCode = /^[A-Za-z]{2}$/;
    const normalizedTarget =
      typeof targetLanguage === "string" ? targetLanguage.trim() : "";
    const normalizedSource =
      typeof sourceLanguage === "string" ? sourceLanguage.trim() : undefined;
    const loweredTarget = normalizedTarget.toLowerCase();
    const loweredSource = normalizedSource?.toLowerCase();
    const sourceIsAuto =
      !loweredSource ||
      loweredSource === "auto" ||
      loweredSource === "detect";
    const targetValid = languageCode.test(normalizedTarget);
    const sourceValid =
      sourceIsAuto ||
      (normalizedSource !== undefined && languageCode.test(normalizedSource));

    if (targetValid && sourceValid) {
      // Try to use Firefox trial ML API when available and permitted
      const trialMl = await this.ensureTrialMlEngine("translation", {
        modelHub: "huggingface",
        modelId: "Xenova/m2m100_418M",
        dtype: "q8",
      });
      if (trialMl) {
        const options: TrialMlRunOptions = { tgt_lang: loweredTarget };
        if (!sourceIsAuto && loweredSource) {
          options.src_lang = loweredSource;
        }
        const result = await this.runTrialMlEngine(trialMl, {
          args: [text],
          options,
        });
        if (result !== null) {
          translatedText = this.extractTrialMlTranslation(result);
        }
      }
    }
    if (!translatedText) {
      // Fallback: simple passthrough indicating no translation available
      translatedText = this.fallbackTranslate(
        text,
        sourceLanguage,
        targetLanguage
      );
    }

    await this.client.sendResourceToServer({
      resource: "text-translated",
      correlationId,
      translatedText,
      sourceLanguage: loweredSource || "auto",
      targetLanguage: targetValid ? loweredTarget : targetLanguage,
    });
  }

  /**
   * Fallback translation that returns the original text with a note.
   */
  private fallbackTranslate(text: string, sourceLanguage?: string, targetLanguage?: string): string {
    return `[Translation unavailable - trial ML engine not accessible] ${text}`;
  }

  // ============================================
  // Network Monitoring Implementation
  // ============================================

  /**
   * Check if a URL matches the monitoring filters
   */
  private matchesFilters(url: string, filters: { urlPatterns?: string[]; resourceTypes?: string[] }): boolean {
    // If no URL patterns specified, match all URLs
    if (!filters.urlPatterns || filters.urlPatterns.length === 0) {
      return true;
    }
    
    // Check URL patterns
    for (const pattern of filters.urlPatterns) {
      // Escape regex special characters except * and ?
      const escaped = pattern
        .replace(/[.+^${}()|[\]\\]/g, '\\$&') // Escape regex special chars
        .replace(/\*/g, '.*')                  // Convert * to match any chars
        .replace(/\?/g, '.');                  // Convert ? to match single char
      const regex = new RegExp(escaped);
      if (regex.test(url)) {
        return true;
      }
    }
    
    return false;
  }

  private async startNetworkMonitoring(
    correlationId: string,
    tabId: number,
    filters?: { urlPatterns?: string[]; resourceTypes?: string[] }
  ): Promise<void> {
    // Check if tab exists
    let tab;
    try {
      tab = await browser.tabs.get(tabId);
    } catch (error) {
      throw new Error(`Tab ${tabId} not found`);
    }

    // Check if tab is already being monitored
    for (const [existingId, session] of this.activeMonitoringSessions.entries()) {
      if (session.tabId === tabId) {
        throw new Error(`Tab ${tabId} is already being monitored with ID: ${existingId}`);
      }
    }

    // Generate unique monitoring ID
    const monitoringId = crypto.randomUUID();
    
    // Create filters object if not provided
    const effectiveFilters = filters || { urlPatterns: [], resourceTypes: [] };
    
    // Create the listener function for onBeforeRequest
    const listener = (details: browser.webRequest._OnBeforeRequestDetails) => {
      // Only capture requests for the specific tab
      if (details.tabId !== tabId) {
        return;
      }
      
      // Check URL filters
      if (!this.matchesFilters(details.url, effectiveFilters)) {
        return;
      }
      
      // Check resource type filters
      if (effectiveFilters.resourceTypes && effectiveFilters.resourceTypes.length > 0) {
        const requestResourceType = details.type || "other";
        if (!effectiveFilters.resourceTypes.includes(requestResourceType)) {
          return;
        }
      }
      
      // Get the session for this monitoring ID
      const session = this.activeMonitoringSessions.get(monitoringId);
      if (!session) {
        return;
      }
      
      // Create log entry
      const logEntry: NetworkLog = {
        requestId: String(details.requestId),
        url: details.url,
        method: details.method || "GET",
        timestamp: Date.now(),
        resourceType: details.type,
      };
      
      // Add to logs (newest first)
      session.logs.unshift(logEntry);
      
      // Limit log size
      if (session.logs.length > MAX_NETWORK_LOGS) {
        session.logs = session.logs.slice(0, MAX_NETWORK_LOGS);
      }
    };
    
    // Create listener for onResponseStarted to get status code and headers
    const responseListener = (details: browser.webRequest._OnResponseStartedDetails) => {
      // Only capture responses for the specific tab
      if (details.tabId !== tabId) {
        return;
      }
      
      // Find the log entry for this request
      const session = this.activeMonitoringSessions.get(monitoringId);
      if (!session) {
        return;
      }
      
      // Find and update the log entry
      const logEntry = session.logs.find(log => log.requestId === String(details.requestId));
      if (logEntry) {
        logEntry.statusCode = details.statusCode;
        // Convert headers to simple object
        if (details.responseHeaders) {
          const headers: Record<string, string> = {};
          for (const header of details.responseHeaders) {
            if (header.name && header.values) {
              headers[header.name] = header.values.join(', ');
            }
          }
          logEntry.responseHeaders = headers;
        }
      }
    };
    
    // Register the webRequest listeners
    browser.webRequest.onBeforeRequest.addListener(
      listener,
      {
        urls: ["<all_urls>"],
        tabId: tabId,
      }
    );
    
    browser.webRequest.onResponseStarted.addListener(
      responseListener,
      {
        urls: ["<all_urls>"],
        tabId: tabId,
      }
    );
    
    // Store the session
    this.activeMonitoringSessions.set(monitoringId, {
      tabId,
      logs: [],
      listener,
      responseListener,
      filters: effectiveFilters,
    });
    
    // Set up tab close listener if not already set up
    if (!this.tabCloseListener) {
      this.tabCloseListener = (closedTabId: number) => {
        // Clean up any monitoring sessions for this tab
        for (const [monitoringId, session] of this.activeMonitoringSessions.entries()) {
          if (session.tabId === closedTabId) {
            // Remove listeners
            browser.webRequest.onBeforeRequest.removeListener(session.listener);
            browser.webRequest.onResponseStarted.removeListener(session.responseListener);
            // Delete session
            this.activeMonitoringSessions.delete(monitoringId);
          }
        }
        
        // Remove listener if no more sessions
        if (this.activeMonitoringSessions.size === 0 && this.tabCloseListener) {
          browser.tabs.onRemoved.removeListener(this.tabCloseListener);
          this.tabCloseListener = null;
        }
      };
      browser.tabs.onRemoved.addListener(this.tabCloseListener);
    }
    
    await this.client.sendResourceToServer({
      resource: "network-monitoring-started",
      correlationId,
      monitoringId,
      tabId,
    });
  }

  private async stopNetworkMonitoring(
    correlationId: string,
    monitoringId: string
  ): Promise<void> {
    const session = this.activeMonitoringSessions.get(monitoringId);
    
    if (!session) {
      throw new Error(`Monitoring session ${monitoringId} not found`);
    }
    
    // Remove the webRequest listeners
    browser.webRequest.onBeforeRequest.removeListener(session.listener);
    browser.webRequest.onResponseStarted.removeListener(session.responseListener);
    
    // Get total request count
    const totalRequests = session.logs.length;
    
    // Delete the session
    this.activeMonitoringSessions.delete(monitoringId);
    
    // Check if we should remove the tab close listener (no more sessions)
    if (this.activeMonitoringSessions.size === 0 && this.tabCloseListener) {
      browser.tabs.onRemoved.removeListener(this.tabCloseListener);
      this.tabCloseListener = null;
    }
    
    await this.client.sendResourceToServer({
      resource: "network-monitoring-stopped",
      correlationId,
      monitoringId,
      totalRequests,
    });
  }

  private async getNetworkLogs(
    correlationId: string,
    monitoringId: string,
    limit?: number,
    offset?: number
  ): Promise<void> {
    const session = this.activeMonitoringSessions.get(monitoringId);
    
    if (!session) {
      throw new Error(`Monitoring session ${monitoringId} not found`);
    }
    
    // Apply pagination (default limit 100, max 500)
    const effectiveLimit = Math.min(Math.max(1, limit || 100), 500);
    const effectiveOffset = offset || 0;
    
    const total = session.logs.length;
    const paginatedLogs = session.logs.slice(effectiveOffset, effectiveOffset + effectiveLimit);
    const hasMore = effectiveOffset + effectiveLimit < total;
    
    await this.client.sendResourceToServer({
      resource: "network-logs",
      correlationId,
      monitoringId,
      logs: paginatedLogs,
      total,
      hasMore,
    });
  }

  private async clearNetworkLogs(
    correlationId: string,
    monitoringId: string
  ): Promise<void> {
    const session = this.activeMonitoringSessions.get(monitoringId);
    
    if (!session) {
      throw new Error(`Monitoring session ${monitoringId} not found`);
    }
    
    const clearedCount = session.logs.length;
    session.logs = [];
    
    await this.client.sendResourceToServer({
      resource: "network-logs-cleared",
      correlationId,
      monitoringId,
      clearedCount,
    });
  }

  // ============================================
  // Scheduled Tasks Implementation
  // ============================================

  /**
   * Handle when an alarm fires
   */
  private async handleAlarmFired(alarmName: string): Promise<void> {
    console.log(`Alarm fired: ${alarmName}`);
    // This is where you'd execute the scheduled action
    // For now, just log that the alarm fired
    // In a more complete implementation, you'd look up the task metadata
    // and perform the associated action
  }

  private async createScheduledTask(
    correlationId: string,
    name: string,
    delayInMinutes?: number,
    periodInMinutes?: number,
    when?: number
  ): Promise<void> {
    // Validate parameters - at least one of delayInMinutes or when is required
    if (delayInMinutes === undefined && when === undefined) {
      throw new Error("At least one of 'delayInMinutes' or 'when' is required");
    }

    // Check if task with this name already exists
    const existingAlarm = await browser.alarms.get(name);
    if (existingAlarm) {
      throw new Error(`Task '${name}' already exists. Use a different name or cancel the existing task first.`);
    }

    // Validate timing parameters
    if (delayInMinutes !== undefined && delayInMinutes < 0.5) {
      throw new Error("delayInMinutes must be at least 0.5 (minimum alarm interval)");
    }
    if (periodInMinutes !== undefined && periodInMinutes < 1) {
      throw new Error("periodInMinutes must be at least 1");
    }

    // Create the alarm
    const alarmInfo: browser.alarms.AlarmCreateInfo = {};
    
    if (delayInMinutes !== undefined) {
      alarmInfo.delayInMinutes = delayInMinutes;
    }
    if (periodInMinutes !== undefined) {
      alarmInfo.periodInMinutes = periodInMinutes;
    }
    if (when !== undefined) {
      alarmInfo.when = when;
    }

    await browser.alarms.create(name, alarmInfo);

    // Calculate the scheduled time for the response
    let scheduledTime: number;
    if (when !== undefined) {
      scheduledTime = when;
    } else if (delayInMinutes !== undefined) {
      scheduledTime = Date.now() + delayInMinutes * 60 * 1000;
    } else {
      scheduledTime = Date.now();
    }

    await this.client.sendResourceToServer({
      resource: "scheduled-task-created",
      correlationId,
      name,
      scheduledTime,
      periodInMinutes,
    });
  }

  private async listScheduledTasks(correlationId: string): Promise<void> {
    const alarms = await browser.alarms.getAll();
    
    const tasks = alarms.map(alarm => ({
      name: alarm.name,
      scheduledTime: alarm.scheduledTime || Date.now(),
      periodInMinutes: alarm.periodInMinutes,
    }));

    await this.client.sendResourceToServer({
      resource: "scheduled-tasks-list",
      correlationId,
      tasks,
    });
  }

  private async cancelScheduledTask(
    correlationId: string,
    name: string
  ): Promise<void> {
    // Check if task exists
    const existingAlarm = await browser.alarms.get(name);
    if (!existingAlarm) {
      throw new Error(`Task '${name}' not found`);
    }

    // Clear the alarm
    await browser.alarms.clear(name);

    await this.client.sendResourceToServer({
      resource: "scheduled-task-cancelled",
      correlationId,
      name,
      success: true,
    });
  }

  // ============================================
  // Storage & Data Implementation
  // ============================================

  private async getStorageData(
    correlationId: string,
    keys?: string[],
    storageArea?: "local" | "sync" | "session"
  ): Promise<void> {
    // Default to "local" storage area
    const effectiveStorageArea = storageArea || "local";
    
    // Get the storage API for the specified area
    const storage = browser.storage[effectiveStorageArea];
    
    // If keys provided, get specific keys; otherwise get all data
    let data: Record<string, unknown>;
    if (keys && keys.length > 0) {
      const result = await storage.get(keys);
      data = result;
    } else {
      // Get all data from storage
      const result = await storage.get(null);
      data = result;
    }

    await this.client.sendResourceToServer({
      resource: "storage-data-retrieved",
      correlationId,
      data,
      storageArea: effectiveStorageArea,
    });
  }

  private async setStorageData(
    correlationId: string,
    data: Record<string, unknown>,
    storageArea?: "local" | "sync" | "session"
  ): Promise<void> {
    // Validate data is a non-empty object
    if (!data || typeof data !== "object" || Object.keys(data).length === 0) {
      throw new Error("Data must be a non-empty object");
    }

    // Default to "local" storage area
    const effectiveStorageArea = storageArea || "local";
    
    // Get the storage API for the specified area
    const storage = browser.storage[effectiveStorageArea];
    
    // Save the data to storage
    await storage.set(data);

    await this.client.sendResourceToServer({
      resource: "storage-data-set",
      correlationId,
      keys: Object.keys(data),
      storageArea: effectiveStorageArea,
    });
  }

  // ============================================
  // Bookmark Management Implementation
  // ============================================

  private async createBookmark(
    correlationId: string,
    url: string,
    title: string,
    parentId?: string
  ): Promise<void> {
    // Validate URL
    if (!url || typeof url !== "string") {
      throw new Error("URL is required for creating a bookmark");
    }

    // Validate title
    if (!title || typeof title !== "string") {
      throw new Error("Title is required for creating a bookmark");
    }

    // Create the bookmark
    const bookmark = await browser.bookmarks.create({
      title,
      url,
      parentId,
    });

    await this.client.sendResourceToServer({
      resource: "bookmark-created",
      correlationId,
      bookmark: {
        id: bookmark.id,
        title: bookmark.title,
        url: bookmark.url,
        parentId: bookmark.parentId,
        index: bookmark.index,
        dateAdded: bookmark.dateAdded,
        type: bookmark.type,
      },
    });
  }

  private async getBookmarks(
    correlationId: string,
    id?: string
  ): Promise<void> {
    let bookmarks: browser.bookmarks.BookmarkTreeNode[];

    if (id) {
      // Get specific bookmark by ID
      const result = await browser.bookmarks.get(id);
      bookmarks = result;
    } else {
      // Get the full bookmark tree
      bookmarks = await browser.bookmarks.getTree();
    }

    // Convert to our BookmarkNode format
    const convertToBookmarkNode = (node: browser.bookmarks.BookmarkTreeNode) => {
      const bookmarkNode: any = {
        id: node.id,
        title: node.title,
        url: node.url,
        parentId: node.parentId,
        index: node.index,
        dateAdded: node.dateAdded,
        type: node.type,
      };

      // Recursively convert children if present
      if (node.children && node.children.length > 0) {
        bookmarkNode.children = node.children.map(convertToBookmarkNode);
      }

      return bookmarkNode;
    };

    const bookmarkNodes = bookmarks.map(convertToBookmarkNode);

    await this.client.sendResourceToServer({
      resource: "bookmarks-retrieved",
      correlationId,
      bookmarks: bookmarkNodes,
    });
  }

  private async searchBookmarks(
    correlationId: string,
    query: string
  ): Promise<void> {
    // Validate query
    if (!query || typeof query !== "string") {
      throw new Error("Query is required for searching bookmarks");
    }

    // Search bookmarks
    const results = await browser.bookmarks.search(query);

    // Convert to our BookmarkNode format
    const bookmarkNodes = results.map((node) => ({
      id: node.id,
      title: node.title,
      url: node.url,
      parentId: node.parentId,
      index: node.index,
      dateAdded: node.dateAdded,
      type: node.type,
    }));

    await this.client.sendResourceToServer({
      resource: "bookmarks-search-results",
      correlationId,
      query,
      results: bookmarkNodes,
    });
  }

  private async updateBookmark(
    correlationId: string,
    id: string,
    title?: string,
    url?: string
  ): Promise<void> {
    // Validate id
    if (!id || typeof id !== "string") {
      throw new Error("Bookmark ID is required for updating");
    }

    // At least one of title or url must be provided
    if (title === undefined && url === undefined) {
      throw new Error("At least one of 'title' or 'url' is required for updating a bookmark");
    }

    // Build update properties
    const updateProperties: browser.bookmarks.UpdateProperties = {};
    if (title !== undefined) {
      updateProperties.title = title;
    }
    if (url !== undefined) {
      updateProperties.url = url;
    }

    // Update the bookmark
    await browser.bookmarks.update(id, updateProperties);

    await this.client.sendResourceToServer({
      resource: "bookmark-updated",
      correlationId,
      id,
    });
  }

  private async deleteBookmark(
    correlationId: string,
    id: string
  ): Promise<void> {
    // Validate id
    if (!id || typeof id !== "string") {
      throw new Error("Bookmark ID is required for deleting");
    }

    // First, check if it's a folder (has children) or a bookmark
    const nodes = await browser.bookmarks.get(id);
    
    if (nodes.length === 0) {
      throw new Error(`Bookmark with ID "${id}" not found`);
    }

    const node = nodes[0];

    // If it's a folder, we need to use removeTree to delete all children
    // Otherwise, just use remove for individual bookmarks
    if (node.type === "folder") {
      await browser.bookmarks.removeTree(id);
    } else {
      await browser.bookmarks.remove(id);
    }

    await this.client.sendResourceToServer({
      resource: "bookmark-deleted",
      correlationId,
      id,
    });
  }

  // ============================================
  // Downloads Implementation
  // ============================================

  private async startDownload(
    correlationId: string,
    url: string,
    filename?: string,
    saveAs?: boolean,
    conflictAction?: "uniquify" | "overwrite" | "prompt"
  ): Promise<void> {
    // Validate URL
    if (!url || typeof url !== "string") {
      throw new Error("URL is required for starting a download");
    }

    // Build download options
    const downloadOptions: browser.downloads.DownloadOptionsType = {
      url,
    };

    if (filename) {
      downloadOptions.filename = filename;
    }
    if (saveAs !== undefined) {
      downloadOptions.saveAs = saveAs;
    }
    if (conflictAction) {
      downloadOptions.conflictAction = conflictAction;
    }

    // Start the download
    const downloadId = await browser.downloads.download(downloadOptions);

    // Get the download info to return
    const downloads = await browser.downloads.search({ id: downloadId });
    const downloadInfo = downloads[0];

    await this.client.sendResourceToServer({
      resource: "download-started",
      correlationId,
      download: {
        id: downloadInfo.id,
        url: downloadInfo.url,
        filename: downloadInfo.filename,
        state: downloadInfo.state as "in_progress" | "interrupted" | "complete",
        bytesReceived: downloadInfo.bytesReceived,
        totalBytes: downloadInfo.totalBytes || 0,
        startTime: downloadInfo.startTime,
        endTime: downloadInfo.endTime,
        exists: downloadInfo.exists,
      },
    });
  }

  private async getDownloads(
    correlationId: string,
    downloadId?: number,
    query?: {
      state?: "in_progress" | "interrupted" | "complete";
      orderBy?: string;
    }
  ): Promise<void> {
    // Build search query
    const searchQuery: browser.downloads.DownloadQueryType = {};

    if (downloadId) {
      searchQuery.id = downloadId;
    }
    if (query) {
      if (query.state) {
        searchQuery.state = query.state;
      }
      if (query.orderBy) {
        searchQuery.orderBy = [query.orderBy];
      }
    }

    const downloads = await browser.downloads.search(searchQuery);

    // Convert to our DownloadInfo format
    const downloadInfos = downloads.map((d) => ({
      id: d.id,
      url: d.url,
      filename: d.filename,
      state: d.state as "in_progress" | "interrupted" | "complete",
      bytesReceived: d.bytesReceived,
      totalBytes: d.totalBytes || 0,
      startTime: d.startTime,
      endTime: d.endTime,
      exists: d.exists,
    }));

    await this.client.sendResourceToServer({
      resource: "downloads-retrieved",
      correlationId,
      downloads: downloadInfos,
    });
  }

  private async cancelDownload(
    correlationId: string,
    downloadId: number
  ): Promise<void> {
    // Validate downloadId
    if (!downloadId || typeof downloadId !== "number") {
      throw new Error("Download ID is required for cancelling a download");
    }

    // First, check the download state
    const downloads = await browser.downloads.search({ id: downloadId });

    if (downloads.length === 0) {
      throw new Error(`Download with ID ${downloadId} not found`);
    }

    const downloadInfo = downloads[0];

    // Only cancel if the download is in progress
    if (downloadInfo.state !== "in_progress") {
      throw new Error(
        `Cannot cancel download ${downloadId}. Download state is "${downloadInfo.state}". Only downloads in "in_progress" state can be cancelled.`
      );
    }

    // Cancel the download
    await browser.downloads.cancel(downloadId);

    await this.client.sendResourceToServer({
      resource: "download-cancelled",
      correlationId,
      downloadId,
      success: true,
    });
  }

  private async openDownload(
    correlationId: string,
    downloadId: number
  ): Promise<void> {
    // Validate downloadId
    if (!downloadId || typeof downloadId !== "number") {
      throw new Error("Download ID is required for opening a download");
    }

    // Check if the download exists and is complete
    const downloads = await browser.downloads.search({ id: downloadId });

    if (downloads.length === 0) {
      throw new Error(`Download with ID ${downloadId} not found`);
    }

    const downloadInfo = downloads[0];

    // Check if the file exists
    if (!downloadInfo.exists) {
      throw new Error(
        `Cannot open download ${downloadId}. The file no longer exists.`
      );
    }

    // Open the download
    await browser.downloads.open(downloadId);

    await this.client.sendResourceToServer({
      resource: "download-opened",
      correlationId,
      downloadId,
    });
  }

  // ============================================
  // Cookie Management Implementation
  // ============================================

  private async getCookies(
    correlationId: string,
    url: string,
    name?: string,
    secure?: boolean,
    httpOnly?: boolean,
    sameSite?: "no_restriction" | "lax" | "strict"
  ): Promise<void> {
    // Validate URL
    if (!url || typeof url !== "string") {
      throw new Error("URL is required for getting cookies");
    }

    // Build the query object for browser.cookies.getAll
    const query: browser.cookies.CookieQuery = {
      url,
    };

    if (name !== undefined) {
      query.name = name;
    }
    if (secure !== undefined) {
      query.secure = secure;
    }
    if (httpOnly !== undefined) {
      query.httpOnly = httpOnly;
    }
    if (sameSite !== undefined) {
      query.sameSite = sameSite;
    }

    // Get cookies
    const cookies = await browser.cookies.getAll(query);

    // Convert to our CookieInfo format
    const cookieInfos = cookies.map((cookie) => ({
      name: cookie.name,
      value: cookie.value,
      domain: cookie.domain,
      path: cookie.path,
      secure: cookie.secure,
      httpOnly: cookie.httpOnly,
      sameSite: cookie.sameSite as "no_restriction" | "lax" | "strict",
      expirationDate: cookie.expirationDate,
      storeId: cookie.storeId,
    }));

    await this.client.sendResourceToServer({
      resource: "cookies-retrieved",
      correlationId,
      url,
      cookies: cookieInfos,
    });
  }

  private async setCookie(
    correlationId: string,
    url: string,
    name: string,
    value: string,
    expirationDate?: number,
    secure?: boolean,
    httpOnly?: boolean,
    sameSite?: "no_restriction" | "lax" | "strict",
    path?: string
  ): Promise<void> {
    // Validate URL
    if (!url || typeof url !== "string") {
      throw new Error("URL is required for setting a cookie");
    }

    // Validate name
    if (!name || typeof name !== "string") {
      throw new Error("Cookie name is required");
    }

    // Validate value
    if (value === undefined || value === null) {
      throw new Error("Cookie value is required");
    }

    // Build the cookie details
    const cookieDetails: browser.cookies.CookieSetDetailsType = {
      url,
      name,
      value,
    };

    if (expirationDate !== undefined) {
      cookieDetails.expirationDate = expirationDate;
    }
    if (secure !== undefined) {
      cookieDetails.secure = secure;
    }
    if (httpOnly !== undefined) {
      cookieDetails.httpOnly = httpOnly;
    }
    if (sameSite !== undefined) {
      cookieDetails.sameSite = sameSite;
    }
    if (path !== undefined) {
      cookieDetails.path = path;
    }

    // Set the cookie
    const cookie = await browser.cookies.set(cookieDetails);

    await this.client.sendResourceToServer({
      resource: "cookie-set",
      correlationId,
      url,
      name: cookie?.name || name,
      value: cookie?.value || value,
    });
  }

  private async deleteCookie(
    correlationId: string,
    url: string,
    name: string
  ): Promise<void> {
    // Validate URL
    if (!url || typeof url !== "string") {
      throw new Error("URL is required for deleting a cookie");
    }

    // Validate name
    if (!name || typeof name !== "string") {
      throw new Error("Cookie name is required for deletion");
    }

    // Delete the cookie
    const result = await browser.cookies.remove({
      url,
      name,
    });

    await this.client.sendResourceToServer({
      resource: "cookie-deleted",
      correlationId,
      url,
      name,
      success: !!result,
    });
  }

  // ============================================
  // Content Extraction Implementation
  // ============================================

  private async extractTables(
    correlationId: string,
    tabId: number,
    selector?: string
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    const results = await browser.tabs.executeScript(tabId, {
      code: `
        (function() {
          const tableSelector = '${selector ? selector.replace(/'/g, "\\'") : 'table'}';
          const tables = document.querySelectorAll(tableSelector);
          
          return Array.from(tables).map(table => {
            const headers = [];
            const rows = [];
            
            // Get caption if exists
            const caption = table.querySelector('caption');
            const captionText = caption ? caption.textContent?.trim() : undefined;
            
            // Get headers
            const headerCells = table.querySelectorAll('thead th, thead td');
            headerCells.forEach(cell => {
              headers.push(cell.textContent?.trim() || '');
            });
            
            // Get body rows
            const bodyRows = table.querySelectorAll('tbody tr');
            bodyRows.forEach(row => {
              const cells = [];
              row.querySelectorAll('th, td').forEach(cell => {
                cells.push(cell.textContent?.trim() || '');
              });
              if (cells.length > 0) {
                rows.push(cells);
              }
            });
            
            // If no tbody, try directly from table
            if (rows.length === 0) {
              const directRows = table.querySelectorAll('tr');
              directRows.forEach(row => {
                // Skip thead rows if we already have headers
                if (headers.length > 0 && row.parentElement?.tagName === 'THEAD') {
                  return;
                }
                const cells = [];
                row.querySelectorAll('th, td').forEach(cell => {
                  cells.push(cell.textContent?.trim() || '');
                });
                if (cells.length > 0) {
                  rows.push(cells);
                }
              });
            }
            
            return {
              headers,
              rows,
              caption: captionText
            };
          });
        })();
      `,
    });

    await this.client.sendResourceToServer({
      resource: "tables-extracted",
      correlationId,
      tabId,
      tables: results[0] || [],
    });
  }

  private async extractForms(
    correlationId: string,
    tabId: number,
    selector?: string
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    const results = await browser.tabs.executeScript(tabId, {
      code: `
        (function() {
          const formSelector = '${selector ? selector.replace(/'/g, "\\'") : 'form'}';
          const forms = document.querySelectorAll(formSelector);
          
          return Array.from(forms).map(form => {
            const formData = {
              action: form.action || undefined,
              method: form.method || 'get',
              fields: []
            };
            
            // Get all form elements
            const elements = form.elements;
            for (let i = 0; i < elements.length; i++) {
              const element = elements[i];
              const tagName = element.tagName.toLowerCase();
              
              let field: any = {
                name: element.name || '',
                type: element.type || tagName
              };
              
              // Get label if exists
              if (element.id) {
                const label = form.querySelector(\`label[for="\${element.id}"]\`);
                if (label) {
                  field.label = label.textContent?.trim();
                }
              }
              
              // Check if required
              field.required = element.required || false;
              
              if (tagName === 'input') {
                field.value = element.value;
              } else if (tagName === 'select') {
                const options = [];
                for (let j = 0; j < element.options.length; j++) {
                  const option = element.options[j];
                  options.push({
                    value: option.value,
                    label: option.text?.trim() || option.value
                  });
                }
                field.options = options;
                field.value = element.value;
              } else if (tagName === 'textarea') {
                field.value = element.value;
              }
              
              // Skip submit/reset buttons and hidden fields without name
              if (field.name || (tagName !== 'input' || (element.type !== 'submit' && element.type !== 'reset' && element.type !== 'hidden'))) {
                formData.fields.push(field);
              }
            }
            
            return formData;
          });
        })();
      `,
    });

    await this.client.sendResourceToServer({
      resource: "forms-extracted",
      correlationId,
      tabId,
      forms: results[0] || [],
    });
  }

  private async extractLinks(
    correlationId: string,
    tabId: number,
    selector?: string
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    const pageUrl = new URL(tab.url || 'http://example.com');

    const results = await browser.tabs.executeScript(tabId, {
      code: `
        (function() {
          const linkSelector = '${selector ? selector.replace(/'/g, "\\'") + ' a' : 'a'}';
          const links = document.querySelectorAll(linkSelector);
          
          return Array.from(links).map(link => {
            const href = link.href;
            // Skip empty or javascript: links
            if (!href || href.startsWith('javascript:') || href.startsWith('#')) {
              return null;
            }
            
            return {
              href: href,
              text: link.textContent?.trim() || '',
              title: link.title || undefined
            };
          }).filter(link => link !== null);
        })();
      `,
    });

    // Add isExternal flag
    const links = (results[0] || []).map((link: any) => ({
      ...link,
      isExternal: link ? new URL(link.href, pageUrl.origin).hostname !== pageUrl.hostname : false
    }));

    await this.client.sendResourceToServer({
      resource: "links-extracted",
      correlationId,
      tabId,
      links,
    });
  }

  private async extractImages(
    correlationId: string,
    tabId: number,
    selector?: string
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    const results = await browser.tabs.executeScript(tabId, {
      code: `
        (function() {
          const imageSelector = '${selector ? selector.replace(/'/g, "\\'") + ' img' : 'img'}';
          const images = document.querySelectorAll(imageSelector);
          
          return Array.from(images).map(img => {
            return {
              src: img.src || '',
              alt: img.alt || undefined,
              width: img.naturalWidth || img.width || undefined,
              height: img.naturalHeight || img.height || undefined,
              title: img.title || undefined
            };
          }).filter(img => img.src);
        })();
      `,
    });

    await this.client.sendResourceToServer({
      resource: "images-extracted",
      correlationId,
      tabId,
      images: results[0] || [],
    });
  }

  private async extractStructuredData(
    correlationId: string,
    tabId: number
  ): Promise<void> {
    const tab = await browser.tabs.get(tabId);
    if (tab.url && (await isDomainInDenyList(tab.url))) {
      throw new Error(`Domain in tab URL is in the deny list`);
    }

    await this.checkForUrlPermission(tab.url);

    const results = await browser.tabs.executeScript(tabId, {
      code: `
        (function() {
          const structuredData = [];
          
          // Extract JSON-LD
          const jsonLdScripts = document.querySelectorAll('script[type="application/ld+json"]');
          jsonLdScripts.forEach(script => {
            try {
              const data = JSON.parse(script.textContent);
              structuredData.push({
                type: 'json-ld',
                data: data
              });
            } catch (e) {
              // Invalid JSON, skip
            }
          });
          
          // Extract Microdata
          const microdataElements = document.querySelectorAll('[itemscope]');
          microdataElements.forEach(element => {
            const itemType = element.getAttribute('itemtype');
            const itemProp = element.getAttribute('itemprop');
            
            // Only extract top-level items (those with itemtype)
            if (itemType && !element.closest('[itemscope]')) {
              const microdata: any = {};
              
              // Get all properties
              const props = element.querySelectorAll('[itemprop]');
              props.forEach(prop => {
                const propName = prop.getAttribute('itemprop');
                let propValue: any;
                
                if (prop.hasAttribute('itemscope')) {
                  // Nested item
                  propValue = {};
                  const nestedProps = prop.querySelectorAll('[itemprop]');
                  nestedProps.forEach(nested => {
                    const nestedName = nested.getAttribute('itemprop');
                    if (nestedName) {
                      propValue[nestedName] = nested.getAttribute('content') || nested.textContent?.trim();
                    }
                  });
                } else if (prop.tagName.toLowerCase() === 'meta') {
                  propValue = prop.getAttribute('content');
                } else if (prop.tagName.toLowerCase() === 'a') {
                  propValue = prop.href;
                } else if (prop.tagName.toLowerCase() === 'img') {
                  propValue = prop.src;
                } else {
                  propValue = prop.getAttribute('content') || prop.textContent?.trim();
                }
                
                if (propName) {
                  microdata[propName] = propValue;
                }
              });
              
              structuredData.push({
                type: 'microdata',
                data: {
                  '@type': itemType.replace('https://schema.org/', ''),
                  ...microdata
                }
              });
            }
          });
          
          return structuredData;
        })();
      `,
    });

    await this.client.sendResourceToServer({
      resource: "structured-data-extracted",
      correlationId,
      tabId,
      data: results[0] || [],
    });
  }
}
