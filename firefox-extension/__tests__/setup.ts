// Jest setup file for browser API mocking

// Mock the browser API completely
const mockBrowser = {
  tabs: {
    create: jest.fn(),
    remove: jest.fn(),
    query: jest.fn(),
    get: jest.fn(),
    executeScript: jest.fn(),
    move: jest.fn(),
    update: jest.fn(),
    group: jest.fn(),
    duplicate: jest.fn(),
    reload: jest.fn(),
    setZoom: jest.fn(),
    getZoom: jest.fn(),
    goBack: jest.fn(),
    goForward: jest.fn(),
    discard: jest.fn(),
    highlight: jest.fn(),
  },
  tabGroups: {
    update: jest.fn(),
  },
  history: {
    search: jest.fn(),
  },
  find: {
    find: jest.fn(),
    highlightResults: jest.fn(),
  },
  storage: {
    local: {
      get: jest.fn(),
      set: jest.fn(),
    },
    sync: {
      get: jest.fn(),
      set: jest.fn(),
    },
    session: {
      get: jest.fn(),
      set: jest.fn(),
    },
  },
  permissions: {
    contains: jest.fn(),
  },
  runtime: {
    getURL: jest.fn(),
    getBrowserInfo: jest.fn(),
  },
  windows: {
    create: jest.fn(),
    getAll: jest.fn(),
    get: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    getCurrent: jest.fn(),
  },
  downloads: {
    download: jest.fn(),
    search: jest.fn(),
    cancel: jest.fn(),
    open: jest.fn(),
  },
  bookmarks: {
    create: jest.fn(),
    get: jest.fn(),
    getTree: jest.fn(),
    search: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    removeTree: jest.fn(),
  },
  cookies: {
    getAll: jest.fn(),
    set: jest.fn(),
    remove: jest.fn(),
  },
  alarms: {
    create: jest.fn(),
    getAll: jest.fn(),
    clear: jest.fn(),
    get: jest.fn(),
    onAlarm: {
      addListener: jest.fn(),
    },
  },
  webRequest: {
    onBeforeRequest: {
      addListener: jest.fn(),
      removeListener: jest.fn(),
    },
    onResponseStarted: {
      addListener: jest.fn(),
      removeListener: jest.fn(),
    },
  },
  commands: {
    getAll: jest.fn(),
    update: jest.fn(),
    onCommand: {
      addListener: jest.fn(),
    },
  },
};

// Override the global browser object
Object.defineProperty(global, 'browser', {
  value: mockBrowser,
  writable: true,
  configurable: true,
});

// Export for use in tests
export { mockBrowser };
