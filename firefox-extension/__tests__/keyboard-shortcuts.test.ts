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

const MANIFEST_SLOT_NAMES = [
  "shortcut-1",
  "shortcut-2",
  "shortcut-3",
  "shortcut-4",
  "shortcut-5",
];

const DEFAULT_CONFIG: ExtensionConfig = {
  secret: "test-secret",
  toolSettings: {
    "register-keyboard-shortcut": true,
    "list-registered-shortcuts": true,
  },
  domainDenyList: [],
  ports: [8089],
  auditLog: [],
};

type MockCommand = {
  name: string;
  shortcut: string;
  description: string;
};

describe("Keyboard shortcuts", () => {
  let messageHandler: MessageHandler;
  let mockClient: jest.Mocked<WebsocketClient>;
  let storage: Record<string, any>;
  let commandsState: MockCommand[];
  let commandListener: ((command: string) => void) | undefined;

  function manifestCommands(): MockCommand[] {
    return MANIFEST_SLOT_NAMES.map((name, index) => ({
      name,
      shortcut: "",
      description: `Dynamic keyboard shortcut ${index + 1}`,
    }));
  }

  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();

    storage = { config: { ...DEFAULT_CONFIG, auditLog: [] } };
    commandsState = manifestCommands();

    (browser.storage.local.get as jest.Mock).mockImplementation(
      async (keys: string | string[] | undefined) => {
        if (typeof keys === "string") {
          return { [keys]: storage[keys] };
        }
        if (Array.isArray(keys)) {
          const result: Record<string, any> = {};
          for (const key of keys) {
            result[key] = storage[key];
          }
          return result;
        }
        return { ...storage };
      }
    );
    (browser.storage.local.set as jest.Mock).mockImplementation(
      async (data: Record<string, any>) => {
        Object.assign(storage, data);
      }
    );

    (browser.commands.getAll as jest.Mock).mockImplementation(async () =>
      commandsState.map((cmd) => ({ ...cmd }))
    );
    (browser.commands.update as jest.Mock).mockImplementation(
      async (details: {
        name: string;
        shortcut?: string;
        description?: string;
      }) => {
        const command = commandsState.find(
          (cmd) => cmd.name === details.name
        );
        if (!command) {
          throw new Error(`No such command: ${details.name}`);
        }
        if (typeof details.shortcut === "string") {
          command.shortcut = details.shortcut;
        }
        if (typeof details.description === "string") {
          command.description = details.description;
        }
      }
    );

    (browser.commands.onCommand.addListener as jest.Mock).mockClear();
    mockClient = new WebsocketClient(
      8080,
      "test-secret"
    ) as jest.Mocked<WebsocketClient>;
    messageHandler = new MessageHandler(mockClient);

    const listenerCalls = (browser.commands.onCommand.addListener as jest.Mock)
      .mock.calls;
    commandListener = listenerCalls[listenerCalls.length - 1]?.[0];
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function registerRequest(
    name: string,
    shortcut: string,
    description?: string,
    correlationId = `corr-register-${name}`
  ): ServerMessageRequest {
    return {
      cmd: "register-keyboard-shortcut",
      name,
      shortcut,
      description,
      correlationId,
    } as ServerMessageRequest;
  }

  function listRequest(
    correlationId = "corr-list-shortcuts"
  ): ServerMessageRequest {
    return {
      cmd: "list-registered-shortcuts",
      correlationId,
    } as ServerMessageRequest;
  }

  function sentResourceForCorrelation(
    resource: string,
    correlationId: string
  ): any {
    const calls = (mockClient.sendResourceToServer as jest.Mock).mock.calls
      .map((args) => args[0])
      .filter(
        (msg) => msg && msg.resource === resource && msg.correlationId === correlationId
      );
    expect(calls.length).toBeGreaterThan(0);
    return calls[calls.length - 1];
  }

  async function register(
    name: string,
    shortcut: string,
    description?: string,
    correlationId?: string
  ): Promise<any> {
    const corr = correlationId ?? `corr-register-${name}`;
    await messageHandler.handleDecodedMessage(
      registerRequest(name, shortcut, description, corr)
    );
    return sentResourceForCorrelation(
      "register-keyboard-shortcut-result",
      corr
    );
  }

  async function list(): Promise<any[]> {
    const corr = "corr-list-shortcuts";
    await messageHandler.handleDecodedMessage(listRequest(corr));
    return sentResourceForCorrelation(
      "list-registered-shortcuts-result",
      corr
    ).shortcuts;
  }

  async function flushAsync(): Promise<void> {
    for (let i = 0; i < 50; i++) {
      await Promise.resolve();
    }
  }

  it("registers a browser.commands.onCommand listener in the constructor", () => {
    expect(browser.commands.onCommand.addListener).toHaveBeenCalledTimes(1);
    expect(typeof commandListener).toBe("function");
  });

  it("allocates shortcut-1, calls commands.update with the slot name, and lists only the caller-named shortcut", async () => {
    const result = await register(
      "open-settings",
      "Alt+Shift+S",
      "Open settings",
      "corr-open-settings"
    );

    expect(browser.commands.update).toHaveBeenCalledTimes(1);
    expect(browser.commands.update).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "shortcut-1",
        shortcut: "Alt+Shift+S",
        description: "Open settings",
      })
    );
    expect(result.success).toBe(true);
    expect(result.name).toBe("open-settings");
    expect(result.shortcut).toBe("Alt+Shift+S");

    const shortcuts = await list();
    expect(shortcuts).toEqual([
      {
        name: "open-settings",
        shortcut: "Alt+Shift+S",
        description: "Open settings",
      },
    ]);
  });

  it("allocates shortcut-2 for a second registration and lists both shortcuts", async () => {
    await register("open-settings", "Alt+Shift+S", "Open settings");
    const second = await register(
      "open-history",
      "Alt+Shift+H",
      "Open history"
    );

    expect(second.success).toBe(true);
    expect(browser.commands.update).toHaveBeenCalledTimes(2);
    expect(browser.commands.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ name: "shortcut-1", shortcut: "Alt+Shift+S" })
    );
    expect(browser.commands.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ name: "shortcut-2", shortcut: "Alt+Shift+H" })
    );

    const shortcuts = await list();
    expect(shortcuts).toEqual([
      {
        name: "open-settings",
        shortcut: "Alt+Shift+S",
        description: "Open settings",
      },
      {
        name: "open-history",
        shortcut: "Alt+Shift+H",
        description: "Open history",
      },
    ]);
  });

  it("rejects a duplicate active shortcut name without calling browser.commands.update again", async () => {
    await register("open-settings", "Alt+Shift+S", "Open settings");

    await expect(
      messageHandler.handleDecodedMessage(
        registerRequest(
          "open-settings",
          "Alt+Shift+T",
          "Duplicate",
          "corr-duplicate-name"
        )
      )
    ).rejects.toThrow(/already exists/i);

    expect(browser.commands.update).toHaveBeenCalledTimes(1);
    expect(await list()).toEqual([
      {
        name: "open-settings",
        shortcut: "Alt+Shift+S",
        description: "Open settings",
      },
    ]);
  });

  it("rejects a shortcut that conflicts with an existing command shortcut", async () => {
    await register("open-settings", "Alt+Shift+S", "Open settings");

    await expect(
      messageHandler.handleDecodedMessage(
        registerRequest(
          "other-settings",
          "Alt+Shift+S",
          "Other settings",
          "corr-conflict"
        )
      )
    ).rejects.toThrow(/already in use|conflict/i);

    expect(browser.commands.update).toHaveBeenCalledTimes(1);
    expect(await list()).toEqual([
      {
        name: "open-settings",
        shortcut: "Alt+Shift+S",
        description: "Open settings",
      },
    ]);
  });

  it("returns failure for a sixth registration when all five manifest slots are in use and keeps the list at five", async () => {
    for (let i = 0; i < 5; i++) {
      const result = await register(
        `slot-fill-${i}`,
        `Alt+Shift+${String.fromCharCode(65 + i)}`,
        `Fill ${i}`
      );
      expect(result.success).toBe(true);
    }
    expect(browser.commands.update).toHaveBeenCalledTimes(5);

    const overflow = await register(
      "slot-overflow",
      "Alt+Shift+F",
      "Overflow",
      "corr-overflow"
    );

    expect(overflow.success).toBe(false);
    expect(browser.commands.update).toHaveBeenCalledTimes(5);
    expect(storage.registeredShortcuts?.["slot-overflow"]).toBeUndefined();

    const shortcuts = await list();
    expect(shortcuts).toHaveLength(5);
    expect(shortcuts.map((s: any) => s.name)).toEqual([
      "slot-fill-0",
      "slot-fill-1",
      "slot-fill-2",
      "slot-fill-3",
      "slot-fill-4",
    ]);
  });

  it("returns failure and stores no pending entry when browser.commands.update rejects", async () => {
    (browser.commands.update as jest.Mock).mockRejectedValue(
      new Error("update failed")
    );

    const result = await register(
      "broken-shortcut",
      "Alt+Shift+B",
      "Broken",
      "corr-update-reject"
    );

    expect(result.success).toBe(false);
    expect(browser.commands.update).toHaveBeenCalledTimes(1);
    expect(storage.registeredShortcuts).toBeUndefined();
    expect(await list()).toEqual([]);
  });

  it("lists no shortcuts for a fresh handler even though manifest slots exist", async () => {
    expect(await list()).toEqual([]);
    expect(browser.commands.update).not.toHaveBeenCalled();
  });

  it("logs the caller name and slot when onCommand fires for a registered slot, and ignores unknown slots silently", async () => {
    await register("open-settings", "Alt+Shift+S", "Open settings");
    await flushAsync();
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    const auditBefore = (storage.config.auditLog || []).filter(
      (entry: any) => entry && entry.toolId === "keyboard-shortcut"
    );
    expect(auditBefore).toHaveLength(0);

    expect(commandListener).toBeDefined();
    commandListener!("shortcut-1");
    await flushAsync();

    const infoMessages = infoSpy.mock.calls
      .flat()
      .filter((arg): arg is string => typeof arg === "string");
    expect(
      infoMessages.some(
        (message) =>
          message.includes("open-settings") &&
          message.includes("shortcut-1")
      )
    ).toBe(true);

    const auditAfter = (storage.config.auditLog || []).filter(
      (entry: any) => entry && entry.toolId === "keyboard-shortcut"
    );
    expect(auditAfter).toHaveLength(1);
    expect(auditAfter[0]).toEqual(
      expect.objectContaining({
        toolId: "keyboard-shortcut",
        command: "keyboard-shortcut:open-settings",
      })
    );
    expect(typeof auditAfter[0].timestamp).toBe("number");

    infoSpy.mockClear();
    errorSpy.mockClear();

    expect(() => commandListener!("shortcut-999")).not.toThrow();
    await flushAsync();

    expect(infoSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    const auditAfterUnknown = (storage.config.auditLog || []).filter(
      (entry: any) => entry && entry.toolId === "keyboard-shortcut"
    );
    expect(auditAfterUnknown).toHaveLength(1);
  });

  it("lists an empty description when the caller omitted description, not the manifest placeholder text", async () => {
    const result = await register("no-description", "Alt+Shift+N");

    expect(result.success).toBe(true);
    expect(result.name).toBe("no-description");

    const shortcuts = await list();
    expect(shortcuts).toEqual([
      {
        name: "no-description",
        shortcut: "Alt+Shift+N",
        description: "",
      },
    ]);
  });

  it("lists the caller-supplied description even when commands.getAll reports a different placeholder description", async () => {
    (browser.commands.getAll as jest.Mock).mockImplementation(async () =>
      commandsState.map((cmd) => ({
        ...cmd,
        description: `PLACEHOLDER description for ${cmd.name}`,
      }))
    );

    const result = await register(
      "with-description",
      "Alt+Shift+D",
      "Custom description"
    );
    expect(result.success).toBe(true);

    const shortcuts = await list();
    expect(shortcuts).toEqual([
      {
        name: "with-description",
        shortcut: "Alt+Shift+D",
        description: "Custom description",
      },
    ]);
  });

  it("resets the manifest slot shortcut and stores no entry when storage.local.set rejects after commands.update succeeds", async () => {
    (browser.storage.local.set as jest.Mock).mockImplementation(
      async (data: Record<string, any>) => {
        if (data && "registeredShortcuts" in data) {
          throw new Error("storage write failed");
        }
        Object.assign(storage, data);
      }
    );

    const result = await register(
      "rollback-shortcut",
      "Alt+Shift+R",
      "Rollback",
      "corr-rollback"
    );

    expect(result.success).toBe(false);
    expect(storage.registeredShortcuts).toBeUndefined();
    expect(browser.commands.update).toHaveBeenCalledTimes(2);
    expect(browser.commands.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ name: "shortcut-1", shortcut: "Alt+Shift+R" })
    );
    expect(browser.commands.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ name: "shortcut-1", shortcut: "" })
    );
    expect(await list()).toEqual([]);
  });

  it("serializes concurrent registrations so both requests get distinct slots and both entries are stored", async () => {
    const pendingUpdates: Array<() => void> = [];
    (browser.commands.update as jest.Mock).mockImplementation(
      (details: { name: string; shortcut?: string; description?: string }) =>
        new Promise<void>((resolve, reject) => {
          pendingUpdates.push(() => {
            const command = commandsState.find(
              (cmd) => cmd.name === details.name
            );
            if (!command) {
              reject(new Error(`No such command: ${details.name}`));
              return;
            }
            if (typeof details.shortcut === "string") {
              command.shortcut = details.shortcut;
            }
            if (typeof details.description === "string") {
              command.description = details.description;
            }
            resolve();
          });
        })
    );

    const first = messageHandler.handleDecodedMessage(
      registerRequest(
        "open-settings",
        "Alt+Shift+S",
        "Open settings",
        "corr-concurrent-1"
      )
    );
    const second = messageHandler.handleDecodedMessage(
      registerRequest(
        "open-history",
        "Alt+Shift+H",
        "Open history",
        "corr-concurrent-2"
      )
    );

    let bothSettled = false;
    const settled = Promise.allSettled([first, second]).then(() => {
      bothSettled = true;
    });
    for (let i = 0; i < 200 && !bothSettled; i++) {
      while (pendingUpdates.length > 0) {
        pendingUpdates.shift()!();
      }
      await flushAsync();
    }
    await settled;

    const outcomes = await Promise.allSettled([first, second]);
    expect(outcomes.map((outcome) => outcome.status)).toEqual([
      "fulfilled",
      "fulfilled",
    ]);

    const updateSlotNames = (
      browser.commands.update as jest.Mock
    ).mock.calls.map((call) => call[0].name);
    expect(updateSlotNames.slice().sort()).toEqual([
      "shortcut-1",
      "shortcut-2",
    ]);

    const stored = storage.registeredShortcuts || {};
    expect(stored["open-settings"]?.slot).toBeDefined();
    expect(stored["open-history"]?.slot).toBeDefined();
    expect(stored["open-settings"].slot).not.toBe(
      stored["open-history"].slot
    );

    const shortcuts = await list();
    expect(shortcuts.map((s: any) => s.name).sort()).toEqual([
      "open-history",
      "open-settings",
    ]);
  });

  it("keeps the registration queue usable after a duplicate-name rejection so the next registration allocates shortcut-2", async () => {
    const first = await register("a", "Alt+Shift+A", "Shortcut A");
    expect(first.success).toBe(true);

    await expect(
      messageHandler.handleDecodedMessage(
        registerRequest("a", "Alt+Shift+D", "Duplicate A", "corr-queue-dup")
      )
    ).rejects.toThrow(/already exists/i);

    const second = await register(
      "b",
      "Alt+Shift+B",
      "Shortcut B",
      "corr-queue-b"
    );

    expect(second.success).toBe(true);
    expect(second.name).toBe("b");
    expect(browser.commands.update).toHaveBeenCalledTimes(2);
    expect(browser.commands.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ name: "shortcut-1", shortcut: "Alt+Shift+A" })
    );
    expect(browser.commands.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ name: "shortcut-2", shortcut: "Alt+Shift+B" })
    );

    const shortcuts = await list();
    expect(shortcuts).toEqual([
      { name: "a", shortcut: "Alt+Shift+A", description: "Shortcut A" },
      { name: "b", shortcut: "Alt+Shift+B", description: "Shortcut B" },
    ]);
  });
});