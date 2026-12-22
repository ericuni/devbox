# 浏览器测试

在 macOS 上通过 Codex 运行会启动浏览器的 Playwright 测试时 (包括 `bun run test:browser` 和单个测试用例), 根据当前会话的沙箱模式执行.

- 如果当前为 `danger-full-access`, 直接运行, 无需申请提权.
- 如果当前处于沙箱环境, 首次调用就使用 `sandbox_permissions: "require_escalated"` 申请在沙箱外执行. 如果审批未通过, 停止该项测试, 避免在沙箱内启动浏览器触发系统崩溃弹窗.
