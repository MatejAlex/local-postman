## What this is

A desktop API client in `electron/`: Electron, TypeScript and React, for macOS and Windows.
`electron/README.md` covers building, packaging, the keyboard and the known gaps.

**There is no SwiftUI app and no web app any more.**
Until v2.1 the repo root was a Next.js app run as a LaunchAgent on port 3010 through a `postman` script.
From v2.1 to v3.0 it was a native macOS app in `macos/`, SwiftUI on macOS 26.
Both are in git history before the commits that removed them, and `docs/superpowers/specs/` holds the design notes from that era.
Some comments still explain a decision by pointing at "the web app" or the Swift app: they say why the JSON format and a few behaviours are what they are, and they remain true.

## Features

1. **Collections of requests** - added, renamed, reordered by drag, and deleted.
Deleting a collection asks for confirmation, naming it and how many requests go with it; deleting a single request does not.
Each collection holds its **variables**, its **auth** and its **colour**.
2. **Collection variables** - `{{key}}` values scoped to one collection, substituted into the URL, query params, headers and body at send time. A collection is the only place a variable can come from.
There were global environments until v1.7; they were dropped because two sources for one `{{key}}` mostly produced confusion about which won.
A `{{key}}` that is defined nowhere is left on the wire verbatim rather than blanked; that is deliberate, though it reads as broken substitution if you expected a value.
3. **Collection colours** - shown as a dot beside the name and used to tint the window while one of its requests is open. The palette is fixed.
4. **Reordering** - collections need an explicit `order` field because they are one file each and arrive in directory order, which is neither insertion order nor stable between machines; a move rewrites every collection.
Requests need no such field - they are an array inside one file. A request cannot be dragged into a different collection.
5. **Request builder** - method, URL with `{{variable}}` support, Params, Auth, Headers and Body (None / JSON / Raw, with Beautify).
6. **MCP requests** - a request has a **kind**, `http` or `mcp`; an MCP one talks to a server over Streamable HTTP and swaps Params and Body for a method, a target and a JSON arguments box.
Seven methods: `tools/list`, `tools/call`, `prompts/list`, `prompts/get`, `resources/list`, `resources/read`, `ping`.
**There is no connect step.** Every send runs `initialize` -> `notifications/initialized` -> call -> `DELETE` and throws the session away, so a result never depends on what you clicked earlier.
Deliberately absent: OAuth, server-launching, a connection pane, notifications/roots/sampling.
7. **Response viewer** - status, time, size, and Pretty / Raw / Headers, plus an HTML Preview with JavaScript off.
**A failed request still shows its response.** It only collapses to a bare message when nothing came back at all (status 0); a 401 or 500 shows the failure banner and the full body, because the server's own explanation is nearly always more specific than ours.
A **search field** highlights every case-insensitive match in Pretty, Raw or Headers; Return / Shift-Return step through them, Esc clears.
8. **History** - the last 50 sends, each inspectable and replayable, and copyable as a cURL command or as the whole exchange.

## Storage

- Everything lives in `~/.local-postman` (overridable with `LOCAL_POSTMAN_DIR`): one `group-*.json` per collection, `history.json`, `secrets.json`.
It sits outside the repo on purpose: history records whatever headers were sent, credentials included.
The format has not changed since the web app, so a collection written by any version of this tool still loads.
- A fresh install with no JSON in that directory is seeded with one demo collection against `jsonplaceholder.typicode.com`, embedded in `src/main/storage.ts`.
- **Shareable collections**: a `group-*.json` never contains a Basic-auth password; those live in `secrets.json`, keyed by collection id or `collectionId/requestId`, and are split out on save and merged back on load.
A password still inline from before v1.5 is lifted on the first load that sees it.
**A bearer token is not covered** - in a header or a variable it is written into `group-*.json` like any other string. Blank it before handing the file over.
- **A collection's id must match its file name**, or it is refused with a note in the UI instead of loaded.
Saving keys both the file and its secrets by `group.id`, so a collection someone sends you whose id names one of yours would otherwise overwrite it on the first save.
Two files claiming one id: the first wins, the second is refused.
- `history.json` is never shareable. It and `secrets.json` are written `0600`, which is a no-op on Windows, where only the user profile's ACLs protect them.

## Architecture

- `electron/src/core` - the behaviour: `{{variable}}` substitution, request resolution, the HTTP sender, the MCP client, and the JSON/HTML/XML formatters and search. `electron/src/shared` holds the zod schemas and the IPC contract. No Electron or React imports in `core`, so it runs under plain vitest. **Behaviour changes belong here, with a test.**
- `electron/src/main` - the Electron main process: storage, the IPC handlers, the menu, and the transport. `electron/src/renderer` - React. `store.ts` owns all state and persistence; components only read it and call into it.
- **Everything that touches the network or the disk runs in main**, and the renderer reaches it over a typed `contextBridge` surface. A renderer is still a browser and so still has CORS, which is what the Next.js app needed a proxy for; main has neither that nor a network hop.
- The window runs with `contextIsolation`, `sandbox` and `webSecurity` all on. A sandboxed preload cannot `require()` out of `node_modules`, so the preload bundles everything it uses; see the comment in `electron.vite.config.ts` before changing that.
- Requests go out through Electron's **`net.request`**, not `net.fetch` and not Node's `fetch`. `net.request` uses Chromium's network stack, so the macOS keychain and the Windows certificate store are trusted, private corporate CAs included. `net.fetch` is unusable here because with `redirect: "manual"` it rejects the whole request instead of returning the 3xx, and redirects are followed by hand so credentials can be dropped when a hop changes origin. The 30 s timeout lives in `src/core/http.ts`.
- MCP: one call is several HTTP requests behind a session handshake. Both response framings (plain JSON and SSE) are understood. A JSON-RPC error becomes the response's `error` while the payload still fills the body; a tool that returns `isError` is a successful call and is left alone.

## Development

```bash
cd electron && npm install && npm run dev
```

- `npm run typecheck`, `npm test` - 64 vitest cases over the core and storage.
- `npm run check:network` - the transport end to end under a real Electron runtime, against throwaway local servers. The vitest suite substitutes a fake transport and structurally cannot catch what this does; run it after touching `src/main/transport.ts` or the redirect handling.
- `npm run package:mac`, `npm run package:win` - see `electron/README.md`, including why the Windows installer will not build on an Apple Silicon Mac.
- The version is `APP_VERSION` in `src/shared/models.ts` and `version` in `package.json`; keep them in sync.
