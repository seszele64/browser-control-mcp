import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { BrowserAPI } from "./browser-api";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

const mcpServer = new McpServer({
  name: "BrowserControl",
  version: "1.5.1",
});

mcpServer.tool(
  "open-browser-tab",
  "Open a new tab in the user's browser (useful when the user asks to open a website)",
  { url: z.string() },
  async ({ url }) => {
    const openedTabId = await browserApi.openTab(url);
    if (openedTabId !== undefined) {
      return {
        content: [
          {
            type: "text",
            text: `${url} opened in tab id ${openedTabId}`,
          },
        ],
      };
    } else {
      return {
        content: [{ type: "text", text: "Failed to open tab", isError: true }],
      };
    }
  }
);

mcpServer.tool(
  "close-browser-tabs",
  "Close tabs in the user's browser by tab IDs",
  { tabIds: z.array(z.number()) },
  async ({ tabIds }) => {
    await browserApi.closeTabs(tabIds);
    return {
      content: [{ type: "text", text: "Closed tabs" }],
    };
  }
);

mcpServer.tool(
  "get-list-of-open-tabs",
  "Get the list of open tabs in the user's browser. Use offset and limit parameters for pagination when there are many tabs.",
  {
    offset: z.number().int().min(0).default(0).describe("Starting index for pagination (0-based, must be >= 0)"),
    limit: z.number().default(100).describe("Maximum number of tabs to return (default: 100, max: 500)"),
  },
  async ({ offset, limit }) => {
    // Validate and cap the limit
    const effectiveLimit = Math.min(Math.max(1, limit), 500);

    const openTabs = await browserApi.getTabList();
    const totalTabs = openTabs.length;

    // Apply pagination
    const paginatedTabs = openTabs.slice(offset, offset + effectiveLimit);
    const hasMore = offset + effectiveLimit < totalTabs;

    // Add pagination info as the first content item
    const paginationInfo = {
      type: "text" as const,
      text: `Showing tabs ${offset + 1}-${offset + paginatedTabs.length} of ${totalTabs} total tabs${hasMore ? ` (use offset=${offset + effectiveLimit} to see more)` : ''}`,
    };

    const tabContent = paginatedTabs.map((tab) => {
      let lastAccessed = "unknown";
      if (tab.lastAccessed) {
        lastAccessed = dayjs(tab.lastAccessed).fromNow(); // LLM-friendly time ago
      }
      return {
        type: "text" as const,
        text: `tab id=${tab.id}, tab url=${tab.url}, tab title=${tab.title}, last accessed=${lastAccessed}`,
      };
    });

    return {
      content: [paginationInfo, ...tabContent],
    };
  }
);

mcpServer.tool(
  "get-recent-browser-history",
  "Get the list of recent browser history (to get all, don't use searchQuery)",
  { searchQuery: z.string().optional() },
  async ({ searchQuery }) => {
    const browserHistory = await browserApi.getBrowserRecentHistory(
      searchQuery
    );
    if (browserHistory.length > 0) {
      return {
        content: browserHistory.map((item) => {
          let lastVisited = "unknown";
          if (item.lastVisitTime) {
            lastVisited = dayjs(item.lastVisitTime).fromNow(); // LLM-friendly time ago
          }
          return {
            type: "text",
            text: `url=${item.url}, title="${item.title}", lastVisitTime=${lastVisited}`,
          };
        }),
      };
    } else {
      // If nothing was found for the search query, hint the AI to list
      // all the recent history items instead.
      const hint = searchQuery ? "Try without a searchQuery" : "";
      return { content: [{ type: "text", text: `No history found. ${hint}` }] };
    }
  }
);

mcpServer.tool(
  "get-tab-web-content",
  `
    Get the full text content of the webpage and the list of links in the webpage, by tab ID. 
    Use "offset" only for larger documents when the first call was truncated and if you require more content in order to assist the user.
  `,
  { tabId: z.number(), offset: z.number().default(0) },
  async ({ tabId, offset }) => {
    const content = await browserApi.getTabContent(tabId, offset);
    let links: { type: "text"; text: string }[] = [];
    if (offset === 0) {
      // Only include the links if offset is 0 (default value). Otherwise, we can
      // assume this is not the first call. Adding the links again would be redundant.
      links = content.links.map((link: { text: string; url: string }) => {
        return {
          type: "text",

          text: `Link text: ${link.text}, Link URL: ${link.url}`,
        };
      });
    }

    let text = content.fullText;
    let hint: { type: "text"; text: string }[] = [];
    if (content.isTruncated || offset > 0) {
      // If the content is truncated, add a "tip" suggesting
      // that another tool, search in page, can be used to
      // discover additional data.
      const rangeString = `${offset}-${offset + text.length}`;
      hint = [
        {
          type: "text",
          text:
            `The following text content is truncated due to size (includes character range ${rangeString} out of ${content.totalLength}). ` +
            "If you want to read characters beyond this range, please use the 'get-tab-web-content' tool with an offset. ",
        },
      ];
    }

    return {
      content: [...hint, { type: "text", text }, ...links],
    };
  }
);

mcpServer.tool(
  "reorder-browser-tabs",
  "Change the order of open browser tabs",
  { tabOrder: z.array(z.number()) },
  async ({ tabOrder }) => {
    const newOrder = await browserApi.reorderTabs(tabOrder);
    return {
      content: [
        { type: "text", text: `Tabs reordered: ${newOrder.join(", ")}` },
      ],
    };
  }
);

mcpServer.tool(
  "find-highlight-in-browser-tab",
  "Find and highlight text in a browser tab (use a query phrase that exists in the web content)",
  { tabId: z.number(), queryPhrase: z.string() },
  async ({ tabId, queryPhrase }) => {
    const noOfResults = await browserApi.findHighlight(tabId, queryPhrase);
    return {
      content: [
        {
          type: "text",
          text: `Number of results found and highlighted in the tab: ${noOfResults}`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "group-browser-tabs",
  "Organize opened browser tabs in a new tab group",
  {
    tabIds: z.array(z.number()),
    isCollapsed: z.boolean().default(false),
    groupColor: z
      .enum([
        "grey",
        "blue",
        "red",
        "yellow",
        "green",
        "pink",
        "purple",
        "cyan",
        "orange",
      ])
      .default("grey"),
    groupTitle: z.string().default("New Group"),
  },
  async ({ tabIds, isCollapsed, groupColor, groupTitle }) => {
    const groupId = await browserApi.groupTabs(
      tabIds,
      isCollapsed,
      groupColor,
      groupTitle
    );
    return {
      content: [
        {
          type: "text",
          text: `Created tab group "${groupTitle}" with ${tabIds.length} tabs (group ID: ${groupId})`,
        },
      ],
    };
  }
);

// ============ Phase 1: Scripting API Tools (8 tools) ============

mcpServer.tool(
  "click-element",
  "Click an element in a browser tab by CSS selector",
  {
    tabId: z.number().describe("The ID of the tab to interact with"),
    selector: z.string().describe("CSS selector for the element to click"),
    waitForNavigation: z.boolean().optional().describe("Wait for navigation after click"),
  },
  async ({ tabId, selector, waitForNavigation }) => {
    const result = await browserApi.clickElement(tabId, selector, waitForNavigation);
    return {
      content: [
        {
          type: "text",
          text: result.success
            ? `Clicked element with selector "${selector}" in tab ${tabId}`
            : `Failed to click element with selector "${selector}"`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "fill-input",
  "Fill an input field in a browser tab by CSS selector",
  {
    tabId: z.number().describe("The ID of the tab to interact with"),
    selector: z.string().describe("CSS selector for the input element"),
    value: z.string().describe("Value to fill in the input"),
    clearFirst: z.boolean().optional().describe("Clear the input before filling"),
  },
  async ({ tabId, selector, value, clearFirst }) => {
    const result = await browserApi.fillInput(tabId, selector, value, clearFirst);
    return {
      content: [
        {
          type: "text",
          text: result.success
            ? `Filled input with selector "${selector}" in tab ${tabId}`
            : `Failed to fill input with selector "${selector}"`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "scroll-to-element",
  "Scroll an element into view in a browser tab",
  {
    tabId: z.number().describe("The ID of the tab to interact with"),
    selector: z.string().describe("CSS selector for the element to scroll into view"),
    scrollPosition: z.enum(["start", "center", "end", "nearest"]).optional().describe("Position to align element in viewport"),
    smoothScroll: z.boolean().optional().describe("Enable smooth scrolling"),
  },
  async ({ tabId, selector, scrollPosition, smoothScroll }) => {
    const result = await browserApi.scrollToElement(tabId, selector, scrollPosition, smoothScroll);
    return {
      content: [
        {
          type: "text",
          text: result.success
            ? `Scrolled to element with selector "${selector}" in tab ${tabId}`
            : `Failed to scroll to element with selector "${selector}"`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "execute-script",
  "Execute custom JavaScript code in a browser tab",
  {
    tabId: z.number().describe("The ID of the tab to execute script in"),
    script: z.string().describe("JavaScript code to execute"),
    args: z.array(z.any()).optional().describe("Arguments to pass to the script"),
  },
  async ({ tabId, script, args }) => {
    const result = await browserApi.executeScript(tabId, script, args);
    return {
      content: [
        {
          type: "text",
          text: `Script executed in tab ${tabId}. Result: ${JSON.stringify(result)}`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "highlight-element",
  "Highlight an element in a browser tab temporarily",
  {
    tabId: z.number().describe("The ID of the tab to interact with"),
    selector: z.string().describe("CSS selector for the element to highlight"),
    color: z.string().optional().describe("Highlight color (e.g., 'red', '#ff0000')"),
    duration: z.number().optional().describe("Duration in milliseconds (default: 2000)"),
  },
  async ({ tabId, selector, color, duration }) => {
    const result = await browserApi.highlightElement(tabId, selector, color, duration);
    return {
      content: [
        {
          type: "text",
          text: result.success
            ? `Highlighted element with selector "${selector}" in tab ${tabId}`
            : `Failed to highlight element with selector "${selector}"`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "extract-element-text",
  "Extract text content from elements in a browser tab",
  {
    tabId: z.number().describe("The ID of the tab to extract from"),
    selector: z.string().describe("CSS selector for the elements"),
    multiple: z.boolean().optional().describe("Extract from multiple elements (returns array)"),
  },
  async ({ tabId, selector, multiple }) => {
    const texts = await browserApi.extractElementText(tabId, selector, multiple);
    return {
      content: texts.map((text) => ({
        type: "text" as const,
        text: text,
      })),
    };
  }
);

mcpServer.tool(
  "extract-element-attribute",
  "Extract attribute values from elements in a browser tab",
  {
    tabId: z.number().describe("The ID of the tab to extract from"),
    selector: z.string().describe("CSS selector for the elements"),
    attribute: z.string().describe("Attribute name to extract"),
    multiple: z.boolean().optional().describe("Extract from multiple elements (returns array)"),
  },
  async ({ tabId, selector, attribute, multiple }) => {
    const values = await browserApi.extractElementAttribute(tabId, selector, attribute, multiple);
    return {
      content: values.map((value) => ({
        type: "text" as const,
        text: value,
      })),
    };
  }
);

mcpServer.tool(
  "simulate-keypress",
  "Simulate keyboard key press in a browser tab",
  {
    tabId: z.number().describe("The ID of the tab to interact with"),
    key: z.string().describe("Key to press (e.g., 'Enter', 'Escape', 'a')"),
    modifiers: z.array(z.enum(["ctrl", "alt", "shift", "meta"])).optional().describe("Modifier keys to hold"),
    focusElement: z.string().optional().describe("CSS selector to focus before pressing key"),
  },
  async ({ tabId, key, modifiers, focusElement }) => {
    const result = await browserApi.simulateKeypress(tabId, key, modifiers, focusElement);
    return {
      content: [
        {
          type: "text",
          text: result.success
            ? `Simulated keypress "${key}" in tab ${tabId}`
            : `Failed to simulate keypress "${key}"`,
        },
      ],
    };
  }
);

// ============ Phase 2: Keyboard Shortcuts Tools (2 tools) ============

mcpServer.tool(
  "register-keyboard-shortcut",
  "Register a global keyboard shortcut",
  {
    name: z.string().describe("Name/identifier for the shortcut"),
    shortcut: z.string().describe("Keyboard shortcut (e.g., 'Ctrl+Shift+P')"),
    description: z.string().optional().describe("Description of what the shortcut does"),
  },
  async ({ name, shortcut, description }) => {
    try {
      const result = await browserApi.registerKeyboardShortcut(name, shortcut, description);
      if (result.success) {
        return {
          content: [
            {
              type: "text",
              text: `Registered keyboard shortcut "${result.name}" with keys "${result.shortcut}"`,
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: `Failed to register keyboard shortcut "${result.name}": ${result.error ?? "Unknown error"}`,
          },
        ],
        isError: true,
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
          },
        ],
        isError: true,
      };
    }
  }
);

mcpServer.tool(
  "list-registered-shortcuts",
  "List all registered global keyboard shortcuts",
  {},
  async () => {
    try {
      const shortcuts = await browserApi.listRegisteredShortcuts();
      if (shortcuts.length === 0) {
        return {
          content: [{ type: "text", text: "No registered shortcuts found" }],
        };
      }
      return {
        content: shortcuts.map((s) => ({
          type: "text" as const,
          text: `${s.name}: ${s.shortcut}${s.description ? ` - ${s.description}` : ""}`,
        })),
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ============ Phase 3: Advanced Tab Control Tools (11 tools) ============

mcpServer.tool(
  "discard-tab",
  "Discard a tab to free up memory (tab will be reloaded when selected)",
  {
    tabId: z.number().describe("The ID of the tab to discard"),
  },
  async ({ tabId }) => {
    const result = await browserApi.discardTab(tabId);
    return {
      content: [
        {
          type: "text",
          text: result.success ? `Discarded tab ${tabId}` : `Failed to discard tab ${tabId}`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "reload-tab",
  "Reload a browser tab",
  {
    tabId: z.number().describe("The ID of the tab to reload"),
    bypassCache: z.boolean().optional().describe("Bypass cache when reloading"),
  },
  async ({ tabId, bypassCache }) => {
    const result = await browserApi.reloadTab(tabId, bypassCache);
    return {
      content: [
        {
          type: "text",
          text: result.success ? `Reloaded tab ${tabId}` : `Failed to reload tab ${tabId}`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "duplicate-tab",
  "Duplicate a browser tab",
  {
    tabId: z.number().describe("The ID of the tab to duplicate"),
  },
  async ({ tabId }) => {
    const result = await browserApi.duplicateTab(tabId);
    return {
      content: [
        {
          type: "text",
          text: `Duplicated tab ${tabId} to new tab ${result.newTabId}`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "set-tab-zoom",
  "Set zoom level for a browser tab",
  {
    tabId: z.number().describe("The ID of the tab to zoom"),
    zoomFactor: z.number().min(0.1).max(5.0).describe("Zoom factor (0.1 = 10%, 1.0 = 100%, 5.0 = 500%)"),
  },
  async ({ tabId, zoomFactor }) => {
    const result = await browserApi.setTabZoom(tabId, zoomFactor);
    return {
      content: [
        {
          type: "text",
          text: result.success
            ? `Set zoom to ${zoomFactor * 100}% for tab ${tabId}`
            : `Failed to set zoom for tab ${tabId}`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "get-tab-zoom",
  "Get zoom level for a browser tab",
  {
    tabId: z.number().describe("The ID of the tab to get zoom from"),
  },
  async ({ tabId }) => {
    const result = await browserApi.getTabZoom(tabId);
    return {
      content: [
        {
          type: "text",
          text: `Tab ${tabId} zoom: ${result.zoomFactor * 100}%`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "mute-tab",
  "Mute audio in a browser tab",
  {
    tabId: z.number().describe("The ID of the tab to mute"),
  },
  async ({ tabId }) => {
    const result = await browserApi.muteTab(tabId);
    return {
      content: [
        {
          type: "text",
          text: result.success ? `Muted tab ${tabId}` : `Failed to mute tab ${tabId}`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "unmute-tab",
  "Unmute audio in a browser tab",
  {
    tabId: z.number().describe("The ID of the tab to unmute"),
  },
  async ({ tabId }) => {
    const result = await browserApi.unmuteTab(tabId);
    return {
      content: [
        {
          type: "text",
          text: result.success ? `Unmuted tab ${tabId}` : `Failed to unmute tab ${tabId}`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "navigate-tab-back",
  "Navigate back in a browser tab's history",
  {
    tabId: z.number().describe("The ID of the tab to navigate back"),
  },
  async ({ tabId }) => {
    const result = await browserApi.navigateTabBack(tabId);
    return {
      content: [
        {
          type: "text",
          text: result.success ? `Navigated back in tab ${tabId}` : `Failed to navigate back in tab ${tabId}`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "navigate-tab-forward",
  "Navigate forward in a browser tab's history",
  {
    tabId: z.number().describe("The ID of the tab to navigate forward"),
  },
  async ({ tabId }) => {
    const result = await browserApi.navigateTabForward(tabId);
    return {
      content: [
        {
          type: "text",
          text: result.success ? `Navigated forward in tab ${tabId}` : `Failed to navigate forward in tab ${tabId}`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "print-tab",
  "Print a browser tab",
  {
    tabId: z.number().describe("The ID of the tab to print"),
    printOptions: z.object({
      silent: z.boolean().optional().describe("Print silently without dialog"),
      printBackground: z.boolean().optional().describe("Print background colors"),
      horizontal: z.boolean().optional().describe("Use horizontal layout"),
      shrinkToFit: z.boolean().optional().describe("Shrink content to fit page"),
      scope: z.enum(["content", "selection"]).optional().describe("Print scope"),
    }).optional().describe("Print options"),
  },
  async ({ tabId, printOptions }) => {
    const result = await browserApi.printTab(tabId, printOptions);
    return {
      content: [
        {
          type: "text",
          text: result.success ? `Printing tab ${tabId}` : `Failed to print tab ${tabId}`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "select-multiple-tabs",
  "Select multiple tabs (for multi-tab operations)",
  {
    tabIds: z.array(z.number()).describe("Array of tab IDs to select"),
    activeTabId: z.number().optional().describe("Tab to make active"),
  },
  async ({ tabIds, activeTabId }) => {
    const result = await browserApi.selectMultipleTabs(tabIds, activeTabId);
    return {
      content: [
        {
          type: "text",
          text: result.success
            ? `Selected ${tabIds.length} tabs`
            : `Failed to select tabs`,
        },
      ],
    };
  }
);

// ============ Phase 4: Window Management Tools (5 tools) ============

mcpServer.tool(
  "create-window",
  "Create a new browser window",
  {
    url: z.array(z.string()).optional().describe("URLs to open in the new window"),
    width: z.number().optional().describe("Window width in pixels"),
    height: z.number().optional().describe("Window height in pixels"),
    left: z.number().optional().describe("Window left position in pixels"),
    top: z.number().optional().describe("Window top position in pixels"),
    focused: z.boolean().optional().describe("Focus the new window"),
    incognito: z.boolean().optional().describe("Open in private/incognito mode"),
    type: z.enum(["normal", "popup"]).optional().describe("Window type"),
  },
  async ({ url, width, height, left, top, focused, incognito, type }) => {
    const result = await browserApi.createWindow({ url, width, height, left, top, focused, incognito, type });
    return {
      content: [
        {
          type: "text",
          text: `Created window ${result.windowId} with ${result.tabIds.length} tab(s)`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "get-window-list",
  "Get list of browser windows",
  {
    populate: z.boolean().optional().describe("Include tabs in each window"),
    windowTypes: z.array(z.string()).optional().describe("Filter by window types (normal, popup, etc.)"),
  },
  async ({ populate, windowTypes }) => {
    const windows = await browserApi.getWindowList(populate, windowTypes);
    if (windows.length === 0) {
      return {
        content: [{ type: "text", text: "No windows found" }],
      };
    }
    return {
      content: windows.map((w: any) => ({
        type: "text" as const,
        text: `Window ${w.id}: ${w.tabs?.length || 0} tabs, ${w.width}x${w.height} at (${w.left},${w.top})${w.focused ? " (focused)" : ""}`,
      })),
    };
  }
);

mcpServer.tool(
  "update-window",
  "Update browser window properties",
  {
    windowId: z.number().describe("The ID of the window to update"),
    left: z.number().optional().describe("New left position in pixels"),
    top: z.number().optional().describe("New top position in pixels"),
    width: z.number().optional().describe("New width in pixels"),
    height: z.number().optional().describe("New height in pixels"),
    focused: z.boolean().optional().describe("Focus the window"),
    state: z.enum(["normal", "minimized", "maximized", "fullscreen"]).optional().describe("Window state"),
  },
  async ({ windowId, left, top, width, height, focused, state }) => {
    const result = await browserApi.updateWindow(windowId, { left, top, width, height, focused, state });
    return {
      content: [
        {
          type: "text",
          text: result.success ? `Updated window ${windowId}` : `Failed to update window ${windowId}`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "close-window",
  "Close a browser window",
  {
    windowId: z.number().describe("The ID of the window to close"),
  },
  async ({ windowId }) => {
    const result = await browserApi.closeWindow(windowId);
    return {
      content: [
        {
          type: "text",
          text: result.success ? `Closed window ${windowId}` : `Failed to close window ${windowId}`,
        },
      ],
    };
  }
);

mcpServer.tool(
  "move-tab-to-window",
  "Move a tab to a different window",
  {
    tabId: z.number().describe("The ID of the tab to move"),
    windowId: z.number().describe("The ID of the target window"),
    index: z.number().optional().describe("Position in the new window's tab strip"),
  },
  async ({ tabId, windowId, index }) => {
    const result = await browserApi.moveTabToWindow(tabId, windowId, index);
    return {
      content: [
        {
          type: "text",
          text: result.success
            ? `Moved tab ${tabId} to window ${windowId}`
            : `Failed to move tab ${tabId} to window ${windowId}`,
        },
      ],
    };
  }
);

// ============ Phase 6: ML API Tools (5 tools) ============

mcpServer.tool(
  "ml-summarize-page",
  "Summarize web page content using Firefox's local ML API (Firefox 134+). This uses on-device AI to generate a summary of the page content.",
  {
    tabId: z.number().describe("The ID of the tab to summarize"),
    maxLength: z.number().min(10).max(500).optional().describe("Maximum length of summary (default: 500 characters)"),
  },
  async ({ tabId, maxLength }) => {
    try {
      const result = await browserApi.summarizePage(tabId, maxLength);
      return {
        content: [
          {
            type: "text",
            text: `Summary of tab ${tabId}:\n\n${result.summary}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "ml-classify-text",
  "Classify text into categories using Firefox's local ML API (Firefox 134+). Uses on-device AI for text classification.",
  {
    text: z.string().describe("The text to classify"),
    categories: z.array(z.string()).min(2).describe("List of categories to classify into (minimum 2)"),
  },
  async ({ text, categories }) => {
    try {
      const result = await browserApi.classifyText(text, categories);
      const resultsText = result.allResults
        .sort((a, b) => b.confidence - a.confidence)
        .map(r => `${r.category}: ${(r.confidence * 100).toFixed(1)}%`)
        .join(", ");
      return {
        content: [
          {
            type: "text",
            text: `Classification: ${result.category} (${(result.confidence * 100).toFixed(1)}% confidence)\nAll results: ${resultsText}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "ml-answer-question",
  "Answer a question based on context using Firefox's local ML API (Firefox 134+). Uses on-device AI for question answering.",
  {
    context: z.string().describe("The context text to base the answer on"),
    question: z.string().describe("The question to answer"),
  },
  async ({ context, question }) => {
    try {
      const result = await browserApi.answerQuestion(context, question);
      const confidenceText = result.confidence ? ` (${(result.confidence * 100).toFixed(1)}% confidence)` : "";
      return {
        content: [
          {
            type: "text",
            text: `Answer${confidenceText}: ${result.answer}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "ml-extract-entities",
  "Extract named entities from text using Firefox's local ML API (Firefox 134+). The ML token-classification model emits person, location, organization, and miscellaneous entities. Dates and emails are produced only by the heuristic fallback when ML is unavailable; with an ML engine active, requesting only unsupported entity types returns an empty list.",
  {
    text: z.string().describe("The text to extract entities from"),
    entityTypes: z.array(z.enum(["person", "location", "organization", "miscellaneous", "date", "email"])).optional().describe("Types of entities to extract. The ML model supports person, location, organization, and miscellaneous; date and email are only produced by the heuristic fallback when ML is unavailable (with an active ML engine, requesting only date/email returns an empty list)"),
  },
  async ({ text, entityTypes }) => {
    try {
      const result = await browserApi.extractEntities(text, entityTypes);
      if (result.entities.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: "No entities found in the text.",
            },
          ],
        };
      }
      // Group entities by type
      const entitiesByType: Record<string, string[]> = {};
      for (const entity of result.entities) {
        if (!entitiesByType[entity.type]) {
          entitiesByType[entity.type] = [];
        }
        entitiesByType[entity.type].push(entity.text);
      }
      const entitiesText = Object.entries(entitiesByType)
        .map(([type, entities]) => `${type}: ${entities.join(", ")}`)
        .join("\n");
      return {
        content: [
          {
            type: "text",
            text: `Extracted entities:\n${entitiesText}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "ml-translate-text",
  "Translate text using Firefox's local ML API (Firefox 134+). Uses on-device AI for translation.",
  {
    text: z.string().describe("The text to translate"),
    targetLanguage: z.string().length(2).describe("Target language code (2-letter m2m100 language code, e.g., 'es', 'fr', 'de')"),
    sourceLanguage: z.string().length(2).optional().describe("Source language code (2-letter m2m100 language code, e.g., 'en', 'fr', 'de'; omit this field for auto-detect)"),
  },
  async ({ text, targetLanguage, sourceLanguage }) => {
    try {
      const result = await browserApi.translateText(text, targetLanguage, sourceLanguage);
      return {
        content: [
          {
            type: "text",
            text: `Translation (${result.sourceLanguage} -> ${result.targetLanguage}):\n${result.translatedText}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

// ============ Phase 7: Network Monitoring Tools (4 tools) ============

mcpServer.tool(
  "start-network-monitoring",
  "Start monitoring HTTP requests and responses in a browser tab using Firefox's webRequest API. This captures network traffic for analysis.",
  {
    tabId: z.number().describe("The ID of the tab to monitor"),
    filters: z.object({
      urlPatterns: z.array(z.string()).optional().describe("URL patterns to match (e.g., '*://example.com/*', supports wildcards)"),
      resourceTypes: z.array(z.enum(["main_frame", "sub_frame", "stylesheet", "script", "image", "font", "object", "xmlhttprequest", "ping", "csp_report", "media", "websocket", "other"])).optional().describe("Resource types to capture"),
    }).optional().describe("Filters for network requests"),
  },
  async ({ tabId, filters }) => {
    try {
      const result = await browserApi.startNetworkMonitoring(tabId, filters);
      const filterInfo = filters?.urlPatterns?.length 
        ? `\nFilters: ${filters.urlPatterns.join(', ')}` 
        : '\nCapturing all URLs';
      return {
        content: [
          {
            type: "text",
            text: `Started network monitoring on tab ${tabId}\nMonitoring ID: ${result.monitoringId}${filterInfo}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "stop-network-monitoring",
  "Stop a network monitoring session and get the total request count.",
  {
    monitoringId: z.string().describe("The monitoring session ID returned from start-network-monitoring"),
  },
  async ({ monitoringId }) => {
    try {
      const result = await browserApi.stopNetworkMonitoring(monitoringId);
      return {
        content: [
          {
            type: "text",
            text: `Stopped network monitoring\nMonitoring ID: ${result.monitoringId}\nTotal requests captured: ${result.totalRequests}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "get-network-logs",
  "Retrieve captured network request/response logs with pagination.",
  {
    monitoringId: z.string().describe("The monitoring session ID returned from start-network-monitoring"),
    limit: z.number().min(1).max(500).optional().describe("Maximum number of logs to return (default: 100, max: 500)"),
    offset: z.number().min(0).optional().describe("Starting offset for pagination (default: 0)"),
  },
  async ({ monitoringId, limit, offset }) => {
    try {
      const result = await browserApi.getNetworkLogs(monitoringId, limit, offset);
      
      if (result.logs.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: `No network logs found for monitoring ${monitoringId}`,
            },
          ],
        };
      }
      
      // Format logs as text
      const logTexts = result.logs.map((log, idx) => {
        const statusText = log.statusCode ? ` [${log.statusCode}]` : '';
        const typeText = log.resourceType ? ` (${log.resourceType})` : '';
        return `${offset! + idx + 1}. ${log.method} ${log.url}${statusText}${typeText}`;
      });
      
      const paginationInfo = `Showing ${result.logs.length} of ${result.total} logs${result.hasMore ? ` (use offset=${(offset || 0) + (limit || 100)} for more)` : ''}`;
      
      return {
        content: [
          { type: "text", text: paginationInfo },
          ...logTexts.map(text => ({ type: "text" as const, text })),
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "clear-network-logs",
  "Clear captured network logs for a monitoring session without stopping monitoring.",
  {
    monitoringId: z.string().describe("The monitoring session ID returned from start-network-monitoring"),
  },
  async ({ monitoringId }) => {
    try {
      const result = await browserApi.clearNetworkLogs(monitoringId);
      return {
        content: [
          {
            type: "text",
            text: `Cleared ${result.clearedCount} network logs for monitoring ${monitoringId}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

// ============ Phase 8: Scheduled Tasks Tools (3 tools) ============

mcpServer.tool(
  "create-scheduled-task",
  "Create a scheduled task that runs at a specified time using Firefox's alarms API. At least one of 'delayInMinutes' or 'when' is required.",
  {
    name: z.string().describe("Unique name for the scheduled task"),
    delayInMinutes: z.number().min(0.5).optional().describe("Delay in minutes before the task runs (minimum: 0.5)"),
    periodInMinutes: z.number().min(1).optional().describe("If set, the task will repeat every N minutes"),
    when: z.number().optional().describe("Unix timestamp (milliseconds) when the task should run"),
  },
  async ({ name, delayInMinutes, periodInMinutes, when }) => {
    try {
      // Validate that at least one timing parameter is provided
      if (delayInMinutes === undefined && when === undefined) {
        return {
          content: [
            {
              type: "text",
              text: "Error: At least one of 'delayInMinutes' or 'when' is required",
              isError: true,
            },
          ],
        };
      }
      
      const result = await browserApi.createScheduledTask(name, delayInMinutes, periodInMinutes, when);
      const scheduledTimeStr = new Date(result.scheduledTime).toLocaleString();
      const periodInfo = result.periodInMinutes ? ` (repeats every ${result.periodInMinutes} minutes)` : '';
      
      return {
        content: [
          {
            type: "text",
            text: `Created scheduled task "${name}"${periodInfo}\nScheduled to run at: ${scheduledTimeStr}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "list-scheduled-tasks",
  "List all scheduled tasks",
  {},
  async () => {
    try {
      const tasks = await browserApi.listScheduledTasks();
      
      if (tasks.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: "No scheduled tasks found",
            },
          ],
        };
      }
      
      const taskTexts = tasks.map((task, idx) => {
        const scheduledTimeStr = new Date(task.scheduledTime).toLocaleString();
        const periodInfo = task.periodInMinutes ? ` (repeats every ${task.periodInMinutes} min)` : '';
        return `${idx + 1}. ${task.name} - ${scheduledTimeStr}${periodInfo}`;
      });
      
      return {
        content: [
          { type: "text", text: `Scheduled Tasks (${tasks.length}):` },
          ...taskTexts.map(text => ({ type: "text" as const, text })),
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "cancel-scheduled-task",
  "Cancel a scheduled task by name",
  {
    name: z.string().describe("Name of the scheduled task to cancel"),
  },
  async ({ name }) => {
    try {
      const result = await browserApi.cancelScheduledTask(name);
      return {
        content: [
          {
            type: "text",
            text: result.success
              ? `Cancelled scheduled task "${name}"`
              : `Failed to cancel scheduled task "${name}"`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

// ============ Phase 9: Storage & Data Tools (2 tools) ============

mcpServer.tool(
  "get-storage-data",
  "Get data from the browser extension storage. Use 'keys' to retrieve specific keys, or omit to get all stored data.",
  {
    keys: z.array(z.string()).optional().describe("Array of storage keys to retrieve (omit for all data)"),
    storageArea: z.enum(["local", "sync", "session"]).optional().describe("Storage area to use (default: local)"),
  },
  async ({ keys, storageArea }) => {
    try {
      const result = await browserApi.getStorageData(keys, storageArea);
      
      if (Object.keys(result.data).length === 0) {
        return {
          content: [
            {
              type: "text",
              text: `No data found in ${result.storageArea} storage${keys ? ` for keys: ${keys.join(", ")}` : ""}`,
            },
          ],
        };
      }
      
      // Format the data as readable text
      const dataTexts = Object.entries(result.data).map(([key, value]) => {
        const valueStr = typeof value === "object" ? JSON.stringify(value) : String(value);
        return `${key}: ${valueStr}`;
      });
      
      return {
        content: [
          { type: "text", text: `Storage data (${result.storageArea}):` },
          ...dataTexts.map(text => ({ type: "text" as const, text })),
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "set-storage-data",
  "Set data in the browser extension storage. Data must be a non-empty object.",
  {
    data: z.record(z.string(), z.any()).describe("Data object to store (key-value pairs)"),
    storageArea: z.enum(["local", "sync", "session"]).optional().describe("Storage area to use (default: local)"),
  },
  async ({ data, storageArea }) => {
    try {
      const result = await browserApi.setStorageData(data, storageArea);
      
      return {
        content: [
          {
            type: "text",
            text: `Saved ${result.keys.length} key(s) to ${result.storageArea} storage:\n${result.keys.join(", ")}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

// ============ Phase 10: Bookmark Management Tools (5 tools) ============

mcpServer.tool(
  "create-bookmark",
  "Create a new bookmark in the browser. Requires URL and title. Optionally specify a parent folder ID.",
  {
    url: z.string().describe("URL of the bookmark"),
    title: z.string().describe("Title of the bookmark"),
    parentId: z.string().optional().describe("ID of the parent folder (omit for root)"),
  },
  async ({ url, title, parentId }) => {
    try {
      const result = await browserApi.createBookmark(url, title, parentId);
      return {
        content: [
          {
            type: "text",
            text: `Created bookmark: "${result.bookmark.title}"\nURL: ${result.bookmark.url}\nID: ${result.bookmark.id}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "get-bookmarks",
  "Get bookmarks by ID or retrieve the full bookmark tree. Omit ID to get all bookmarks.",
  {
    id: z.string().optional().describe("Bookmark ID to retrieve (omit for full tree)"),
  },
  async ({ id }) => {
    try {
      const result = await browserApi.getBookmarks(id);
      
      // Flatten the tree for display if it's the full tree
      const flattenBookmarks = (nodes: any[], depth = 0): string[] => {
        const results: string[] = [];
        for (const node of nodes) {
          const indent = "  ".repeat(depth);
          if (node.type === "folder") {
            results.push(`${indent}📁 ${node.title} (ID: ${node.id})`);
            if (node.children) {
              results.push(...flattenBookmarks(node.children, depth + 1));
            }
          } else {
            results.push(`${indent}🔖 ${node.title}\n${indent}   URL: ${node.url}`);
          }
        }
        return results;
      };

      if (result.bookmarks.length === 0) {
        return {
          content: [{ type: "text", text: "No bookmarks found" }],
        };
      }

      // Check if it's the full tree (first node is the root)
      const isFullTree = result.bookmarks.length > 0 && !id;
      
      let bookmarkTexts: string[];
      if (isFullTree) {
        bookmarkTexts = flattenBookmarks(result.bookmarks);
      } else {
        bookmarkTexts = result.bookmarks.map(b => 
          b.type === "folder" 
            ? `📁 ${b.title} (ID: ${b.id})`
            : `🔖 ${b.title}\n   URL: ${b.url}\n   ID: ${b.id}`
        );
      }

      return {
        content: [
          { type: "text", text: isFullTree ? "Full Bookmark Tree:" : "Bookmarks:" },
          ...bookmarkTexts.map(text => ({ type: "text" as const, text })),
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "search-bookmarks",
  "Search bookmarks by query string. Matches against bookmark titles and URLs.",
  {
    query: z.string().describe("Search query string"),
  },
  async ({ query }) => {
    try {
      const result = await browserApi.searchBookmarks(query);
      
      if (result.results.length === 0) {
        return {
          content: [
            { type: "text", text: `No bookmarks found matching "${query}"` },
          ],
        };
      }

      const resultTexts = result.results.map(b => 
        b.type === "folder"
          ? `📁 ${b.title} (ID: ${b.id})`
          : `🔖 ${b.title}\n   URL: ${b.url}\n   ID: ${b.id}`
      );

      return {
        content: [
          { type: "text", text: `Found ${result.results.length} bookmark(s) matching "${query}":` },
          ...resultTexts.map(text => ({ type: "text" as const, text })),
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "update-bookmark",
  "Update bookmark properties. At least one of title or URL is required.",
  {
    id: z.string().describe("ID of the bookmark to update"),
    title: z.string().optional().describe("New title for the bookmark"),
    url: z.string().optional().describe("New URL for the bookmark"),
  },
  async ({ id, title, url }) => {
    try {
      if (title === undefined && url === undefined) {
        return {
          content: [
            {
              type: "text",
              text: "Error: At least one of 'title' or 'url' is required",
              isError: true,
            },
          ],
        };
      }

      const result = await browserApi.updateBookmark(id, title, url);
      
      return {
        content: [
          {
            type: "text",
            text: `Updated bookmark ${result.id}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "delete-bookmark",
  "Delete a bookmark or folder. If deleting a folder, all children will also be deleted.",
  {
    id: z.string().describe("ID of the bookmark or folder to delete"),
  },
  async ({ id }) => {
    try {
      const result = await browserApi.deleteBookmark(id);
      
      return {
        content: [
          {
            type: "text",
            text: `Deleted bookmark ${result.id}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

// ============ Phase 11: Downloads Tools (4 tools) ============

mcpServer.tool(
  "start-download",
  "Start a download from a URL. Optionally specify filename, saveAs (shows save dialog), and conflictAction (uniquify, overwrite, or prompt).",
  {
    url: z.string().describe("URL to download"),
    filename: z.string().optional().describe("Suggested filename for the download"),
    saveAs: z.boolean().optional().describe("Show save dialog to let user choose location"),
    conflictAction: z.enum(["uniquify", "overwrite", "prompt"]).optional().describe("Action when file exists"),
  },
  async ({ url, filename, saveAs, conflictAction }) => {
    try {
      const result = await browserApi.startDownload(url, filename, saveAs, conflictAction);
      return {
        content: [
          {
            type: "text",
            text: `Started download:\nURL: ${result.download.url}\nFilename: ${result.download.filename}\nState: ${result.download.state}\nDownload ID: ${result.download.id}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "get-downloads",
  "Get downloads from the browser. Optionally filter by download ID or query (state, orderBy).",
  {
    downloadId: z.number().optional().describe("Specific download ID to retrieve"),
    query: z.object({
      state: z.enum(["in_progress", "interrupted", "complete"]).optional().describe("Filter by download state"),
      orderBy: z.string().optional().describe("Field to order by (e.g., 'startTime', '-startTime')"),
    }).optional().describe("Query options for filtering downloads"),
  },
  async ({ downloadId, query }) => {
    try {
      const result = await browserApi.getDownloads(downloadId, query);
      
      if (result.downloads.length === 0) {
        return {
          content: [
            { type: "text", text: "No downloads found" },
          ],
        };
      }

      const downloadTexts = result.downloads.map((d) => {
        const progress = d.totalBytes > 0 
          ? `${((d.bytesReceived / d.totalBytes) * 100).toFixed(1)}%`
          : `${d.bytesReceived} bytes`;
        return `ID: ${d.id} | ${d.filename}\nURL: ${d.url}\nState: ${d.state} | Progress: ${progress}`;
      });

      return {
        content: [
          { type: "text", text: `Downloads (${result.downloads.length}):` },
          ...downloadTexts.map(text => ({ type: "text" as const, text })),
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "cancel-download",
  "Cancel a download that is in progress. Only downloads with state 'in_progress' can be cancelled.",
  {
    downloadId: z.number().describe("ID of the download to cancel"),
  },
  async ({ downloadId }) => {
    try {
      const result = await browserApi.cancelDownload(downloadId);
      return {
        content: [
          {
            type: "text",
            text: `Cancelled download ${result.downloadId}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "open-download",
  "Open a downloaded file in the browser's download manager or the default application.",
  {
    downloadId: z.number().describe("ID of the download to open"),
  },
  async ({ downloadId }) => {
    try {
      const result = await browserApi.openDownload(downloadId);
      return {
        content: [
          {
            type: "text",
            text: `Opened download ${result.downloadId}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

// ============ Phase 12: Cookies Tools (3 tools) ============

mcpServer.tool(
  "get-cookies",
  "Get cookies for a URL with optional filters. Returns all cookies for the URL if no filters specified.",
  {
    url: z.string().describe("URL to get cookies for"),
    name: z.string().optional().describe("Filter by cookie name"),
    secure: z.boolean().optional().describe("Filter by secure flag"),
    httpOnly: z.boolean().optional().describe("Filter by httpOnly flag"),
    sameSite: z.enum(["no_restriction", "lax", "strict"]).optional().describe("Filter by sameSite attribute"),
  },
  async ({ url, name, secure, httpOnly, sameSite }) => {
    try {
      const result = await browserApi.getCookies(url, name, secure, httpOnly, sameSite);
      
      if (result.cookies.length === 0) {
        return {
          content: [
            { type: "text", text: `No cookies found for ${url}` },
          ],
        };
      }

      const cookieTexts = result.cookies.map((cookie) => {
        const expires = cookie.expirationDate 
          ? ` expires: ${new Date(cookie.expirationDate * 1000).toISOString()}`
          : "";
        return `${cookie.name}=${cookie.value} | domain: ${cookie.domain} | path: ${cookie.path} | secure: ${cookie.secure} | httpOnly: ${cookie.httpOnly} | sameSite: ${cookie.sameSite}${expires}`;
      });

      return {
        content: [
          { type: "text", text: `Cookies for ${url} (${result.cookies.length}):` },
          ...cookieTexts.map(text => ({ type: "text" as const, text })),
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "set-cookie",
  "Set a cookie with URL, name, and value. Optionally set expiration date, secure, httpOnly, sameSite, and path attributes.",
  {
    url: z.string().describe("URL the cookie belongs to"),
    name: z.string().describe("Name of the cookie"),
    value: z.string().describe("Value of the cookie"),
    expirationDate: z.number().optional().describe("Expiration date as Unix timestamp (seconds)"),
    secure: z.boolean().optional().describe("Cookie only sent over HTTPS"),
    httpOnly: z.boolean().optional().describe("Cookie inaccessible to JavaScript"),
    sameSite: z.enum(["no_restriction", "lax", "strict"]).optional().describe("SameSite attribute"),
    path: z.string().optional().describe("Cookie path"),
  },
  async ({ url, name, value, expirationDate, secure, httpOnly, sameSite, path }) => {
    try {
      const result = await browserApi.setCookie(url, name, value, expirationDate, secure, httpOnly, sameSite, path);
      return {
        content: [
          {
            type: "text",
            text: `Set cookie "${result.name}" for ${result.url}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "delete-cookie",
  "Delete a cookie by URL and name.",
  {
    url: z.string().describe("URL the cookie belongs to"),
    name: z.string().describe("Name of the cookie to delete"),
  },
  async ({ url, name }) => {
    try {
      const result = await browserApi.deleteCookie(url, name);
      return {
        content: [
          {
            type: "text",
            text: result.success
              ? `Deleted cookie "${result.name}" from ${result.url}`
              : `Cookie "${result.name}" not found for ${result.url}`,
          },
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

// ============ Phase 13: Content Extraction Tools (5 tools) ============

mcpServer.tool(
  "extract-tables",
  "Extract table data from web pages including headers, rows, and optional captions. Use optional CSS selector to target specific tables.",
  {
    tabId: z.number().describe("The ID of the tab to extract tables from"),
    selector: z.string().optional().describe("CSS selector to target specific tables (defaults to all tables)"),
  },
  async ({ tabId, selector }) => {
    try {
      const result = await browserApi.extractTables(tabId, selector);
      
      if (result.tables.length === 0) {
        return {
          content: [
            { type: "text", text: `No tables found${selector ? ` matching selector "${selector}"` : ""} in tab ${tabId}` },
          ],
        };
      }

      const tableTexts = result.tables.map((table, idx) => {
        const captionText = table.caption ? `\nCaption: ${table.caption}` : "";
        const headerText = table.headers.length > 0 ? `\nHeaders: ${table.headers.join(" | ")}` : "";
        const rowsText = table.rows.map(row => row.join(" | ")).join("\n");
        return `Table ${idx + 1}:${captionText}${headerText}\n${rowsText}`;
      });

      return {
        content: [
          { type: "text", text: `Found ${result.tables.length} table(s) in tab ${tabId}:` },
          ...tableTexts.map(text => ({ type: "text" as const, text })),
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "extract-forms",
  "Extract form structure and values including fields, names, types, values, labels, and action URL. Use optional CSS selector to target specific forms.",
  {
    tabId: z.number().describe("The ID of the tab to extract forms from"),
    selector: z.string().optional().describe("CSS selector to target specific forms (defaults to all forms)"),
  },
  async ({ tabId, selector }) => {
    try {
      const result = await browserApi.extractForms(tabId, selector);
      
      if (result.forms.length === 0) {
        return {
          content: [
            { type: "text", text: `No forms found${selector ? ` matching selector "${selector}"` : ""} in tab ${tabId}` },
          ],
        };
      }

      const formTexts = result.forms.map((form, idx) => {
        const actionText = form.action ? `\nAction: ${form.action}` : "";
        const methodText = form.method ? `\nMethod: ${form.method}` : "";
        const fieldsText = form.fields.map(field => {
          const labelText = field.label ? ` (label: ${field.label})` : "";
          const optionsText = field.options ? ` [options: ${field.options.map(o => o.label).join(", ")}]` : "";
          const valueText = field.value ? ` = "${field.value}"` : "";
          return `  - ${field.name}: ${field.type}${labelText}${optionsText}${valueText}`;
        }).join("\n");
        return `Form ${idx + 1}:${actionText}${methodText}\nFields:\n${fieldsText}`;
      });

      return {
        content: [
          { type: "text", text: `Found ${result.forms.length} form(s) in tab ${tabId}:` },
          ...formTexts.map(text => ({ type: "text" as const, text })),
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "extract-links",
  "Extract all links from a page or section including href, text, title, and external status. Use optional CSS selector to target specific containers.",
  {
    tabId: z.number().describe("The ID of the tab to extract links from"),
    selector: z.string().optional().describe("CSS selector to target specific container (defaults to all links)"),
  },
  async ({ tabId, selector }) => {
    try {
      const result = await browserApi.extractLinks(tabId, selector);
      
      if (result.links.length === 0) {
        return {
          content: [
            { type: "text", text: `No links found${selector ? ` matching selector "${selector}"` : ""} in tab ${tabId}` },
          ],
        };
      }

      const linkTexts = result.links.map((link, idx) => {
        const titleText = link.title ? ` (title: ${link.title})` : "";
        const externalText = link.isExternal ? " [external]" : "";
        return `${idx + 1}. ${link.text}${titleText}\n   ${link.href}${externalText}`;
      });

      return {
        content: [
          { type: "text", text: `Found ${result.links.length} link(s) in tab ${tabId}:` },
          ...linkTexts.map(text => ({ type: "text" as const, text })),
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "extract-images",
  "Extract image information including source, alt text, dimensions, and title. Use optional CSS selector to target specific image containers.",
  {
    tabId: z.number().describe("The ID of the tab to extract images from"),
    selector: z.string().optional().describe("CSS selector to target specific container (defaults to all images)"),
  },
  async ({ tabId, selector }) => {
    try {
      const result = await browserApi.extractImages(tabId, selector);
      
      if (result.images.length === 0) {
        return {
          content: [
            { type: "text", text: `No images found${selector ? ` matching selector "${selector}"` : ""} in tab ${tabId}` },
          ],
        };
      }

      const imageTexts = result.images.map((img, idx) => {
        const altText = img.alt ? `\n   alt: ${img.alt}` : "";
        const dimsText = (img.width || img.height) ? `\n   dimensions: ${img.width || "?"} x ${img.height || "?"}` : "";
        const titleText = img.title ? `\n   title: ${img.title}` : "";
        return `${idx + 1}. ${img.src}${altText}${dimsText}${titleText}`;
      });

      return {
        content: [
          { type: "text", text: `Found ${result.images.length} image(s) in tab ${tabId}:` },
          ...imageTexts.map(text => ({ type: "text" as const, text })),
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

mcpServer.tool(
  "extract-structured-data",
  "Extract JSON-LD and microdata (schema.org) structured data from web pages. Returns parsed structured data with type information.",
  {
    tabId: z.number().describe("The ID of the tab to extract structured data from"),
  },
  async ({ tabId }) => {
    try {
      const result = await browserApi.extractStructuredData(tabId);
      
      if (result.data.length === 0) {
        return {
          content: [
            { type: "text", text: `No structured data found in tab ${tabId}` },
          ],
        };
      }

      const dataTexts = result.data.map((item, idx) => {
        const typeText = `Type: ${item.type}`;
        const dataText = typeof item.data === "object" 
          ? JSON.stringify(item.data, null, 2)
          : String(item.data);
        return `${idx + 1}. ${typeText}\n${dataText}`;
      });

      return {
        content: [
          { type: "text", text: `Found ${result.data.length} structured data item(s) in tab ${tabId}:` },
          ...dataTexts.map(text => ({ type: "text" as const, text })),
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message || error}`,
            isError: true,
          },
        ],
      };
    }
  }
);

const browserApi = new BrowserAPI();
browserApi.init().catch((err) => {
  console.error("Browser API init error", err);
  process.exit(1);
});

const transport = new StdioServerTransport();
mcpServer.connect(transport).catch((err) => {
  console.error("MCP Server connection error", err);
  process.exit(1);
});

process.stdin.on("close", () => {
  browserApi.close();
  mcpServer.close();
  process.exit(0);
});
