# devbox

一个使用 MyGo 0.5.5, Go, TypeScript 和 Vite 创建的 macOS 开发工具箱. 界面由 WKWebView 渲染.

## 工作区恢复

桌面版仅在正常关闭窗口或退出应用时保存工作区. 下次启动默认打开 JSON 格式化, 每个工具都选中第一个标签页. 双击标签名或使用右键菜单可重命名标签页.

- **保留**仍打开的标签页名称、顺序、输入原文和选项, 包括 `Proto → JSON` 和嵌套解析的勾选状态、jq 表达式、YAML 转换方向和 Diff 两侧的输入.
- **不保留**上次选中的工具和标签页、搜索记录、时间转换行或输出结果. 打开标签页时会根据输入和选项重新计算结果.

工作区以明文保存在 `~/.cache/devbox/workspace.json`. 编辑或关闭标签页不会立即更新文件. 如果上次保存的内容包含敏感信息, 请关闭对应标签页并正常退出应用. 崩溃或强制退出后仍会恢复上次保存的内容. 要清空整个工作区, 请在退出应用后删除该文件.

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

也可在 macOS 上执行 `make dmg`, 为当前机器架构构建 DMG 安装包.

## 功能

### JSON 格式化

- JSON 格式化: 在 TS 前端完成格式化, 排序与嵌套解析, 无需 Go 调用. 双栏输入/结果, 保留原文与大整数精度, 输入后自动刷新. 使用 jsonc-parser 的语法树和原文片段输出, 保留数字形式键的顺序; 严格拒绝注释和尾随逗号.
- 勾选 `Proto → JSON` 可直接粘贴 Protobuf `String()` 日志. 支持尖括号和花括号消息, UTF-8 八进制转义, 同名字段合并为数组. 无需 `.proto` 文件, 数字字段名原样保留, 枚举名按字符串处理. 仅出现一次的字段无法推断是否为 repeated. 可同时勾选嵌套解析展开字段中的 JSON, 再用 jq 查询. 例如输入 `params:"{\"id\":123}"`, 同时勾选两项后可用 `.params.id` 取到 `123`.
- 可勾选对象键排序和嵌套解析. 排序递归作用于对象, 不改变数组顺序; 嵌套解析递归展开字符串中的合法 JSON 对象/数组, 普通字符串和标量字符串保持不变. 取消勾选从原文重新计算, 重置选项同时清空 jq 表达式.
- jq 查询: 以 JSON 字符串调用 Go, 由 [gojq](https://github.com/itchyny/gojq) 执行, 无需安装 jq. 例如 `.users[] | select(.active) | .name`, `map(.price) | add`. 先嵌套解析再查询, 多结果换行分隔, 无结果显示明确提示. 查询结果对象的键由 gojq 排序, 清空查询后恢复原文键顺序. gojq 与原版 jq 存在部分正则等兼容差异.
- jq 执行限制为 2 秒, 10000 条结果, 4 MiB 输出; JSON 最大处理深度为 256 层. 错误不会覆盖原始输入.
- 格式化结果支持折叠和搜索. 未使用自定义 jq 查询时, 在结果中选中字段可复制 jq 路径或字段值.

### JSON ↔ YAML

- JSON ↔ YAML: 默认 YAML → JSON, 在 TS 前端本地转换, 支持自动转换, 方向切换和反向转换结果. 保留大整数, 十进制数字精度和键顺序; JSON 输出为严格 JSON, YAML 使用 1.2. YAML 注释不进入 JSON. 仅支持字符串和数字键, 数字键按原文转为字符串. 多文档, 重复键 (包括转换后重名), 循环引用及非有限数会报错. 别名展开最多访问 100000 个节点, 最大深度 256.

### JSON Diff

- JSON Diff: TS 前端结构比较, 忽略对象键顺序, 数组按下标比较. 展示新增, 删除, 修改及 jq 路径和左右值, 支持自动比较, 交换左右和可撤销的嵌套解析. 数字按精确十进制值比较, 不丢失大整数精度. 重复键会报错, 差异最多展示 1000 项并提示截断.

### URL 解析

支持 HTTP、HTTPS 和 `sslocal://` 等自定义协议. 可查看 URL 各部分, 按参数名或值筛选查询参数, 并将参数转换为 JSON. 重复键的值合并为数组. 可切换是否将 `+` 解码为空格, 以及是否展开嵌套 JSON.

### Mermaid

粘贴 Mermaid 源码或包含多个 Mermaid 代码块的 Markdown 即可预览. 支持缩放、平移、全屏查看, 可将每张图分别导出为 SVG 或 PNG. 离线预览和导出不支持外部图片.

### 时间转换

显示当前北京时间和 Unix 时间戳. 支持多行独立转换, 可输入北京时间 (如 `2026.01.01 12:00:00`)、秒级时间戳或 13 位毫秒时间戳, 并复制转换结果.

## 文件

- `main.go`: Go 服务和窗口.
- `index.html`, `src/main.ts`, `src/style.css`: 页面布局, 应用入口和主题.
- `workspace.go` 负责读取工作区, 退出时通过临时文件原子替换 `workspace.json`.
- `src/app/` 负责工具导航、标签页管理和工作区恢复.
- `src/lib/json/`: Protobuf 文本转 JSON, 公共 JSON 解析与格式化, 基于 AST 和原文片段保留数字精度与键顺序.
- `src/tools/json/`: JSON 格式化及 jq 查询界面.
- `src/tools/yaml/`: JSON 与 YAML 转换及界面.
- `src/tools/diff/`: JSON 结构比较, 字符差异, URL 拆解及结果界面.
- `src/tools/url/` 负责 URL 拆解、查询参数解码和筛选.
- `src/tools/mermaid/` 负责图表解析、预览和导出.
- `src/tools/time/`: 北京时间与时间戳转换及界面.
- `src/editor/`: 编辑区复制, 搜索高亮, 语法高亮及更新同步.
- `src/platform/`: 系统剪贴板与浏览器剪贴板适配.
- `json.go`: jq 查询后端.
- `mygo.config.ts`: 应用名称, 标识符, 开发与打包配置.
- `vite.config.ts`, `tsconfig.json`: 前端工具配置.
- `go.mod`, `go.sum`, `package.json`, `bun.lock`: 依赖与校验/锁定信息.
- `resources/icon.png`: 原始应用图标.

带标签页的工具在 `src/main.ts` 注册 ID 与初始化函数. `index.html` 中对应的 `<工具 ID>-panel` 提供表单模板, `src/app/tool-template.ts` 统一克隆模板: 原始 ID 保留为 `data-id`, DOM ID 与 `label[for]` 添加标签页序号. 工具初始化函数仅在传入的根节点内按 `data-id` 查询元素, 并返回清理函数. 新增其他引用模板内部 ID 的属性时, 需在模板克隆函数中同步处理.

需要随工作区保存的输入框、复选框和下拉框, 在模板中设置稳定的 `id` 并加上 `data-persist`. `src/app/workspace.ts` 使用模板原始 ID 作为字段名. 标签页首次显示时先恢复字段, 再由工具初始化函数渲染结果. 未打开过的标签页在退出时沿用已保存的内容.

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

Go 测试覆盖工作区文件读写、文件权限、无效 JSON 写入保护, 以及 jq 查询、精度及错误/取消处理. Bun 测试覆盖 Protobuf 文本转换, TS 格式化, 键顺序, 数字精度, 递归解析, 严格语法校验, JSON/YAML 互转及错误处理, JSON Diff 的结构比较, 精度, 路径与嵌套解析恢复, 以及前端勾选恢复, 重置, 仅查询调用 Go 和异步响应竞态.

浏览器交互测试使用 Playwright, 首次运行先安装浏览器:

```sh
bunx playwright install chromium webkit
bun run test:browser
```

`test:browser` 自动生成 MyGo 绑定, 检查测试代码类型, 启动独立的 Vite 服务 (127.0.0.1:5187), 并在 Chromium 和 WebKit 中加载真实页面. 无需启动桌面应用. 浏览器用例位于 `tests/browser/*.e2e.ts`, 与 `bun test` 的单元测试独立运行. 可通过 `bun run test:browser --project=webkit` 单独检查 WebKit.

覆盖工作区恢复、标签页隔离/切换/关闭、键盘导航与重命名、URL 解析、Mermaid 预览与导出, jq 迟到响应与关闭后的响应, YAML 换向及语法高亮, Diff 搜索/字符高亮/复制/交换, 编辑器搜索滚动同步与复制失败恢复, 时间转换及粘贴竞态. 每个用例使用独立页面, 并检查未捕获的浏览器异常. 失败截图和 trace 保存在 `test-results/` (不提交).

测试只替换生成的 Go 调用模块与浏览器剪贴板接口, 其余使用实际 HTML, CSS 和前端代码. 工作区用例通过 `sessionStorage` 模拟退出和重启. 原生窗口退出时的保存流程、macOS 剪贴板、MyGo 桥接和应用打包仍需在桌面版验证. Playwright WebKit 测试不等同于实际 WKWebView 宿主验证.
