# devbox

A macOS developer toolkit built with Go, TypeScript, Vite, and MyGo.

## Tools

- **JSON formatter** — Format and fold JSON, sort keys, expand nested JSON, convert Protobuf logs without a schema, and run [jq queries](https://github.com/itchyny/gojq). With the query empty, select a field to copy its jq path or value.
- **JSON ↔ YAML** — Convert in either direction while preserving numeric precision and key order.
- **JSON Diff** — Compare objects by key and arrays by index. Each difference includes a jq path and both values.
- **URL parser** — Inspect URLs and custom schemes, filter query parameters, and export them as JSON.
- **Mermaid** — Preview diagrams from Mermaid or Markdown and export them as SVG or PNG.
- **Time converter** — Convert between Beijing time (UTC+8) and Unix timestamps in seconds or milliseconds.

## Workspace

devbox saves open tabs, inputs, and options **in plain text** at `~/.cache/devbox/workspace.json` when you close the window or quit normally. On startup, it opens the JSON formatter and selects the first tab in each tool. Outputs are recalculated when you open a tab.

## Development

On macOS, install Bun and Go 1.27.3 or later, then run the following from the project root.

```sh
bun install --frozen-lockfile
bun run dev
```

Vite reloads frontend changes. Editing Go code rebuilds and restarts the app.

To build a locally signed DMG for your Mac, run `make dmg`. The app is not notarized.

### Project structure

Go files in the project root handle the desktop window, clipboard, workspace storage, and jq queries. The frontend lives in `src/`.

- `app/` — Navigation, tabs, and workspace recovery
- `tools/` — UI and logic for each tool
- `editor/` — Highlighting, search, and JSON folding
- `lib/` and `platform/` — Shared utilities and platform integrations

MyGo generates `src/mygo.ts` during development and builds. Do not edit or commit it.

### Tests

Install Playwright browsers once, then run `make test` for Go and frontend tests, the web build, and browser tests.

```sh
bunx playwright install chromium webkit
make test
```

Browser tests mock the Go bindings and clipboard. Verify native behavior in the desktop app.
