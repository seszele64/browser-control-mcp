# Browser Control MCP

[![Firefox Add-on](./.github/addon_badge.svg)](https://addons.mozilla.org/en-US/firefox/addon/browser-control-mcp/)

An MCP server paired with a Firefox browser extension that provides AI assistants with access to tab management, browsing history, and webpage text content.

## Features

The MCP server provides **65 browser automation tools** organized into categories:

### Tab Management (16 tools)
- **Basic**: Open/close tabs, get tab list, reorder tabs, create tab groups
- **Advanced**: Discard, reload, duplicate, zoom, mute/unmute, navigate back/forward, print, select multiple

### Window Management (5 tools)
- Create, list, update, close windows; move tabs between windows

### Content Extraction (14 tools)
- **Basic**: Get page content, find/highlight text
- **Scripting**: Click elements, fill inputs, scroll, execute scripts, highlight, extract text/attributes, simulate keypress
- **Advanced**: Extract tables, forms, links, images, structured data (JSON-LD/microdata)

### Browser Data (14 tools)
- **History**: Search browsing history
- **Bookmarks**: Create, get, search, update, delete bookmarks
- **Downloads**: Start, get, cancel, open downloads
- **Cookies**: Get, set, delete cookies
- **Storage**: Get/set extension storage data

### AI & Automation (9 tools)
- **ML API (Firefox 134+)**: Summarize page, classify text, answer questions, extract entities, translate
- **Keyboard Shortcuts**: Register shortcuts, list shortcuts
- **Scheduled Tasks**: Create, list, cancel scheduled tasks
- **Network Monitoring**: Start/stop monitoring, get/clear logs

## Example use-cases:

### Tab Management
- *"Close all non-work-related tabs in my browser."*
- *"Group all development related tabs into a new group called 'Development'."*
- *"Mute all tabs except the active one."*
- *"Reload all tabs that haven't been accessed in the last hour."*

### Browser Data Management
- *"Search my bookmarks for recipes and open the 5 most recent ones."*
- *"Download all PDFs linked on this page."*
- *"Clear all cookies for social media sites."*
- *"Schedule a task to open my morning news sites at 8 AM daily."*

### Content Extraction & Analysis
- *"Extract all tables from this Wikipedia page and convert them to CSV."*
- *"Fill out this form with my contact information and submit it."*
- *"Extract all links from this page and categorize them as internal or external."*
- *"Summarize this article using the browser's local AI."*

### Web Automation
- *"Click through this pagination and extract data from all pages."*
- *"Monitor network requests while I load this page to find API endpoints."*
- *"Scroll to the comments section and extract the top 10 comments."*

## Tool Reference

### Tab Management

| Tool | Description | Permission |
|------|-------------|------------|
| open-browser-tab | Open a new browser tab | tabs |
| close-browser-tabs | Close specified tabs by IDs | tabs |
| get-list-of-open-tabs | Get list of open tabs with pagination | tabs |
| group-browser-tabs | Organize tabs into a tab group | tabs |
| reorder-browser-tabs | Change order of open tabs | tabs |
| discard-tab | Discard tab to free memory (reloads when selected) | tabs |
| reload-tab | Reload a browser tab | tabs |
| duplicate-tab | Duplicate a browser tab | tabs |
| set-tab-zoom | Set zoom level for a tab | tabs |
| get-tab-zoom | Get zoom level for a tab | tabs |
| mute-tab | Mute audio in a tab | tabs |
| unmute-tab | Unmute audio in a tab | tabs |
| navigate-tab-back | Navigate back in tab history | tabs |
| navigate-tab-forward | Navigate forward in tab history | tabs |
| print-tab | Print a browser tab | tabs |
| select-multiple-tabs | Select multiple tabs for batch operations | tabs |

### Window Management

| Tool | Description | Permission |
|------|-------------|------------|
| create-window | Create a new browser window | windows |
| get-window-list | Get list of browser windows | windows |
| update-window | Update window properties (size, position, state) | windows |
| close-window | Close a browser window | windows |
| move-tab-to-window | Move a tab to a different window | tabs, windows |

### Content Extraction

| Tool | Description | Permission |
|------|-------------|------------|
| get-tab-web-content | Get full text content and links from a page | activeTab |
| find-highlight-in-browser-tab | Find and highlight text in a tab | activeTab |
| click-element | Click an element by CSS selector | scripting |
| fill-input | Fill an input field by CSS selector | scripting |
| scroll-to-element | Scroll an element into view | scripting |
| execute-script | Execute custom JavaScript in a tab | scripting |
| highlight-element | Temporarily highlight an element | scripting |
| extract-element-text | Extract text from elements | scripting |
| extract-element-attribute | Extract attribute values from elements | scripting |
| simulate-keypress | Simulate keyboard key press | scripting |
| extract-tables | Extract table data from pages | activeTab |
| extract-forms | Extract form structure and values | activeTab |
| extract-links | Extract links with metadata | activeTab |
| extract-images | Extract image information | activeTab |
| extract-structured-data | Extract JSON-LD/microdata (schema.org) | activeTab |

### Browser Data

| Tool | Description | Permission |
|------|-------------|------------|
| get-recent-browser-history | Get browsing history with optional search | history |
| create-bookmark | Create a new bookmark | bookmarks |
| get-bookmarks | Get bookmarks by ID or full tree | bookmarks |
| search-bookmarks | Search bookmarks by query | bookmarks |
| update-bookmark | Update bookmark title or URL | bookmarks |
| delete-bookmark | Delete a bookmark or folder | bookmarks |
| start-download | Start a download from URL | downloads |
| get-downloads | Get download list with filters | downloads |
| cancel-download | Cancel an in-progress download | downloads |
| open-download | Open a downloaded file | downloads |
| get-cookies | Get cookies for a URL | cookies |
| set-cookie | Set a cookie | cookies |
| delete-cookie | Delete a cookie | cookies |
| get-storage-data | Get extension storage data | storage |
| set-storage-data | Set extension storage data | storage |

### AI & Automation (Firefox 134+)

| Tool | Description | Permission |
|------|-------------|------------|
| ml-summarize-page | Summarize page content using local AI | tabs, trialML |
| ml-classify-text | Classify text into categories | trialML |
| ml-answer-question | Answer questions based on context | trialML |
| ml-extract-entities | Extract named entities from text | trialML |
| ml-translate-text | Translate text to another language | trialML |
| register-keyboard-shortcut | Register a global keyboard shortcut | None (`commands` manifest key) |
| list-registered-shortcuts | List all registered shortcuts | None (`commands` manifest key) |
| create-scheduled-task | Create a scheduled task | alarms |
| list-scheduled-tasks | List all scheduled tasks | alarms |
| cancel-scheduled-task | Cancel a scheduled task | alarms |
| start-network-monitoring | Start monitoring HTTP requests | webRequest, tabs |
| stop-network-monitoring | Stop network monitoring | webRequest, tabs |
| get-network-logs | Get captured network logs | webRequest, tabs |
| clear-network-logs | Clear network logs | webRequest, tabs |

#### ML API notes (Firefox 134+)

- **One engine per extension**: Firefox `trial.ml` allows only one ML engine per extension at a time and exposes no delete or task-switch API. Only the first ML task used in an extension session gets ML results; using a different ML tool in the same session falls back to heuristics until the extension reloads (or the engine is evicted).
- **Tasks and models**: `ml-classify-text` uses the `zero-shot-classification` task so caller-supplied `categories` are honored. `ml-translate-text` creates the translation engine with `Xenova/m2m100_418M` (`modelHub: "huggingface"`, `dtype: "q8"`) and accepts 2-letter m2m100 language codes (case-insensitive; omit `sourceLanguage` for auto-detect).
- **Entity extraction**: The ML token-classification model emits only `person`, `location`, `organization`, and `miscellaneous` (`PER`/`LOC`/`ORG`/`MISC`). `date` and `email` are recognized only by the heuristic fallback when ML is unavailable; with an ML engine active, requesting only unsupported entity types (e.g. `["date"]` or `["email"]`) returns an empty `entities` list.
- **First-run downloads**: First use downloads model files (the quantized `m2m100` model is roughly 0.6–0.95 GB) and may take minutes. ML (`ml-*`) MCP requests use an extended timeout to allow the first download, while other requests keep the short timeout.
- **Experimental**: The Firefox `trial.ml` / `trialML` API is experimental and may change or be removed in future Firefox versions.

## Comparison to web automation MCP servers

The MCP server and Firefox extension combo is designed to be more secure than web automation MCP servers, enabling safer use with the user's personal browser.

* It does not support web page modification, page interactions, or arbitrary scripting.
* Reading webpage content requires the user's explicit consent in the browser for each domain. This is enforced at the extension's manifest level.
* It uses a local-only connection with a shared secret between the MCP server and extension.
* No remote data collection or tracking.
* It provides an extension-side audit log for tool calls and tool enable/disable configuration.
* The extension includes no runtime third-party dependencies.

**Important note**: Browser Control MCP is still experimental. Use at your own risk. You should practice caution as with any other MCP server and authorize/monitor tool calls carefully.

## Installation

### Permissions Required

The extension requires specific Firefox permissions based on the tools you want to use:

- **tabs**: Tab management (open, close, reorder, group, etc.)
- **tabGroups**: Tab group management
- **activeTab**: Content extraction from current tab
- **history**: Browse and search history
- **bookmarks**: Manage bookmarks
- **downloads**: Handle downloads
- **cookies**: Manage cookies
- **storage**: Extension storage access
- **alarms**: Scheduled tasks
- **webRequest** / **webRequestBlocking**: Network monitoring
- **trialML** (optional, Firefox 134+): On-device AI/ML features (summarize, classify, answer, entities, translate); falls back to heuristic text analysis if not granted or unavailable
- **find** (optional): Find and highlight text in tabs
- **\*://\*/\*** (optional): Access to all websites

Keyboard shortcuts are declared via the top-level `commands` manifest key (not a permission). The extension predefines five manifest slots (`shortcut-1`…`shortcut-5`), which `register-keyboard-shortcut` allocates to caller-supplied names; at most 5 shortcuts can be active at once. Registration fails with an MCP error result when all slots are in use, the name already exists, or the shortcut conflicts with another command; successful registration reports the caller name and normalized shortcut. `list-registered-shortcuts` returns text lines for only shortcuts that are actually registered (no placeholder manifest commands). Pressing a registered shortcut logs its caller name and slot in the extension console; there is no MCP callback or event parameter in this version.

### Option 1: Install the Firefox and Claude Desktop extensions

The Firefox extension / add-on is [available on addons.mozilla.org](https://addons.mozilla.org/en-US/firefox/addon/browser-control-mcp/). You can also download and open the latest pre-built version from this GitHub repository: [browser-control-mcp-1.6.0.xpi](https://github.com/eyalzh/browser-control-mcp/releases/download/v1.6.0/browser-control-1.6.0.xpi). Complete the installation based on the instructions in the "Manage extension" page, which will open automatically after installation.

The add-on's "Manage extension" page will include a link to the Claude Desktop DXT file. You can also download it here: [mcp-server-v1.6.0.dxt](
https://github.com/eyalzh/browser-control-mcp/releases/download/v1.6.0/mcp-server-v1.6.0.dxt). After downloading the file, open it or drag it into Claude Desktop's settings window. Make sure to enable the DXT extension after installing it. This will only work with the latest versions of Claude Desktop. If you wish to install the MCP server locally, see the MCP configuration below.

### Option 2: Build from code

To build from code, clone this repository, then run the following commands in the main repository directory to build both the MCP server and the browser extension.
```
npm install
npm run build
```

#### Installing a Firefox Temporary Add-on 

To install the extension on Firefox as a Temporary Add-on:

1. Type `about:debugging` in the Firefox URL bar
2. Click on "This Firefox"
3. click on "Load Temporary Add-on..."
4. Select the `manifest.json` file under the `firefox-extension` folder in this project
5. The extension's preferences page will open. Copy the secret key to your clipboard. It will be used to configure the MCP server.

Alternatively, to install a permanent add-on, you can install the [Browser Control MCP on addons.mozilla.org](https://addons.mozilla.org/en-US/firefox/addon/browser-control-mcp/) and then configure the MCP Server as detailed below.

If you prefer not to run the extension on your personal Firefox browser, an alternative is to download a separate Firefox instance (such as Firefox Developer Edition, available at https://www.mozilla.org/en-US/firefox/developer/).


#### MCP Server configuration

After installing the browser extension, add the following configuration to your mcpServers configuration (e.g. `claude_desktop_config.json` for Claude Desktop):
```json
{
    "mcpServers": {
        "browser-control": {
            "command": "node",
            "args": [
                "/path/to/repo/mcp-server/dist/server.js"
            ],
            "env": {
                "EXTENSION_SECRET": "<secret_on_firefox_extension_options_page>",
                "EXTENSION_PORT": "8089" 
            }
        }
    }
}
```
Replace `/path/to/repo` with the correct path.

Set the EXTENSION_SECRET to the value shown on the extension's preferences page in Firefox (you can access it at `about:addons`). You can also set the EXTENSION_PORT environment variable to specify the port that the MCP server will use to communicate with the extension (default is 8089).

It might take a few seconds for the MCP server to connect to the extension.

##### Configure the MCP server with Docker

Alternatively, you can use a Docker-based configuration. To do so, build the mcp-server Docker image:
```
docker build -t browser-control-mcp .
```

and use the following mcpServers configuration:

```json
{
    "mcpServers": {
        "browser-control": {
            "command": "docker",
            "args": [
                "run",
                "--rm",
                "-i",
                "-p", "127.0.0.1:8089:8089",
                "-e", "EXTENSION_SECRET=<secret_from_extension>",
                "-e", "CONTAINERIZED=true",
                "browser-control-mcp"
            ]
        }
    }
}
```
