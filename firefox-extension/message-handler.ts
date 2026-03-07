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
}
