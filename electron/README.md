# Local Postman (Electron)

Cross-platform desktop API and MCP client built with Electron, React, TypeScript, and CodeMirror 6.
Targets macOS and Windows.

It keeps the `~/.local-postman` format unchanged from the SwiftUI app it replaced in v3.0, and from the Next.js app before that, so an existing collection loads as it is.

## Development

```bash
cd electron
npm install
npm run dev
```

Run tests and typechecks:

```bash
cd electron
npm run typecheck
npm test
```

The vitest suite substitutes a fake transport, so it covers the redirect loop but not Electron's own networking.
That part is checked end to end against throwaway local servers, under a real Electron runtime:

```bash
cd electron
npm run check:network
```

Run it after touching `src/main/transport.ts` or the redirect handling in `src/core/http.ts`.

## Packaging

```bash
cd electron
npm run package:mac
```

```bash
cd electron
npm run package:win
```

Output goes to `electron/dist/`.
`build/icon.png` is 1024x1024 and electron-builder derives the `.icns` and the `.ico` from it, so both platforms ship the same artwork.
It came from the retired SwiftUI app's `AppIcon.icns`.

### The Windows installer needs a machine that can run makensis

`npm run package:win` produces the app itself on any platform, but the NSIS installer step does not run on an Apple Silicon Mac: electron-builder ships an x86-64 `makensis`, which fails to spawn with `Unknown system error -86`.

Packaging the app without an installer works here and is enough to check that the Windows build is sound:

```bash
cd electron && npx electron-builder --win dir --x64
```

That writes `dist/win-unpacked/Local Postman.exe`, a real `PE32+ x86-64` binary.
To get the `.exe` installer and the portable build, run `npm run package:win` on Windows or Linux, or in CI, or install Rosetta first so the bundled `makensis` can run:

```bash
softwareupdate --install-rosetta --agree-to-license
```

Neither build is code-signed. On Windows that means SmartScreen will warn on first run until the installer is signed with an Authenticode certificate.

## Networking and certificates

All HTTP and MCP requests run in the Electron main process via `net.request`, using Chromium's network stack.
This trusts both the macOS keychain and the Windows certificate store, including private corporate CAs.

`net.fetch` is deliberately not used: with `redirect: "manual"` it rejects the whole request with "Redirect was cancelled" instead of returning the 3xx, which leaves the redirect loop unable to run.
Redirects are followed by hand so credentials can be dropped when a hop changes origin, so the transport must be able to see a 3xx.
The renderer runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and `webSecurity: true`.

Because the window is sandboxed, the preload script cannot `require()` out of `node_modules`.
Everything it uses is bundled into it, which is why `electron.vite.config.ts` does not apply `externalizeDepsPlugin` to the preload.
Adding it back leaves the preload asking for a module it can never load: it dies, `contextBridge` never runs, and the window comes up blank against an undefined `window.api`.

## Storage and secrets

Data is stored in `~/.local-postman` (overridable via `LOCAL_POSTMAN_DIR`):

- `group-<id>.json` - one file per collection, shareable as it sits
- `history.json` - last 50 sends, never shareable
- `secrets.json` - Basic-auth passwords split out of collection files

A collection's id must match its file name.
One that does not is refused with a note in the UI rather than loaded, because saving keys the file and its secrets by `group.id`: a collection handed to you whose id names one of yours would otherwise overwrite it on the first save.
Two files claiming one id: the first wins and the second is refused the same way.

`secrets.json` and `history.json` are both written with mode `0600`.
History records whatever headers went out, credentials included, which is why it is locked down like the secrets and why it is the one file here you never pass on.
A bearer token in a header or a variable is **not** covered by the secrets split and is written into the collection file like any other string; blank it before sharing.

On Windows, POSIX `chmod 0600` is a no-op: neither file is restricted, and the only thing keeping them private is your user profile's ACLs.

## Keyboard

| Keys | Action |
|---|---|
| Cmd/Ctrl+Return | Send |
| Cmd/Ctrl+. | Cancel request in flight |
| Cmd/Ctrl+N | New request |
| Cmd/Ctrl+Alt+N | New MCP request |
| Cmd/Ctrl+Shift+N | New collection |
| Cmd/Ctrl+D | Duplicate request |
| Cmd/Ctrl+L | Focus URL |
| Cmd/Ctrl+Alt+, | Collection settings |
| Cmd/Ctrl+Y | Toggle history |
| Cmd/Ctrl+Shift+Return | Maximize/restore response |
| Cmd/Ctrl+\\ | Stacked / side-by-side layout |
| Cmd/Ctrl+Shift+R | Reload from disk |
| Cmd/Ctrl+, | Settings |
| Cmd/Ctrl+F | Find in code editor / response |

`Cmd/Ctrl+\` needs a US-style backslash and is out of reach on a Czech layout, on both platforms.
The toolbar's layout button does the same thing.
