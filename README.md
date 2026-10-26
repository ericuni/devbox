# devbox

一个使用 MyGo 0.5.5, Go, TypeScript 和 Vite 创建的 macOS 开发工具箱. 界面由 WKWebView 渲染.

## 开发

在项目根目录执行:

```sh
bun install --frozen-lockfile
bun run dev
```

`go.mod` 要求 Go 1.27.1 或更高版本. `GOTOOLCHAIN=auto` 会在执行 Go 命令时自动选择工具链, 必要时下载, 不替换全局 Go 安装.

修改前端由 Vite 更新页面; 修改 Go 代码会重新编译并重启应用.
脚本中的 `GOFLAGS=-buildvcs=false` 允许在没有 Git 提交记录的目录构建.

## 构建 macOS App

```sh
bun run build -- -platform darwin/arm64 -skip-dmg -skip-notarize
open build/darwin-arm64/devbox.app
```

目标为 Apple Silicon Mac, 产物使用本地 ad-hoc 签名, 未配置 Developer ID 或公证.

## 功能

### JSON 格式化

- JSON 格式化: 在 TS 前端完成格式化, 排序与嵌套解析, 无需 Go 调用. 双栏输入/结果, 保留原文与大整数精度, 输入后自动刷新. 使用 jsonc-parser 的语法树和原文片段输出, 保留数字形式键的顺序; 严格拒绝注释和尾随逗号.
- 可勾选对象键排序和嵌套解析. 排序递归作用于对象, 不改变数组顺序; 嵌套解析递归展开字符串中的合法 JSON 对象/数组, 普通字符串和标量字符串保持不变. 取消勾选从原文重新计算, 重置选项同时清空 jq 表达式.
- jq 查询: 以 JSON 字符串调用 Go, 由 [gojq](https://github.com/itchyny/gojq) 执行, 无需安装 jq. 例如 `.users[] | select(.active) | .name`, `map(.price) | add`. 先嵌套解析再查询, 多结果换行分隔, 无结果显示明确提示. 查询结果对象的键由 gojq 排序, 清空查询后恢复原文键顺序. gojq 与原版 jq 存在部分正则等兼容差异.
- jq 执行限制为 2 秒, 10000 条结果, 4 MiB 输出; JSON 最大处理深度为 256 层. 错误不会覆盖原始输入.

### JSON ↔ YAML

- JSON ↔ YAML: 在 TS 前端本地转换, 支持自动转换, 方向切换和反向转换结果. 保留大整数, 十进制数字精度和键顺序; JSON 输出为严格 JSON, YAML 使用 1.2. YAML 注释不进入 JSON; 多文档, 重复键, 非字符串键, 循环引用及非有限数会报错. 别名展开最多访问 100000 个节点, 最大深度 256.

### JSON Diff

- JSON Diff: TS 前端结构比较, 忽略对象键顺序, 数组按下标比较. 展示新增, 删除, 修改及 jq 路径和左右值, 支持自动比较, 交换左右和可撤销的嵌套解析. 数字按精确十进制值比较, 不丢失大整数精度. 重复键会报错, 差异最多展示 1000 项并提示截断.

### 界面

- DevToys 风格布局: 左侧工具目录不分类, 右侧为配置和自适应双栏编辑区. 支持系统明暗主题, 切换工具保留各自输入和选项.
- 页脚展示系统信息.
- TS 读取本机时间, 每秒更新本地时钟和 Unix 时间戳 (秒), 无需 Go 事件推送. 单击时间或时间戳可复制当前显示值, 并提示复制结果.

## 文件

- `main.go`: Go 服务和窗口.
- `index.html`, `src/main.ts`, `src/style.css`, `src/navigation.ts`: 页面布局, 主题和工具导航.
- `src/json-format.ts`, `src/json-tool.ts`: JSON 格式化及 jq 查询界面.
- `src/json-yaml.ts`, `src/yaml-tool.ts`: JSON 与 YAML 转换及界面.
- `src/json-diff.ts`, `src/diff-tool.ts`: JSON 结构比较及差异界面.
- `json.go`: jq 查询后端.
- `mygo.config.ts`: 应用名称, 标识符, 开发与打包配置.
- `vite.config.ts`, `tsconfig.json`: 前端工具配置.
- `go.mod`, `go.sum`, `package.json`, `bun.lock`: 依赖与校验/锁定信息.
- `resources/icon.png`: 原始应用图标.

`src/mygo.ts` 是自动生成的 TypeScript 绑定, 不提交, 不手工修改. `bun run dev` 和 `bun run build` 会生成它, 也可单独执行 `bun run generate`.

`node_modules/`, `dist/`, `build/`, `.mygo/` 和根目录可执行文件均为可再生成内容, 不提交到源码仓库.

## 检查

```sh
bun run generate
bun run typecheck
IS_UNIT_TEST_ENV=1 go test -gcflags="all=-l -N" ./...
bun test
bun run build:web
GOFLAGS=-buildvcs=false go run github.com/egoist/mygo/cmd/mygo vet .
```

Go 测试覆盖 jq 查询, 精度及错误/取消处理. Bun 测试覆盖 TS 格式化, 键顺序, 数字精度, 递归解析, 严格语法校验, JSON/YAML 互转及错误处理, JSON Diff 的结构比较, 精度, 路径与嵌套解析恢复, 以及前端勾选恢复, 重置, 仅查询调用 Go 和异步响应竞态.
