import { MessageHandler } from "../message-handler";
import { WebsocketClient } from "../client";
import type { ServerMessageRequest } from "@browser-control-mcp/common";
import { ExtensionConfig } from "../extension-config";

// Mock the WebsocketClient
jest.mock("../client", () => {
  return {
    WebsocketClient: jest.fn().mockImplementation(() => {
      return {
        sendResourceToServer: jest.fn().mockResolvedValue(undefined),
        sendErrorToServer: jest.fn().mockResolvedValue(undefined),
      };
    }),
  };
});

describe("MessageHandler", () => {
  let messageHandler: MessageHandler;
  let mockClient: jest.Mocked<WebsocketClient>;

  beforeEach(() => {
    // Clear all mocks before each test
    jest.clearAllMocks();

    // Create a new instance of WebsocketClient and MessageHandler
    mockClient = new WebsocketClient(
      8080,
      "test-secret"
    ) as jest.Mocked<WebsocketClient>;
    messageHandler = new MessageHandler(mockClient);

    // Mock browser.storage.local.get to return default config
    const defaultConfig: ExtensionConfig = {
      secret: "test-secret",
      toolSettings: {
        "open-browser-tab": true,
        "close-browser-tabs": true,
        "get-list-of-open-tabs": true,
        "get-recent-browser-history": true,
        "get-tab-web-content": true,
        "reorder-browser-tabs": true,
        "find-highlight-in-browser-tab": true,
        // Window Management
        "create-browser-window": true,
        "get-window-list": true,
        "update-browser-window": true,
        "close-browser-window": true,
        "move-tab-to-window": true,
        // Bookmarks
        "create-bookmark": true,
        "get-bookmarks": true,
        "search-bookmarks": true,
        "update-bookmark": true,
        "delete-bookmark": true,
        // Downloads
        "start-download": true,
        "get-downloads": true,
        "cancel-download": true,
        "open-download": true,
        // Cookies
        "get-cookies": true,
        "set-cookie": true,
        "delete-cookie": true,
        // Scheduled Tasks
        "create-scheduled-task": true,
        "list-scheduled-tasks": true,
        "cancel-scheduled-task": true,
        // Storage
        "get-storage-data": true,
        "set-storage-data": true,
        // Advanced Tab Control
        "reload-browser-tab": true,
        "duplicate-browser-tab": true,
        "set-tab-zoom": true,
        "get-tab-zoom": true,
        "mute-browser-tab": true,
        "unmute-browser-tab": true,
        "navigate-tab-back": true,
        "navigate-tab-forward": true,
        "discard-browser-tab": true,
      },
      domainDenyList: [],
      ports: [8089],
      auditLog: [],
    };

    (browser.storage.local.get as jest.Mock).mockResolvedValue({
      config: defaultConfig,
    });
  });

  describe("handleDecodedMessage", () => {
    it("should throw an error if command is not allowed", async () => {
      // Arrange
      const configWithDisabledOpenTab: ExtensionConfig = {
        secret: "test-secret",
        toolSettings: {
          "open-browser-tab": false, // Disable open-tab command
          "close-browser-tabs": true,
          "get-list-of-open-tabs": true,
          "get-recent-browser-history": true,
          "get-tab-web-content": true,
          "reorder-browser-tabs": true,
          "find-highlight-in-browser-tab": true,
        },
        domainDenyList: [],
        ports: [8089],
        auditLog: [],
      };
      (browser.storage.local.get as jest.Mock).mockResolvedValue({
        config: configWithDisabledOpenTab,
      });

      const request: ServerMessageRequest = {
        cmd: "open-tab",
        url: "https://example.com",
        correlationId: "test-correlation-id",
      };

      // Act & Assert
      await expect(
        messageHandler.handleDecodedMessage(request)
      ).rejects.toThrow("Command 'open-tab' is disabled in extension settings");
    });

    describe("open-tab command", () => {
      it("should open a new tab and send the tab ID to the server", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "open-tab",
          url: "https://example.com",
          correlationId: "test-correlation-id",
        };

        const mockTab = { id: 123 };
        (browser.tabs.create as jest.Mock).mockResolvedValue(mockTab);

        // Act
        await messageHandler.handleDecodedMessage(request);

        // Assert
        expect(browser.tabs.create).toHaveBeenCalledWith({
          url: "https://example.com",
        });
        expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
          resource: "opened-tab-id",
          correlationId: "test-correlation-id",
          tabId: 123,
        });
      });

      it("should throw an error if URL does not start with https://", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "open-tab",
          url: "http://example.com",
          correlationId: "test-correlation-id",
        };

        // Act & Assert
        await expect(
          messageHandler.handleDecodedMessage(request)
        ).rejects.toThrow("Invalid URL");
        expect(browser.tabs.create).not.toHaveBeenCalled();
      });

      it("should throw an error if domain is in deny list", async () => {
        // Arrange
        const configWithDenyList: ExtensionConfig = {
          secret: "test-secret",
          toolSettings: {
            "open-browser-tab": true,
            "close-browser-tabs": true,
            "get-list-of-open-tabs": true,
            "get-recent-browser-history": true,
            "get-tab-web-content": true,
            "reorder-browser-tabs": true,
            "find-highlight-in-browser-tab": true,
          },
          domainDenyList: ["example.com", "another.com"],
          ports: [8089],
          auditLog: [],
        };
        (browser.storage.local.get as jest.Mock).mockResolvedValue({
          config: configWithDenyList,
        });

        const request: ServerMessageRequest = {
          cmd: "open-tab",
          url: "https://example.com",
          correlationId: "test-correlation-id",
        };

        // Act & Assert
        await expect(
          messageHandler.handleDecodedMessage(request)
        ).rejects.toThrow("Domain in user defined deny list");
        expect(browser.tabs.create).not.toHaveBeenCalled();
      });

      it("should open a new tab in the domain is not in the deny list", async () => {
        // Arrange
        const configWithDenyList: ExtensionConfig = {
          secret: "test-secret",
          toolSettings: {
            "open-browser-tab": true,
            "close-browser-tabs": true,
            "get-list-of-open-tabs": true,
            "get-recent-browser-history": true,
            "get-tab-web-content": true,
            "reorder-browser-tabs": true,
            "find-highlight-in-browser-tab": true,
          },
          domainDenyList: ["example.com", "another.com"],
          ports: [8089],
          auditLog: [],
        };
        (browser.storage.local.get as jest.Mock).mockResolvedValue({
          config: configWithDenyList,
        });

        const request: ServerMessageRequest = {
          cmd: "open-tab",
          url: "https://allowed.com",
          correlationId: "test-correlation-id",
        };

        const mockTab = { id: 123 };
        (browser.tabs.create as jest.Mock).mockResolvedValue(mockTab);

        // Act
        await messageHandler.handleDecodedMessage(request);

        // Assert
        expect(browser.tabs.create).toHaveBeenCalledWith({
          url: "https://allowed.com",
        });
        expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
          resource: "opened-tab-id",
          correlationId: "test-correlation-id",
          tabId: 123,
        });
      });
    });

    describe("close-tabs command", () => {
      it("should close tabs and send confirmation to the server", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "close-tabs",
          tabIds: [123, 456],
          correlationId: "test-correlation-id",
        };

        (browser.tabs.remove as jest.Mock).mockResolvedValue(undefined);

        // Act
        await messageHandler.handleDecodedMessage(request);

        // Assert
        expect(browser.tabs.remove).toHaveBeenCalledWith([123, 456]);
        expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
          resource: "tabs-closed",
          correlationId: "test-correlation-id",
        });
      });
    });

    describe("get-tab-list command", () => {
      it("should get tabs and send them to the server", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "get-tab-list",
          correlationId: "test-correlation-id",
        };

        const mockTabs = [{ id: 123, url: "https://example.com" }];
        (browser.tabs.query as jest.Mock).mockResolvedValue(mockTabs);

        // Act
        await messageHandler.handleDecodedMessage(request);

        // Assert
        expect(browser.tabs.query).toHaveBeenCalledWith({});
        expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
          resource: "tabs",
          correlationId: "test-correlation-id",
          tabs: mockTabs,
        });
      });
    });

    describe("get-browser-recent-history command", () => {
      it("should get history items and send them to the server", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "get-browser-recent-history",
          searchQuery: "test",
          correlationId: "test-correlation-id",
        };

        const mockHistoryItems = [
          { url: "https://example.com", title: "Example" },
          { url: "https://test.com", title: "Test" },
        ];
        (browser.history.search as jest.Mock).mockResolvedValue(
          mockHistoryItems
        );

        // Act
        await messageHandler.handleDecodedMessage(request);

        // Assert
        expect(browser.history.search).toHaveBeenCalledWith({
          text: "test",
          maxResults: 200,
          startTime: 0,
        });
        expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
          resource: "history",
          correlationId: "test-correlation-id",
          historyItems: mockHistoryItems,
        });
      });

      it("should use empty string for search query if not provided", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "get-browser-recent-history",
          correlationId: "test-correlation-id",
        };

        const mockHistoryItems = [
          { url: "https://example.com", title: "Example" },
        ];
        (browser.history.search as jest.Mock).mockResolvedValue(
          mockHistoryItems
        );

        // Act
        await messageHandler.handleDecodedMessage(request);

        // Assert
        expect(browser.history.search).toHaveBeenCalledWith({
          text: "",
          maxResults: 200,
          startTime: 0,
        });
      });

      it("should filter out history items without URLs", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "get-browser-recent-history",
          correlationId: "test-correlation-id",
        };

        const mockHistoryItems = [
          { url: "https://example.com", title: "Example" },
          { title: "No URL" }, // This should be filtered out
        ];
        (browser.history.search as jest.Mock).mockResolvedValue(
          mockHistoryItems
        );

        // Act
        await messageHandler.handleDecodedMessage(request);

        // Assert
        expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
          resource: "history",
          correlationId: "test-correlation-id",
          historyItems: [{ url: "https://example.com", title: "Example" }],
        });
      });
    });

    describe("get-tab-content command", () => {
      it("should get tab content and send it to the server", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "get-tab-content",
          tabId: 123,
          correlationId: "test-correlation-id",
        };

        const mockTab = { id: 123, url: "https://example.com" };
        (browser.tabs.get as jest.Mock).mockResolvedValue(mockTab);
        (browser.permissions.contains as jest.Mock).mockResolvedValue(true);

        const mockScriptResult = [
          {
            links: [{ url: "https://example.com/page", text: "Page" }],
            fullText: "Page content",
            isTruncated: false,
            totalLength: 12,
          },
        ];
        (browser.tabs.executeScript as jest.Mock).mockResolvedValue(
          mockScriptResult
        );

        // Act
        await messageHandler.handleDecodedMessage(request);

        // Assert
        expect(browser.tabs.get).toHaveBeenCalledWith(123);
        expect(browser.permissions.contains).toHaveBeenCalledWith({
          origins: ["https://example.com/*"],
        });
        expect(browser.tabs.executeScript).toHaveBeenCalled();
        expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
          resource: "tab-content",
          tabId: 123,
          correlationId: "test-correlation-id",
          isTruncated: false,
          fullText: "Page content",
          links: [{ url: "https://example.com/page", text: "Page" }],
          totalLength: 12,
        });
      });

      it("should throw an error if tab URL domain is in deny list", async () => {
        // Arrange
        const configWithDenyList: ExtensionConfig = {
          secret: "test-secret",
          toolSettings: {
            "open-browser-tab": true,
            "close-browser-tabs": true,
            "get-list-of-open-tabs": true,
            "get-recent-browser-history": true,
            "get-tab-web-content": true,
            "reorder-browser-tabs": true,
            "find-highlight-in-browser-tab": true,
          },
          domainDenyList: ["example.com"], // Add example.com to deny list
          ports: [8089],
          auditLog: [],
        };
        (browser.storage.local.get as jest.Mock).mockResolvedValue({
          config: configWithDenyList,
        });

        const request: ServerMessageRequest = {
          cmd: "get-tab-content",
          tabId: 123,
          correlationId: "test-correlation-id",
        };

        const mockTab = { id: 123, url: "https://example.com" };
        (browser.tabs.get as jest.Mock).mockResolvedValue(mockTab);

        // Act & Assert
        await expect(
          messageHandler.handleDecodedMessage(request)
        ).rejects.toThrow("Domain in tab URL is in the deny list");
        expect(browser.tabs.executeScript).not.toHaveBeenCalled();
      });

      it("should throw an error if permissions are denied", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "get-tab-content",
          tabId: 123,
          correlationId: "test-correlation-id",
        };

        const mockTab = { id: 123, url: "https://example.com" };
        (browser.tabs.get as jest.Mock).mockResolvedValue(mockTab);
        (browser.permissions.contains as jest.Mock).mockResolvedValue(false);

        // Act & Assert
        await expect(
          messageHandler.handleDecodedMessage(request)
        ).rejects.toThrow();
        expect(browser.tabs.executeScript).not.toHaveBeenCalled();
      });
    });

    describe("reorder-tabs command", () => {
      it("should reorder tabs and send confirmation to the server", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "reorder-tabs",
          tabOrder: [123, 456, 789],
          correlationId: "test-correlation-id",
        };

        (browser.tabs.move as jest.Mock).mockResolvedValue(undefined);

        // Act
        await messageHandler.handleDecodedMessage(request);

        // Assert
        expect(browser.tabs.move).toHaveBeenCalledTimes(3);
        expect(browser.tabs.move).toHaveBeenNthCalledWith(1, 123, { index: 0 });
        expect(browser.tabs.move).toHaveBeenNthCalledWith(2, 456, { index: 1 });
        expect(browser.tabs.move).toHaveBeenNthCalledWith(3, 789, { index: 2 });
        expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
          resource: "tabs-reordered",
          correlationId: "test-correlation-id",
          tabOrder: [123, 456, 789],
        });
      });
    });

    describe("find-highlight command", () => {
      it("should find and highlight text in a tab", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "find-highlight",
          tabId: 123,
          queryPhrase: "test",
          correlationId: "test-correlation-id",
        };

        const mockFindResults = { count: 5 };
        (browser.find.find as jest.Mock).mockResolvedValue(mockFindResults);
        (browser.tabs.update as jest.Mock).mockResolvedValue(undefined);
        (browser.permissions.contains as jest.Mock).mockResolvedValue(true);

        // Act
        await messageHandler.handleDecodedMessage(request);

        // Assert
        expect(browser.find.find).toHaveBeenCalledWith("test", {
          tabId: 123,
          caseSensitive: true,
        });
        expect(browser.tabs.update).toHaveBeenCalledWith(123, { active: true });
        expect(browser.find.highlightResults).toHaveBeenCalledWith({
          tabId: 123,
        });
        expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
          resource: "find-highlight-result",
          correlationId: "test-correlation-id",
          noOfResults: 5,
        });
      });

      it("should not highlight or activate tab if no results found", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "find-highlight",
          tabId: 123,
          queryPhrase: "test",
          correlationId: "test-correlation-id",
        };

        const mockFindResults = { count: 0 };
        const mockTab = { id: 123, url: "https://example.com" };
        (browser.tabs.get as jest.Mock).mockResolvedValue(mockTab);
        (browser.find.find as jest.Mock).mockResolvedValue(mockFindResults);
        (browser.permissions.contains as jest.Mock).mockResolvedValue(true);

        // Act
        await messageHandler.handleDecodedMessage(request);

        // Assert
        expect(browser.tabs.update).not.toHaveBeenCalled();
        expect(browser.find.highlightResults).not.toHaveBeenCalled();
        expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
          resource: "find-highlight-result",
          correlationId: "test-correlation-id",
          noOfResults: 0,
        });
      });

      it("should throw an error if permissions are denied", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "find-highlight",
          tabId: 123,
          queryPhrase: "test",
          correlationId: "test-correlation-id",
        };

        const mockTab = { id: 123, url: "https://example.com" };
        (browser.tabs.get as jest.Mock).mockResolvedValue(mockTab);
        (browser.permissions.contains as jest.Mock).mockResolvedValue(false);

        // Act & Assert
        await expect(
          messageHandler.handleDecodedMessage(request)
        ).rejects.toThrow();
        expect(browser.find.find).not.toHaveBeenCalled();
      });
    });

    // ============================================
    // Window Management Tests
    // ============================================
    describe("Window Management", () => {
      describe("create-window command", () => {
        it("should create a new window with URL", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "create-window",
            url: ["https://example.com"],
            width: 800,
            height: 600,
            correlationId: "test-correlation-id",
          };

          const mockWindow = { id: 1 };
          (browser.windows.create as jest.Mock).mockResolvedValue(mockWindow);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.windows.create).toHaveBeenCalledWith({
            url: ["https://example.com"],
            width: 800,
            height: 600,
          });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "window-created",
            correlationId: "test-correlation-id",
            windowId: 1,
          });
        });

        it("should throw an error if URL does not start with https://", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "create-window",
            url: ["http://example.com"],
            correlationId: "test-correlation-id",
          };

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("Invalid URL");
          expect(browser.windows.create).not.toHaveBeenCalled();
        });

        it("should throw an error if domain is in deny list", async () => {
          // Arrange
          const configWithDenyList: ExtensionConfig = {
            secret: "test-secret",
            toolSettings: {
              "create-browser-window": true,
            },
            domainDenyList: ["example.com"],
            ports: [8089],
            auditLog: [],
          };
          (browser.storage.local.get as jest.Mock).mockResolvedValue({
            config: configWithDenyList,
          });

          const request: ServerMessageRequest = {
            cmd: "create-window",
            url: ["https://example.com"],
            correlationId: "test-correlation-id",
          };

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("Domain in user defined deny list");
          expect(browser.windows.create).not.toHaveBeenCalled();
        });
      });

      describe("get-window-list command", () => {
        it("should get window list and send to server", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "get-window-list",
            correlationId: "test-correlation-id",
          };

          const mockWindows = [
            { id: 1, title: "Window 1", url: "https://example.com", focused: true },
            { id: 2, title: "Window 2", url: "https://test.com", focused: false },
          ];
          (browser.windows.getAll as jest.Mock).mockResolvedValue(mockWindows);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.windows.getAll).toHaveBeenCalledWith({});
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "window-list",
            correlationId: "test-correlation-id",
            windows: mockWindows,
          });
        });
      });

      describe("update-window command", () => {
        it("should update window properties", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "update-window",
            windowId: 1,
            width: 1024,
            height: 768,
            correlationId: "test-correlation-id",
          };

          const mockWindow = { id: 1 };
          (browser.windows.get as jest.Mock).mockResolvedValue(mockWindow);
          (browser.windows.update as jest.Mock).mockResolvedValue(mockWindow);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.windows.update).toHaveBeenCalledWith(1, {
            width: 1024,
            height: 768,
          });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "window-updated",
            correlationId: "test-correlation-id",
            windowId: 1,
          });
        });

        it("should throw error if window not found", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "update-window",
            windowId: 999,
            width: 1024,
            correlationId: "test-correlation-id",
          };

          (browser.windows.get as jest.Mock).mockRejectedValue(
            new Error("Window not found")
          );

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("Window 999 not found");
        });
      });

      describe("close-window command", () => {
        it("should close a window", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "close-window",
            windowId: 1,
            correlationId: "test-correlation-id",
          };

          // Multiple windows exist
          (browser.windows.getAll as jest.Mock).mockResolvedValue([
            { id: 1 },
            { id: 2 },
          ]);
          (browser.windows.get as jest.Mock).mockResolvedValue({ id: 1 });
          (browser.windows.remove as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.windows.remove).toHaveBeenCalledWith(1);
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "window-closed",
            correlationId: "test-correlation-id",
            windowId: 1,
          });
        });

        it("should throw error if trying to close last window", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "close-window",
            windowId: 1,
            correlationId: "test-correlation-id",
          };

          // Only one window exists
          (browser.windows.getAll as jest.Mock).mockResolvedValue([{ id: 1 }]);

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("Cannot close the last browser window");
        });
      });

      describe("move-tab-to-window command", () => {
        it("should move tab to another window", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "move-tab-to-window",
            tabId: 123,
            windowId: 1,
            correlationId: "test-correlation-id",
          };

          (browser.tabs.get as jest.Mock).mockResolvedValue({ id: 123 });
          (browser.windows.get as jest.Mock).mockResolvedValue({ id: 1 });
          (browser.tabs.move as jest.Mock).mockResolvedValue({ id: 123 });

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.tabs.move).toHaveBeenCalledWith(123, {
            windowId: 1,
            index: -1,
          });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "tab-moved-to-window",
            correlationId: "test-correlation-id",
            tabId: 123,
            windowId: 1,
          });
        });

        it("should throw error if tab not found", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "move-tab-to-window",
            tabId: 999,
            windowId: 1,
            correlationId: "test-correlation-id",
          };

          (browser.tabs.get as jest.Mock).mockRejectedValue(
            new Error("Tab not found")
          );

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("Tab 999 not found");
        });
      });
    });

    // ============================================
    // Bookmark Management Tests
    // ============================================
    describe("Bookmark Management", () => {
      describe("create-bookmark command", () => {
        it("should create a bookmark", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "create-bookmark",
            url: "https://example.com",
            title: "Example Site",
            correlationId: "test-correlation-id",
          };

          const mockBookmark = {
            id: "bookmark-1",
            title: "Example Site",
            url: "https://example.com",
            parentId: "root",
          };
          (browser.bookmarks.create as jest.Mock).mockResolvedValue(mockBookmark);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.bookmarks.create).toHaveBeenCalledWith({
            title: "Example Site",
            url: "https://example.com",
          });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "bookmark-created",
            correlationId: "test-correlation-id",
            bookmark: mockBookmark,
          });
        });

        it("should throw error if URL is missing", async () => {
          // Arrange
          const request = {
            cmd: "create-bookmark",
            url: "",
            title: "Example Site",
            correlationId: "test-correlation-id",
          } as unknown as ServerMessageRequest;

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("URL is required");
        });

        it("should throw error if title is missing", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "create-bookmark",
            url: "https://example.com",
            title: "",
            correlationId: "test-correlation-id",
          };

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("Title is required");
        });
      });

      describe("get-bookmarks command", () => {
        it("should get bookmarks by ID", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "get-bookmarks",
            id: "bookmark-1",
            correlationId: "test-correlation-id",
          };

          const mockBookmarks = [
            { id: "bookmark-1", title: "Example", url: "https://example.com" },
          ];
          (browser.bookmarks.get as jest.Mock).mockResolvedValue(mockBookmarks);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.bookmarks.get).toHaveBeenCalledWith("bookmark-1");
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "bookmarks-retrieved",
            correlationId: "test-correlation-id",
            bookmarks: mockBookmarks,
          });
        });

        it("should get full bookmark tree when no ID provided", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "get-bookmarks",
            correlationId: "test-correlation-id",
          };

          const mockTree = [
            {
              id: "root",
              title: "Bookmarks",
              children: [
                { id: "bookmark-1", title: "Example", url: "https://example.com" },
              ],
            },
          ];
          (browser.bookmarks.getTree as jest.Mock).mockResolvedValue(mockTree);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.bookmarks.getTree).toHaveBeenCalled();
        });
      });

      describe("search-bookmarks command", () => {
        it("should search bookmarks", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "search-bookmarks",
            query: "example",
            correlationId: "test-correlation-id",
          };

          const mockResults = [
            { id: "bookmark-1", title: "Example Site", url: "https://example.com" },
          ];
          (browser.bookmarks.search as jest.Mock).mockResolvedValue(mockResults);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.bookmarks.search).toHaveBeenCalledWith("example");
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "bookmarks-search-results",
            correlationId: "test-correlation-id",
            query: "example",
            results: mockResults,
          });
        });

        it("should throw error if query is missing", async () => {
          // Arrange
          const request = {
            cmd: "search-bookmarks",
            query: "",
            correlationId: "test-correlation-id",
          } as unknown as ServerMessageRequest;

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("Query is required");
        });
      });

      describe("update-bookmark command", () => {
        it("should update a bookmark", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "update-bookmark",
            id: "bookmark-1",
            title: "New Title",
            url: "https://new-url.com",
            correlationId: "test-correlation-id",
          };

          (browser.bookmarks.update as jest.Mock).mockResolvedValue({});

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.bookmarks.update).toHaveBeenCalledWith("bookmark-1", {
            title: "New Title",
            url: "https://new-url.com",
          });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "bookmark-updated",
            correlationId: "test-correlation-id",
            id: "bookmark-1",
          });
        });
      });

      describe("delete-bookmark command", () => {
        it("should delete a bookmark", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "delete-bookmark",
            id: "bookmark-1",
            correlationId: "test-correlation-id",
          };

          (browser.bookmarks.get as jest.Mock).mockResolvedValue([
            { id: "bookmark-1", type: "bookmark" },
          ]);
          (browser.bookmarks.remove as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.bookmarks.remove).toHaveBeenCalledWith("bookmark-1");
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "bookmark-deleted",
            correlationId: "test-correlation-id",
            id: "bookmark-1",
          });
        });

        it("should delete a folder with removeTree", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "delete-bookmark",
            id: "folder-1",
            correlationId: "test-correlation-id",
          };

          (browser.bookmarks.get as jest.Mock).mockResolvedValue([
            { id: "folder-1", type: "folder" },
          ]);
          (browser.bookmarks.removeTree as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.bookmarks.removeTree).toHaveBeenCalledWith("folder-1");
        });
      });
    });

    // ============================================
    // Download Management Tests
    // ============================================
    describe("Download Management", () => {
      describe("start-download command", () => {
        it("should start a download", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "start-download",
            url: "https://example.com/file.pdf",
            filename: "file.pdf",
            correlationId: "test-correlation-id",
          };

          (browser.downloads.download as jest.Mock).mockResolvedValue(1);
          (browser.downloads.search as jest.Mock).mockResolvedValue([
            {
              id: 1,
              url: "https://example.com/file.pdf",
              filename: "file.pdf",
              state: "in_progress",
              bytesReceived: 0,
              totalBytes: 1000,
              startTime: "2024-01-01",
              exists: true,
            },
          ]);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.downloads.download).toHaveBeenCalledWith({
            url: "https://example.com/file.pdf",
            filename: "file.pdf",
          });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "download-started",
            correlationId: "test-correlation-id",
            download: expect.any(Object),
          });
        });

        it("should throw error if URL is missing", async () => {
          // Arrange
          const request = {
            cmd: "start-download",
            url: "",
            correlationId: "test-correlation-id",
          } as unknown as ServerMessageRequest;

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("URL is required");
        });
      });

      describe("get-downloads command", () => {
        it("should get downloads", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "get-downloads",
            correlationId: "test-correlation-id",
          };

          const mockDownloads = [
            {
              id: 1,
              url: "https://example.com/file.pdf",
              filename: "file.pdf",
              state: "complete",
              bytesReceived: 1000,
              totalBytes: 2000,
              startTime: "2024-01-01",
              endTime: "2024-01-02",
              exists: true,
            },
          ];
          (browser.downloads.search as jest.Mock).mockResolvedValue(mockDownloads);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.downloads.search).toHaveBeenCalledWith({});
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "downloads-retrieved",
            correlationId: "test-correlation-id",
            downloads: mockDownloads,
          });
        });

        it("should get specific download by ID", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "get-downloads",
            downloadId: 1,
            correlationId: "test-correlation-id",
          };

          const mockDownloads = [
            {
              id: 1,
              url: "https://example.com/file.pdf",
              state: "complete",
            },
          ];
          (browser.downloads.search as jest.Mock).mockResolvedValue(mockDownloads);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.downloads.search).toHaveBeenCalledWith({ id: 1 });
        });
      });

      describe("cancel-download command", () => {
        it("should cancel a download", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "cancel-download",
            downloadId: 1,
            correlationId: "test-correlation-id",
          };

          (browser.downloads.search as jest.Mock).mockResolvedValue([
            { id: 1, state: "in_progress" },
          ]);
          (browser.downloads.cancel as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.downloads.cancel).toHaveBeenCalledWith(1);
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "download-cancelled",
            correlationId: "test-correlation-id",
            downloadId: 1,
            success: true,
          });
        });

        it("should throw error if download not in progress", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "cancel-download",
            downloadId: 1,
            correlationId: "test-correlation-id",
          };

          (browser.downloads.search as jest.Mock).mockResolvedValue([
            { id: 1, state: "complete" },
          ]);

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow('Download state is "complete"');
        });
      });

      describe("open-download command", () => {
        it("should open a download", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "open-download",
            downloadId: 1,
            correlationId: "test-correlation-id",
          };

          (browser.downloads.search as jest.Mock).mockResolvedValue([
            { id: 1, state: "complete", exists: true },
          ]);
          (browser.downloads.open as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.downloads.open).toHaveBeenCalledWith(1);
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "download-opened",
            correlationId: "test-correlation-id",
            downloadId: 1,
          });
        });

        it("should throw error if file no longer exists", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "open-download",
            downloadId: 1,
            correlationId: "test-correlation-id",
          };

          (browser.downloads.search as jest.Mock).mockResolvedValue([
            { id: 1, state: "complete", exists: false },
          ]);

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("file no longer exists");
        });
      });
    });

    // ============================================
    // Cookie Management Tests
    // ============================================
    describe("Cookie Management", () => {
      describe("get-cookies command", () => {
        it("should get cookies for URL", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "get-cookies",
            url: "https://example.com",
            correlationId: "test-correlation-id",
          };

          const mockCookies = [
            {
              name: "session",
              value: "abc123",
              domain: "example.com",
              path: "/",
              secure: true,
              httpOnly: false,
              sameSite: "lax",
            },
          ];
          (browser.cookies.getAll as jest.Mock).mockResolvedValue(mockCookies);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.cookies.getAll).toHaveBeenCalledWith({
            url: "https://example.com",
          });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "cookies-retrieved",
            correlationId: "test-correlation-id",
            url: "https://example.com",
            cookies: mockCookies,
          });
        });

        it("should throw error if URL is missing", async () => {
          // Arrange
          const request = {
            cmd: "get-cookies",
            url: "",
            correlationId: "test-correlation-id",
          } as unknown as ServerMessageRequest;

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("URL is required");
        });
      });

      describe("set-cookie command", () => {
        it("should set a cookie", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "set-cookie",
            url: "https://example.com",
            name: "session",
            value: "abc123",
            correlationId: "test-correlation-id",
          };

          const mockCookie = {
            name: "session",
            value: "abc123",
            domain: "example.com",
          };
          (browser.cookies.set as jest.Mock).mockResolvedValue(mockCookie);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.cookies.set).toHaveBeenCalledWith({
            url: "https://example.com",
            name: "session",
            value: "abc123",
          });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "cookie-set",
            correlationId: "test-correlation-id",
            url: "https://example.com",
            name: "session",
            value: "abc123",
          });
        });
      });

      describe("delete-cookie command", () => {
        it("should delete a cookie", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "delete-cookie",
            url: "https://example.com",
            name: "session",
            correlationId: "test-correlation-id",
          };

          (browser.cookies.remove as jest.Mock).mockResolvedValue(true);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.cookies.remove).toHaveBeenCalledWith({
            url: "https://example.com",
            name: "session",
          });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "cookie-deleted",
            correlationId: "test-correlation-id",
            url: "https://example.com",
            name: "session",
            success: true,
          });
        });
      });
    });

    // ============================================
    // Scheduled Tasks Tests
    // ============================================
    describe("Scheduled Tasks", () => {
      describe("create-scheduled-task command", () => {
        it("should create a scheduled task", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "create-scheduled-task",
            name: "my-task",
            delayInMinutes: 5,
            correlationId: "test-correlation-id",
          };

          (browser.alarms.get as jest.Mock).mockResolvedValue(null);
          (browser.alarms.create as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.alarms.create).toHaveBeenCalledWith("my-task", {
            delayInMinutes: 5,
          });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "scheduled-task-created",
            correlationId: "test-correlation-id",
            name: "my-task",
            scheduledTime: expect.any(Number),
            periodInMinutes: undefined,
          });
        });

        it("should throw error if task name already exists", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "create-scheduled-task",
            name: "existing-task",
            delayInMinutes: 5,
            correlationId: "test-correlation-id",
          };

          (browser.alarms.get as jest.Mock).mockResolvedValue({ name: "existing-task" });

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("already exists");
        });

        it("should throw error if no timing provided", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "create-scheduled-task",
            name: "my-task",
            correlationId: "test-correlation-id",
          };

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("At least one of 'delayInMinutes' or 'when' is required");
        });
      });

      describe("list-scheduled-tasks command", () => {
        it("should list scheduled tasks", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "list-scheduled-tasks",
            correlationId: "test-correlation-id",
          };

          const mockAlarms = [
            { name: "task-1", scheduledTime: Date.now(), periodInMinutes: 10 },
            { name: "task-2", scheduledTime: Date.now() + 60000 },
          ];
          (browser.alarms.getAll as jest.Mock).mockResolvedValue(mockAlarms);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.alarms.getAll).toHaveBeenCalled();
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "scheduled-tasks-list",
            correlationId: "test-correlation-id",
            tasks: expect.any(Array),
          });
        });
      });

      describe("cancel-scheduled-task command", () => {
        it("should cancel a scheduled task", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "cancel-scheduled-task",
            name: "my-task",
            correlationId: "test-correlation-id",
          };

          (browser.alarms.get as jest.Mock).mockResolvedValue({ name: "my-task" });
          (browser.alarms.clear as jest.Mock).mockResolvedValue(true);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.alarms.clear).toHaveBeenCalledWith("my-task");
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "scheduled-task-cancelled",
            correlationId: "test-correlation-id",
            name: "my-task",
            success: true,
          });
        });

        it("should throw error if task not found", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "cancel-scheduled-task",
            name: "non-existent-task",
            correlationId: "test-correlation-id",
          };

          (browser.alarms.get as jest.Mock).mockResolvedValue(null);

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("not found");
        });
      });
    });

    // ============================================
    // Storage Management Tests
    // ============================================
    describe("Storage Management", () => {
      describe("get-storage-data command", () => {
        it("should get storage data", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "get-storage-data",
            correlationId: "test-correlation-id",
          };

          (browser.storage.local.get as jest.Mock).mockResolvedValue({
            key1: "value1",
            key2: "value2",
          });

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.storage.local.get).toHaveBeenCalledWith(null);
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "storage-data-retrieved",
            correlationId: "test-correlation-id",
            data: { key1: "value1", key2: "value2" },
            storageArea: "local",
          });
        });

        it("should get specific keys from storage", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "get-storage-data",
            keys: ["key1"],
            correlationId: "test-correlation-id",
          };

          (browser.storage.local.get as jest.Mock).mockResolvedValue({
            key1: "value1",
          });

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.storage.local.get).toHaveBeenCalledWith(["key1"]);
        });
      });

      describe("set-storage-data command", () => {
        it("should set storage data", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "set-storage-data",
            data: { key1: "value1", key2: "value2" },
            correlationId: "test-correlation-id",
          };

          (browser.storage.local.set as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.storage.local.set).toHaveBeenCalledWith({
            key1: "value1",
            key2: "value2",
          });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "storage-data-set",
            correlationId: "test-correlation-id",
            keys: ["key1", "key2"],
            storageArea: "local",
          });
        });

        it("should throw error if data is empty", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "set-storage-data",
            data: {},
            correlationId: "test-correlation-id",
          };

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("must be a non-empty object");
        });
      });
    });

    // ============================================
    // Advanced Tab Control Tests
    // ============================================
    describe("Advanced Tab Control", () => {
      describe("reload-tab command", () => {
        it("should reload a tab", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "reload-tab",
            tabId: 123,
            correlationId: "test-correlation-id",
          };

          (browser.tabs.get as jest.Mock).mockResolvedValue({ id: 123 });
          (browser.tabs.reload as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.tabs.reload).toHaveBeenCalledWith(123, {
            bypassCache: false,
          });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "tab-reloaded",
            correlationId: "test-correlation-id",
            success: true,
          });
        });

        it("should reload tab with cache bypass", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "reload-tab",
            tabId: 123,
            bypassCache: true,
            correlationId: "test-correlation-id",
          };

          (browser.tabs.get as jest.Mock).mockResolvedValue({ id: 123 });
          (browser.tabs.reload as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.tabs.reload).toHaveBeenCalledWith(123, {
            bypassCache: true,
          });
        });

        it("should throw error if tab not found", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "reload-tab",
            tabId: 999,
            correlationId: "test-correlation-id",
          };

          (browser.tabs.get as jest.Mock).mockRejectedValue(
            new Error("Tab not found")
          );

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("Tab 999 not found");
        });
      });

      describe("duplicate-tab command", () => {
        it("should duplicate a tab", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "duplicate-tab",
            tabId: 123,
            correlationId: "test-correlation-id",
          };

          (browser.tabs.get as jest.Mock).mockResolvedValue({ id: 123 });
          (browser.tabs.duplicate as jest.Mock).mockResolvedValue({ id: 456 });

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.tabs.duplicate).toHaveBeenCalledWith(123);
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "tab-duplicated",
            correlationId: "test-correlation-id",
            newTabId: 456,
          });
        });
      });

      describe("set-tab-zoom command", () => {
        it("should set tab zoom", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "set-tab-zoom",
            tabId: 123,
            zoomFactor: 1.5,
            correlationId: "test-correlation-id",
          };

          (browser.tabs.get as jest.Mock).mockResolvedValue({ id: 123 });
          (browser.tabs.setZoom as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.tabs.setZoom).toHaveBeenCalledWith(123, 1.5);
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "tab-zoom-set",
            correlationId: "test-correlation-id",
            zoomFactor: 1.5,
          });
        });

        it("should throw error for invalid zoom factor", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "set-tab-zoom",
            tabId: 123,
            zoomFactor: 10, // Too high
            correlationId: "test-correlation-id",
          };

          (browser.tabs.get as jest.Mock).mockResolvedValue({ id: 123 });

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("Invalid zoom factor");
        });
      });

      describe("mute-tab and unmute-tab commands", () => {
        it("should mute a tab", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "mute-tab",
            tabId: 123,
            correlationId: "test-correlation-id",
          };

          (browser.tabs.get as jest.Mock).mockResolvedValue({ id: 123 });
          (browser.tabs.update as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.tabs.update).toHaveBeenCalledWith(123, { muted: true });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "tab-muted",
            correlationId: "test-correlation-id",
            success: true,
          });
        });

        it("should unmute a tab", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "unmute-tab",
            tabId: 123,
            correlationId: "test-correlation-id",
          };

          (browser.tabs.get as jest.Mock).mockResolvedValue({ id: 123 });
          (browser.tabs.update as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.tabs.update).toHaveBeenCalledWith(123, { muted: false });
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "tab-unmuted",
            correlationId: "test-correlation-id",
            success: true,
          });
        });
      });

      describe("navigate-tab-back and navigate-tab-forward commands", () => {
        it("should navigate tab back", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "navigate-tab-back",
            tabId: 123,
            correlationId: "test-correlation-id",
          };

          const mockTab = {
            id: 123,
            url: "https://example.com/previous",
            canGoBack: true,
          };
          (browser.tabs.get as jest.Mock).mockResolvedValue(mockTab);
          (browser.permissions.contains as jest.Mock).mockResolvedValue(true);
          (browser.tabs.goBack as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.tabs.goBack).toHaveBeenCalledWith(123);
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "tab-navigated-back",
            correlationId: "test-correlation-id",
            url: "https://example.com/previous",
          });
        });

        it("should throw error if cannot go back", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "navigate-tab-back",
            tabId: 123,
            correlationId: "test-correlation-id",
          };

          (browser.tabs.get as jest.Mock).mockResolvedValue({
            id: 123,
            canGoBack: false,
          });

          // Act & Assert
          await expect(
            messageHandler.handleDecodedMessage(request)
          ).rejects.toThrow("no history available");
        });

        it("should navigate tab forward", async () => {
          // Arrange
          const request: ServerMessageRequest = {
            cmd: "navigate-tab-forward",
            tabId: 123,
            correlationId: "test-correlation-id",
          };

          const mockTab = {
            id: 123,
            url: "https://example.com/next",
            canGoForward: true,
          };
          (browser.tabs.get as jest.Mock).mockResolvedValue(mockTab);
          (browser.permissions.contains as jest.Mock).mockResolvedValue(true);
          (browser.tabs.goForward as jest.Mock).mockResolvedValue(undefined);

          // Act
          await messageHandler.handleDecodedMessage(request);

          // Assert
          expect(browser.tabs.goForward).toHaveBeenCalledWith(123);
          expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
            resource: "tab-navigated-forward",
            correlationId: "test-correlation-id",
            url: "https://example.com/next",
          });
        });
      });
    });

    // ============================================
    // Error Handling Tests
    // ============================================
    describe("Error Handling", () => {
      it("should handle invalid URLs in bookmark creation", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "create-bookmark",
          url: "",
          title: "Test",
          correlationId: "test-correlation-id",
        };

        // Act & Assert
        await expect(
          messageHandler.handleDecodedMessage(request)
        ).rejects.toThrow("URL is required");
      });

      it("should handle non-existent download IDs", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "cancel-download",
          downloadId: 999,
          correlationId: "test-correlation-id",
        };

        (browser.downloads.search as jest.Mock).mockResolvedValue([]);

        // Act & Assert
        await expect(
          messageHandler.handleDecodedMessage(request)
        ).rejects.toThrow("Download with ID 999 not found");
      });

      it("should handle completed download cancellation", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "cancel-download",
          downloadId: 1,
          correlationId: "test-correlation-id",
        };

        (browser.downloads.search as jest.Mock).mockResolvedValue([
          { id: 1, state: "complete" },
        ]);

        // Act & Assert
        await expect(
          messageHandler.handleDecodedMessage(request)
        ).rejects.toThrow('Download state is "complete"');
      });

      it("should handle missing cookies gracefully", async () => {
        // Arrange
        const request: ServerMessageRequest = {
          cmd: "get-cookies",
          url: "https://example.com",
          correlationId: "test-correlation-id",
        };

        // No cookies found
        (browser.cookies.getAll as jest.Mock).mockResolvedValue([]);

        // Act
        await messageHandler.handleDecodedMessage(request);

        // Assert - should return empty array, not throw
        expect(mockClient.sendResourceToServer).toHaveBeenCalledWith({
          resource: "cookies-retrieved",
          correlationId: "test-correlation-id",
          url: "https://example.com",
          cookies: [],
        });
      });

      it("should handle missing URL in cookie operations", async () => {
        // Arrange
        const request = {
          cmd: "set-cookie",
          url: "",
          name: "session",
          value: "abc",
          correlationId: "test-correlation-id",
        } as unknown as ServerMessageRequest;

        // Act & Assert
        await expect(
          messageHandler.handleDecodedMessage(request)
        ).rejects.toThrow("URL is required");
      });
    });
  });
});
