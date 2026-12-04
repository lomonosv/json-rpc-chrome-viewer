# JSON-RPC Chrome Viewer

A Chrome DevTools extension for working with **JSON-RPC** traffic. It adds a dedicated panel that captures JSON-RPC calls over both HTTP and WebSocket, decodes them, and presents them in a way that is actually readable - instead of hunting through the Network tab for POSTs that all share the same URL.

**[Website and live demo](https://json-rpc-chrome-viewer.lomonos.com.ua/)** · [Chrome Web Store](https://chromewebstore.google.com/detail/json-rpc-chrome-viewer/bfkookcjhlalpmeedppachhdkhmflbah)

Built on Manifest V3. MIT licensed.

## Why

Every JSON-RPC call to a given endpoint hits the same URL with the same method (`POST`), so Chrome's Network panel shows a wall of identical-looking rows. This extension keys off the RPC method name instead, splits batches into individual entries, pairs each request with its response, and lets you filter, sort and resend.

## Features

**Capture**

- Detects JSON-RPC 2.0 requests automatically - no configuration or URL patterns to set up
- **WebSocket support** - intercepts `window.WebSocket` to capture RPC messages over sockets, including SockJS-style encoded frames
- **Batch requests** are split into one row per call, with responses correlated back by `id`
- **Background accumulation** - requests are buffered from the moment DevTools opens, so calls made before you switch to the panel are not lost
- **Keep log** across page navigations
- **Server-side calls** - JSON-RPC calls your server makes while answering a page (SSR renders, BFF handlers) are listed beside the browser's own, gathered under one collapsible **SERVER** group. **This needs the [`@json-rpc-chrome-viewer/server-logger`](https://www.npmjs.com/package/@json-rpc-chrome-viewer/server-logger) package installed in your app** - the browser never sees those calls on the wire, so the server has to report them. Without the package nothing changes

**Inspect**

- **Four list styles**, switched from the toolbar or the command palette and remembered: **Table** (columns and waterfall), **Inspector** (a dense list where the selected call opens in place with its timing), **Conversation** (each call as a request and its reply) and **Timeline** (one lane per method on a zoomable time axis)
- **Command palette** (`⌘K` / `Ctrl+K`) - jump to any method, switch style, flip the include toggles, mock or copy the selected call
- Side-by-side request and response panes with a collapsible JSON tree
- **Collapsed nodes show a preview** of what they hold - `key: value, …` instead of an anonymous `...`
- **Convert a response to TypeScript types** with one click
- **Resend a request** after editing its body
- Copy request or response to the clipboard, or **copy a method name** straight from its row
- Error and unparseable-response rows are colour-coded
- **CORS badge** for cross-origin calls, **WebSocket badge** for socket messages

**Navigate**

- **Waterfall column** showing each request's start offset and duration on a shared timeline, with the bar split into connection / request / waiting / download phases
- **Timing breakdown on hover** - Queueing, Stalled, DNS, connection, SSL, request sent, waiting and content download, like the Network panel's popover. Hovering a phase highlights it on the bar
- **Search** across method names, request params, response results and error codes/messages - switch scope between Method, Request, Response or All, with an optional case-sensitive toggle. Matches are highlighted in the list and in both JSON panes
- **Sortable columns** - click any header to sort ascending/descending
- **Resizable and reorderable columns** - drag a column's left divider to resize it, or drag the header itself to change the order. Both persist
- **Configurable columns** - show or hide Waterfall, Status, Size and Time
- Keyboard navigation with <kbd>↑</kbd> / <kbd>↓</kbd>, scrolling the selection into view
- Resizable panes that remember their size
- Autoscroll to the latest request

**Intercept**

- **Mock a JSON-RPC response** without touching the network - a rule matches a method (exact, or a `*` glob) optionally narrowed by a URL substring, and answers with a `result` or `error` body, a custom HTTP status and an optional delay
- Matched calls never reach the server; unmatched items in a partially-mocked batch are still sent for real
- **Syntax-highlighted rule body** - the response editor colours keys, strings, numbers and literals as you type, and marks a rule inert until its JSON parses
- **Seed a rule from any request** with one click on its row - it copies the method name and the current response straight into a new rule and opens the rule dialog on it
- Rules apply only to the inspected tab, and only while the panel is open and interception is armed - closing DevTools or the page never leaves a tab silently mocked

**Troubleshoot**

- **Resilient capture** - for when requests show up in Chrome's Network tab but not here. Another DevTools extension patching `window.fetch` makes Chrome credit _it_ as the request's initiator, and this panel is then never told the request happened. **React DevTools 7.0.1 does this.** Turning this on reads requests inside the page instead of relying on Chrome to report them
- Also shows each call **while it is still in flight**, with a live-growing waterfall bar, so a slow or hanging request is visible immediately

**Appearance**

- Dark and light themes, following the DevTools theme by default
- ~35 selectable JSON tree viewer colour themes
- Configurable default JSON tree open state, separately for HTTP and WebSocket messages - and when set to Expanded, how many levels deep to open
- **Request view** - Panes (default), with the request list beside a fixed request/response pane, or **Accordion**, where selecting a row expands its request and response inline, directly underneath it in the list
- **Adapts to a narrow panel** - docked to the side, the toolbar folds its least-used toggles away, the list drops to the Method column alone, and Panes falls back to Accordion. Nothing is written to your settings, so widening the panel restores everything

## Install

### From the Chrome Web Store

Search for **JSON-RPC Chrome Viewer** in the Chrome Web Store and click Add to Chrome.

### From source

```bash
git clone https://github.com/lomonosv/json-rpc-chrome-viewer.git
cd json-rpc-chrome-viewer
npm install -g corepack   # Node 25+ no longer bundles it
corepack enable pnpm
corepack install -g pnpm@12.13.0
pnpm install
pnpm exec nx run extension:build
```

Then open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the generated `packages/extension/build/` directory.

See [Environment](#environment) for optional crash reporting.

## Usage

1. Open Chrome DevTools on a page that makes JSON-RPC calls.
2. Select the **JSON-RPC Chrome Viewer** panel.
3. Trigger some traffic. Requests appear as they complete; WebSocket messages appear as they arrive.

Select a row to see its request and response. The toolbar holds the search field, its scope selector and a **Aa** case-sensitivity toggle; the gear icon opens Settings.

A request is treated as JSON-RPC when it is a POST with an `application/json` body containing `"jsonrpc": "2.0"`. WebSocket frames are matched the same way.

## Settings

The dialog is organised into tabs, each holding a couple of grouped panels.

| Tab             | Setting                                                                                                                                                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preferences     | **General**: Keep log · Autoscroll to the latest request<br>**Filters**: Include JSON-RPC logs · Include WebSocket logs · Include server-side logs (needs [server-logger](https://www.npmjs.com/package/@json-rpc-chrome-viewer/server-logger)) |
| Appearance      | **Layout**: Request view (Panes / Accordion) · Theme · Server calls group (Collapsed / Expanded)<br>**Request row**: Show url for each request · CORS badge · Websocket badge<br>**Columns**: Waterfall, Status, Size, Time                     |
| JSON Viewer     | **JSON tree**: Theme · Open state · Expand level (shown only when Open state is Expanded) · Preview collapsed nodes<br>**Websocket messages**: Open state                                                                                       |
| Troubleshooting | Resilient capture (patch fetch in page)                                                                                                                                                                                                         |

Search scope and case sensitivity live in the toolbar rather than this dialog, but persist the same way.

### Requests are missing from the panel

If a request appears in Chrome's Network tab but never in this panel, another DevTools extension is almost certainly patching `window.fetch`. Chrome then credits that extension as the request's initiator and stops reporting the request to `chrome.devtools.network`, which is what this panel listens on - so the request becomes invisible here while remaining visible in the Network tab. **React DevTools 7.0.1 instruments `fetch` this way.**

Enable **Resilient capture** in Settings to work around it: the panel then reads requests from inside the page rather than relying on Chrome to report them. The trade-offs are that this extension patches `window.fetch` on every page (so `fetch.toString()` no longer reads as native, and other DevTools extensions may in turn stop seeing these requests), only `fetch` is covered - not `XMLHttpRequest` - and a page that captured `fetch` before the extension loaded is still missed.

Settings persist in `chrome.storage.local`, along with pane sizes and column widths/order. The Method column is always shown, since it identifies the row, and is the only one that cannot be resized or reordered - it absorbs whatever width the other columns give up.

## Permissions

| Permission                  | Why                                                  |
| --------------------------- | ---------------------------------------------------- |
| `storage`                   | Persist settings, pane sizes and column widths/order |
| `activeTab`, `scripting`    | Register the WebSocket interceptor in the page       |
| `clipboardWrite`            | Copy request/response payloads and method names      |
| `http://*/*`, `https://*/*` | Observe traffic on the inspected page                |

Captured traffic stays local - it is held in memory in the DevTools panel and is not transmitted anywhere. The only outbound requests the extension makes are optional crash reports from its own panel code, sent when a `SENTRY_DSN` is configured at build time.

## Development

Requires **Node 26+** and **pnpm 12.13.0**, pinned in `package.json`'s `devEngines.packageManager` (`npm install -g corepack && corepack enable pnpm && corepack install -g pnpm@12.13.0` gets it; Node 25+ no longer bundles Corepack). pnpm then downloads the Node version pinned in `devEngines.runtime` (26.13.0) and runs every script on it.

Tasks run through [Nx](https://nx.dev). Projects: `extension`, `server-logger`, `site`; targets are in each `project.json`.

```bash
pnpm install
pnpm run build
pnpm run lint       # oxlint (+ stylelint for the extension)
pnpm run typecheck
pnpm run format     # oxfmt
pnpm run dev:site
pnpm run graph

pnpm exec nx run extension:build
pnpm exec nx run extension:build:production   # also uploads source maps to Sentry
pnpm exec nx affected -t lint typecheck build
```

Plain `npm` refuses to run in the repo root unless your shell's Node is exactly 26.13.0, because npm enforces `devEngines.runtime` itself. Run everything through `pnpm`.

#### Supply-chain policy

`pnpm-workspace.yaml` hardens installs, and pnpm 12 rejects unknown keys there, so a typo cannot silently disable a policy:

- **`minimumReleaseAge: 10080`** - nothing published in the last 7 days is installed. A dependency bump whose floor is younger than that fails until it matures.
- **`trustPolicy: no-downgrade`** - a release published with weaker provenance than an earlier one fails the install.
- **`blockExoticSubdeps`** - transitive dependencies must come from the registry, never from git or a tarball URL.
- **`strictDepBuilds`** - dependency install scripts do not run unless `allowBuilds` approves them, and an unreviewed one fails the install.

Exceptions (`minimumReleaseAgeExclude`, `trustPolicyExclude`) name an exact `pkg@version`, never a bare package name, with a comment explaining why.

`nx run extension:build` writes the unpacked extension to `packages/extension/build/`. Reload it from `chrome://extensions` after each build to pick up changes.

There is no test suite; verification is lint, `tsc -noEmit`, and a build. Lint is expected to report zero problems.

### Environment

Optionally create a `.env` file in `packages/extension/`:

```ini
SENTRY_DSN=<your sentry dsn>
ENVIRONMENT=development
```

The build inlines these two values. Without `SENTRY_DSN`, no crash reports are sent.

`SENTRY_AUTH_TOKEN` is only used by `nx run extension:build:production` to upload source maps. A token in `.env` is used even if you pass `SENTRY_AUTH_TOKEN=`.

### Project layout

```
packages/
  extension/         The Chrome extension
    src/
      components/    React UI (co-located .scss modules)
      content/       Content scripts + service worker
      logic/         Contexts, request model, helpers
    static/          manifest.json, DevTools page, icons
    scripts/         esbuild build + env substitution
  server-logger/     npm package reporting server-side JSON-RPC calls
  site/              Landing site (embeds the extension's panel bundle)
docs/                Server capture wire format
```

The panel UI, the DevTools page, the content script and the page-level WebSocket interceptor run in four separate JavaScript realms. `CLAUDE.md` documents how they communicate.

### Release

```bash
pnpm run release:extension
```

Runs `release-it`: lints, typechecks, builds, bumps the version in both `packages/extension/package.json` and `packages/extension/static/manifest.json`, tags, and creates a GitHub release. The packaged `packages/extension/build/` directory is then uploaded to the Chrome Web Store manually.

## Contributing

Feature requests, bug reports and pull requests are welcome - please open an [issue](https://github.com/lomonosv/json-rpc-chrome-viewer/issues) or a PR.

## License

[MIT](LICENSE)
