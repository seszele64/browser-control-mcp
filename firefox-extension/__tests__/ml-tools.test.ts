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

type TrialMlMock = {
  createEngine: jest.Mock;
  runEngine: jest.Mock;
};

const defaultConfig: ExtensionConfig = {
  secret: "test-secret",
  toolSettings: {
    "ml-summarize-page": true,
    "ml-classify-text": true,
    "ml-answer-question": true,
    "ml-extract-entities": true,
    "ml-translate-text": true,
  },
  domainDenyList: [],
  ports: [8089],
  auditLog: [],
};

const PAGE_TEXT = "First sentence. Second sentence. Third sentence.";

function installTrialMl(
  overrides: Partial<TrialMlMock> = {}
): TrialMlMock {
  const ml: TrialMlMock = {
    createEngine: jest.fn().mockResolvedValue(undefined),
    runEngine: jest.fn(),
    ...overrides,
  };
  (browser as any).trial = { ml };
  return ml;
}

function mockTrialMlPermission(granted: boolean): void {
  (browser.permissions.contains as jest.Mock).mockImplementation(
    async (permission: any) => {
      if (permission?.permissions?.includes("trialML")) {
        return granted;
      }
      // Domain permission used by checkForUrlPermission
      return true;
    }
  );
}

describe("ML tools (Firefox trial ML API)", () => {
  let messageHandler: MessageHandler;
  let mockClient: jest.Mocked<WebsocketClient>;

  beforeEach(() => {
    jest.clearAllMocks();
    delete (browser as any).trial;

    mockClient = new WebsocketClient(
      8080,
      "test-secret"
    ) as jest.Mocked<WebsocketClient>;
    messageHandler = new MessageHandler(mockClient);

    (browser.storage.local.get as jest.Mock).mockResolvedValue({
      config: defaultConfig,
    });

    (browser.runtime.getURL as jest.Mock).mockReturnValue(
      "moz-extension://test/options.html"
    );
    (browser.tabs.create as jest.Mock).mockResolvedValue({ id: 999 });
    (browser.tabs.get as jest.Mock).mockResolvedValue({
      id: 1,
      url: "https://example.com",
    });
    (browser.tabs.executeScript as jest.Mock).mockResolvedValue([PAGE_TEXT]);
    mockTrialMlPermission(true);
  });

  afterEach(() => {
    delete (browser as any).trial;
  });

  function sentResource(resource: string): any {
    const calls = (mockClient.sendResourceToServer as jest.Mock).mock.calls
      .map((args) => args[0])
      .filter((msg) => msg && msg.resource === resource);
    expect(calls.length).toBeGreaterThan(0);
    return calls[calls.length - 1];
  }

  function summarizeRequest(
    correlationId = "corr-summarize",
    maxLength?: number
  ): ServerMessageRequest {
    return {
      cmd: "summarize-page",
      tabId: 1,
      correlationId,
      ...(maxLength !== undefined ? { maxLength } : {}),
    } as ServerMessageRequest;
  }

  function classifyRequest(
    text: string,
    categories: string[],
    correlationId = "corr-classify"
  ): ServerMessageRequest {
    return {
      cmd: "classify-text",
      text,
      categories,
      correlationId,
    } as ServerMessageRequest;
  }

  function translateRequest(
    text: string,
    targetLanguage = "es",
    sourceLanguage?: string,
    correlationId = "corr-translate"
  ): ServerMessageRequest {
    return {
      cmd: "translate-text",
      text,
      targetLanguage,
      sourceLanguage,
      correlationId,
    } as ServerMessageRequest;
  }

  function answerRequest(
    context: string,
    question: string,
    correlationId = "corr-qa"
  ): ServerMessageRequest {
    return {
      cmd: "answer-question",
      context,
      question,
      correlationId,
    } as ServerMessageRequest;
  }

  describe("ml-summarize-page", () => {
    // Requirement 1
    it("falls back to the heuristic summary when browser.trial is absent, without throwing or opening options", async () => {
      await expect(
        messageHandler.handleDecodedMessage(summarizeRequest())
      ).resolves.toBeUndefined();

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe(PAGE_TEXT);
      expect(sent.correlationId).toBe("corr-summarize");
      expect(browser.tabs.create).not.toHaveBeenCalled();
    });

    // Requirement 2
    it("falls back to the heuristic summary when the trialML permission is not granted, without throwing or opening options", async () => {
      const ml = installTrialMl();
      mockTrialMlPermission(false);

      await expect(
        messageHandler.handleDecodedMessage(summarizeRequest())
      ).resolves.toBeUndefined();

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe(PAGE_TEXT);
      expect(browser.tabs.create).not.toHaveBeenCalled();
      expect(ml.createEngine).not.toHaveBeenCalled();
      expect(ml.runEngine).not.toHaveBeenCalled();
      expect(browser.permissions.contains).toHaveBeenCalledWith({
        permissions: ["trialML"],
      });
    });

    // Requirement 3
    it("creates the summarization engine once and calls runEngine with a single request object, using summary_text", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest
          .fn()
          .mockResolvedValue([{ summary_text: "ML generated summary." }]),
      });

      await messageHandler.handleDecodedMessage(summarizeRequest());

      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.createEngine).toHaveBeenCalledWith(
        expect.objectContaining({ taskName: "summarization" })
      );

      expect(ml.runEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledWith({ args: [PAGE_TEXT] });
      // Must be a single request object, not positional arguments
      expect(ml.runEngine.mock.calls[0]).toHaveLength(1);
      expect(ml.runEngine.mock.calls[0][0]).toEqual({ args: [PAGE_TEXT] });

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe("ML generated summary.");
    });

    it("limits the ML summary to whole sentences that fit within maxLength characters while sending the original page text to runEngine", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          {
            summary_text: "First sentence. Second sentence. Third sentence.",
          },
        ]),
      });

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-max-length", 32)
      );

      expect(ml.runEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledWith({ args: [PAGE_TEXT] });
      expect(ml.runEngine.mock.calls[0]).toHaveLength(1);
      expect(ml.runEngine.mock.calls[0][0]).toEqual({ args: [PAGE_TEXT] });

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe("First sentence. Second sentence.");
      expect(sent.summary.length).toBeLessThanOrEqual(32);
    });

    it("keeps the ML summary within maxLength when the next sentence would overflow by the separator width (off-by-two regression)", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          {
            summary_text: "First sentence. Second sentence. Third sentence.",
          },
        ]),
      });

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-max-length-boundary", 31)
      );

      expect(ml.runEngine).toHaveBeenCalledWith({ args: [PAGE_TEXT] });

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe("First sentence.");
      expect(sent.summary.length).toBeLessThanOrEqual(31);
    });

    it("hard-truncates the ML summary to exactly maxLength characters when the first sentence alone exceeds maxLength", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          { summary_text: "The quick brown fox jumps over the lazy dog." },
        ]),
      });

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-truncate", 19)
      );

      expect(ml.runEngine).toHaveBeenCalledWith({ args: [PAGE_TEXT] });

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe("The quick brown fox");
      expect(sent.summary.length).toBe(19);
      expect(sent.summary.length).toBeLessThanOrEqual(19);
    });

    it("returns a short ML summary unchanged under the default 500-character limit when maxLength is omitted", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          {
            summary_text: "First sentence. Second sentence. Third sentence.",
          },
        ]),
      });

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-no-max-length")
      );

      expect(ml.runEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledWith({ args: [PAGE_TEXT] });

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe(
        "First sentence. Second sentence. Third sentence."
      );
    });

    it("defaults the ML summary limit to 500 characters when maxLength is omitted", async () => {
      const longSummary = "x".repeat(600);
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest
          .fn()
          .mockResolvedValue([{ summary_text: longSummary }]),
      });

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-default-max-length")
      );

      expect(ml.runEngine).toHaveBeenCalledWith({ args: [PAGE_TEXT] });

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe("x".repeat(500));
      expect(sent.summary.length).toBe(500);
      expect(sent.summary.length).toBeLessThanOrEqual(500);
    });

    it("limits the heuristic fallback summary to the default 500 characters when maxLength is omitted", async () => {
      (browser.tabs.executeScript as jest.Mock).mockResolvedValue([
        "y".repeat(600),
      ]);

      await expect(
        messageHandler.handleDecodedMessage(
          summarizeRequest("corr-fallback-default-max-length")
        )
      ).resolves.toBeUndefined();

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe("y".repeat(500));
      expect(sent.summary.length).toBe(500);
      expect(sent.summary.length).toBeLessThanOrEqual(500);
    });

    it("preserves original sentence punctuation when the ML summary fits within maxLength", async () => {
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest
          .fn()
          .mockResolvedValue([{ summary_text: "Wait! Really?" }]),
      });

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-punctuation", 50)
      );

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe("Wait! Really?");
      expect(sent.summary.length).toBeLessThanOrEqual(50);
    });

    it("does not add a trailing period to an unpunctuated ML summary that fits within maxLength", async () => {
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest
          .fn()
          .mockResolvedValue([{ summary_text: "No punctuation here" }]),
      });

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-no-punctuation", 50)
      );

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe("No punctuation here");
    });

    it("returns an ML summary unchanged when decimals and domains fit within maxLength", async () => {
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest
          .fn()
          .mockResolvedValue([
            { summary_text: "Price is 3.99 at example.com." },
          ]),
      });

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-decimal-domain", 100)
      );

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe("Price is 3.99 at example.com.");
      expect(sent.summary.length).toBeLessThanOrEqual(100);
    });

    it("preserves ellipsis and question mark in an ML summary that fits within maxLength", async () => {
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest
          .fn()
          .mockResolvedValue([{ summary_text: "Wait... really?" }]),
      });

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-ellipsis", 50)
      );

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe("Wait... really?");
      expect(sent.summary.length).toBeLessThanOrEqual(50);
    });

    it("keeps the first sentence intact and drops an overflowing second sentence that contains decimals and domains", async () => {
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          {
            summary_text:
              "Price is 3.99 at example.com. This second sentence is much longer and will not fit.",
          },
        ]),
      });

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-decimal-domain-overflow", 35)
      );

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe("Price is 3.99 at example.com.");
      expect(sent.summary.length).toBeLessThanOrEqual(35);
    });

    it("splits at a later sentence boundary despite an unmatched straight quote so the first sentence is kept instead of hard-truncating", async () => {
      const summaryText =
        'He said "hello there. This second sentence is much longer and should be dropped.';
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([{ summary_text: summaryText }]),
      });

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-unbalanced-quote", 30)
      );

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe('He said "hello there.');
      expect(sent.summary.length).toBeLessThanOrEqual(30);
      expect(sent.summary).not.toBe(summaryText.slice(0, 30));
    });

    it("does not split at periods inside balanced quotes, so a tight budget hard-truncates the original instead of returning the unguarded quote fragment", async () => {
      const summaryText =
        'He said "Stop. Go." Then left. Final sentence that overflows the budget.';
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([{ summary_text: summaryText }]),
      });

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-balanced-quote", 20)
      );

      const sent = sentResource("page-summarized");
      // Quote protection means the quoted periods are not sentence boundaries,
      // so the whole text is one sentence and the tight budget truncates the
      // original, preserving the complete quoted sentence.
      expect(sent.summary).toBe('He said "Stop. Go." ');
      expect(sent.summary.length).toBe(20);
      expect(sent.summary).toContain('"Stop. Go."');
      expect(sent.summary).not.toBe("He said \"Stop.");
    });

    // Requirement 4
    it("does not call createEngine again on a second call for the same task", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest
          .fn()
          .mockResolvedValueOnce([{ summary_text: "First ML summary." }])
          .mockResolvedValueOnce([{ summary_text: "Second ML summary." }]),
      });

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-summarize-1")
      );
      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-summarize-2")
      );

      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledTimes(2);
      expect(ml.runEngine).toHaveBeenNthCalledWith(1, {
        args: [PAGE_TEXT],
      });
      expect(ml.runEngine).toHaveBeenNthCalledWith(2, {
        args: [PAGE_TEXT],
      });

      const summaries = (mockClient.sendResourceToServer as jest.Mock).mock.calls
        .map((args) => args[0])
        .filter((msg) => msg && msg.resource === "page-summarized")
        .map((msg) => msg.summary);
      expect(summaries).toEqual([
        "First ML summary.",
        "Second ML summary.",
      ]);
    });

    // Requirement 6 (engine creation failure -> heuristic fallback)
    it("falls back to the heuristic summary when createEngine rejects with Engine already created", async () => {
      const ml = installTrialMl({
        createEngine: jest
          .fn()
          .mockRejectedValue(new Error("Engine already created")),
        runEngine: jest.fn().mockResolvedValue([{ summary_text: "unused" }]),
      });

      await expect(
        messageHandler.handleDecodedMessage(summarizeRequest())
      ).resolves.toBeUndefined();

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe(PAGE_TEXT);
      expect(ml.runEngine).not.toHaveBeenCalled();
      expect(browser.tabs.create).not.toHaveBeenCalled();
    });

    it("falls back without throwing when runEngine rejects and re-creates the engine on a later call so it can succeed", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest
          .fn()
          .mockRejectedValueOnce(new Error("inference failed"))
          .mockResolvedValueOnce([{ summary_text: "Recovered summary." }]),
      });

      await expect(
        messageHandler.handleDecodedMessage(summarizeRequest("corr-sum-reject"))
      ).resolves.toBeUndefined();

      const firstSent = sentResource("page-summarized");
      expect(firstSent.summary).toBe(PAGE_TEXT);
      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(browser.tabs.create).not.toHaveBeenCalled();

      await messageHandler.handleDecodedMessage(
        summarizeRequest("corr-sum-recover")
      );

      expect(ml.createEngine).toHaveBeenCalledTimes(2);
      expect(ml.runEngine).toHaveBeenCalledTimes(2);
      const secondSent = sentResource("page-summarized");
      expect(secondSent.summary).toBe("Recovered summary.");
    });

    it("restores the previous engine task and recovers when the second createEngine reports Engine already created", async () => {
      const ml = installTrialMl({
        createEngine: jest
          .fn()
          .mockResolvedValueOnce(undefined)
          .mockRejectedValueOnce(new Error("Engine already created")),
        runEngine: jest
          .fn()
          .mockRejectedValueOnce(new Error("inference failed"))
          .mockResolvedValueOnce([{ summary_text: "Recovered." }]),
      });

      await expect(
        messageHandler.handleDecodedMessage(summarizeRequest("corr-w1-first"))
      ).resolves.toBeUndefined();

      const firstSent = sentResource("page-summarized");
      expect(firstSent.summary).toBe(PAGE_TEXT);
      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledTimes(1);

      await expect(
        messageHandler.handleDecodedMessage(summarizeRequest("corr-w1-second"))
      ).resolves.toBeUndefined();

      const secondSent = sentResource("page-summarized");
      expect(secondSent.summary).toBe("Recovered.");
      expect(ml.createEngine).toHaveBeenCalledTimes(2);
      expect(ml.runEngine).toHaveBeenCalledTimes(2);
      expect(ml.runEngine).toHaveBeenNthCalledWith(2, {
        args: [PAGE_TEXT],
      });
      expect(browser.tabs.create).not.toHaveBeenCalled();
    });

    it("falls back without throwing when the recovery runEngine also rejects after Engine already created", async () => {
      const ml = installTrialMl({
        createEngine: jest
          .fn()
          .mockResolvedValueOnce(undefined)
          .mockRejectedValueOnce(new Error("Engine already created")),
        runEngine: jest
          .fn()
          .mockRejectedValueOnce(new Error("first inference failed"))
          .mockRejectedValueOnce(new Error("recovery inference failed")),
      });

      await expect(
        messageHandler.handleDecodedMessage(
          summarizeRequest("corr-w1-both-first")
        )
      ).resolves.toBeUndefined();

      await expect(
        messageHandler.handleDecodedMessage(
          summarizeRequest("corr-w1-both-second")
        )
      ).resolves.toBeUndefined();

      expect(ml.createEngine).toHaveBeenCalledTimes(2);
      expect(ml.runEngine).toHaveBeenCalledTimes(2);
      expect(browser.tabs.create).not.toHaveBeenCalled();

      const summaries = (mockClient.sendResourceToServer as jest.Mock).mock.calls
        .map((args) => args[0])
        .filter((msg) => msg && msg.resource === "page-summarized")
        .map((msg) => msg.summary);
      expect(summaries).toEqual([PAGE_TEXT, PAGE_TEXT]);
    });

    it("falls back for a different task and restores the recoverable task when createEngine reports Engine already created", async () => {
      const ml = installTrialMl({
        createEngine: jest
          .fn()
          .mockResolvedValueOnce(undefined)
          .mockRejectedValueOnce(new Error("Engine already created")),
        runEngine: jest
          .fn()
          .mockRejectedValueOnce(new Error("summarization inference failed"))
          .mockResolvedValueOnce([{ summary_text: "Recovered." }]),
      });

      await expect(
        messageHandler.handleDecodedMessage(
          summarizeRequest("corr-mismatch-first")
        )
      ).resolves.toBeUndefined();
      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledTimes(1);

      const text = "Alice Cooper emailed alice@example.com";
      await expect(
        messageHandler.handleDecodedMessage({
          cmd: "extract-entities",
          text,
          correlationId: "corr-mismatch-entities",
        } as ServerMessageRequest)
      ).resolves.toBeUndefined();

      expect(ml.createEngine).toHaveBeenCalledTimes(2);
      expect(ml.createEngine).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ taskName: "token-classification" })
      );
      expect(ml.runEngine).toHaveBeenCalledTimes(1);
      expect(browser.tabs.create).not.toHaveBeenCalled();

      const entities = sentResource("entities-extracted");
      const texts = entities.entities.map((e: any) => e.text);
      expect(texts).toContain("alice@example.com");
      expect(texts).toContain("Alice Cooper");

      await expect(
        messageHandler.handleDecodedMessage(
          summarizeRequest("corr-mismatch-second")
        )
      ).resolves.toBeUndefined();

      expect(ml.createEngine).toHaveBeenCalledTimes(2);
      expect(ml.runEngine).toHaveBeenCalledTimes(2);
      expect(browser.tabs.create).not.toHaveBeenCalled();
      const restored = sentResource("page-summarized");
      expect(restored.summary).toBe("Recovered.");
      expect(restored.correlationId).toBe("corr-mismatch-second");
    });

    it("does not create a second engine when switching tasks and falls back to heuristic entities", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          { summary_text: "ML generated summary." },
        ]),
      });

      await messageHandler.handleDecodedMessage(summarizeRequest("corr-sum"));
      expect(ml.createEngine).toHaveBeenCalledTimes(1);

      const text = "Alice Cooper emailed alice@example.com";
      await expect(
        messageHandler.handleDecodedMessage({
          cmd: "extract-entities",
          text,
          correlationId: "corr-entities-after-summary",
        } as ServerMessageRequest)
      ).resolves.toBeUndefined();

      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledTimes(1);
      expect(browser.tabs.create).not.toHaveBeenCalled();

      const sent = sentResource("entities-extracted");
      const texts = sent.entities.map((e: any) => e.text);
      expect(texts).toContain("alice@example.com");
      expect(texts).toContain("Alice Cooper");
    });

    it("creates the engine only once when two summarize requests run concurrently while createEngine is pending", async () => {
      let resolveCreateEngine!: () => void;
      const pendingCreate = new Promise<void>((resolve) => {
        resolveCreateEngine = resolve;
      });
      const ml = installTrialMl({
        createEngine: jest.fn().mockReturnValue(pendingCreate),
        runEngine: jest
          .fn()
          .mockResolvedValue([{ summary_text: "Concurrent ML summary." }]),
      });

      const first = messageHandler.handleDecodedMessage(
        summarizeRequest("corr-first")
      );
      const second = messageHandler.handleDecodedMessage(
        summarizeRequest("corr-second")
      );

      // Let both requests reach the engine-creation guard while creation is pending.
      for (let i = 0; i < 50; i++) {
        await Promise.resolve();
      }
      expect(ml.createEngine).toHaveBeenCalledTimes(1);

      resolveCreateEngine();
      await expect(Promise.all([first, second])).resolves.toEqual([
        undefined,
        undefined,
      ]);

      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledTimes(2);
      const summaries = (mockClient.sendResourceToServer as jest.Mock).mock.calls
        .map((args) => args[0])
        .filter((msg) => msg && msg.resource === "page-summarized");
      expect(summaries).toHaveLength(2);
      expect(summaries.map((msg: any) => msg.summary)).toEqual([
        "Concurrent ML summary.",
        "Concurrent ML summary.",
      ]);
      expect(summaries.map((msg: any) => msg.correlationId).sort()).toEqual([
        "corr-first",
        "corr-second",
      ]);
    });

    it("falls back for both concurrent requests when createEngine rejects while pending, creating it only once", async () => {
      let rejectCreateEngine!: (reason?: any) => void;
      const pendingCreate = new Promise<void>((_resolve, reject) => {
        rejectCreateEngine = reject;
      });
      const ml = installTrialMl({
        createEngine: jest.fn().mockReturnValue(pendingCreate),
        runEngine: jest.fn(),
      });

      const first = messageHandler.handleDecodedMessage(
        summarizeRequest("corr-reject-first")
      );
      const second = messageHandler.handleDecodedMessage(
        summarizeRequest("corr-reject-second")
      );

      for (let i = 0; i < 50; i++) {
        await Promise.resolve();
      }
      expect(ml.createEngine).toHaveBeenCalledTimes(1);

      rejectCreateEngine(new Error("Engine creation failed"));

      await expect(Promise.all([first, second])).resolves.toEqual([
        undefined,
        undefined,
      ]);

      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).not.toHaveBeenCalled();
      expect(browser.tabs.create).not.toHaveBeenCalled();

      const summaries = (mockClient.sendResourceToServer as jest.Mock).mock.calls
        .map((args) => args[0])
        .filter((msg) => msg && msg.resource === "page-summarized");
      expect(summaries).toHaveLength(2);
      expect(summaries.map((msg: any) => msg.summary)).toEqual([
        PAGE_TEXT,
        PAGE_TEXT,
      ]);
      expect(summaries.map((msg: any) => msg.correlationId).sort()).toEqual([
        "corr-reject-first",
        "corr-reject-second",
      ]);
    });

    it("keeps a newer pending createEngine promise when a stale runEngine rejection arrives while it is pending", async () => {
      let rejectRun1!: (reason?: any) => void;
      let rejectRun2!: (reason?: any) => void;
      const run1Promise = new Promise<unknown>((_resolve, reject) => {
        rejectRun1 = reject;
      });
      const run2Promise = new Promise<unknown>((_resolve, reject) => {
        rejectRun2 = reject;
      });
      let resolveCreate2!: () => void;
      const create2Promise = new Promise<void>((resolve) => {
        resolveCreate2 = resolve;
      });

      let runCall = 0;
      const runEngine = jest.fn().mockImplementation(() => {
        runCall += 1;
        if (runCall === 1) {
          return run1Promise;
        }
        if (runCall === 2) {
          return run2Promise;
        }
        return Promise.resolve([{ summary_text: "ML recovered summary." }]);
      });
      const ml = installTrialMl({
        createEngine: jest
          .fn()
          .mockResolvedValueOnce(undefined)
          .mockReturnValueOnce(create2Promise)
          .mockResolvedValue(undefined),
        runEngine,
      });

      const first = messageHandler.handleDecodedMessage(
        summarizeRequest("corr-stale-a")
      );
      const second = messageHandler.handleDecodedMessage(
        summarizeRequest("corr-stale-b")
      );

      for (let i = 0; i < 50; i++) {
        await Promise.resolve();
      }
      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledTimes(2);

      rejectRun1(new Error("first run failed"));
      await expect(first).resolves.toBeUndefined();

      const third = messageHandler.handleDecodedMessage(
        summarizeRequest("corr-stale-c")
      );
      for (let i = 0; i < 50; i++) {
        await Promise.resolve();
      }
      expect(ml.createEngine).toHaveBeenCalledTimes(2);

      const fourth = messageHandler.handleDecodedMessage(
        summarizeRequest("corr-stale-d")
      );
      for (let i = 0; i < 50; i++) {
        await Promise.resolve();
      }
      expect(ml.createEngine).toHaveBeenCalledTimes(2);
      expect(ml.runEngine).toHaveBeenCalledTimes(2);

      rejectRun2(new Error("stale run failed"));
      await expect(second).resolves.toBeUndefined();

      const fifth = messageHandler.handleDecodedMessage(
        summarizeRequest("corr-stale-e")
      );
      for (let i = 0; i < 50; i++) {
        await Promise.resolve();
      }
      expect(ml.createEngine).toHaveBeenCalledTimes(2);
      expect(ml.runEngine).toHaveBeenCalledTimes(2);

      resolveCreate2();
      await expect(Promise.all([third, fourth, fifth])).resolves.toEqual([
        undefined,
        undefined,
        undefined,
      ]);

      expect(ml.createEngine).toHaveBeenCalledTimes(2);
      expect(ml.runEngine).toHaveBeenCalledTimes(5);

      const summaries = (mockClient.sendResourceToServer as jest.Mock).mock.calls
        .map((args) => args[0])
        .filter((msg) => msg && msg.resource === "page-summarized");
      const byCorrelation = new Map(
        summaries.map((msg: any) => [msg.correlationId, msg.summary])
      );
      expect(byCorrelation.get("corr-stale-a")).toBe(PAGE_TEXT);
      expect(byCorrelation.get("corr-stale-b")).toBe(PAGE_TEXT);
      expect(byCorrelation.get("corr-stale-c")).toBe("ML recovered summary.");
      expect(byCorrelation.get("corr-stale-d")).toBe("ML recovered summary.");
      expect(byCorrelation.get("corr-stale-e")).toBe("ML recovered summary.");
      expect(browser.tabs.create).not.toHaveBeenCalled();
    });

    it.each<[string, unknown]>([
      ["empty array", []],
      ["object missing summary_text", [{}]],
    ])(
      "falls back to the heuristic summary when runEngine resolves a %s result",
      async (_label, invalidResult) => {
        installTrialMl({
          createEngine: jest.fn().mockResolvedValue(undefined),
          runEngine: jest.fn().mockResolvedValue(invalidResult),
        });

        await expect(
          messageHandler.handleDecodedMessage(summarizeRequest())
        ).resolves.toBeUndefined();

        const sent = sentResource("page-summarized");
        expect(sent.summary).toBe(PAGE_TEXT);
        expect(browser.tabs.create).not.toHaveBeenCalled();
      }
    );

    it("falls back without throwing when browser.permissions.contains rejects, querying the trialML permission and never touching the ML API or opening tabs", async () => {
      const ml = installTrialMl();
      (browser.permissions.contains as jest.Mock).mockImplementation(
        async (permission: any) => {
          if (permission?.permissions?.includes("trialML")) {
            throw new Error("permission check failed");
          }
          return true;
        }
      );

      await expect(
        messageHandler.handleDecodedMessage(summarizeRequest())
      ).resolves.toBeUndefined();

      const sent = sentResource("page-summarized");
      expect(sent.summary).toBe(PAGE_TEXT);
      expect(ml.createEngine).not.toHaveBeenCalled();
      expect(ml.runEngine).not.toHaveBeenCalled();
      expect(browser.tabs.create).not.toHaveBeenCalled();
      expect(browser.permissions.contains).toHaveBeenCalledWith({
        permissions: ["trialML"],
      });
    });
  });

  describe("ml-extract-entities", () => {
    function extractRequest(
      text: string,
      entityTypes?: string[]
    ): ServerMessageRequest {
      return {
        cmd: "extract-entities",
        text,
        entityTypes,
        correlationId: "corr-entities",
      } as ServerMessageRequest;
    }

    // Requirement 5
    it("creates a token-classification engine and maps {entity_group, word, score} into friendly entity types", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          { entity_group: "PER", word: "Alice", score: 0.99 },
          { entity_group: "O", word: "works", score: 0.4 },
          { entity_group: "ORG", word: "Acme", score: 0.9 },
          { entity_group: "LOC", word: "London", score: 0.8 },
        ]),
      });

      await messageHandler.handleDecodedMessage(
        extractRequest("Alice works at Acme in London")
      );

      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.createEngine).toHaveBeenCalledWith(
        expect.objectContaining({ taskName: "token-classification" })
      );
      expect(ml.createEngine).not.toHaveBeenCalledWith({
        taskName: "entity-recognition",
      });
      expect(ml.runEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledWith({
        args: ["Alice works at Acme in London"],
      });

      const sent = sentResource("entities-extracted");
      expect(sent.entities).toEqual([
        { text: "Alice", type: "person", confidence: 0.99 },
        { text: "Acme", type: "organization", confidence: 0.9 },
        { text: "London", type: "location", confidence: 0.8 },
      ]);
    });

    // Requirement 6
    it("falls back to the heuristic entity extractor when createEngine rejects with Engine already created", async () => {
      const ml = installTrialMl({
        createEngine: jest
          .fn()
          .mockRejectedValue(new Error("Engine already created")),
        runEngine: jest.fn(),
      });

      const text = "Alice Cooper emailed alice@example.com";
      await expect(
        messageHandler.handleDecodedMessage(extractRequest(text))
      ).resolves.toBeUndefined();

      expect(ml.runEngine).not.toHaveBeenCalled();
      expect(browser.tabs.create).not.toHaveBeenCalled();

      const sent = sentResource("entities-extracted");
      const texts = sent.entities.map((e: any) => e.text);
      expect(texts).toContain("alice@example.com");
      expect(texts).toContain("Alice Cooper");
    });

    // Requirement 8a
    it("merges BIO-prefixed tokens and WordPiece continuations into a single entity", async () => {
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          { entity: "B-PER", word: "John", score: 0.8 },
          { entity: "I-PER", word: "##son", score: 0.8 },
          { entity: "O", word: "joined", score: 0.5 },
          { entity: "B-ORG", word: "Open", score: 0.9 },
          { entity: "I-ORG", word: "AI", score: 0.9 },
        ]),
      });

      await messageHandler.handleDecodedMessage(
        extractRequest("Johnson joined Open AI")
      );

      const sent = sentResource("entities-extracted");
      expect(sent.entities).toEqual([
        { text: "Johnson", type: "person", confidence: 0.8 },
        { text: "Open AI", type: "organization", confidence: 0.9 },
      ]);
    });

    it("keeps adjacent B-PER start tokens as separate person entities", async () => {
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          { entity: "B-PER", word: "John", score: 0.9 },
          { entity: "B-PER", word: "Smith", score: 0.8 },
        ]),
      });

      await messageHandler.handleDecodedMessage(extractRequest("John Smith"));

      const sent = sentResource("entities-extracted");
      expect(sent.entities).toEqual([
        { text: "John", type: "person", confidence: 0.9 },
        { text: "Smith", type: "person", confidence: 0.8 },
      ]);
    });

    it("keeps adjacent U-PER singleton tokens as separate person entities", async () => {
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          { entity: "U-PER", word: "John", score: 0.9 },
          { entity: "U-PER", word: "Smith", score: 0.8 },
        ]),
      });

      await messageHandler.handleDecodedMessage(extractRequest("John Smith"));

      const sent = sentResource("entities-extracted");
      expect(sent.entities).toEqual([
        { text: "John", type: "person", confidence: 0.9 },
        { text: "Smith", type: "person", confidence: 0.8 },
      ]);
    });

    it("keeps consecutive aggregated entity_group tokens as separate entities", async () => {
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          { entity_group: "PER", word: "Alice", score: 0.9 },
          { entity_group: "PER", word: "Bob", score: 0.8 },
        ]),
      });

      await messageHandler.handleDecodedMessage(extractRequest("Alice Bob"));

      const sent = sentResource("entities-extracted");
      expect(sent.entities).toEqual([
        { text: "Alice", type: "person", confidence: 0.9 },
        { text: "Bob", type: "person", confidence: 0.8 },
      ]);
    });

    it("canonicalizes MISC and SU-prefixed labels to miscellaneous entities", async () => {
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          { entity: "MISC", word: "Quantum", score: 0.7 },
          { entity: "O", word: "and", score: 0.5 },
          { entity: "SU-MISC", word: "Riddle", score: 0.6 },
        ]),
      });

      await messageHandler.handleDecodedMessage(extractRequest("Quantum and Riddle"));

      const sent = sentResource("entities-extracted");
      expect(sent.entities).toEqual([
        { text: "Quantum", type: "miscellaneous", confidence: 0.7 },
        { text: "Riddle", type: "miscellaneous", confidence: 0.6 },
      ]);
    });

    // Requirement 8b
    it("filters ML entities by the requested entityTypes", async () => {
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          { entity_group: "PER", word: "Alice", score: 0.99 },
          { entity_group: "O", word: "works", score: 0.4 },
          { entity_group: "ORG", word: "Acme", score: 0.9 },
          { entity_group: "LOC", word: "London", score: 0.8 },
        ]),
      });

      await messageHandler.handleDecodedMessage(
        extractRequest("Alice works at Acme in London", ["person"])
      );

      const sent = sentResource("entities-extracted");
      expect(sent.entities).toEqual([
        { text: "Alice", type: "person", confidence: 0.99 },
      ]);
    });

    it("returns an empty list when ML tokens exist but entityTypes filtering removes them all, without mixing in heuristic entities", async () => {
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          { entity_group: "PER", word: "Alice", score: 0.99 },
        ]),
      });

      const text = "Alice emailed alice@example.com";
      await messageHandler.handleDecodedMessage(
        extractRequest(text, ["organization"])
      );

      const sent = sentResource("entities-extracted");
      expect(sent.entities).toEqual([]);
    });

    it("returns an empty list when entityTypes is an empty array on the ML path", async () => {
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([
          { entity_group: "PER", word: "Alice", score: 0.99 },
          { entity_group: "ORG", word: "Acme", score: 0.9 },
        ]),
      });

      await messageHandler.handleDecodedMessage(
        extractRequest("Alice at Acme", [])
      );

      const sent = sentResource("entities-extracted");
      expect(sent.entities).toEqual([]);
    });

    it("returns an empty list when entityTypes is an empty array on the heuristic fallback path", async () => {
      await expect(
        messageHandler.handleDecodedMessage(
          extractRequest("Alice Cooper emailed alice@example.com", [])
        )
      ).resolves.toBeUndefined();

      const sent = sentResource("entities-extracted");
      expect(sent.entities).toEqual([]);
    });
  });

  describe("ml-classify-text", () => {
    it("runs zero-shot-classification with a single request object and maps pipeline labels/scores into category, confidence and allResults", async () => {
      const text = "I love this product";
      const categories = ["positive", "negative"];
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue({
          sequence: text,
          labels: ["positive", "negative"],
          scores: [0.92, 0.08],
        }),
      });

      await messageHandler.handleDecodedMessage(
        classifyRequest(text, categories)
      );

      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.createEngine).toHaveBeenCalledWith(
        expect.objectContaining({ taskName: "zero-shot-classification" })
      );
      expect(ml.runEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledWith({
        args: [text, categories],
      });
      expect(ml.runEngine.mock.calls[0]).toHaveLength(1);
      expect(ml.runEngine.mock.calls[0][0]).toEqual({
        args: [text, categories],
      });

      const sent = sentResource("text-classified");
      expect(sent.category).toBe("positive");
      expect(sent.confidence).toBeCloseTo(0.92, 5);
      expect(sent.allResults).toEqual([
        { category: "positive", confidence: 0.92 },
        { category: "negative", confidence: 0.08 },
      ]);
      expect(categories).toContain(sent.category);
    });

    it("pairs each score with its pipeline label and returns only requested categories even when category order differs", async () => {
      const categories = ["sports", "technology"];
      installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue({
          sequence: "Latest smartphone release",
          labels: ["technology", "sports"],
          scores: [0.85, 0.15],
        }),
      });

      await messageHandler.handleDecodedMessage(
        classifyRequest("Latest smartphone release", categories)
      );

      const sent = sentResource("text-classified");
      expect(sent.category).toBe("technology");
      expect(sent.confidence).toBeCloseTo(0.85, 5);
      expect(sent.allResults).toEqual([
        { category: "technology", confidence: 0.85 },
        { category: "sports", confidence: 0.15 },
      ]);
      for (const item of sent.allResults) {
        expect(categories).toContain(item.category);
      }
    });

    it.each<[string, unknown]>([
      ["null", null],
      ["an invalid object", { sequence: "text" }],
    ])(
      "falls back without throwing when runEngine resolves %s",
      async (_label, invalidResult) => {
        const categories = ["positive", "negative"];
        installTrialMl({
          createEngine: jest.fn().mockResolvedValue(undefined),
          runEngine: jest.fn().mockResolvedValue(invalidResult),
        });

        await expect(
          messageHandler.handleDecodedMessage(
            classifyRequest("Some text", categories)
          )
        ).resolves.toBeUndefined();

        const sent = sentResource("text-classified");
        expect(categories).toContain(sent.category);
        expect(typeof sent.confidence).toBe("number");
        expect(sent.confidence).toBeGreaterThanOrEqual(0);
        expect(sent.confidence).toBeLessThanOrEqual(1);
        expect(Array.isArray(sent.allResults)).toBe(true);
        for (const item of sent.allResults) {
          expect(categories).toContain(item.category);
          expect(typeof item.confidence).toBe("number");
        }
        expect(browser.tabs.create).not.toHaveBeenCalled();
      }
    );
  });

  describe("ml-translate-text", () => {
    it("creates the m2m100 q8 translation engine and runs it with tgt_lang only when sourceLanguage is omitted", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([{ translation_text: "Hola" }]),
      });

      await messageHandler.handleDecodedMessage(translateRequest("Hello world"));

      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.createEngine).toHaveBeenCalledWith(
        expect.objectContaining({
          taskName: "translation",
          modelHub: "huggingface",
          modelId: "Xenova/m2m100_418M",
          dtype: "q8",
        })
      );
      expect(ml.runEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledWith({
        args: ["Hello world"],
        options: { tgt_lang: "es" },
      });
      expect(ml.runEngine.mock.calls[0]).toHaveLength(1);

      const sent = sentResource("text-translated");
      expect(sent.translatedText).toBe("Hola");
      expect(sent.targetLanguage).toBe("es");
      expect(sent.sourceLanguage).toBe("auto");
    });

    it("treats sourceLanguage 'auto' as auto-detect and omits src_lang from runEngine options", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([{ translation_text: "Hola" }]),
      });

      await messageHandler.handleDecodedMessage(
        translateRequest("Hello world", "es", "auto")
      );

      expect(ml.runEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledWith({
        args: ["Hello world"],
        options: { tgt_lang: "es" },
      });
      expect(ml.runEngine.mock.calls[0]).toHaveLength(1);
      const sent = sentResource("text-translated");
      expect(sent.translatedText).toBe("Hola");
      expect(sent.targetLanguage).toBe("es");
      expect(sent.sourceLanguage).toBe("auto");
    });

    it("passes both src_lang and tgt_lang when sourceLanguage is provided", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([{ translation_text: "Hola" }]),
      });

      await messageHandler.handleDecodedMessage(
        translateRequest("Hello world", "es", "en")
      );

      expect(ml.runEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledWith({
        args: ["Hello world"],
        options: { src_lang: "en", tgt_lang: "es" },
      });
      expect(ml.runEngine.mock.calls[0]).toHaveLength(1);
      const sent = sentResource("text-translated");
      expect(sent.translatedText).toBe("Hola");
      expect(sent.targetLanguage).toBe("es");
    });

    it("lowercases uppercase language codes when building m2m100 options and response fields", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([{ translation_text: "Hola" }]),
      });

      await messageHandler.handleDecodedMessage(
        translateRequest("Hello world", "ES", "EN")
      );

      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledWith({
        args: ["Hello world"],
        options: { src_lang: "en", tgt_lang: "es" },
      });
      const sent = sentResource("text-translated");
      expect(sent.translatedText).toBe("Hola");
      expect(sent.targetLanguage).toBe("es");
      expect(sent.sourceLanguage).toBe("en");
    });

    it("lowercases an uppercase targetLanguage without source and omits src_lang", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue([{ translation_text: "Hola" }]),
      });

      await messageHandler.handleDecodedMessage(
        translateRequest("Hello world", "ES")
      );

      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledWith({
        args: ["Hello world"],
        options: { tgt_lang: "es" },
      });
      const sent = sentResource("text-translated");
      expect(sent.translatedText).toBe("Hola");
      expect(sent.targetLanguage).toBe("es");
      expect(sent.sourceLanguage).toBe("auto");
    });

    it("falls back without calling the ML API when the trialML permission is unavailable", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn(),
      });
      mockTrialMlPermission(false);

      await expect(
        messageHandler.handleDecodedMessage(translateRequest("Hello world"))
      ).resolves.toBeUndefined();

      expect(ml.createEngine).not.toHaveBeenCalled();
      expect(ml.runEngine).not.toHaveBeenCalled();
      expect(browser.tabs.create).not.toHaveBeenCalled();

      const sent = sentResource("text-translated");
      expect(sent.targetLanguage).toBe("es");
      expect(sent.translatedText).toContain(
        "[Translation unavailable - trial ML engine not accessible]"
      );
      expect(sent.translatedText).toContain("Hello world");
      expect(sent.translatedText.length).toBeGreaterThan(0);
    });

    it.each<[string, string, string | undefined]>([
      ["invalid target language", "spanish", undefined],
      ["invalid source language", "es", "e1"],
    ])(
      "falls back to heuristic translation without creating an engine for %s",
      async (_label, targetLanguage, sourceLanguage) => {
        const ml = installTrialMl({
          createEngine: jest.fn().mockResolvedValue(undefined),
          runEngine: jest.fn(),
        });

        await expect(
          messageHandler.handleDecodedMessage(
            translateRequest("Hello world", targetLanguage, sourceLanguage)
          )
        ).resolves.toBeUndefined();

        expect(ml.createEngine).not.toHaveBeenCalled();
        expect(ml.runEngine).not.toHaveBeenCalled();
        expect(browser.tabs.create).not.toHaveBeenCalled();

        const sent = sentResource("text-translated");
        expect(sent.translatedText).toContain(
          "[Translation unavailable - trial ML engine not accessible]"
        );
        expect(sent.translatedText).toContain("Hello world");
      }
    );
  });

  describe("ml-answer-question", () => {
    // Requirement 7
    it("returns the unable-to-determine message when the ML permission is unavailable and no context keyword matches the question", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn(),
      });
      mockTrialMlPermission(false);

      const request = answerRequest(
        "Water boils at a hundred degrees.",
        "Who founded Rome?"
      );

      await expect(
        messageHandler.handleDecodedMessage(request)
      ).resolves.toBeUndefined();

      const sent = sentResource("question-answered");
      expect(sent.answer).toBe(
        "Unable to determine an answer from the provided context."
      );
      expect(ml.createEngine).not.toHaveBeenCalled();
      expect(ml.runEngine).not.toHaveBeenCalled();
      expect(browser.tabs.create).not.toHaveBeenCalled();
    });

    it("calls runEngine with a single { args: [question, context] } request and reports the ML answer and confidence", async () => {
      const context = "The capital of France is Paris.";
      const question = "What is the capital of France?";
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn().mockResolvedValue({
          answer: "Paris",
          score: 0.95,
        }),
      });

      await messageHandler.handleDecodedMessage(
        answerRequest(context, question)
      );

      expect(ml.createEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledTimes(1);
      expect(ml.runEngine).toHaveBeenCalledWith({
        args: [question, context],
      });
      expect(ml.runEngine.mock.calls[0]).toHaveLength(1);

      const sent = sentResource("question-answered");
      expect(sent.answer).toBe("Paris");
      expect(sent.confidence).toBeCloseTo(0.95, 5);
    });

    it("returns the matching context sentence when ML is unavailable and a question keyword occurs in the context", async () => {
      const ml = installTrialMl({
        createEngine: jest.fn().mockResolvedValue(undefined),
        runEngine: jest.fn(),
      });
      mockTrialMlPermission(false);

      const context =
        "The meeting is scheduled for 3pm tomorrow. The weather will be sunny.";
      const question = "When is the meeting?";

      await expect(
        messageHandler.handleDecodedMessage(answerRequest(context, question))
      ).resolves.toBeUndefined();

      expect(ml.createEngine).not.toHaveBeenCalled();
      expect(ml.runEngine).not.toHaveBeenCalled();
      expect(browser.tabs.create).not.toHaveBeenCalled();

      const sent = sentResource("question-answered");
      expect(sent.answer).not.toBe(
        "Unable to determine an answer from the provided context."
      );
      expect(sent.answer).toContain("The meeting is scheduled for 3pm tomorrow");
      expect(sent.answer).not.toContain("weather");
    });
  });
});