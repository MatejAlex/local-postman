## What this is

A native macOS API client (SwiftUI, macOS 26 / Xcode 26) in `macos/`.
`macos/README.md` covers building, installing, the keyboard and the known gaps.

**There is no web app any more.**
Until v2.1 the repo root was a Next.js app run as a LaunchAgent on port 3010 through a `postman` script; the app, the LaunchAgent and the script were all removed in v2.1.
It is in git history before that commit.
Some Swift comments still say "the web app" - they explain why the JSON format and a few behaviours are what they are, and remain true.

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
8. **History** - the last 50 sends, each inspectable and replayable.

## Storage

- Everything lives in `~/.local-postman` (overridable with `LOCAL_POSTMAN_DIR`): one `group-*.json` per collection, `history.json`, `secrets.json`.
It sits outside the repo on purpose: history records whatever headers were sent, credentials included.
- A fresh install with no JSON in that directory is seeded with one demo collection against `jsonplaceholder.typicode.com`, embedded in `Storage.swift`.
- **Shareable collections**: a `group-*.json` never contains a Basic-auth password; those live in `secrets.json`, keyed by collection id or `collectionId/requestId`, and are split out on save and merged back on load.
A password still inline from before v1.5 is lifted on the first load that sees it.
**A bearer token is not covered** - in a header or a variable it is written into `group-*.json` like any other string. Blank it before handing the file over.
`history.json` is never shareable.

## Architecture

- `macos/Sources/PostmanCore` - models, `{{variable}}` substitution, request resolution, the HTTP sender, the MCP client, storage with the `secrets.json` split, and the JSON/HTML/XML formatters and search. No UI imports; `swift test` runs on Linux. **Behaviour changes belong here, with a test.**
- `macos/Sources/LocalPostman` - the SwiftUI layer. `AppModel` owns all state and persistence; views only read it and call into it.
- Requests go straight out through `URLSession`; there is no proxy because there is no CORS. Manual redirects with cross-origin credential stripping and the 30 s timeout are in `HTTP.swift`.
- MCP: one call is several HTTP requests behind a session handshake. Both response framings (plain JSON and SSE) are understood. A JSON-RPC error becomes the response's `error` while the payload still fills the body; a tool that returns `isError` is a successful call and is left alone.

## Development

- `macos/scripts/build-app.sh --install` builds, signs ad hoc and installs `/Applications/Local Postman.app`. Re-run it after each change.
- `cd macos && swift build && swift test`.
- The version is `appVersion` in `macos/Sources/PostmanCore/Models.swift` and `VERSION` in `macos/scripts/build-app.sh`; keep them in sync.
