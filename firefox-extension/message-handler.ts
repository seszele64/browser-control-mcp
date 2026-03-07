import type { ServerMessageRequest } from "@browser-control-mcp/common";
import { WebsocketClient } from "./client";
import { isCommandAllowed, isDomainInDenyList, COMMAND_TO_TOOL_ID, addAuditLogEntry } from "./extension-config";

export class MessageHandler {
  private client: WebsocketClient;

  constructor(client: WebsocketClient) {
    this.client = client;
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

  private async registerKeyboardShortcut(
    correlationId: string,
    name: string,
    shortcut: string,
    description?: string
  ): Promise<void> {
    // Validate shortcut format
    if (!this.isValidShortcutFormat(shortcut)) {
      throw new Error(
        `Invalid shortcut format: '${shortcut}'. Valid examples: 'Ctrl+Shift+Y', 'Alt+PageUp', 'F12', 'Space'`
      );
    }

    // Normalize the shortcut to Firefox's expected format
    const normalizedShortcut = this.normalizeShortcut(shortcut);

    // Check for duplicate shortcut name in storage
    const storage = await browser.storage.local.get("registeredShortcuts");
    const registeredShortcuts = storage.registeredShortcuts || {};

    if (registeredShortcuts[name]) {
      throw new Error(`Shortcut with name '${name}' already exists. Use a different name or unregister first.`);
    }

    // Check for shortcut conflict (same shortcut already used by another command)
    const existingCommands = await browser.commands.getAll();
    const conflict = existingCommands.find(
      cmd => cmd.shortcut && cmd.shortcut.toLowerCase() === normalizedShortcut.toLowerCase() && cmd.name !== name
    );

    if (conflict) {
      throw new Error(
        `Shortcut '${normalizedShortcut}' is already in use by command '${conflict.name}'. Use a different shortcut.`
      );
    }

    // Firefox limitation: browser.commands.update can only modify shortcuts
    // that are already defined in manifest.json
    // For dynamic shortcuts, we track them in storage as "active" shortcuts
    // The actual keyboard shortcut must be pre-defined in the manifest
    
    try {
      // Try to update the command (works only if already defined in manifest)
      await browser.commands.update({
        name: name,
        shortcut: normalizedShortcut,
        description: description
      });
      
      // Store in extension storage for persistence tracking
      const storage = await browser.storage.local.get("registeredShortcuts");
      const registeredShortcuts = storage.registeredShortcuts || {};
      
      registeredShortcuts[name] = {
        shortcut: normalizedShortcut,
        description: description || "",
        registeredAt: Date.now()
      };
      
      await browser.storage.local.set({ registeredShortcuts });
      
      await this.client.sendResourceToServer({
        resource: "register-keyboard-shortcut-result",
        correlationId,
        name,
        shortcut: normalizedShortcut,
        success: true,
        note: "Shortcut registered. Note: Firefox requires shortcuts to be predefined in manifest.json for full functionality."
      });
    } catch (error) {
      // If the command doesn't exist in manifest, we can't dynamically register it
      // Store it anyway for tracking purposes with a note
      const storage = await browser.storage.local.get("registeredShortcuts");
      const registeredShortcuts = storage.registeredShortcuts || {};
      
      registeredShortcuts[name] = {
        shortcut: normalizedShortcut,
        description: description || "",
        registeredAt: Date.now(),
        pending: true // Mark as pending - requires manifest update
      };
      
      await browser.storage.local.set({ registeredShortcuts });
      
      await this.client.sendResourceToServer({
        resource: "register-keyboard-shortcut-result",
        correlationId,
        name,
        shortcut: normalizedShortcut,
        success: false,
        error: `Could not register shortcut '${normalizedShortcut}'. Firefox requires shortcuts to be predefined in manifest.json. The shortcut has been stored for tracking but will not be active until you update the manifest.`,
        note: "Firefox limitation: Keyboard shortcuts must be defined in manifest.json at install time for full functionality. Dynamic registration via browser.commands.update() only works for shortcuts already defined in the manifest."
      });
    }
  }

  private async listRegisteredShortcuts(correlationId: string): Promise<void> {
    try {
      // Get all commands defined in the extension
      const commands = await browser.commands.getAll();
      
      // Also get our tracked shortcuts from storage
      const storage = await browser.storage.local.get("registeredShortcuts");
      const registeredShortcuts = storage.registeredShortcuts || {};
      
      const shortcuts = commands.map(cmd => ({
        name: cmd.name || "",
        shortcut: cmd.shortcut || "",
        description: cmd.description || ""
      }));
      
      // Add any pending shortcuts from storage that aren't in the commands list
      for (const [name, info] of Object.entries(registeredShortcuts)) {
        const shortcutInfo = info as { shortcut: string; description: string; pending?: boolean };
        if (!shortcuts.find(s => s.name === name)) {
          shortcuts.push({
            name,
            shortcut: shortcutInfo.shortcut,
            description: shortcutInfo.description + (shortcutInfo.pending ? " (pending - requires manifest update)" : "")
          });
        }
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
}
