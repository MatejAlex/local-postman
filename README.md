# local-postman

A local-first API client for macOS - a lightweight Postman that also speaks MCP.
It stores everything as plain JSON files you own, in `~/.local-postman/` (overridable with `LOCAL_POSTMAN_DIR`).

The app lives in [`macos/`](macos/README.md), which covers building, installing and what it does.
`AGENTS.md` is the feature and architecture breakdown.

Until v2.1 this repo was a Next.js web app; it is in git history if you need it.

## Credentials

Basic-auth **passwords** are lifted out of the collection file on save and kept in `secrets.json`, then put back when the app loads.
A `group-*.json` therefore never contains one, and can be handed to a colleague as it sits.

**Bearer tokens are not covered by that split.**
Whether typed into a header or held as a collection variable, a token is written into `group-*.json` like any other string.
Blank it before sharing the file.
`history.json` records resolved `Authorization` headers and is never shareable.
