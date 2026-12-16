# Local Postman (Electron)

Cross-platform desktop API and MCP client built with Electron, React, TypeScript, and CodeMirror 6.
Targets macOS and Windows while sharing the exact `~/.local-postman` on-disk format with the SwiftUI app.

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
npm run package:win
```

Output bundles are written to `electron/dist/`.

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

- `group-<id>.json` - one file per collection
- `history.json` - last 50 sends
- `secrets.json` - Basic-auth passwords split out of collection files

On macOS, `secrets.json` is written with mode `0600`.
On Windows, POSIX `chmod 0600` is a no-op and does not restrict file permissions; keep the directory protected by your Windows user profile ACLs.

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
