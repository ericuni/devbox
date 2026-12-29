# devbox

A macOS developer toolkit built with Go, TypeScript, Vite, and MyGo.

## Tools

- **JSON formatter** — Format and fold JSON, sort keys, expand nested JSON, read YAML or schema-free Protobuf logs, and run [jq queries](https://github.com/itchyny/gojq). With the query empty, select a field or right-click a row in the folded view to copy its jq path or value. Editing the input or query, resetting options, or closing the tab cancels its running jq query.
- **JSON converter** — Export JSON as YAML while preserving numeric precision and key order.
- **JSON Diff** — Compare objects by key and arrays by index. Each difference includes a jq path and both values.
- **URL parser** — Inspect URLs and custom schemes, filter query parameters, and export them as JSON.
- **Mermaid** — Preview diagrams from Mermaid or Markdown and export them as SVG or PNG.
- **Time converter** — Convert between Beijing time (UTC+8) and Unix timestamps in seconds or milliseconds.

## Opening files

Click **打开文件**, press **⌘O**, or drop files onto the window. In Finder, choose **Open With → devbox** or drop files onto the Dock icon.

- Open two JSON files together to compare them in JSON Diff. Use the swap button to reverse the sides.
- Other selections open one named tab per file. JSON and YAML (`.yaml`, `.yml`) open in the formatter with the matching input format, and Mermaid (`.mmd`, `.mermaid`) or Markdown (`.md`, `.markdown`) in the Mermaid preview.

Use UTF-8 files. Devbox imports a copy into the workspace and never writes changes back to the source file.

## Workspace

devbox saves open tabs, inputs, and options **in plain text** at `~/.cache/devbox/workspace.json` when you close the window or quit normally. On startup, it opens the JSON formatter and selects the first tab in each tool. Outputs are recalculated when you open a tab.

## Development

On macOS, install Bun and Go 1.27.3 or later, then run the following from the project root.

```sh
bun install --frozen-lockfile
bun run dev
```

Vite reloads frontend changes. Editing Go code rebuilds and restarts the app.
Open the `In a browser` URL printed by MyGo to debug the frontend with live Go bindings. The Vite URL alone serves only the frontend.
In development, the terminal shows WebView warnings and errors, plus each Go call's method, status and duration. The IPC logger omits arguments and results.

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

Browser tests mock the Go bindings and clipboard.

For desktop automation, start `bun run dev:automation`. In a second terminal, run the following from the project root to find the app and inspect its windows.

```sh
go run github.com/egoist/mygo/plugins/automation/cmd/mygo-automation list
go run github.com/egoist/mygo/plugins/automation/cmd/mygo-automation open --pid PID
go run github.com/egoist/mygo/plugins/automation/cmd/mygo-automation windows
```

Set `MYGO_AUTOMATION` to a private socket path before launch to connect with `open --socket` instead. Regular development and release builds omit the automation plugin.
