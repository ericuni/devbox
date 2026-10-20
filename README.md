# devbox

一个使用 MyGo 0.5.5、Go、TypeScript 和 Vite 创建的 macOS WebView demo。界面由 WKWebView 渲染。

## 开发

在项目根目录执行：

```sh
bun install --frozen-lockfile
bun run dev
```

`go.mod` 要求 Go 1.27.1 或更高版本。`GOTOOLCHAIN=auto` 会在执行 Go 命令时自动选择工具链，必要时下载，不替换全局 Go 安装。

修改前端由 Vite 更新页面；修改 Go 代码会重新编译并重启应用。
脚本中的 `GOFLAGS=-buildvcs=false` 允许在没有 Git 提交记录的目录构建。

## 构建 macOS App

```sh
bun run build -- -platform darwin/arm64 -skip-dmg -skip-notarize
open build/darwin-arm64/devbox.app
```

目标为 Apple Silicon Mac，产物使用本地 ad-hoc 签名，未配置 Developer ID 或公证。

## 功能

- TypeScript 调用 Go 方法，展示问候和系统信息。
- Go typed event 每秒更新时钟。
- Go Channel 每 150ms 发送一条日志，共 40 条。
- 停止按钮关闭 Channel 并取消后端任务，支持重新开始。
- 当前数据量仅演示流式调用和取消，不触发背压阈值。

## 文件

- `main.go`：Go 服务、Channel、事件和窗口。
- `index.html`、`src/main.ts`、`src/style.css`：前端源码。
- `mygo.config.ts`：应用名称、标识符、开发与打包配置。
- `vite.config.ts`、`tsconfig.json`：前端工具配置。
- `go.mod`、`go.sum`、`package.json`、`bun.lock`：依赖与校验/锁定信息。
- `resources/icon.png`：原始应用图标。

`src/mygo.ts` 是自动生成的 TypeScript 绑定，不提交、不手工修改。`bun run dev` 和 `bun run build` 会生成它，也可单独执行 `bun run generate`。

`node_modules/`、`dist/`、`build/`、`.mygo/` 和根目录可执行文件均为可再生成内容，不提交到源码仓库。

## 检查

```sh
bun run generate
bun run typecheck
CGO_ENABLED=0 GOFLAGS=-buildvcs=false go test ./...
GOFLAGS=-buildvcs=false go run github.com/egoist/mygo/cmd/mygo vet .
```

项目目前没有独立单元测试，`go test` 用于检查包构建。
