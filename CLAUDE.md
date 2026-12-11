# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Manifest V3 Chrome extension that adds a **JSON-RPC Chrome Viewer** panel to DevTools. It captures JSON-RPC traffic over both HTTP and WebSocket, normalises it into one request model, and renders it with scoped search, a phase-segmented waterfall with timing breakdowns, sortable/resizable/reorderable columns, resizable panes, resend, themes and keyboard navigation. It can also **intercept** responses, answering matched methods from a local rule instead of the network.

## Layout

A pnpm workspace run by Nx. All code lives under `packages/`:

- `packages/extension` (Nx project `extension`) — the Chrome extension. **Paths in the extension sections below (`src/…`, `static/…`, `scripts/…`, `build/`) are relative to this package.**
- `packages/server-logger` (`server-logger`) — the published npm package (see Server-side capture).
- `packages/site` (`site`) — the landing site (see Landing site).

The root holds workspace tooling only: `nx.json`, `tsconfig.base.json`, `pnpm-workspace.yaml`, `oxlint.config.ts`, `oxfmt.config.ts`, release-it, `docs/` and CI. Each package declares its own dependencies; don't rely on hoisting from the root. Each package's `tsconfig.json` extends `tsconfig.base.json` (target, module, `bundler` resolution, `strict`, `esModuleInterop`, `skipLibCheck`) and adds its own `lib`, `types`, `jsx` and `paths`; `paths` stay per package because they resolve relative to the file that declares them.

## Nx

- Targets are defined only in each package's `project.json`, as `nx:run-commands` with `cwd: "{projectRoot}"`. Package `package.json` files have no scripts, except `server-logger`'s `prepublishOnly` for `npm publish` (excluded from inference with `"includedScripts": []`).
- Every project has `lint`, `typecheck` and `build`; all are cached via `targetDefaults` in `nx.json`, and `build` depends on `^build`.
- `site` has a `workspace:*` devDependency on the extension so `site:build` / `site:dev` run `extension:build` first (`prepare-demo.mjs` copies its bundle).
- `extension:build` bundles and runs `envSubstitute.js`. `build:production` adds `--release`, which enables the Sentry upload. Deploy runs it with `--skip-nx-cache`, since a cache hit would skip the upload. `SENTRY_DSN` and `ENVIRONMENT` are hashed as env inputs.
- **Nx loads `packages/extension/.env` into every extension task.** A `SENTRY_AUTH_TOKEN` there makes local `build:production` upload, and `SENTRY_AUTH_TOKEN=` cannot override it (dotenv-expand treats empty as unset). The DSN there also ends up in local site builds; Docker excludes `.env`.
- No Nx Cloud (`neverConnectToCloud`), so the cache is local and CI starts cold.

## Commands

From the repo root:

```bash
pnpm run build      # every project's build
pnpm run lint       # every project's lint (oxlint; extension adds stylelint)
pnpm run format     # oxfmt, whole repo (format:check in CI)
pnpm run typecheck  # every project's typecheck
pnpm run dev:site   # nx run site:dev (builds the extension bundle first)
pnpm run graph      # nx graph
pnpm run release:extension  # extension release-it (tags, GitHub release, bumps manifest version)

pnpm exec nx run extension:build                 # one target
pnpm exec nx run extension:build:production      # the release bundle: also uploads source maps to Sentry
pnpm exec nx run-many -t lint typecheck -p site  # one project
pnpm exec nx affected -t lint typecheck build    # changed since main (defaultBase)
```

There is **no test suite**. Verification is `pnpm exec nx run-many -t lint typecheck build`, as in CI.

### Package manager: pnpm, with supply-chain policies

The repo uses **pnpm 12.13.0**, pinned **once**, in `devEngines.packageManager` (recorded in `pnpm-lock.yaml` under `packageManagerDependencies`). There is deliberately no top-level `packageManager` field — it would duplicate the pin. Corepack reads only that field, so CI does not rely on it: it runs `corepack enable pnpm` and then `corepack install -g pnpm@<version read from devEngines>`, which keeps corepack's npm-signature check without a third-party setup action. `devEngines.runtime` pins Node **26.13.0** with `onFail: download`, so pnpm fetches that Node (locked in `pnpm-lock.yaml` with its integrity) and runs every script on it.

- **Plain `npm` fails in the repo root** with `EBADDEVENGINES` unless the shell's Node is exactly 26.13.0 — npm enforces `devEngines.runtime` itself. Under `pnpm run` it works, because the pinned Node is first on PATH; that is why `release-it` (which shells out to `npm version` for the bump) must be started as `pnpm run release:extension`, never `npx release-it`. `packages/server-logger` has no `devEngines`, so CI's `npm pack` / `npm publish` there are unaffected — they stay on npm because that is the client npm trusted publishing (OIDC) was proven with. The trusted publisher is registered on npmjs.com by workflow filename (`publish-server-logger.yml`); renaming the file breaks publishing until that setting is updated.
- **`pnpm-workspace.yaml` holds the policies, and pnpm 12 fails on an unknown key**, so a misspelling is caught rather than silently dropping a policy: `minimumReleaseAge: 10080` (7 days, strict), `trustPolicy: no-downgrade`, `blockExoticSubdeps`, `strictDepBuilds` with an explicit `allowBuilds` map, `verifyStoreIntegrity`, `engineStrict`.
- **Exceptions name an exact version, never a bare package** — a bare name exempts every future release, malicious ones included. The only one is `trustPolicyExclude: semver@6.3.1`, the maintainers' 6.x ReDoS backport published after 7.x moved to provenance.
- **A dependency bump can fail on age, not on a bug.** If a declared floor (`^x.y.z`) is younger than 7 days there is nothing installable in range; lower the floor to the newest mature release rather than excluding it, and raise it once it has aged.
- **Every `allowBuilds` entry is currently `false`.** esbuild, `@parcel/watcher`, `@sentry/cli`, `unrs-resolver` and `nx` all ship their binary as a per-platform optionalDependency and the script is only a fallback downloader/compiler. A new dependency with an install script fails the install until it gets an entry — decide it, do not flip `dangerouslyAllowAllBuilds`.
- **Don't reach for `npx`/`pnpm dlx` in CI.** The Chrome Web Store uploader is a pinned devDependency (`pnpm exec chrome-webstore-upload`) so the step holding the store credentials goes through the lockfile and policies like everything else.
- **CI workflows**: `verify.yml` (PRs and `main`), `deploy-extension.yml`, `deploy-site.yml` and `publish-server-logger.yml` (named for npm's trusted publisher, which is registered by filename). Setup (Node, corepack pnpm, frozen install) lives once in `.github/actions/setup`. **Node 25+ no longer bundles Corepack**, so it is installed from npm at a pinned version (`corepack@0.36.0`) in both `.github/actions/setup` and the site Dockerfile; keep the two in step. Actions are pinned to commit SHAs with the version in a comment; Dependabot updates them weekly with a 7-day cooldown. `setup-node` runs with `package-manager-cache: false`.

### Build gotchas

- **`nx run extension:build:production` uploads source maps to Sentry** whenever `SENTRY_AUTH_TOKEN` is set (shell or `.env`), creating a real release. The default build never uploads.
- `packages/extension/.env` is optional. `envSubstitute.js` inlines only `SENTRY_DSN` and `ENVIRONMENT`, into `.js` files only; unset values become `undefined`, because an extension page has no `process`.
- `packages/extension/build/` is the unpacked extension root — load it via `chrome://extensions` → Load unpacked.
- The extension version lives in **both** `packages/extension/package.json` and `packages/extension/static/manifest.json`; `@release-it/bumper` keeps them in sync during `pnpm run release:extension`. Don't hand-edit one alone. The root `package.json` carries no version.
- oxlint's `settings.react.version` is pinned (`'19.3'`). Keep it in step with the packages.

## Architecture

### Four execution contexts

The single most important thing to understand: code here runs in four separate JS realms that cannot share memory, and each has a different bundling story.

1. **DevTools page** — `static/index.js`. Plain JS, **not bundled or type-checked**, copied verbatim into the build. Registers the panel.
2. **Panel app** — `src/index.tsx` → React, bundled to `build/application.js`, hosted by `static/application.html`.
3. **Content script (ISOLATED world)** — `src/content/content.ts`. Declared in the manifest.
4. **Page scripts (MAIN world)** — `src/content/websockets.ts` and `src/content/interceptor.ts`. Registered _dynamically_ by the service worker (`src/content/background.ts`) under one `main-world` id with `world: 'MAIN'`, because they must monkey-patch `window.WebSocket` and `window.fetch` inside the page's own realm, which an isolated content script cannot reach. `background.ts` calls `unregisterContentScripts()` with **no filter** before registering: the id changed when the interceptor joined the websocket patch, and unregistering by the new id alone would leave an upgrade running the old registration too.

Message names for every hop live in `src/logic/common/messages.ts` (`MessageType`). They sit under `~/logic` rather than beside the scripts because **the build globs every top-level `.ts` in `src/content/` into its own bundle** — a shared module placed there would emit a stray entry point. The same applies to any other code shared with a page script; put it under `~/logic`, or the build will hand you an extra file in `build/content/`.

### The cold-start buffer

`static/index.js` starts listening to `chrome.devtools.network.onRequestFinished` immediately when DevTools opens — before the React panel exists — and buffers matches in an array. On the panel's first `onShown` it removes its own listeners and hands the buffer over by dispatching an `INITIAL_REQUESTS_DATA` CustomEvent into `panelWindow`. `HttpArchiveContext` listens for that event and merges the backlog.

This is why requests made before you open the panel still appear, and why listener registration is split across two files. Changing one side without the other silently drops the backlog.

### Five capture paths, one model

- **HTTP**: `chrome.devtools.network.onRequestFinished` → `isJsonRpcRequest()` → `getPreparedHttpRequest()`.
- **WebSocket**: page `WebSocket` → `InterceptedWebSocket` (MAIN) → `window.postMessage` → `content.ts` (ISOLATED) → `chrome.runtime.sendMessage` → `handleRuntimeMessage` in the panel.
- **Intercepted HTTP**: page `fetch` → `interceptor.ts` (MAIN) → the same postMessage/relay hops → `getPreparedInterceptedRequest()`. A mocked call never reaches the network, so `chrome.devtools.network` never reports it and the page has to hand it over itself.
- **Observed HTTP** (resilient capture, opt-in): page `fetch` → `interceptor.ts` reports the call twice over the same relay — `PendingRequest` when it is sent, `ObservedRequest` when it settles — so the panel never needs `chrome.devtools.network` to see it at all. See Resilient capture below for why that is sometimes the only way.
- **Server-side** (enabled by installing the server logger, not by any setting): `chrome.devtools.network.onRequestFinished` → `hasServerLog()` on the _response_ headers → `getServerLogCalls()` (`serverLog.ts`) → `getPreparedServerRequests()`. These are calls the _server_ made while answering a browser request — an SSR render, a BFF handler — so they never cross the wire the panel watches, and the server reports them on its own response instead. See Server-side capture below.

**Every relayed path is broadcast, so the panel scopes it by sender tab.** `chrome.runtime.sendMessage` from a content script reaches _every_ extension page, which means each open devtools panel hears the websocket / intercepted / observed frames of every other inspected tab — one panel listing another site's requests. `handleRuntimeMessage` therefore drops anything whose `sender.tab.id` is not `chrome.devtools.inspectedWindow.tabId`. The HTTP path needs no such guard: `chrome.devtools.network.onRequestFinished` only ever reports the inspected tab.

All five normalise into `IRequest` (`src/logic/HTTPArchive/IRequest.ts`), discriminated by `isWebSocket`. Detection is a regex for `"jsonrpc": "2.0"` against the raw body, not a JSON parse, so it tolerates SockJS's double-encoded string frames — `parseJsonRpcMessage()` unwraps those. `isJsonRpcMessage()` also checks the _type_ first, and must keep doing so: `websockets.ts` relays every frame raw, so a binary frame (ArrayBuffer, Blob, typed array) reaches the panel as a non-string. Calling `.match` on one threw inside the `onMessage` listener — "Error in event handler: TypeError: e.match is not a function" — on any page whose sockets carry binary frames. Binary frames are skipped, not decoded; JSON-RPC sent as a binary frame is therefore not captured. **JSON-RPC batches are exploded into one `IRequest` per batch item**, with responses correlated back by `id`.

All four HTTP-shaped paths share **one** builder, `getPreparedJsonRpcRequests(base, rawRequest, rawResponse)` in `filters.ts`: the caller supplies an `IPreparedRequestBase` with everything the JSON payload cannot say (timings, status, size, url, `isCors`, `isIntercepted`, `isServerSide`, `callId`) and the builder does the parse, the batch explode and the id correlation. Keep it that way — the batch-correlation code existed twice before the interceptor landed, and the two copies had already drifted (the batch branch read `isError` off the _request_ item instead of the response, so an erroring item in a batch never coloured its row red).

### State

Nested providers in `src/components/Application.tsx`, and **the order is load-bearing**:

```
ErrorBoundary → SettingsContext → HttpArchiveContext → CacheContext → InterceptorContext → Layout
```

`HttpArchiveContext` reads `preserveLog`, the include-log filters and the column-visibility flags from `SettingsContext`, so it must nest inside it. `InterceptorContext` reads exactly one thing from another context — `resilientCapture` from `SettingsContext`, only to ping its port when that flag changes (see below) — and nothing reads from it, which is why it still sits innermost.

Every context follows the same shape — match it when adding one:

```ts
const useX = () => { /* state */ return { ... }; };
type XContextType = ReturnType<typeof useX>;
export const XContext = createContext<XContextType>(null);
export const useXContext = () => useContext(XContext);
export default ({ children }) => <XContext.Provider value={ useX() }>{ children }</XContext.Provider>;
```

`HttpArchiveContext` keeps `requestsRef.current` mirroring the `requests` state because its Chrome event listeners are registered in an effect keyed only on `preserveLog`; the callbacks would otherwise close over stale state. Mutate the ref and then `setRequests(requestsRef.current)` — don't replace this with a plain setter.

### The request list

`RequestList` renders a Method column plus four optional meta columns — Waterfall, Status, Size, Time — each gated on a `SettingsContext` flag. Method is deliberately not hideable; it is what identifies a row.

**Sorting lives in `HttpArchiveContext`, not in the component.** Keyboard navigation (↑/↓) walks the same `filteredRequests` array, so sorting anywhere else would let the arrow keys traverse a different order than the one on screen. Those handlers only move `selected` — they never scroll, so `Request.tsx` scrolls itself into view with `scrollIntoView({ block: 'nearest' })` when it becomes selected. `nearest` is what keeps a click on an already-visible row from jolting the list, and `.requestWrapper` carries `scroll-margin-top: 28px` so a row scrolled to the top edge is not tucked under the sticky header. Without this the arrows appear to work while descending — autoscroll has already parked the list at the bottom — and visibly break when ↑/↓ wrap around to the first row. Default is `SortField.Waterfall` ascending; clicking a header toggles asc/desc, clicking a different one resets to asc. Ties break on `startTime`, because arrival order is _completion_ order for HTTP.

Sorting by a hidden column is handled by **deriving** rather than storing a correction:

```ts
const fallbackSortField = showWaterfallColumn ? SortField.Waterfall : SortField.Method;
const effectiveSortField = isColumnVisible[sortField] ? sortField : fallbackSortField;
```

Do not replace this with a `useEffect` that resets `sortField` — that trips `react-hooks/set-state-in-effect`, costs a correcting re-render, and loses the user's original choice when the column is shown again.

`IRequest.startTime` (epoch ms) drives both the waterfall and the default sort. **The waterfall works like Chrome's Network waterfall, by the user's choice** (`RequestList/timeline.ts`): one timeline for the whole list, navigations included, from the first start to the last end, where an in-flight call ends `now`. The clock ticks every 100 ms only while a call is in flight, and bars transition linearly for one tick. Every bar is always at its true place; do not trade that for stillness - per-page timelines, a full-width in-flight stripe, quantized or doubling spans and hysteresis were all tried and rejected. Websocket ticks are shifted back by their own offset so the newest is not clipped.

In-flight calls exist only under resilient capture (`chrome.devtools.network` reports a call once it has finished). HTTP takes it from the HAR entry's `startedDateTime`, guarded against `NaN` since that would corrupt sort order _and_ bar geometry. WebSocket messages have no HAR entry, so they use `Date.now()` at panel arrival — slightly later than wire time, and they render as an instantaneous tick rather than a bar.

`getRequestLabel()` in `filters.ts` derives the Method-column text and is what the Method sort orders by. `matchesLabel()` in the same file keeps its own copy of that expression — it relies on `.toLowerCase?.()` short-circuiting for numeric websocket ids, so routing it through `getRequestLabel`'s `String()` coercion would change filter behaviour.

### View modes

`ViewMode` (`settings_viewMode`) has six values. Nothing reads `viewMode` directly: everything goes through `useEffectiveViewMode()`, which resolves Auto and the narrow-panel fallback and never returns `Auto`.

- **Auto** (default) — Drill-down at or below `compactWidth` (420px), Stacked when narrow or portrait, Panes otherwise.
- **Panes** — list beside the detail.
- **Stacked** — list above the detail; list height is `stackedListHeight` in `CacheContext`.
- **Drawer** — detail overlays the right of a full-width list; width is `drawerWidth`.
- **Drill-down** — detail covers the list, with `DrillDownNav` (Back, `n / total`, ▲▼ via `selectAdjacent()`). The list is covered, not unmounted, to keep its scroll position.
- **Accordion** — detail inline under the selected row.

Drawer and Drill-down close on Escape, ignored when the event comes from a portalled dialog. `handleKeyDown` in `HttpArchiveContext` must stay arrow-only: it used to re-select on every key, which undid the Escape.

Every mode renders the detail through `RequestDetail`. Stacked always shows Request/Response as tabs (`isAlwaysTabbed`); other modes switch to tabs below 360px of measured height. The tabs sit inside the pane header (`label` prop; `RequestInfo` gets `isFill`, `ResponseInfo` gets a close button). Drill-down passes `isClosable={ false }`.

`RequestList` sizes its `Resizable` by mode: width for Panes, height for Stacked, full size otherwise.

#### Accordion

When `isAccordionView && selected?.uuid === item.uuid`, `RequestList` renders `RequestDetail` under the row inside its own `Resizable` (`accordionSectionHeight` in `CacheContext`).

`Request.tsx` derives three Accordion-only visual states, all `false` in every other mode:

- `isDimmed` — every non-selected row fades to `opacity: 0.35`, cleared on `:hover`, while any row is expanded. This exists so the expanded block reads as the focal point without losing the ability to glance at neighbouring rows.
- `isAccordionSelected` — the expanded row gets a 3px `$accent` edge (an inset shadow), continued down the inline detail by `.accordionDetail::before`, so row and detail read as one block. It does **not** reuse Panes' `.isSelected` fill — that looked flat once dimming was added to the siblings, so Accordion marks the active row by its edge alone.
- Clicking an already-selected row while `isAccordionView` calls `clearSelection()` instead of re-selecting it — this is what makes the expanded row collapse on a second click. Panes mode has no equivalent because its detail pane already has an explicit close button.

### Settings page

`components/Settings/` is a declarative list: every setting is one `ISettingRow` in `Settings.tsx` (`tab`, `group`, `title`, `description`, `keywords`, `control`), and the page renders the active section from it - or, while the header search has text, every matching row across sections, grouped under their section names. **Add a setting by adding a row**, with keywords for the words someone would search for; a row that only illustrates (`isPreview`: the live `RowPreview`, the JSON sample, the resilient-capture notes) is skipped by search.

- Sections are Capture / Look / List / JSON / Troubleshooting (`SettingsTab.ts`).
- Controls are in `controls.tsx` - `Toggle` (a `role="switch"` checkbox), `Segmented` and `Tiles` (radio groups); all are real inputs visually replaced. Tiles draw a CSS schematic from `previews.tsx`; the theme tiles use the two themes' literal colours on purpose, since each shows what that theme looks like whichever is active.
- The toggles are **blue**, not the Interceptor's amber: amber means mocking.
- `RowPreview` draws sample rows from the live settings through `useVisibleColumns`, the hook the real list uses, so column order and the narrow-panel rule match.
- "Saved" flashes when any non-function value in `SettingsContext` changes (a JSON snapshot), so opening the page stays quiet. Every change was already saved through `setConfig`; this only says so.
- The narrow-panel rules still hold: Request view is **disabled** while overridden or outside Table, columns only change their description.
- In a block row (tiles) the text must stay `flex: none`: its 260px basis is a width beside a control and would become a height in a column. Only inline rows wrap on a narrow panel, for the same reason.
- Escape clears a non-empty search first, then closes.

### List styles

`ListView` (`settings_listView`, `logic/SettingsContext/ListView.ts`) is **how calls are presented**, and sits above `ViewMode`, which is **where the detail goes**: Table is the original list and the only style the six view modes apply to. The other three live in `src/components/Views/` and open the selected call themselves:

- **Inspector** - dense one-line rows (tone dot, method, host, a mini bar on the shared timeline, time, size); the selected row becomes a card with badges, status, error, `CallActions`, a `TimingRibbon` and the detail.
- **Conversation** - each call as a request bubble, a latency bar on one scale (the slowest finished call in view) and a reply bubble. An outgoing websocket frame is a request alone, an incoming one a reply alone; an incoming frame carrying a `method` is a **push**.
- **Timeline** - one lane per method (`Timeline/lanes.ts`), grouped by server carrier, browser HTTP and browser WebSocket, on one time axis. Dragging on the overview zooms (stored as fractions of the session, so new traffic does not undo it); a click there, Escape or "Show all" zooms out; double-clicking a bar zooms to it. The selection opens below the lanes, whose height is `stackedListHeight`. The method column is resizable from its right border (pointer, ←/→, double-click resets) and kept as `timelineLabelWidth` in `CacheContext`, written on drop only; it is capped at half the panel in CSS (`min()`) **and** in `clampLabelWidth`, so the stored width never runs ahead of what is drawn. While a call is selected the lanes are a `Resizable` with `flex: none` and an inner scroller - flex growth on it, or the handle inside the scrolling box, put the divider off the pointer.

What keeps them coherent with the table, and must stay so:

- **They read `rows` / `requests` from `HttpArchiveContext` and nothing else**, so the filter, the include toggles, sorting, server-group collapse and ↑/↓ mean the same thing in every style. A style must not filter or reorder on its own.
- **Every detail is the existing `RequestDetail`** (inline via `Views/shared/InlineDetail`, sized by `accordionSectionHeight`), so search highlighting, expand, copy and TypeScript work everywhere. Do not build a second JSON pane.
- Shared pieces are in `Views/shared/` - `callTone` (one colour per meaning), `CallBadges`/`StatusPill`, `CallActions` (resend/mock gated by `isReplayable`, as in `Request.tsx`), `GroupHeading`, `useListClock` (the table's tick-while-pending clock) and `useAutoScroll`, which keys on calls that **arrived** (`requests` minus server rows plus `serverRequestsCount`), so opening a server group never scrolls.
- Escape closes the selection in every in-place style (`closesOnEscape` in `Layout`).
- **The Request view select is disabled outside Table**, with a hint that the choice is kept - the same rule as the narrow overrides.
- Timeline's ruler fits its tick count to its measured width (`tickLabelWidth` per label), and the selected call's header puts the timing ribbon on a line of its own - squeezed beside the actions on a narrow panel it wrapped into a column over the buttons.
- On a narrow panel the toolbar's style segment hides and the palette button stays, so the gear never leaves the screen.

**The Inspector is offered, not imposed.** Table stays the default; `InspectorOffer` shows a banner under the toolbar until it is answered (`settings_inspectorOfferDone`), and picking any style by any route answers it. `isInspectorOfferVisible` waits for storage to load, or it would flash for someone who already dismissed it. The banner sits in the layout's flow, which is why `.layoutContainer` is `flex-basis: 0; min-height: 0` - the calc height alone would push the list off the bottom.

**The command palette** (`Views/CommandPalette`, Cmd/Ctrl+K or the toolbar button) works in every style: jump to the latest call of a method, switch style, flip the include toggles and Keep log, mock/copy/close the selected call, open the Interceptor or Settings, clear. Its keydown handler stops propagation, or the list's ↑/↓ and the layouts' Escape (both on `document`) would act too. It and Settings are opened through `logic/common/panelEvents.ts` - window events inside the panel's own frame - rather than a new context, since the provider order is load-bearing.

The site's demo takes `?view=<style>`, `?offer` (show the banner), `?rules` (example interceptor rules) and `?http502` (a call a gateway answers with an HTML 502) in `demo/stub.js`; the hero passes neither, so it opens on the Table without the banner.

### Server calls group

Server-side rows never interleave with browser rows. They are gathered into a
collapsible "SERVER · _carrier_ · N calls" group row (`.serverGroup` in
`RequestList.tsx`) that toggles on click, and there is **one group per carrier
response**, not one per session.

**The list is segmented by carrier, in carrier order, and each segment leads
with its own group.** A segment runs from its carrier's start until the next
carrier's, so the browser calls a page made sit under the server calls that
rendered it, and a second navigation reads as a second section:

```
▾ SERVER  GET /dashboard  3 calls
      eth_call …                  ← server rows, hidden while collapsed
  getProfile                      ← browser rows from that page
▾ SERVER  GET /settings   2 calls
      getUser …
  getFlags
```

One bucket pinned at the top was the original design and it was actively
confusing: after a navigation the new page's server calls were filed alongside
the previous page's, above every browser row, so the one thing the grouping
should answer — _which page load made these_ — was the one thing it hid.
Browser rows that arrived before any carrier lead the list in an unlabelled
segment.

**Only the segments are chronological; the active sort orders rows within
one.** Clicking a column still sorts what you see, and grouping stays stable
whichever column that is. Segments are cut by the _carrier's_ `startedDateTime`
(browser clock), never by the server rows' own `startTime` — that one is on the
server's clock, so a skewed server would scatter its rows through the list.
Same reason `pruneToCurrentDocument` dates a server row by its group.

**A group is a blue region.** The heading is a tinted band (`$serverBand`) with no top border, a Geist Mono label in `$accentText` and the chevron on the left — no badge; its rows use a lighter tint (`$serverRowBackground` / `$serverRowAltBackground`), declared inside `.requestWrapper` before the hover rule so hover still wins. A 3px `$serverEdge` runs down the heading and rows as an **inset box-shadow, not a border**, so it takes no layout space and no padding needs giving back (`.requestWrapper` is content-box, so a width mismatch would shift every column separator). A selected or Accordion-selected server row swaps that edge for the accent one, since both use the same column.

Blue was picked from a side-by-side of grey, blue, teal, sand and slate; it overlaps the selection/resize/waterfall blue, which was accepted. Rejected, do not reintroduce: violet for the server colour; a grey heading with only a coloured edge (indistinguishable from a row); any top border on the heading (a coloured one bevels against the left edge, a grey one doubles under the column header).

**One colour per meaning:** red is error, blue-tinted bands are server, amber/orange is slowness (MOCK's amber is the exception). An error row tints itself red - a red edge, a faint wash from the left, a red method and error line - but leaves its meta cells' colours alone; the HTTP status pill keeps its own tone, since a JSON-RPC error rides a 200.

**Expansion animates; collapse cannot.** A collapsed group emits no rows at all
(the filter effect leaves them out of `filteredRequests`), so there is nothing
mounted to animate out — only the appearing rows' entrance, staggered by
`revealIndex` (an inline `animation-delay` on the shared `row-in`) and capped at
`maxStaggeredRows`. `.isRevealing` must never carry an animation of its own: it
is removed after `groupRevealWindowMs`, and a changed `animation-name` restarts
the animation - every server row faded out and in again after opening. The just-expanded group is held
in `RequestList`'s own `revealingGroupId` for `groupRevealWindowMs`, not in
`HttpArchiveContext`: it is scenery, and nothing navigable reads it. The chevron
is **one arrow that rotates** rather than two glyphs that swap, because a
swapped character cannot be transitioned — and it is a CSS border triangle
centred in a square box, not a `▸`: a glyph's ink is off-centre inside an
advance box taller than it is wide, so rotating the character about the box
centre made the arrow hop.

**Every server row keeps its own SERVER badge; the heading has none.** A variant with badge-less rows indented along a guide line was rejected — the row badges read better.

**Collapsing happens in `HttpArchiveContext`, not in the component** — the same reason as sorting. The filter effect builds the segments and, for a collapsed group, emits the heading while leaving its rows out of `filteredRequests` altogether, so ↑/↓ cannot land on a row nobody can see, and a selected server row is deselected when its group closes. The component renders a single ordered `rows` array (`IListRow`, a group or a request) so it never has to work out where a heading goes; `requests` stays the flat navigable list that keyboard nav, the waterfall timeline and autoscroll read. `serverRequestsCount` is exposed separately because collapsed groups leave `requests` empty while there is still something to render; `Layout` shows `ZeroCase` only when both are zero.

The starting state is `settings_serverGroupState` (`ServerGroupState.ts`, Settings → Look → Layout), **Collapsed** by default, and it seeds every group. A click overrides **one** group for the panel session, stored as `{ basis, expanded }` — a per-group map _and the setting value it overrode_. `isGroupExpanded` honours the map only while `basis` still equals the setting, so changing the setting takes effect immediately on every group without a `useEffect` that resets the toggles (same derivation reflex as `effectiveSortField`). The overrides are deliberately not persisted.

`RequestList`'s autoscroll suppression compares **per-group** expansion against the previous render, and must keep ignoring groups it has not seen before: a _new_ group is new traffic and has to scroll, while a toggle must not. A plain signature over all groups conflates the two and parks the panel on the previous page.

"Server" (Include Server Logs) sits in the toolbar beside the other two include toggles and folds with them (see Narrow panels), and `ZeroCase` counts it both in "filter exists" and in Clear.

### Narrow panels

DevTools docked to the side leaves the panel around 350-600px wide, and the layout used to assume a wide dock: `src/index.scss` carried a hard `min-width: 760px`, so anything narrower scrolled the whole panel sideways. That floor is gone, and three things adapt instead.

Breakpoints are defined **twice on purpose** — `src/logic/common/breakpoints.ts` for the parts that adapt in JS and `$narrowWidth` in `variables.scss` for the parts that adapt in CSS. Keep the pair in sync. The SCSS side is only ever consumed through the `narrowLayout` mixin, so a breakpoint change lands in one place per realm. `media-query-no-invalid` (and, since stylelint-config-standard 41, `value-no-invalid`) is disabled in `.stylelintrc.js` because it cannot parse a Sass variable inside a media feature or value; that mixin is the only media query in the project. `compactWidth` exists only in `breakpoints.ts`, for Auto's drill-down step; the toolbar fits itself by measurement (below).

`useMediaQuery` measures the **panel**, not the inspected page or the browser window — the panel is its own iframe, so its `window.matchMedia` reports the panel's box.

- **Below `narrowWidth` the meta columns disappear**, the way Chrome's own Network list collapses to just Name. 300px of Method plus ~400px of meta columns cannot fit, and a horizontally scrolling list is worse than a readable one. `useVisibleColumns()` returns `[]`, which is why the header and rows drop them together. Nothing is written to settings, so widening the panel brings the user's columns straight back. `.methodHeader`'s and `.methodWrapper`'s 300px floors also lift here, and **they must lift together** — a mismatch shifts every column separator (see Styling pitfalls). Both overrides are written last in their rule, because Sass emits a nested `@media` after the surrounding declarations.
- **Below `narrowWidth` Panes and Drawer fall back to Stacked** in `useEffectiveViewMode()`; the other modes are honoured at any width, and `viewMode` itself is untouched.

  **Both overrides say so in Settings, and that is the rule for adding another one.** The Request view select is _disabled_ while an explicit choice is overridden and shows the effective mode, not the stored one, since a select reading "Panes" beside a stacked layout looks broken — with a hint that the choice is kept and returns on widening. Auto is never overridden (it _is_ the choice), so it stays enabled and its hint names the layout currently in use. The Columns checkboxes stay _enabled_ and only swap the card description, because their stored value is still what will be honoured the moment the panel grows; disabling them would block a user from setting up the wide layout while docked narrow. The distinction: disable a control the layout is currently overriding, annotate one it is only postponing.

- **The toolbar keeps as many controls as fit - measured, not breakpointed.** Only the four controls that are also in Settings → Capture may leave it - Keep log (`preserveLog`) and the three include toggles - and that is the condition for hiding one, not a nicety; it makes **the gear the one control that must never leave the screen.** `useToolbarFit` (`Toolbar/useToolbarFit.ts`) sums the real outer widths of the fixed controls, counting the filter at `comfortableFilterWidth`, and adds the optional ones in toolbar order while they fit, so they drop **right to left**: Server, WebSocket, JSON-RPC, Keep log. In the toolbar they are **filter chips** (`.toggleChip`): the checkbox stays in the DOM, visually hidden, and the pill around its label paints the state, with a filled/hollow dot so it is not told by colour alone; the labels are short and the full meaning is in `title`. The filter gives way first, from 160px down to that comfortable width, before any toggle hides.

  It replaced two pixel breakpoints, `compactHidden` (1120px, all three include toggles at once) and `narrowHidden` (620px, Preserve log). Both were tuned to one font - the compact one had already been 900px, which let "Include Server Logs" paint over the gear on a real 964px side-docked panel - and all-or-nothing steps hid three toggles where one would have done. Do not reintroduce breakpoints for this. These are load-bearing:
  - **Overflowing controls leave the flow with `visibility: hidden` + `position: absolute`, never `display: none`.** They stay measurable, so the count depends only on widths and cannot oscillate as controls appear and disappear; `visibility` also takes them out of the tab order and the accessibility tree. The rule is `.isOverflowing.isOverflowing` because `Input`'s own `.inputWrapper { position: relative }` is in another stylesheet at the same specificity.
  - **The observer watches every control, not only the section.** The section's width is fixed by the panel - it flex-grows into the space - but the scope select resizes with its selected option.
  - **The filter's shrink rule sits on `.filterWrapper`**, the `<label>` `Input` wraps around the field. The label is the flex item; with the rule on the input it kept ~160px and pushed the gear off a 360px panel. Its `min-width` (130px) mirrors `comfortableFilterWidth` - keep them in step - and drops to 60px on a narrow panel only as a last resort, once every toggle has already gone.
  - **`.layoutWrapper` carries `min-width: 0`.** It is a flex item of `#application`, and the default `min-width: auto` let the whole panel grow to its widest unshrinkable child (406px inside 360) rather than making that child give way.

  Headless Chrome will not size a window below 500px, so a narrow check has to frame the panel in an iframe of the target width - its media queries read the frame's viewport. A 420px screenshot of a 500px window is a crop, not a narrow layout.

The Settings page turns its section rail from a 210px sidebar into a scrollable strip across the top at the same breakpoint (the section hints hide); its content is one 760px column, so it needs no column rule of its own.

### Search

`matchesFilter(request, filter, scope, isCaseSensitive)` in `filters.ts` is the single matcher; `HttpArchiveContext` calls it from the filter effect and the include-log toggles gate it. `SearchScope` (`SearchScope.ts`) picks the haystack:

- `Method` — the label expression above. **Default, and the only scope that preserves pre-1.9 behaviour**: a websocket row whose sole identifier is a numeric id fails `matchesLabel` even for an empty filter, so it stays hidden. Every other scope shows those rows.
- `Request` — `method` + serialised `params`.
- `Response` — serialised `result` + `error` (so error codes and messages match), falling back to `rawResponse` when the body did not parse.
- `All` — label, request text and response text.

Both haystacks come from `getSearchText()`, memoised in a module-level `WeakMap` keyed on the `IRequest`; requests are immutable once prepared, so this serialises each one once rather than on every keystroke. A websocket frame feeds _both_ haystacks from the same `websocketJSON` — direction does not decide which half it is, since a server can push a `method`/`params` notification as an income message.

Matches are painted by `useSearchHighlight` (`src/logic/common/useSearchHighlight.ts`) with the **CSS Custom Highlight API**, not by wrapping text in elements: the JSON panes are rendered by `@microlink/react-json-view` and its DOM is not ours to mutate. The hook walks text nodes into `Range`s and registers them under a name from `HighlightName`; each pane needs its own name because `CSS.highlights` is a page-wide registry. A `MutationObserver` rebuilds the ranges because the viewer mounts a tick late and re-renders on expand/collapse — highlights never touch the DOM, so this cannot feed itself. Ranges are capped at 2000 (they are spread into the `Highlight` constructor).

The `::highlight(...)` rules live in `src/index.scss` because highlight names are global; CSS Modules leaves them alone since they contain no class names. Keep them kebab-case — stylelint's `selector-type-case` reads the argument as a type selector and rejects camelCase. Highlighting is independent of scope: every occurrence in the list and in both panes lights up, whatever the search is filtering on.

The list highlight is rooted at the scroll container and passed `.requestsHeaderWrapper` as a skip selector, since the sticky header lives inside it and would otherwise match on column names.

Batch requests share one HAR entry, so every row exploded from a batch carries an identical `startTime` and `time` and renders identical bars — and, now, identical timing breakdowns.

### Row actions

Each row carries a `.rowActions` slot after the method label — a copy button (all rows, copying `getRequestLabel(item)`) and a resend button (browser HTTP only — `isReplayable` in `Request.tsx` excludes websocket, pending and server-side rows, and gates the add-interceptor-rule button the same way, since neither can act on a call the server made). It is `display: none` until the row is hovered.

The wrapper **stops click propagation**, and must keep doing so: the row's own `onClick` selects the request, so without it copying a method name would also change the selection and swap out both info panes.

`CopyButton` confirms a copy by tinting its icon `$success` for 700ms rather than swapping to the word "Copied". That keeps its width fixed, which is what lets it sit in a row slot beside the resend button — restoring a text confirmation would reflow the method label mid-hover. The behaviour is shared by every copy button in the app, including the pane headers.

### Row signals and the summary footer

Error and slowness come from `src/logic/HTTPArchive/summary.ts`, shared by the row and the footer.

- **Error line** — `getCallFailure()` returns `{ code, message }`: the JSON-RPC error from `responseJSON.error` or `websocketJSON.error` first, else an HTTP failure (`isHttpFailure`: a 4xx/5xx, or status 0 with nothing parsed) as `HTTP 502` / `Bad Gateway`, taking the status text or the page's `<title>`. It replaces the url line, and shows even with urls hidden. **Every place that colours or counts a failed call reads it** - the table row (an HTTP failure gets the red error row, not the muted unparsed-body warning), the footer count, `callTone`, Conversation's reply, Timeline's bars, lanes and density, the palette. A gateway's HTML 502 carries no JSON-RPC error, so reading `getRequestError` alone showed it as a success. Status 0 needs the empty body too: a server-log call that did not report its status arrives as 0 with a good result. Beside a status pill the `HTTP …` code is dropped (`isHttpFailureCode`) so it is not said twice. Count errors through it, not `isError`, which websocket frames and HTTP failures never set.
- **Slow calls** — `getSlowness()`: 1 s amber, 3 s bold orange, in the Time cell only. Never red. Skipped on warning rows, whose meta cells are already tinted.
- **Compact rows** (`settings_compactRows`) — one line per row; the error moves beside the method. `Request.tsx` derives `showRequestUrl = setting && !compactRows`, and Settings disables the url checkbox while compact is on.
- **`ListSummary`** — footer inside the list's `Resizable`; counts the filtered `requests`, so collapsed server rows are excluded.

### Resizable and reorderable columns

The four meta columns are drag-resizable and drag-reorderable; Method is neither, because it is the flex remainder that absorbs whatever the others give up (`flex: 1 1 auto` with a 300px floor matching `.methodHeader`).

**Three gestures share one header button** — click to sort, drag the divider to resize, drag the body to reorder — and they stay untangled through two mechanisms that must both survive any refactor:

- The resize handle calls `stopPropagation()` on `pointerdown`. That is what keeps a resize from _also_ starting a reorder, since the reorder listener lives on the button the handle sits inside. Its `pointermove`/`pointerup` deliberately do not stop propagation; the reorder handlers see them but bail out because no reorder drag was ever started.
- Both gestures leave a one-shot `suppressClickRef` that `SortableHeader` drains through `shouldIgnoreHeaderClick()` before sorting, because the click closing a drag targets the nearest common ancestor of pointerdown/pointerup — the button, once the pointer has left the 7px handle. **Both flags are read into locals before the `||`**; short-circuiting would leave the second one set and swallow the _next_ legitimate sort click.

`useColumnReorder` hit-tests the pointer against live header rects rather than tracking indices arithmetically, since the columns are different widths. Dropping to the right of the origin needs `targetIndex - 1`, because that slot count still includes the column being lifted out. `normaliseColumnOrder` drops unknown fields and appends missing ones, so an order stored by an older build can neither hide a column nor resurrect a dead one; hidden columns stay in the order and keep their place for when they are shown again.

Row cells iterate the same `visibleColumns` array the header maps over, and both get it from **one** hook — `useVisibleColumns()` (`RequestList/useVisibleColumns.ts`), which owns the column order, the visibility flags and the narrow-panel rule. That is the invariant to protect: deriving the list separately in `RequestList.tsx` and `Request.tsx` again — or rendering the meta cells as bespoke JSX — would let a reorder move the header and leave the rows behind.

Widths live in `RequestList/columns.ts` and reach the DOM as **CSS custom properties** — `getColumnWidthProperties()` sets `--column-waterfall` and friends once on the `.requestList` container, and `getColumnWidthStyle(field)` puts `width: var(--column-*)` on both the header cell and every row cell. That is the point: the header/row parity hazard above stops being an invariant someone has to remember and becomes one value with two readers. This is why the SCSS carries no widths and why `$waterfallColumnWidth` was deleted (its padding sibling remains, since padding is not resizable).

`useColumnResize` is hand-rolled rather than reusing `re-resizable`, which resizes a box by its own edges; a column divider instead has to turn horizontal travel into a width for a sibling header. Two things there are load-bearing:

- **Drag direction is inverted.** The meta group is right-aligned and Method absorbs the remainder, so a column's right edge is pinned by the columns after it — `delta = startX - clientX`, i.e. dragging the divider _left_ widens the column. That matches what the eye sees; flipping the sign makes resizing feel like it fights the pointer.
- **The click after a drag has to be swallowed.** Header cells are `<button>`s that toggle sorting, and the click that closes a drag targets the nearest common ancestor of the pointerdown/pointerup elements — the button itself, once the pointer has left the 7px handle. Stopping propagation on the handle is necessary but _not sufficient_. The drag therefore sets a one-shot `suppressClickRef` that `SortableHeader` consumes via `shouldIgnoreClick()` before sorting. Movement under `dragThresholdPx` is not treated as a drag, so a plain click on the divider still sorts.

Because a drag fires on every `pointermove`, `CacheContext` splits the write: `setColumnWidth` updates state (and a ref mirror) for the live drag, and only `persistColumnWidths` on pointerup touches `chrome.storage`. Restore merges over `defaultColumnWidths` and re-clamps, so a stored width from an older build cannot resurrect a size the current limits disallow.

### Pane dividers

The two pane dividers were always draggable — `re-resizable` renders a 10px (vertical) or 27px (horizontal) invisible grab strip — they just had no visual affordance. Each now paints a 2px line in `$accent` on hover via `::after`, matching the column dividers. The strip stays the full grab target; only the line lights up, so hovering does not put a fat block of colour on screen.

Note where the line goes on the horizontal one: `.resizableBottomHandlerWrapper` is positioned `bottom: -27px`, so the strip sits _below_ the Request pane overlapping the Response header, and the actual pane boundary is its **top** edge. The `::after` is pinned to `top: 0` for that reason — centring it would draw the line in the middle of the Response header.

Growing columns past the container pushes the list into horizontal scroll rather than crushing Method. That already worked before this feature: `.requestsHeaderWrapper` is `inline-block; min-width: 100%` and the header is `position: sticky` on **top only**, so it scrolls sideways in lockstep with the rows.

### Waterfall timing breakdown

`chrome.devtools.network.Request` extends the HAR entry type, so `entry.timings` arrives free with every request; `getPreparedTimings()` in `filters.ts` normalises it onto `IRequest.timings`. Two HAR quirks are handled there and must not be "simplified" away:

- **`-1` means "does not apply"**, not zero — a reused connection reports `dns`/`connect`/`ssl` as `-1`. `isMeasured()` in `timings.ts` is the only gate; treating negatives as durations renders backwards bars and inflates the total.
- **Queueing is Chrome-specific.** It arrives as `_blocked_queueing` nested inside HAR's standard `blocked`, so `Stalled = blocked - queueing`. It is destructured (not read with dot access) purely to keep `no-underscore-dangle` quiet at that one boundary.

`getTimingGroups()` walks the phases in wire order and accumulates an `offset` per phase, which is what lets the tooltip lay the bars out end to end against a single `total`. **SSL is deliberately excluded from that accumulator**: HAR nests the TLS handshake _inside_ `connect` rather than reporting it alongside, so adding it would count the same milliseconds twice and push the total past the request's real duration. It is instead spliced in as a nested row positioned at the tail of the connection. The resulting total matches HAR's own `entry.time` — a useful invariant to check against when changing this.

**Every bar with timings is segmented, however narrow, and every one of those tooltips is interactive.** An earlier version segmented only above a 12px width threshold and tied tooltip interactivity to segmentation. Do not reintroduce either: at session-length timelines most bars fall under any such threshold (a 588 ms call over a 30 s session renders ~3.6px), so the fallback became the common case and the feature the exception — and since the fallback colour was `$waterfallBar`, a _blue_ bar, it read as a real phase rather than as "no detail here". Two interaction modes that depend on a width the user cannot see is worse than a few sub-pixel segments.

Segments skip `isNested` phases for the same reason SSL is excluded from the total: it would paint on top of "Initial connection" rather than extending the bar.

Hovering a phase row in the tooltip highlights the matching bar segment and dims the rest, which is why the tooltip takes the pointer. Two consequences are handled explicitly: closing is deferred by `closeDelayMs`, because the pointer crosses a gap between the row and the portalled tooltip which fires `mouseleave` before the tooltip's `mouseenter`; and a `mousedown` closes it immediately, so an interactive tooltip covering the rows beneath does not silently swallow a click aimed at one.

The phase palette is the `--jr-phase-idle/send/wait/download` tokens (see Visual design), emitted into both `waterfall.scss` and `waterfallTooltip.scss` through the `phaseTones` mixin so the bar and the popover cannot drift apart — CSS Modules hashes the class names per file, so they stay component-scoped despite the shared definition. The names match `TimingTone`. They are the concept's phase colours: grey idle, green send, blue wait, cyan download — so a typical call, mostly waiting, reads as a blue bar with short grey and cyan ends.

`WaterfallTooltip` is portalled out of the list because the row sits inside the `overflow: auto` scroll container and would otherwise be clipped. It is therefore positioned against the viewport by hand in a `useLayoutEffect` — measured, flipped above the row when it will not fit below, and clamped horizontally — and stays `visibility: hidden` until that first measurement lands to avoid a flash in the wrong corner.

Rows with no timings — every websocket message, since those have no HAR entry — fall back to the original `title` attribute. The rich tooltip and the native one are mutually exclusive on purpose; rendering both gives you two overlapping tooltips. Intercepted rows land here too: a mocked call has no HAR entry either, so it draws an unsegmented bar sized from the `startTime`/`time` the page reported.

### Response interceptor

A rule matches a JSON-RPC **method** (exact, or a glob using `*`) optionally narrowed by a url substring, and answers with a `result` or an `error` body, a transport status and a delay. `src/content/interceptor.ts` patches `window.fetch` in the MAIN world; the panel edits rules through `InterceptorContext`, and `src/components/Interceptor/` renders the dialog and the toolbar button.

Every non-websocket row also carries a row action next to Resend that seeds a rule from that exact request: `createRuleFromRequest()` (`rules.ts`) takes the method name verbatim and the current response — `result` when present, otherwise `error` with `responseType` set to match — as the rule body, pretty-printed. `InterceptorContext.addRuleFromRequest()` appends it via the same `persistRules` path as the toolbar's blank `addRule()`, then also flips `isInterceptorVisible` on, which is why clicking the row button both creates the rule and pops the dialog straight to it. The dialog's open/closed state therefore lives in `InterceptorContext`, not as local state in `InterceptorButton` — it needs to be triggerable from anywhere a rule can be created, not just from the toolbar button that happens to render it.

The dialog is a **rules workspace**: a sidebar listing every rule (order matters - the first match wins, and the list says so) and an editor for the selected one. `Interceptor.tsx` keeps the selection and **selects any rule that newly appears** - added, duplicated, or seeded from a row's mock button - by diffing rule ids, so `addRuleFromRequest` lands the user straight on the rule it made; a removed selection falls back to its neighbour. Rules stay editable while interception is off (the editor says so and offers "Turn on"): arming is decided by the master flag and the panel port, never by whether a field is disabled.

Three things in it are read from the captured session (`useCapturedCalls`), counting browser HTTP calls only, since the patch never sees websocket frames or server calls:

- **"From this session"** lists methods with no covering rule (newest first, up to 8); one click is `addRuleFromRequest` on that method's latest call.
- **Reach**: how many captured calls the selected rule's pattern covers, and how many of those were already mocked.
- **`getRuleIssue()`** (`rules.ts`) explains an enabled rule that cannot answer: no method, invalid JSON, or **shadowed** - an earlier live rule with the identical method and url. Only that certain case is reported; comparing two globs in general is not attempted. `matchesRule()` is the pattern half of `findRule`, shared so the UI and the page can never disagree on what a rule covers.

`duplicateRule` (`InterceptorContext`) inserts the copy right after the original **disabled**, because an enabled twin would silently take over from it. The editor's "The page receives" pane renders the envelope `getRuleResponse` would build, with a placeholder id.

**Interception is armed by a live signal, never by the stored flag — and this is a safety property, not a detail.** The service worker keeps `panelPorts: Map<tabId, Port>`; the panel holds a `chrome.runtime.connect` port open for exactly as long as it exists, and `isEnabled` is only ever `storedFlag && panelPorts.has(tabId)`. `content.ts` therefore **asks** the worker on load (`InterceptorStateRequest`) rather than reading storage, and the worker pushes `InterceptorState` whenever the answer changes.

Do not "simplify" this back into a `chrome.storage.onChanged` listener in `content.ts`. That was the original design and it was dangerous: storage outlives the panel, so interception survived closing DevTools _and_ page reloads, silently mocking a page whose only warning indicator — the amber toolbar button — lives inside the panel that just went away.

The port's disconnect is the signal because it is the only one that survives the panel being torn down without warning; `pagehide` does not. The map lives in worker memory on purpose: if the worker is recycled the map dies with it _and so does every port that filled it_, so the two can never disagree — a restarted worker starts disarmed and the panel's `onDisconnect` reconnect re-arms it. Every failure mode lands on "off".

A consequence worth having: rules now apply **only to the inspected tab**, since arming is keyed on `tabId`. A devtools page is not a tab, so `port.sender.tab` is undefined and the panel must send `chrome.devtools.inspectedWindow.tabId` itself.

**State changes reach the page by pinging the port, and the ping must wait for the storage write.** The worker's `onMessage` handler re-pushes state on _any_ message over the port, not just the first, so the panel re-sends `{ tabId }` after every change — `persistRules`, `updateIsEnabled`, and an effect on `resilientCapture`. Two things here are easy to get wrong and both produced the same symptom (a change that only took effect after a page reload):

- **`chrome.storage.local.set` is async, and the worker rebuilds its payload by _reading storage_.** Pinging synchronously after the write races it, so the worker reads the previous value and pushes the _old_ rules back to the page, undoing the change. Ping from `.then()`, never beside the write.
- **Do not rely on `chrome.storage.onChanged` alone.** It is the worker's other trigger, but this port holds the worker alive for the whole panel session, so it never goes through the idle-suspend-and-restart cycle that would otherwise mask a missed event — and missed events are exactly what was observed. The ping is the dependable path; `onChanged` is the backstop, not the mechanism.

Three things in the patch are load-bearing:

- **The patch is never installed until a feature actually needs it.** `applyPatch()` puts `patchedFetch` on `window.fetch` only when `shouldPatch()` — `isArmed() || isResilientCapture` — and otherwise restores the _original_ `window.fetch` object, not the bound copy, so an idle page runs the genuine native function, `toString()` and all. It runs on every rules delivery, so arming and disarming from the panel swap the patch live. **This is load-bearing, not tidiness.** An earlier version patched eagerly at `document_start` for up to 1s on every page (a `ready` promise with a timeout, guarding against a fetch firing before the rules arrived). That wrapper made this script the initiator of any request passing through it, which hid those requests from `chrome.devtools.network.onRequestFinished` — so the interceptor silently broke the panel's own HTTP capture for every user on every page, whether or not interception was ever used, and the failure looked like a Chrome bug. Do not reintroduce a pre-state patch window. Accepted cost: a call fired before the state arrives is neither interceptable nor observed.
- **`patchedFetch` is not `async`.** It is a plain function that returns `nativeFetch(...)` directly when `shouldPatch()` is false, and only delegates to the `async interceptFetch` otherwise. It should stay cheap: it is reachable on any page where the patch is installed.
- **Only the intercepted half of a batch is reported to the panel.** A partially mocked batch is re-issued to the server carrying just the unmatched items (`sendItems`), and that re-issued call is a real request that `chrome.devtools.network` reports on its own. Reporting it here as well would list it twice.

The merged response is rebuilt in the order the page asked, by indexing both halves on `id`, so a batch response lines up with its request. The **first** matched rule owns the HTTP status, because one response cannot carry a different status per batch item. Notifications (no `id`) are never mocked — there is no response to substitute.

**Latency is synthetic only.** `delay` holds the answer back with a timer; a mocked call never makes a real request, so there is no round-trip to preserve. A `keepLatency` flag that sent the page's request anyway and answered with the mock once it returned was built and then rolled back — if it comes up again, note what it cost: the real call lands in the list as its own row beside the MOCK one (`chrome.devtools.network` reports it like any other request), so one logical call renders as two, and a rule whose endpoint is down waits out a full timeout before mocking. `delay` takes a `max()` across matched rules for the same reason the status comes from the first: a single HTTP response cannot arrive at two different times.

**The failure contract: a bug in interception must never break the page's request.** This is structural, not a sprinkling of try/catch, and the split is what enforces it:

- `planInterception()` holds everything that can throw and returns `null` to mean "leave this call alone" — a throw inside it is just another way of spelling `null`. It touches **no** network, which is what makes the fallback safe: `interceptFetch` can return `nativeFetch(input, init)` afterwards with no risk of double-sending.
- Nothing after `sendItems()` may throw, because by then the passthrough half has already gone out and falling back would re-send it. That is why `getRuleStatus()` clamps and `getHeaders()` swallows.
- The `return nativeFetch(...)` early exits must stay **outside** any `try`. In an `async` function a returned promise is awaited by the async machinery, so a `try` wrapped around them would catch genuine network rejections and retry them.

Three specific throws are guarded because each is reachable from ordinary use, and all three were live defects in the draft:

- **`new Response()` throws a RangeError outside 200-599.** The status field is free text, so `0` or `1000` would have turned every matched call into a rejected fetch. `getRuleStatus()` clamps at the point of use rather than on input, so typing `5` toward `500` is not rewritten under the cursor.
- **`new Headers()` throws on a malformed name or value.** Headers are diagnostic only — shown in the panel's request pane — so `getHeaders()` returns `[]` rather than failing the call.
- **`Request.clone()` throws on an already-consumed body.** Caught by `planInterception`, and the fallback is then faithful: native `fetch` rejects on a used `Request` with the identical `TypeError`, so the patch stays transparent in that mode too.

**Aborts are honoured.** A mocked response is not exempt from the page's `AbortController`: `throwIfAborted()` runs before the work and again after the delay, and `sleep()` rejects on the signal, so a delayed mock cannot resolve for a call the page already dropped. The signal is read from `init` _or_ the `Request`, since either can carry it. Without this a `delay` rule would silently break abort semantics — the exact case a loading-state test is trying to exercise.

`content.ts` guards every `chrome.*` call with `isExtensionAlive()`. Reloading or updating the extension orphans the content scripts already running in open tabs, and every `chrome.*` call from one then throws "Extension context invalidated" **synchronously** — which `lastError` does not cover. Nothing is recoverable there, but it must not spray uncaught errors into the page console on every relayed frame.

The body field is a `JsonTextarea` (`common/JsonTextarea/`), not a plain `<textarea>`: a real textarea sits on top with `color: transparent` and only its caret coloured, over a `<pre>` holding a tokenised copy of the same text. Editing, undo, selection and IME therefore stay native, and `onChange` is untouched — the highlight is scenery. Two things keep it honest:

- **`tokenizeJson` is a scanner, not a parser, and it is lossless.** The field holds whatever has been typed so far, so half-written JSON has to colour sensibly rather than throw; an unterminated string simply does not match and falls through as plain text. Every character of the input appears in exactly one token — drop one and the colours slide off the text from that point on.
- **The two layers must render text identically**, which is why every property that decides where a glyph lands lives in one `textMetrics` mixin both include, down to `tab-size` and `word-break`. `scrollbar-gutter: stable` is in there for the classic failure of this technique: without it the wrap width changes the moment the textarea starts scrolling, and only one layer notices. `overflow: hidden` still makes the `<pre>` a scroll container, so it reserves the gutter too. The trailing `'\n'` the component appends is the other half — a `<pre>` drops a trailing newline, and the caret would then sit on a line the highlight has not scrolled to.

A rule whose body is not valid JSON is **inert**: `findRule` gates on `isValidRuleBody` and so does the editor's invalid styling, so what the UI marks red is exactly what the page declines to mock. The editor keeps the body as raw text — a half-typed rule must not take effect mid-keystroke, and JSON-parsing on every change would destroy the text the user is editing.

`isIntercepted` on `IRequest` drives the amber MOCK badge, which sits in the method row rather than the url row and is not gated on a setting: unlike CORS and WEBSOCKET, a mocked response is something you must not miss while reading the list. The toolbar button turns `$interceptorAccent` (amber) on the same principle, standing in for the warning badge Chrome paints on its own Network tab — there is no API to badge an extension panel's tab.

**No new manifest permissions.** The interceptor rides entirely on what the websocket patch already needed: `scripting` for the dynamic MAIN-world registration, `storage` for the rules, and the existing `*://*/*` host permissions. Nothing here uses `webRequest` or `declarativeNetRequest` — substitution happens inside the page, not in the network stack. Keep it that way: reaching for a network-layer API would widen the install-time permission prompt for a feature most users never enable.

Known gaps and side effects on the MAIN world, all deliberate:

- **Only `fetch` is patched**, and only in the top frame — XHR, WebSocket frames, worker requests and iframes are untouched (`registerContentScripts` defaults `allFrames` to false).
- **Rules apply only to the inspected tab, and only while its panel is open** — see the arming rules above. The url field narrows further, by endpoint.
- **The patch is detectable, but only while it is installed.** `window.fetch.toString()` stops reporting `[native code]` while armed (or while resilient capture is on); otherwise the page holds the original native `fetch`. The `window.WebSocket` patch has always had this property and keeps it permanently on every page.
- **While the patch is installed, requests routed through it disappear from `chrome.devtools.network.onRequestFinished`** — for this panel _and_ for every other devtools extension, since Chrome credits us as the initiator. Mocked calls are unaffected (they are self-reported), but a passthrough call in a partially mocked batch is not reported by that API. This is the same damage React DevTools does to us; see Resilient capture, which exists to survive it.
- **A synthetic `Response` is not a network one.** `response.url` is empty, `type` is `default` rather than `cors`/`basic`, `redirected` is false, and only `Content-Type` is set — a page reading custom response headers off a mocked call sees none.
- **A partially mocked batch reaches the server with a different body than the page sent**, carrying only the unmatched items. That is the point of the feature, but it means server-side logging of a mocked session will not match what the app believes it sent.

Resend is unaffected by all of this — `EditRequestModal` runs its `fetch` through `chrome.scripting.executeScript` in the ISOLATED world, which never sees the MAIN-world patch.

**The side-effect disclaimer is the `.hint` line in the dialog, and it is two lines on purpose.** It names only the three things that actually surprise people — mocked calls never reach the network, rules apply in _this tab only and only while DevTools is open_, and only `fetch` is intercepted — because the support questions this feature generates are "why isn't my rule firing" (it was XHR, or another tab). Everything else lives here, not in the UI. Resist growing it: it is an info row in muted body text, not dim help-text grey, precisely so it gets read, and a disclaimer people skip is worth less than no disclaimer at all. There is deliberately no "Beta" badge — the label adds a word without adding information, and the concrete caveats do the work.

`interceptor_rules` persists whatever shape `IInterceptorRule` had when it was written, so **restore goes through `normaliseRules()`** — it rebuilds each rule field by field, filling gaps and dropping anything unknown, so a rule saved by an older build can neither reach `findRule` half-shaped nor resurrect a dead field. Rules without an `id` are discarded; nothing can key off them. `normaliseRule` is also what `createRule` is built from, which is the point: a new field cannot be added to the factory and forgotten in the migration, because they are the same function. Add fields there and nowhere else.

### Resilient capture

**The problem it exists for.** Patching `window.fetch` makes Chrome credit the _patching extension's script_ as the request's initiator, and `chrome.devtools.network.onRequestFinished` then reports that request to **nobody** — while the ordinary Network panel still shows it. This is not hypothetical and not ours alone: **React DevTools 7.0.1 instruments `fetch`** (for React Server Components), which silently breaks this panel's normal HTTP capture on any page it runs on. We cannot unpatch another extension's wrapper, and the symptom is baffling from the user's side — requests visible in the Network tab, absent here. `settings_resilientCapture` (Troubleshooting section, **default off**) is the escape hatch.

When on, `interceptor.ts` patches `fetch` and `observeFetch()` reports each JSON-RPC call itself, so capture no longer depends on that API:

- `PendingRequest` on send → `getPreparedPendingRequest()` → a placeholder row with `isPending`.
- `ObservedRequest` when it settles → `getPreparedObservedRequest()` → the real row, merged over the placeholder.

**The two are tied together by `callId`, not by re-deriving identity.** `observeFetch` mints one id per fetch and stamps it on both reports; `findPendingIndex` matches on `callId` + JSON-RPC id. An earlier version re-derived `(url, id)` independently on each side and rows stuck in pending when they disagreed — the correlation is now minted once, at the one place that provably knows the two messages are the same call. `callId` rides through `IPreparedRequestBase`, so every row exploded out of a batch inherits its call's id. The `(url, id)` heuristic survives only for the `chrome.devtools.network` path, which knows nothing of our ids.

Three failure modes are handled explicitly, because each would otherwise leave a row pulsing forever:

- **The completion must be reported even when the body cannot be read.** It is read from `response.clone()`, which can fail on a consumed, streamed or aborted body; that `catch` still reports, just without a body. Swallowing it strands the placeholder.
- **A rejected fetch still reports** (status 0) before rethrowing, so the page's own error semantics are untouched.
- **A pending report can arrive after its own completion** — the page relay rides the page's event loop and can be throttled, `onRequestFinished` cannot. `findCompletedIndex` drops the late placeholder. Its `(url, id)` match is bounded by `duplicateCompletionWindowMs`, because ids alone are not unique across a session: a client that reuses small incrementing ids would otherwise collide every later call with the first one seen.

**Observed rows carry timings from the Resource Timing API**, not from HAR — `getResourceTimings()` maps `PerformanceResourceTiming` onto `IRequestTimings`. Without it `timings` is `null`, `hasTimings` is false, and the bar draws flat in `$accent` — the _same blue_ as the pending bar (which differs only by its opacity), so a finished call looked almost identical to an in-flight one. Phases that did not happen are reported as `-1` (HAR's "does not apply") so `isMeasured` drops them rather than drawing zero-width segments; `send` is `-1` because Resource Timing does not separate it from `wait`. Two cases return `null` and fall back to the flat bar rather than showing zeros as data: a cross-origin response without `Timing-Allow-Origin`, and a missing entry (the page's resource-timing buffer is finite). `setResourceTimingBufferSize` is deliberately **not** called — a debugging tool should not mutate the page's own performance state.

Costs, all real and all in the Settings disclaimer: `fetch` is patched on every page so `fetch.toString()` no longer reads native; **we become the initiator, so we do to other devtools extensions exactly what React DevTools did to us**; `fetch` only, not XHR; and anything that captured `fetch` before us is missed. This is why it is opt-in and why `shouldPatch()` is `isArmed() || isResilientCapture` — with both off, `window.fetch` is the genuine native function and behaviour is identical to not having the feature.

### Persistence

All settings flow through `getConfig()` in `src/logic/common/helpers.ts` into `chrome.storage.local`, keyed with a `settings_` prefix. **Panel code never calls `chrome.storage.local.set` directly — every write goes through `setConfig()`**, which no-ops when `isExtensionAlive()` is false. Reloading, updating or disabling the extension orphans the still-open devtools panel: Chrome strips the API bindings, `chrome.storage` becomes `undefined`, and the panel keeps rendering, so the next write throws — most visibly from a pane-divider drag's `onResizeStop`, which fires with no user intent behind it. `getConfig()` resolves the default in that state and `InterceptorContext.pingPort()` carries the same guard. Adding one means touching five places in `SettingsContext.tsx`: a `default*Value` const, a `useState`, a `getConfig` call in the load effect, a `handle*Change` writer, and two entries in the returned object. Column visibility follows this as `settings_showWaterfallColumn`, `settings_showStatusColumn`, `settings_showSizeColumn`, `settings_showTimeColumn`. Search scope and case sensitivity follow it too, as `settings_searchScope` and `settings_caseSensitiveSearch` — the search _term_ itself stays in `HttpArchiveContext` and is not persisted. `settings_expandLevel` follows it as well; the Settings row for it renders only while `expandTreeState` is `Expanded`, since it has no meaning for the other two states. `settings_viewMode` (`ViewMode.ts`) follows the same recipe and defaults to `Auto` (see View modes); a user who explicitly saved a mode keeps it. `settings_compactRows` follows it too and defaults to off. `settings_includeServerLogs` follows it too and defaults to **on** — safe precisely because it is inert until a server emits the log header; it is a display filter like its two Filters-card siblings, not a capture gate. `settings_serverGroupState` follows it too and defaults to `Collapsed` (see Server calls group). `settings_resilientCapture` follows it too and defaults to off; note it is a **second cross-realm key** alongside `settings_preserveLog` — `background.ts` reads it directly from storage to build the payload it pushes to the page, so the key name is shared with the unbundled content scripts.

### Collapsed-node previews

A collapsed node shows `key: value, …` instead of `...` — the first entry only, plus a marker when there are more. `@microlink/react-json-view` has **no prop for this**, so `useCollapsedPreview` (`JsonViewer/useCollapsedPreview.ts`) applies it afterwards, and the two constraints that shaped it are worth keeping:

- **It writes an attribute, never children.** `data-json-preview` goes on the viewer's own `.node-ellipsis` element and `jsonViewer.scss` renders it through `content: attr(...)`; the `...` it replaces is suppressed with `font-size: 0 !important`, which is the one way to out-rank the font size the viewer sets inline from its theme object. Inserting or rewriting nodes inside that subtree is what the search highlighting already refuses to do (see Search) — a re-render would fight it. An attribute simply gets dropped on re-render and the `MutationObserver` puts it back. That observer watches `childList` only, so writing the attribute cannot wake it.
- **It maps DOM to data by position, not by path.** Neither the DOM nor the library exposes a node's namespace, but `renderObjectContents` pushes exactly one row per key in `Object.keys` order (`sortKeys` is off), so the *n*th child of `.object-content` is the *n*th value. Anything that could break that alignment stops the walk for that branch instead of guessing: a row-count mismatch, and the `array-group` buckets the viewer splits arrays over `groupArraysAfterLength` into. Those long arrays simply get no preview — a missing label beats a wrong one.

`settings_showCollapsedPreview` (Settings → JSON, default on) gates it.

### JSON tree open depth

`getCollapsed()` in `JsonViewer.tsx` maps the pane's open state onto react-json-view's `collapsed`, which doubles as a boolean and a depth: `Collapsed` → `true`, `Default` → `defaultOpenNodesDepth` (1, or 2 for the response pane), `Expanded` → the configured `expandLevel`, or `false` for unlimited. `expandAllLevels` (`ExpandLevel.ts`) is that unlimited sentinel and is **0**, which cannot collide with a real depth because "open nothing" is already `ExpandTreeState.Collapsed`. It is also the default, so Expanded keeps meaning fully-expanded for existing users.

`RequestInfo` and `ResponseInfo` mirror `expandLevel` into local state next to `expandTreeStateValue` and reset it to `expandAllLevels` in their `onChangeState` handler. That is deliberate: the pane chevron says "Expand all", so a manual expand must ignore the configured depth — otherwise the button would look broken whenever the tree is already open to that level. The setting governs how a pane _opens_, not what the button does.

`EditRequestModal` hardcodes `ExpandTreeState.Expanded` and passes no level, so the editor stays fully expanded regardless of the setting. Websocket messages run off the separate `expandedWebsocketMessagesState` and have no level of their own.

Sort field and direction are **not** persisted — they reset with the panel.

**There is a second, separate family of persisted values.** Layout state — `requestSectionHeight`, `requestListSectionWidth`, `accordionSectionHeight`, `stackedListHeight`, `drawerWidth`, `timelineLabelWidth`, `columnWidths`, `columnOrder` — lives in `CacheContext`, is written **without the `settings_` prefix**, and never appears in the Settings dialog. `accordionSectionHeight` follows `requestSectionHeight`'s exact pattern (plain `useState` + write-on-drop, no ref mirror) and sizes the whole inline detail block in Accordion mode; `requestSectionHeight` itself is shared between Panes' right pane and the Request/Response split inside that block, since it is the same setting semantically in both places. Do not add layout state to `SettingsContext` by following the five-step recipe above; it belongs in `CacheContext`, which also owns the pattern for values that change continuously during a drag (ref mirror + a deferred write, see Resizable columns). `getConfig()` is shared by both and accepts an object default for the two structured keys.

**And a third family: interceptor rules.** `interceptor_rules` and `interceptor_enabled` live in `InterceptorContext` and carry their own `interceptor_` prefix, which marks them as read outside the panel — the _service worker_ reads them, and gates them on a panel actually being open before any page sees them (see Response interceptor). Do not fold these into `SettingsContext`, and note that `interceptor_enabled` persisting does **not** mean interception persists: it is remembered for the checkbox, not honoured on its own.

Note the cross-realm coupling: `static/index.js` reads `settings_preserveLog` straight from storage to decide whether to flush its buffer on navigation, so that key name is shared between the bundled app and the unbundled DevTools page.

### Dependency injection

`inversify` container created in `src/logic/DI/createContainer.tsx` and exposed via `useDIContext()`. The surface is tiny — the only binding is `DITypes.Scope`, bound at runtime by `SentryIntegration`.

### Sentry: deliberately narrow

`SentryIntegration.tsx` uses `new BrowserClient()` plus a local `Scope` — **not** `Sentry.init()` — and filters `GlobalHandlers`, `BrowserApiErrors` and `Breadcrumbs` out of the default integrations.

Consequence: **only React render/lifecycle errors reaching `ErrorBoundary.componentDidCatch` are reported.** Uncaught window errors, errors thrown inside event handlers, and unhandled promise rejections are silently dropped — twice over, since the client is never registered globally, so `getClient()` inside `GlobalHandlers` wouldn't match it anyway. This is intentional, not a bug. Enabling global capture requires both un-filtering the integrations _and_ calling `setCurrentClient(client)`.

### Server-side capture (`packages/server-logger`)

The repo is a **pnpm workspace** (`packages/*`, declared in `pnpm-workspace.yaml`). `@json-rpc-chrome-viewer/server-logger`
is a separately versioned, separately published package that reports JSON-RPC
calls a _server_ makes — SSR renders, BFF handlers — which no browser-side
mechanism can see, because they never cross the network boundary the panel
watches. `docs/server-capture.md` is the contract; the package is one
implementation of it, and the contract is what another language implements.

**The wire format is a public compatibility surface, hence `v`.** Once a server
emits it, an older panel may be reading a newer emitter's output and vice versa.
Both sides ignore a version they do not know rather than half-parsing it —
the same reflex as `normaliseRules()` for stored interceptor rules.

Two delivery modes, both attaching to the response of the browser request that
caused the calls:

- **Inline** (`X-Json-Rpc-Log`, base64 of gzip) where the server controls the
  response at the end — Express, Fastify, Next Route Handlers. Bounded by header
  size; an emitter over its cap emits **nothing** rather than a header a proxy
  will reject.
- **Deferred** (`X-Json-Rpc-Log-Id` plus `GET /__jsonrpc-log/<id>`), which is the
  only mode that works for **Next.js App Router pages**: RSC calls happen during
  the response and a Server Component cannot set a response header, so the id is
  minted by `proxy.ts`, which runs earlier, and placed on both the request
  and the response. Draining consumes, so one render's calls can never be served
  onto another.

These are load-bearing in the package:

- **Next 16 only, through one entry.** `./next/proxy` (`nextProxy.ts`) is the
  **whole integration in one file**. Next 16 runs `proxy.ts` on Node.js in the
  same process as the render, so it patches `fetch`, tags, and answers
  `/__jsonrpc-log/<id>` itself — verified in a real Next 16 app with no
  `instrumentation.ts` and no route file. It patches lazily on the first
  request, so importing it has no side effects. `proxy` is literally
  `withJsonRpcLogger(() => undefined)`, so there is one code path. Sharing a
  process with the render holds for `next dev` and `next start`; serverless
  hosts may split them, which is acceptable only because the logger is
  development-only by default.

  **Next 14-15 support was dropped in 0.2; 0.1.5 remains the version for them.**
  Their middleware runs on the edge by default, which can neither patch Node's
  `fetch` nor reach the collector, so they needed a three-file setup
  (`middleware.ts` + `instrumentation.ts` + a drain route) and a set of
  constraints that existed only for it: a tagger importing nothing from `core`
  (the edge has no `node:async_hooks`, `node:zlib` or `node:crypto`), a
  production gate on `NODE_ENV` (the edge cannot see options), the route folder
  spelled `app/%5F_jsonrpc-log` (a `_` folder is private in the App Router and
  never routed — 0.1.x 404'd every drain), and a `NEXT_RUNTIME === 'nodejs'`
  guard in `instrumentation.ts` (without it every route failed to build with
  `UnhandledSchemeError: Reading from "node:crypto"`). Reintroducing a
  middleware entry means reintroducing all of them. Nothing in the extension
  depends on the Next version; the wire format is the contract.

  Next resolves the handler by file name — `(isProxy ? mod.proxy :
  mod.middleware) || mod.default` in its `build/templates/middleware.js` — so
  re-exporting `proxy` from a `middleware.ts` makes Next refuse to start.

- **The Pages Router needs one more line: `withJsonRpcLog` from
  `./next/pages` (`nextPages.ts`) around `getServerSideProps`.** The proxy
  tags a Pages Router render exactly as it does an App Router one — the id
  reaches `req.headers` through Next's `x-middleware-request-*` protocol — but
  the App Router resolver reads it back through `next/headers`, which throws
  outside an App Router request scope, so `resolveLogIdAsync` answers "no
  log" and every call is dropped. Symptom: the response carries
  `X-Json-Rpc-Log-Id`, the drain answers, and `calls` is always `[]`. The
  wrapper reads the id off `req.headers` (accepting `{ req }` for
  `getServerSideProps`/`getInitialProps` and a bare `req` for API routes) and
  runs the handler inside `runWithLog`, whose `AsyncLocalStorage` every
  `await` beneath inherits; `resolveLogIdAsync` then answers from storage
  before it ever reaches the host resolver. It imports nothing from `next`,
  so it also runs on bare Node. There is no zero-line variant: the proxy's
  async scope ends when it returns, so a store entered there cannot reach
  the render's continuation.
- **The master switch fails closed: `isEnabled` defaults to
  `NODE_ENV === 'development'`.** It was `!== 'production'` through 0.1.x,
  which — verified against the built package — tagged renders, served the drain
  and patched `fetch` with `NODE_ENV` unset or `test`, the state a custom server
  or an odd deploy can leave a real deployment in. Enabled there, it hands server
  JSON-RPC bodies to an unauthenticated endpoint and makes every render that
  resolves a log id dynamic. Disabled, `withJsonRpcLogger` returns the host's
  handler result before touching anything, so the only production cost is Next
  invoking a `proxy.ts` at all. Do not flip this back to opt-out. Probing the
  patch with `fetch.toString()` proves nothing on Node: undici's `fetch` is
  JavaScript and never reads `[native code]`; check for the
  `server-logger.fetch.v1` symbol on `globalThis` instead.
- **`withJsonRpcLogger` answers the drain before the host's handler runs.** The
  panel drains with `credentials: 'omit'`, so any auth gate in the host's proxy
  would redirect every drain. It then tags whatever _renders_: a returned
  `next()` or `rewrite()` (detected by `x-middleware-next` /
  `x-middleware-rewrite`) gets the id added in Next's own request-header
  protocol — `x-middleware-override-headers` plus `x-middleware-request-*`, as
  `handleMiddlewareField` writes it. If the host already overrode request
  headers, our key is appended to its list, as Next's `adapter.js` itself does;
  if not, the full request header set is supplied, exactly as
  `NextResponse.next({ request: { headers } })` would, never a list naming only
  our header: Next's `resolve-routes.js` **deletes every request header the list
  does not name**, so a one-key list would strip `cookie` and `authorization`
  from the render and break the host's auth, not just the logger. Redirects and host-built responses pass through untouched, and a
  response whose headers cannot be written is returned untagged rather than
  thrown — the logger must never break the host's proxy. Returning nothing
  means "continue", as it does to Next. Because this speaks an internal Next
  protocol, the real-app test must exercise the wrapper, not just the plain
  proxy; a typical host proxy ends in `return NextResponse.next()`, and passing
  that through untagged would silently drop every server call.
- **Static assets are skipped at runtime** in `isUntaggedPath`, not via
  `config.matcher`: Next reads `config` with `extractExportedConstValue` against
  the host's own file AST, so a re-exported config never applies — Next 16 logs
  "can't recognize the exported `config` field ... it may be re-exported from
  another file" on **every request**. `./next/proxy` therefore offers no
  `config` at all.
- **The log-id resolver is async.** `next/headers` returns a promise, so `resolveLogId()` (sync, AsyncLocalStorage only) and
  `resolveLogIdAsync()` (through the host resolver) are deliberately separate;
  only the slow path awaits.
- **`patchedFetch` fires the request before resolving the log id**, so
  instrumentation never sits in front of the call, and attaches a no-op `.catch`
  to cover the window before the real handler — without it a rejection landing in
  that window is reported as unhandled. Same discipline as the panel's
  `patchedFetch`: a plain function that hands straight back to native for
  anything that is not a JSON-RPC body.
- **The fetch patch is installed as an accessor on `globalThis.fetch`, and that
  is what makes it survive eviction.** The getter returns the wrapper; the
  setter records what was assigned as the delegate. `next dev`'s
  `resetFetch()` therefore re-points the delegate instead of removing the
  wrapper, and a host that wraps what it reads just becomes the delegate.
  **Re-arming per request cannot replace this**: `armFetch()` runs in the proxy,
  _before_ the render, so a reset landing in between leaves the render
  unpatched — and that failure is silent and looks like a panel bug, because the
  id is still minted, the request header still reaches the render and the drain
  still answers, so the panel gets `calls: []` for a log nothing recorded into.
  It reproduces exactly: arm, assign the pristine `fetch`, then make a call.
  A non-configurable `fetch` falls back to a plain assignment, and
  `uninstrumentFetch` restores a data property so the getter cannot outlive it.
- **The per-request re-arm stays as the backstop, and a one-shot install flag is
  not enough.** `next dev` captures the pristine `fetch` at boot and restores it
  on every recompile — `resetFetch()` in Next's `router-server.js`, called from
  the hot reloader — then re-patches its own wrapper over the bare function at
  the next render. Everything else keeps working through that: the id is still
  minted, the request header still reaches the render, `resolveLogIdAsync()`
  still answers. Only the calls vanish, so it reads as "the logger is off"
  rather than "the patch is gone". **It is the cold-start default, not an edge
  case**: the first request after `next dev` starts compiles the page, so the
  reset lands mid-request after the proxy has armed, and plain refreshes never
  recompile, so nothing heals it — a freshly restarted server showed rows for
  one load and then never again. `instrumentFetch` therefore runs on **every**
  proxied request and re-arms whenever `globalThis.fetch` is not
  our wrapper, taking whatever is there as the delegate. Once Next has
  re-patched, being wrapped and being evicted are indistinguishable from here —
  an earlier version tried to infer it from what the outer function had been
  last time, and was wrong in exactly the cold-start case; wrong the other way
  it would have built a loop. So there is no inference, and what makes the
  unconditional re-arm safe is that **the wrapper is loop-proof by
  construction**: every call runs its delegate inside an `AsyncLocalStorage`
  scope (`state.reentry`), and a call arriving while that scope is open is the
  same request coming back round through a host's wrapper — it goes straight to
  `state.root` (the first function we ever replaced, which cannot call us) and
  is not observed twice. An ALS, not a counter, because Next's fetcher awaits
  before calling back. The wrapper is built once and reads its delegate from
  the state, since two live copies would report every call twice. Verified for
  install / wrapped / cold-start / two unchecked cycles / bare reset / double
  wrap: one record and one wire call each, no hang.
- **Collector and options state live on `globalThis`, not in module scope.**
  Next's App Router bundles `node_modules` into each server entry, so separate
  entries load their _own copy_ of the package. 0.1.x hit this between
  `instrumentation.ts` and the drain route — a probe in a real Next 16 app
  showed `sameModuleInstance: false`, one call recorded on one side, none
  drained on the other. With one entry it still holds: `proxy.ts` installs the
  patch and drains, but `recordRpcCall` called from app code runs in the
  render's copy, and must record into the same buffer. `collector.ts` (log map,
  ALS instance, host resolver) and `options.ts` therefore keep their state under
  `Symbol.for(...)` keys carrying a shape version (`.v1`), so a different copy of
  the package cannot misread it. Loading the ESM and CJS builds into one Node
  process gives two genuine instances — a Next-free way to reproduce this.
- **Truncation replaces members, never cuts strings.** `params`/`result`/`error`
  are swapped for a marker and the body re-serialised, so it stays parseable
  JSON-RPC. A cut string reaches the panel as a warning row with no method —
  worse than a row saying its params were dropped.

`tsconfig.json` there keeps the base's `moduleResolution: "bundler"` rather than `nodenext`
**only** because `next` ships no `exports` map, so nodenext's ESM mode refuses
`next/headers` — a subpath Next resolves through its own bundler. Relative
imports therefore carry explicit `.js` extensions by hand, which is what keeps
the ESM output runnable on bare Node.

**The Next adapters import `next/server.js` and `next/headers.js`, with the
extension, and must keep doing so.** `next` ships no `exports` map, so bare
Node ESM refuses the extensionless subpath (`ERR_MODULE_NOT_FOUND`), while a
bundler resolves both spellings to the same `node_modules/next/server.js` —
Next aliases only `next/dist/*` for the edge build (`create-compiler-aliases.js`),
never the top-level specifier. The extensionless form had been in the ESM output
since 0.1.0 and went unnoticed because Next always bundles these files: it
worked in every Next app and broke any bare-Node ESM consumer, such as an ESM
test of a host's proxy. The CJS build is `module: "commonjs"` with the base's
`bundler` resolution (TS 7 removed `node10`), and `scripts/postbuild.cjs` writes
`dist/cjs/package.json` with `{"type":"commonjs"}` — without it Node reads that
output as ESM, since the package itself is `"type": "module"`.

**The panel side lives in `src/logic/HTTPArchive/serverLog.ts`**, and it is built
around one guarantee: **with no server logger installed, the panel behaves
exactly as before.** A response without either header costs one header scan —
no fetch, no parse, no row. Six things protect that, and each is load-bearing:

- **It is a parallel branch, not a change to `isJsonRpcRequest()`.** The page's
  document response is a GET, so the existing filter drops it before anything
  else runs; widening that filter would change what every user's list shows.
  The branch in `handleRequest` is deliberately **not an `else`**: one response
  can be both a browser JSON-RPC call and the carrier of the server calls made
  while answering it (a route handler forwarding upstream).
- **`static/index.js`'s cold-start buffer already keeps _every_ finished
  request with its headers**, not just JSON-RPC ones, so the page-load document
  — the request that matters most here — is captured before the panel exists.
  `handleInitialRequestsData` appends server rows **after** the browser backlog,
  so a slow drain cannot hold back rows already in hand.
- **The clear-on-navigate cuts by time; it does not pair events with
  documents.** Two facts about `onNavigated` defeat any pairing. It is not
  ordered against the document's `onRequestFinished` — the finish comes from
  the browser process, the commit from the renderer, and on a fast local
  document the finish regularly wins by up to a second. And it fires for
  **same-document** navigations too: DevTools'
  `ResourceTreeModel.navigatedWithinDocument` calls `setInspectedURL` for the
  main frame and `ExtensionServer` forwards every inspected-url change, so
  `pushState`, `replaceState` (Next's App Router calls it on hydration) and
  fragment changes all arrive as navigations. Browser rows survive a wrong
  clear because the page keeps making calls; server rows are one-shot, so with
  Preserve log off they showed for about a second and vanished — through two
  earlier fixes that paired navigations with documents by url. Both clears now
  read the inspected document's `performance.timeOrigin`
  (`getDocumentTimeOrigin`, duplicated in `static/index.js`) and drop only rows
  that **started before it**, less `documentClockSkewMs`. That is idempotent and
  order-free: a soft navigation drops nothing, a reload drops exactly the
  previous page, and it re-runs whenever a `document` finishes, which covers an
  `onNavigated` whose eval still landed in the outgoing document. Server rows
  are dated by their **carrier's** `startedDateTime` — looked up through the
  row's `serverGroupId` in `serverGroupsRef`, which is also what segments the
  list (see Server calls group) — not by
  their own `startTime`, which is on the server's clock. An unreadable
  `timeOrigin` clears everything — the behaviour before the server logger.
  `isDocumentRequest` reads the HAR entry's `_resourceType`.
- **Server rows are appended directly, never through `mergeCompletedRequests`,
  and `findCompletedIndex` skips them.** Its `(url, id)` de-duplication is a
  heuristic for the browser's own reports. Without the skip, an SSR render
  calling the app's own endpoint with a small incrementing id would match a
  browser call to the same url and id moments later, and the browser's _real_
  row would be silently dropped as a duplicate.
- **The filter effect tests `isServerSide` before `requestJSON`.** Server rows
  carry a `requestJSON`, so in the other order they would be governed by the
  browser JSON-RPC toggle instead of their own.
- **The drain fetch runs in the panel, not the service worker.** An extension
  page with host permissions is CORS-exempt, and its own fetch is not in the
  inspected tab, so it never re-enters the list. `credentials: 'omit'`, a 5s
  timeout, `http(s)` origins only, and the id is validated against
  `logIdPattern` before it reaches a URL — the header is server-controlled.
- **`getServerLogCalls()` never throws.** Malformed base64, non-gzip, bad JSON,
  an unknown `v`, a drain endpoint that is down: all of it is "no server rows".
  Every call is rebuilt field by field before it reaches the builder, the same
  reflex as `normaliseRules()`.

The wire constants and call shape are **duplicated** in `serverLog.ts` rather
than imported from the package, whose entry pulls in `node:zlib` and
`node:async_hooks` and cannot enter the panel bundle. Keep the two in step with
`packages/server-logger/src/core/types.ts`.

Server rows carry `headers: []` rather than no headers, because
`EditRequestModal` calls `headers.filter` unguarded. They draw a flat,
unsegmented bar from the server-measured duration, like intercepted rows, and
their `startTime` is on the _server's_ clock, so a remote server with skew
shifts them along the waterfall.

Verification is `pnpm exec nx run-many -t lint typecheck build -p server-logger`.

## Landing site (`packages/site`)

`@json-rpc-chrome-viewer/site` is the product site: Next.js 16 App Router with **`output: 'standalone'`**, served by `node packages/site/server.js`. Its Docker setup deliberately follows the user's other deployed site, `lomonos-com-ua`: one self-contained multi-stage Dockerfile (`deps` → `builder` → `runner`), standalone server, non-root `nextjs` user, port 3000, built by Dokploy from the repo. Deployment is documented here only — **never in a README**, by the user's request; `packages/site/README.md` covers development.

- **Deploy is tag-driven on its own line**: `site-v*` → `.github/workflows/deploy-site.yml`, mirroring `server-logger-v*`. Release with `pnpm run release:site` (release-it, `.release-it.json` in the package, no GitHub release). The workflow only gates — tag matches version, tag is the head of `main`, `nx run-many -t lint typecheck build -p site`, the same `site:build` the image runs — then calls Dokploy's `POST /api/application.deploy` with `x-api-key`. **Dokploy builds `main`, not the tag**, which is why the head-of-main check exists; Dokploy's own auto-deploy on push must be off for this app.
- **The Dockerfile's build context is the repo root** (`docker build -f packages/site/Dockerfile .`), because the site embeds the extension's panel bundle built from `packages/extension`. Its `deps` stage copies every workspace package's `package.json`; add new packages there. Its ignore file is `packages/site/Dockerfile.dockerignore` (BuildKit's per-Dockerfile ignore), so the root needs no `.dockerignore`; it also excludes env files and SSH keys, as `**/.env*` — ignore patterns are anchored at the context root, Dokploy writes its `.env` beside the Dockerfile in `packages/site/`, and Next's standalone output copies a project `.env` into `.next/standalone`, i.e. into the image. **Dokploy settings: Build Path `/`, Docker File `packages/site/Dockerfile`, Docker Context Path `.` (explicit).** Per Dokploy's source the Dockerfile resolves as repo + Build Path + Docker File, but the context as repo + Docker Context Path, _ignoring_ Build Path, defaulting to the Dockerfile's folder when empty. Both failed first deploys were these fields: `"/pnpm-workspace.yaml": not found` with a ~245 kB context means Docker Context Path is empty (context = `packages/site`); `cannot create …/packages/site/packages/site/.env` means Build Path `/packages/site` plus Docker File `packages/site/Dockerfile`. Also in Dokploy: build args `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_GA_ID`; container port 3000; auto-deploy off. GitHub secrets for the workflow: `DOKPLOY_URL`, `DOKPLOY_API_KEY`, `DOKPLOY_APPLICATION_ID`. Node is pinned to the exact `devEngines.runtime` version — anything else makes pnpm download Node mid-build — and pnpm comes from corepack, so the lockfile and `pnpm-workspace.yaml` policies apply inside the image. `outputFileTracingRoot` is the repo root, so the standalone tree mirrors the repo and the server is at `packages/site/server.js`; the runner copies `.next/static` and `public/` beside it, as standalone requires. Security headers are in `next.config.ts` `headers()`.
- **`NEXT_PUBLIC_SITE_URL` is mandatory for the Docker build, and the Dockerfile fails without an `https://` value.** It is the canonical url, `og:url` and the base of `app/sitemap.ts` / `app/robots.ts`; the `http://localhost:3000` fallback (fine for dev and CI) once shipped to production as the canonical, which tells Google the real page is on localhost. `siteUrl` strips a trailing slash. `robots.ts` disallows `/demo/` (the noindex embedded panel); Cloudflare's managed robots.txt merges its AI-crawler rules onto it.
- **`NEXT_PUBLIC_SITE_URL` (Open Graph base) and `NEXT_PUBLIC_GA_ID` (Google Analytics) are build-time** — Docker **build args** set in Dokploy, not runtime env, and each must have an `ARG` in the Dockerfile or Docker drops it. `components/GoogleAnalytics.tsx` mirrors the user's `school` project: gtag through `next/script`, loaded only when the id is set, and skipped with a `console.warn` when it does not match `G-…`, so dev and CI builds load nothing. `.env.example` documents both values for local testing via `.env.local`. The `/demo/` panel page is plain HTML outside the app and is not tracked. The Chrome Web Store url is a constant in `src/lib/links.ts`; store links open in a new tab via `newTabProps`.
- **`src/components/reactbits/` is vendored React Bits, kept verbatim** (MIT + Commons Clause, licence alongside) and ignored by oxlint and oxfmt. Adapt by wrapping, never by editing, so an update is a re-copy. They are `ts-default` variants with plain global CSS and no dependencies (raw WebGL2) (allowed from any component under the App Router); only `motion` is a dependency — avoid the gsap-based ones.
- **The site is linted by the root config**, with one override: it compiles JSX with the automatic runtime, so `react/react-in-jsx-scope` is off under `packages/site/**`. Site CSS is CSS Modules (`*.module.css`), outside stylelint's `src/**/*.scss` glob.
- **The hero shows the real panel, live** — not a drawing of it. `LiveDemo` iframes `/demo/index.html`, which loads the extension's own `build/application.js` after `demo/stub.js`. The stub stands in for `chrome.*` (in-memory `storage` seeded to show websocket rows and an expanded server group, `runtime.id` set so `isExtensionAlive()` passes) and plays scripted traffic through the panel's real entry points: the `INITIAL_REQUESTS_DATA` backlog, then `onRequestFinished` and `runtime.onMessage`. The page-load document carries a real gzipped `X-Json-Rpc-Log`, built in the browser with `CompressionStream` so its timestamps share the session's clock. Resend works: `scripting.executeScript` answers by firing a finished request. So any change to the panel shows on the site at the next deploy, with nothing to keep in sync by hand.
  - **Build order:** `scripts/prepare-demo.mjs` copies `../extension/build/application.js` into `public/demo/` (gitignored) and fails if it is missing. `site:build` / `site:dev` therefore depend on `extension:build` through the `workspace:*` devDependency (see Nx). In Docker there is no `.env`, so the demo's DSN is `undefined` and it sends nothing to Sentry.
  - **The stub ignores programmatic `focus()` until the visitor touches the panel.** `Toolbar` focuses the filter on mount, which embedded in the site took the keyboard from the page and could scroll it to the iframe.
  - **`demo/index.html` carries Chrome's extension-page font rule** (`body { font-family: system-ui, sans-serif; font-size: 75% }`, from Chromium's `extension_fonts.css`). Chrome inserts it into every `chrome-extension://` document and the panel's CSS relies on it without ever setting a base font, so on a plain web page the demo fell back to 16px serif and every row and alignment grew. If the panel ever sets its own base font, this rule becomes redundant, not wrong.
  - `X-Frame-Options` is `SAMEORIGIN`, not `DENY`, or the hero cannot frame `/demo/`.
- **`src/design/PanelConcept/` is a redesign concept, kept on purpose and rendered nowhere.** It began as the hero's hand-drawn mock; it deliberately does not match the shipping panel and must not be deleted or restyled to match it — it is the reference for a planned redesign of the extension UI (see its README).
- **The page is deliberately compact** — the user asked for "as compact and useful as possible" after a first version with seven sections. It is: hero (headline, one-line lead, CTAs, live panel), `Features` (six one-sentence items), `GetStarted` (three steps + the server-logger snippet), `Faq` (collapsed `<details>`), `Footer` (privacy in one line). **SEO:** the FAQ is there for search, not decoration - its questions are the queries the site targets ("debug JSON-RPC in Chrome", "mock JSON-RPC response", "JSON-RPC over WebSocket"), and `lib/faq.ts` feeds both the section and the `FAQPage` JSON-LD in `StructuredData.tsx`, so they cannot drift. The `<h1>` is the keyword line above the slogan; the slogan is a styled `<p>`. `public/og.png` (1200x630) is the share image. The live panel carries the pitch; do not grow the page back with sections that re-describe what it already shows, scroll-reveal animations or stat counters. Avoid `useReducedMotion()` for anything that changes markup — it is `null` in the prerender and `true` on the client, a hydration mismatch.
- **The page background is one fixed React Bits `LightRays` canvas** (`components/PageBackground.tsx`): soft white rays from the top of the viewport, monochrome on purpose. The user chose it from eight live candidates after rejecting an `Aurora` hero (too faint — "boring") and a blue/cyan/violet `Lightfall` (too colourful). Keep it restrained: colour belongs to the headline and the panel. One WebGL context for the whole page — do not give sections their own WebGL backgrounds.
- **`reactStrictMode` is off on purpose.** The vendored WebGL components call `loseContext()` in their effect cleanup, so Strict Mode's dev-only unmount/remount handed the remount a dead context and the canvas painted grey with a broken-canvas glyph — which reads like a headless-GL failure but is not one. Production never double-mounts. Default headless Chrome renders WebGL2 fine (`--disable-gpu` and the SwiftShader flags are what break it), so screenshots are trustworthy; motion's rAF reveals do stall in a throttled iframe, so use `--force-prefers-reduced-motion` to see the final layout. The same 500px headless window floor as the panel applies — frame the page in an iframe for phone widths.
- **Next must stay ≥ 16.4.1** (GHSA-2464-fhr4-w9xw, GHSA-673q-mjm6-r5xr, GHSA-p3m5-59mp-jv5r). `server-logger`'s own `next` devDependency is `^16.4.6`.

## Visual design

The panel follows the redesign concept preserved in `packages/site/src/design/PanelConcept/` (dark), with a light variant derived from it — the user chose: both themes, every component, the concept's look over DevTools' native one, and bundled Geist.

- **Tokens.** `src/index.scss` holds the whole palette as `--jr-*` custom properties: surfaces (`bg`, `surface`, `surface-raised`, `row-alt`, `hover`, `selected`, `border`, `border-strong`), text (`text`, `text-body`, `text-muted`, `text-dim`), `accent` / `accent-soft` / `accent-text`, the server band and edge, status colours (`red`, `green`, `amber`, `warning` and their `-soft` tints), the four phases, JSON syntax colours, popover shadow and overlay, and `--jr-chevron` (a `<select>` cannot host a pseudo-element, so its chevron's colour has to live in the image). `variables.scss` maps a SCSS name onto each, plus shared geometry (`$radius` 6px, `$headerHeight` — load-bearing at 27px). Add a colour by adding a token to **both** theme blocks.
- **One colour per meaning still holds:** red error, blue server/selection/accent, amber slowness and MOCK, green websocket and success.
- **Fonts.** Geist (UI) and Geist Mono (methods, urls in errors, JSON, badges) from `@fontsource-variable/*`, Latin + Latin Extended + Cyrillic subsets. `src/logic/common/fonts.ts` imports the `.woff2` files as data URLs and registers them with the FontFace API, each with its `unicode-range`. Not an `@font-face` rule: the sass plugin injects styles at runtime and does not resolve `url()`. Inlined, so the site's live demo (which copies only `application.js`) gets them too; ~150 KB of the bundle. `body` sets the base font itself, so the panel no longer depends on the font Chrome injects into extension pages.
- **JSON trees.** The "System" JSON viewer theme is `panelJsonTheme.ts`, a base16 object whose slots are `var(--jr-…)` — react-json-view writes theme colours as inline styles, which accept `var()`, so one object serves both themes with no re-render. It replaced the SummerFruit / SummerFruit:inverted pairing; the ~35 named themes are unchanged.
- **Rows: three inset shadows, and the fill never transitions.** Every row state is the same list - edge, glow (a wash from the left: `inset 160px 0 110px -110px`), separator - so `box-shadow` can ease between states and the selection fades rather than snaps. The zebra fill is **not** transitioned: it follows position, so inserting a row (a new call, an expanded server group) flips the parity of every row below and a transition made the whole list blink. Rows are keyed by `uuid`, never by index - a positional key reused one request's row for another, carrying its local state and animating its edge onto the wrong row. Error rows add a red edge and wash, mocked rows an amber edge, server rows the blue one, selection an accent edge plus glow.
- **Size cells show `formatSize()`** (B / kB / MB, the footer's formatter); sorting still compares raw bytes in `HttpArchiveContext`.
- **Icons' `<svg>` is `display: block`** (`icon.scss`). Inline, it sat on the text baseline with a descender gap below and every icon rendered low in its box.
- **`Button` is a real `<button type="button">`** (it was an `<a>` without `href`, so neither Tab nor Enter reached it). Its UA reset sits in `:where(.button)` at zero specificity, so any component class styling a Button wins regardless of bundle order. Row actions stay out on the selected row (and on `:focus-within`), since a `display: none` button cannot take focus.
- **Buttons: one tactile language, from `variables.scss`.** `primaryButton` (solid accent, a 1px darker edge, a fine light line along the top, a small crisp shadow; brightens on hover, darkens and sinks half a pixel on press), `secondaryButton` (raised neutral surface, hairline border, `--jr-shadow-button`), `iconButton` (26px rounded square: close, remove) and `plusGlyph` (a drawn plus for "Add" labels). 28px tall, 8px radius - not glossy gradient pills, which read as a marketing site. On the shared `Button` component (with its own `.button` colour and hover colour) apply them through a **doubled class** - its hover once turned the Resend label the same colour as the fill. Never give one element two of them.
- **Never mark a rounded card with an inset edge.** On a straight row it is a bar; on a rounded card it bends round the corner and reads as a stray partial highlight. A live Interceptor rule is marked by its whole border and a soft glow instead.
- **No `backdrop-filter` over the list.** A blurred bar over content that keeps changing makes Chrome re-composite constantly, which flickers; the toolbar and column header are solid or translucent fills.
- **Status pills and namespaces.** The status cell is a pill toned by `getStatusTone()` (`summary.ts`): 2xx green, 3xx blue, 4xx amber, 5xx/0 red. A method's namespace - everything up to and including its **last dot** (`user.` of `user.get`, `api.v2.` of `api.v2.listOrders`; a dot only, so `eth_getBalance` has none - mixed separators made the tint's meaning unclear) - is tinted by `useNamespaceHighlight` through the CSS Custom Highlight API (`::highlight(json-rpc-namespace)`), not a `<span>` - search highlighting matches within single text nodes, so a span would stop a search across the boundary (`user.ge`) from highlighting; its priority is below search so a match paints on top. The label carries `data-method-label` for it. The tint stays on failed calls too: making the whole name red was tried and rejected - with the red edge, wash, error line and pill already there, it made error rows too red.
- **Motion** is behind the `motion` mixin (`prefers-reduced-motion: no-preference`) and shares one `$easeOut`: rows fade in on mount (opacity only - a slide shifted every arrival's contents), panes fade in, in-flight stripes shimmer, the armed Interceptor icon and live dot pulse. Waterfall bars and ticks have **no entrance animation** - a bar growing in on every arrival kept the column permanently in motion. Ticks are translated back by their own offset so the newest frame, at `left: 100%`, is not clipped by the track.
- **Light is not dark inverted.** On white a glow cannot glow, so the light theme gets layered cool surfaces (white toolbar casting `--jr-shadow-bar` over a grey column header), more saturated hues and coloured shadows. Judge a change in both themes.
- **Interceptor page.** A header with the amber mark and the master switch as a pill that states its meaning (Off / On · no rule ready / Armed · N rules, amber glow when armed - the page itself warms through `.isArmed`, never through the `live` tone class, which every dot below would read as its own). Below, a 272px sidebar of rules (state dot, method in mono, a one-line summary or the issue, an ERR flag) and the editor: a large mono method field, a state tag, Match and Response blocks (status and delay inputs with one-click presets), the JSON body beside a read-only preview, stacked on a narrow panel. Tones are one custom property, `--state`: live amber, ready muted, warning amber ring, off hollow. Switches and the Result/Error segmented control are real checkbox / radio inputs visually replaced, so keyboard and screen readers work. `Input` renders its own `<label>` keyed by `name` - never wrap it in another label. Escape closes the page (handled on its wrapper, propagation stopped).
- **Never judge motion from `--virtual-time-budget` captures.** Virtual time fast-forwards timers but not CSS animations, which stay frozen on their first frame (a bar read as `scaleX(0)`, width 0, for a whole capture). Measure motion on a real clock over the DevTools Protocol instead: launch headless Chrome with `--remote-debugging-port`, navigate, wait, then `Runtime.evaluate` a sampler.
- **Verifying a visual change.** Headless Chrome cannot open DevTools, but the site's live demo is the real bundle: `pnpm exec nx run extension:build`, then `node packages/site/scripts/prepare-demo.mjs`, and open `/demo/index.html?theme=dark` or `?theme=light` on `pnpm run dev:site`. Check both themes — a colour hardcoded instead of tokenised is invisible in one of them.

## Build pipeline

`scripts/build.js` (esbuild) emits `application` from `src/index.tsx` plus one bundle per `.ts` in `src/content/`, named `content/<name>`. Then:

- **SCSS** goes through `esbuild-sass-plugin` with `postcssModules`, so `import styles from './x.scss'` yields hashed class names. Use `:global(...)` to opt out of scoping (see `src/index.scss`). Shared theme variables live in `src/components/common/variables.scss` and are pulled in with namespaced `@use` — `@use "../variables";` then `variables.$color`, not a bare `@import`.
- **SVGs** load as `text` (`loader: { '.svg': 'text' }`) and are injected via `dangerouslySetInnerHTML` in `Icon.tsx`.
- **Theming is CSS custom properties, not override blocks.** `body.isDark` is toggled in `Layout.tsx`; `src/index.scss` defines every `--jr-*` token once on `body` (light) and again on `body.isDark`, and every SCSS colour variable is a `var(--jr-…)`. A rule writes its colour once and both themes follow — **do not reintroduce `:global(.isDark) &` blocks**, and never apply SCSS colour functions to these variables (they are `var()` references at compile time; use `color-mix()`). See Visual design.
- **`.woff2` loads as `dataurl`** — the Geist fonts are inlined into `application.js` (see Visual design).
- **`process.env.X` is not substituted by esbuild.** `scripts/envSubstitute.js` rewrites those tokens in `build/**/*.js` after bundling. Source maps are skipped; a quoted value breaks their JSON.
- Path aliases `~/logic/*` and `~/components/*` come from `tsconfig.json` and are resolved by esbuild from there.
- **Content-script bundles are content-hashed after bundling.** `hashContentScripts()` renames every `build/content/*.js` (and its map) to `<name>.<md5-8>.js`, then rewrites the references that point at them: the `content/websockets.js` / `content/interceptor.js` string literals inside the built `background.js`, and the `content_scripts` entry in `build/manifest.json`. **`background.js` itself is deliberately excluded from hashing** — it is only rewritten in place, so the manifest's `service_worker` path stays `content/background.js`. Hashing it would mean the manifest key and the file name have to be updated together on every build for no gain: the worker is loaded by the manifest, never cached under a stale url the way a page-injected script is. Source files keep the plain names; only `build/` is rewritten. Stale hashed files from a previous no-clean build are deleted first, and the hash is deterministic, so unchanged sources keep their names.

## Styling pitfalls

The request-list table is hand-built from flexbox, and these bit repeatedly. When a rule's outcome depends on specificity, **verify against the compiled CSS in `build/application.js`** rather than reasoning about it — the class names are hashed, so grep for the rule text.

- **There is no global `box-sizing: border-box`.** Cells that carry a border or padding must set it explicitly, or `width: 100px` silently becomes 101px and the header stops lining up with the rows.
- **Header and row geometry must match exactly.** Both `.requestsHeader` and `.requestWrapper` right-align their meta group via `justify-content: space-between`, so any difference in horizontal padding or cell width shifts every separator. The shared `Header` component pads `0 9px`; the list overrides it to `0 7px` to match the rows. **Column widths are no longer in SCSS at all** — see Resizable columns below; do not reintroduce a `width` on `.metaHeaders > button` or `.meta > div`, as it would override the shared custom property for one side only and desynchronise the two.
- **Row vertical padding lives on `.methodWrapper`, not `.requestWrapper`.** Borders paint on the padding box, so padding on the row would make every column separator stop short of the row edges. `.methodWrapper` sets row height instead, and the stretched meta cells inherit it.
- `.requestWrapper` and `.meta` use `align-items: stretch` so separators span full row height. `.methodWrapper` re-centres its own content with `flex-direction: column; justify-content: center`.
- **`.sortableHeader` resets `border: none`** for the native `<button>` headers; `.metaHeaders > button` at (0,1,1) re-adds `border-left` and must out-specify it.
- **`.isCopied.isCopied` in `copyButton.scss` is doubled on purpose, not a typo.** `Button` paints `fill` from its own `.button` rule at (0,1,0) in a _different_ stylesheet, so a single class here would win or lose on bundle order rather than on intent. Doubling it to (0,2,0) makes it deterministic.
- **`.bar` and `.tick` are applied together** in `Waterfall.tsx` and tie at (0,1,0), so `.tick` must stay declared _after_ `.bar` or websocket ticks render in the bar's blue.
- **Row edges, separators and the selection bar are inset box-shadows** (`request.scss`), never borders, so no state changes a row's geometry. Shadows do not stack across rules, so every state restates the whole list — including the `$separator` line.
- Header cells are real `<button>`s. Keep it that way — clickable `<div>`s reintroduce the `jsx-a11y` findings the lint config now suppresses.

The unsegmented bar (a row with no timings, an intercepted or server row) and the pending bar are `$accent`; the websocket tick is `$success`. `$accent` is also every divider and resize handle, the selection bar and the sort indicator. Badges are drawn by `::before` from the modifier class, all at (0,2,1), so each is decided by intent: SERVER is `$accent` with white text, MOCK the `--jr-mock-bg` amber (the same in both themes) with dark text, WS a green tint with green text, CORS a quiet outline. The websocket direction arrows are both green — the old red "income" triangle read as an error. `$warning` (unparsed responses) stays muted because it tints whole rows down the list.

## Toolchain constraints

These are pinned deliberately — verify before "upgrading" past them:

- **Linting is oxlint, formatting is oxfmt; stylelint stays for SCSS.** `oxlint.config.ts` (root) was converted from the old ESLint Airbnb config with `@oxlint/migrate`, then flattened into one rules block plus TS-only / JS-only overrides. `categories.correctness` is `error`, so a rule the project wants off must be listed as `"off"`. `options.typeAware` runs `oxlint-tsgolint` for the type-aware rules. Not available in oxlint, so no longer enforced: `import/no-extraneous-dependencies`, `react/jsx-no-bind`, `no-restricted-syntax`, `@typescript-eslint/naming-convention`. `react/jsx-no-constructed-context-values` is off: oxlint flags the `value={ useX() }` provider pattern, which ESLint's version allowed. Suppress inline with `// oxlint-disable-next-line <rule>`. Both configs are TypeScript (`defineConfig`); oxlint calls TS configs experimental. They load as ES modules because the root `package.json` has `"type": "module"` (without it Node warns on every run); no root-level `.js` files are affected, and each package has its own `package.json`. `oxlint.config.mjs` is not discovered, only `.ts`.
- **TypeScript 7** (the native compiler) in all three packages. Its package has no classic JS API (only `unstable/*` exports), so a tool that `require`s `typescript` for type-checking can break; `next build` 16.4 type-checks correctly with it. The server logger's ESM and CJS output was byte-identical to TS 6's at the switch.
- The extension's `tsconfig.json` overrides the base with `"strict": false` (turning it on surfaces ~50 real null-safety errors) and sets an explicit `"types": ["chrome", "node"]`, since TS 6+ no longer includes every `@types` package.
- **Node 26 (LTS) in CI.** Node older than 24 fails outright: `stylelint` uses `with { type: "json" }` import attributes, and release-it 21 requires `^22.21 || >=24`.
- Rules the project turns off are listed as `"off"` at the end of the root `rules` in `oxlint.config.ts`, among them `react/exhaustive-deps`, `react/set-state-in-effect` and the `jsx-a11y` click/static-element/anchor rules.
- **`pnpm run lint` and `pnpm run format:check` are expected to pass with zero output.** Run `pnpm run format` to apply formatting (oxfmt: 120 columns, single quotes, no trailing commas; it also formats SCSS, Markdown, JSON, YAML and HTML).
