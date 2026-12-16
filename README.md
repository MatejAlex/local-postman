# local-postman

A local-first API client for macOS and Windows - a lightweight Postman that also speaks MCP.
It stores everything as plain JSON files you own, in `~/.local-postman/` (overridable with `LOCAL_POSTMAN_DIR`).

The app lives in [`electron/`](electron/README.md), which covers running it, packaging it, the keyboard and the known gaps.
`AGENTS.md` is the feature and architecture breakdown.

It has been rewritten twice and the file format has survived both.
Until v2.1 this repo was a Next.js web app; from v2.1 to v3.0 a native SwiftUI app for macOS.
Both are in git history if you need them.

## Credentials

Basic-auth **passwords** are lifted out of the collection file on save and kept in `secrets.json`, then put back when the app loads.
A `group-*.json` therefore never contains one, and can be handed to a colleague as it sits.

**Bearer tokens are not covered by that split.**
Whether typed into a header or held as a collection variable, a token is written into `group-*.json` like any other string.
Blank it before sharing the file.

`history.json` records resolved `Authorization` headers and is never shareable.
It and `secrets.json` are written `0600`; on Windows that is a no-op and only your user profile's permissions protect them.
