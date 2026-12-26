import { test, expect } from "./fixtures";

test("tabs isolate inputs and options, support keyboard navigation, and recreate the last closed tab", async ({ page }) => {
  const panel = page.locator("#json-panel");
  const first = panel.getByRole("tabpanel");
  await first.locator('[data-id="json-source"]').fill('{"z":1,"a":"[]"}');
  await first.locator('[data-id="json-sort"]').check();
  await first.locator('[data-id="json-nested"]').check();
  await expect(first.locator('[data-id="json-result"]')).toHaveValue('{\n  "a": [],\n  "z": 1\n}');
  await panel.getByRole("button", { name: "新建标签页" }).click();
  const second = panel.getByRole("tabpanel");
  await expect(second.locator('[data-id="json-source"]')).toHaveValue("");
  await expect(second.locator('[data-id="json-sort"]')).not.toBeChecked();
  await second.locator('[data-id="json-source"]').fill('{"b":2}');
  await expect(second.locator('[data-id="json-result"]')).toHaveValue('{\n  "b": 2\n}');
  await panel.getByRole("tab", { name: "Tab 2", exact: true }).press("ArrowLeft");
  await expect(panel.getByRole("tab", { name: "Tab 1", exact: true })).toBeFocused();
  await expect(panel.getByRole("tabpanel").locator('[data-id="json-sort"]')).toBeChecked();
  await expect(panel.getByRole("tabpanel").locator('[data-id="json-source"]')).toHaveValue('{"z":1,"a":"[]"}');
  await panel.getByRole("tab", { name: "Tab 1", exact: true }).press("End");
  await expect(panel.getByRole("tab", { name: "Tab 2", exact: true })).toBeFocused();
  await panel.getByRole("button", { name: "关闭 Tab 2", exact: true }).click();
  await expect(panel.getByRole("tab", { name: "Tab 1", exact: true })).toHaveAttribute("aria-selected", "true");
  await panel.getByRole("button", { name: "关闭 Tab 1", exact: true }).click();
  await expect(panel.getByRole("tab")).toHaveText("Tab 3");
  await expect(panel.getByRole("tabpanel").locator('[data-id="json-source"]')).toHaveValue("");
  const ids = await page.locator("[id]").evaluateAll(elements => elements.map(element => element.id));
  expect(new Set(ids).size).toBe(ids.length);
});

test("renaming saves on Enter and blur, cancels on Escape, and dismisses the context menu", async ({ page }) => {
  const panel = page.locator("#json-panel");
  const tab = panel.getByRole("tab");
  const name = panel.getByRole("textbox", { name: "标签页名称" });
  await tab.dblclick();
  await name.fill("请求 A");
  await name.press("Enter");
  await expect(tab).toHaveText("请求 A");
  await expect(tab).toBeFocused();
  await expect(panel.getByRole("button", { name: "关闭 请求 A" })).toBeVisible();
  await tab.dblclick();
  await name.fill("discard");
  await name.press("Escape");
  await expect(tab).toHaveText("请求 A");
  await tab.click({ button: "right" });
  await page.getByRole("menuitem", { name: "rename" }).click();
  await name.fill("请求 B");
  await panel.locator('[data-id="json-source"]').click();
  await expect(tab).toHaveText("请求 B");
  await tab.click({ button: "right" });
  await page.getByRole("menuitem").press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(tab).toBeFocused();
});

test("the JSON field menu copies the clicked row after folding and preserves text selections", async ({ page }) => {
  const panel = page.locator("#json-panel");
  await panel.locator('[data-id="json-source"]').fill('{"a":[1,2],"header":9007199254740993}');
  await page.clock.runFor(400);
  await panel.getByRole("button", { name: "折叠第 2 行", exact: true }).click();
  const key = panel.locator(".json-fold-code").getByText('"header"', { exact: true });
  const open = () => key.click({ button: "right" });
  expect(await key.evaluate(el => el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })))).toBe(true);
  await page.evaluate(() => {
    Object.defineProperty(window, "mygo", { value: {} });
    window.testBridge.fieldAction = "jq";
  });
  await open();
  await expect(panel.locator('[data-id="json-path-feedback"]')).toHaveText("jq copied");
  await page.evaluate(() => { window.testBridge.fieldAction = "value"; });
  await open();
  await expect(panel.locator('[data-id="json-path-feedback"]')).toHaveText("value copied");
  await key.evaluate(el => window.getSelection()!.selectAllChildren(el));
  await open();
  expect(await page.evaluate(() => window.getSelection()!.toString())).toBe('"header"');
  expect(await page.evaluate(() => window.testBridge.copied)).toEqual([".header", "9007199254740993"]);
});

test("jq cancels obsolete calls and ignores late responses after edits, reset and tab close", async ({ page }) => {
  const panel = page.locator("#json-panel");
  const source = panel.locator('[data-id="json-source"]');
  const query = panel.locator('[data-id="json-query"]');
  const result = panel.locator('[data-id="json-result"]');
  await source.fill('{"a":1,"b":2}');
  await query.fill(".a");
  await expect.poll(() => page.evaluate(() => window.testBridge.queries.length)).toBe(1);
  await query.fill(".b");
  expect(await page.evaluate(() => window.testBridge.queries[0]!.signal.aborted)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.testBridge.queries.length)).toBe(2);
  await page.evaluate(() => window.testBridge.queries[1]!.resolve("2"));
  await expect(result).toHaveValue("2");
  await page.evaluate(() => window.testBridge.queries[0]!.reject(new Error("stale failure")));
  await expect(result).toHaveValue("2");
  await panel.getByRole("button", { name: "格式化 / 查询", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.testBridge.queries.length)).toBe(3);
  await panel.getByRole("button", { name: "重置选项" }).click();
  expect(await page.evaluate(() => window.testBridge.queries[2]!.signal.aborted)).toBe(true);
  await page.evaluate(() => window.testBridge.queries[2]!.resolve("stale result"));
  await expect(result).toHaveValue('{\n  "a": 1,\n  "b": 2\n}');
  await query.fill(".a");
  await expect.poll(() => page.evaluate(() => window.testBridge.queries.length)).toBe(4);
  await panel.getByRole("button", { name: "关闭 Tab 1" }).click();
  expect(await page.evaluate(() => window.testBridge.queries[3]!.signal.aborted)).toBe(true);
  await page.evaluate(() => window.testBridge.queries[3]!.resolve("closed result"));
  await expect(panel.getByRole("tab")).toHaveText("Tab 2");
  await expect(result).toHaveValue("");
});

test("YAML reversal updates values, labels and both syntax overlays", async ({ page }) => {
  await page.locator('[data-tool="yaml"]').click();
  const panel = page.locator("#yaml-panel");
  const source = panel.locator('[data-id="yaml-source"]');
  const result = panel.locator('[data-id="yaml-result"]');
  await source.fill("# comment\nvalue: 9007199254740993\n");
  await expect(result).toHaveValue('{\n  "value": 9007199254740993\n}');
  await expect(panel.locator(".editor-syntax .hljs-comment")).toHaveText("# comment");
  await panel.getByRole("button", { name: "反向转换结果" }).click();
  await expect(panel.getByLabel("转换方向")).toHaveValue("json-yaml");
  await expect(panel.getByLabel("输入 JSON", { exact: true })).toHaveValue('{\n  "value": 9007199254740993\n}');
  await expect(panel.getByLabel("输出 YAML", { exact: true })).toHaveValue('"value": 9007199254740993\n');
  await expect(panel.locator(".editor-syntax").nth(0)).toHaveText('{\n  "value": 9007199254740993\n}\n');
  await expect(panel.locator(".editor-syntax").nth(1)).toHaveText('"value": 9007199254740993\n\n');
  await expect(panel.locator(".editor-syntax .hljs-comment")).toHaveCount(0);
  await panel.getByLabel("转换方向").selectOption("yaml-json");
  await expect(panel.getByLabel("输入 YAML", { exact: true })).toHaveValue('{\n  "value": 9007199254740993\n}');
  await expect(result).toHaveValue('{\n  "value": 9007199254740993\n}');
});

test("Diff keeps highlights in sync when switching modes, editing and swapping", async ({ page }) => {
  await page.locator('[data-tool="diff"]').click();
  const panel = page.locator("#diff-panel");
  const nested = panel.getByLabel("嵌套解析");
  const right = panel.locator('[data-id="diff-right"]');
  const path = panel.locator("tbody td:nth-child(2)");
  const added = panel.locator(".diff-inline-added");
  const input = (n: number) => JSON.stringify({ data: JSON.stringify({ n }) });
  await panel.locator('[data-id="diff-left"]').fill(input(1));
  await right.fill(input(2));
  await expect(path).toHaveText(".data");
  await nested.check();
  await expect(path).toHaveText(".data.n");
  await nested.uncheck();
  await expect(path).toHaveText(".data");
  await expect(added).toHaveText("2");
  await right.fill(input(3));
  await nested.check();
  await expect(added).toHaveText("3");
  await panel.getByRole("button", { name: "交换左右" }).click();
  await nested.uncheck();
  await expect(added).toHaveText("1");
  await expect(panel.locator(".diff-inline-removed")).toHaveText("3");
});

test("Diff search preserves inline changes, navigates matches and copies the complete table", async ({ page }) => {
  await page.locator('[data-tool="diff"]').click();
  const panel = page.locator("#diff-panel");
  await panel.locator('[data-id="diff-left"]').fill('{"name":"cat"}');
  await panel.locator('[data-id="diff-right"]').fill('{"name":"car"}');
  const results = panel.locator('[data-id="diff-results"]');
  await expect(results).toBeVisible();
  await expect(results.locator(".diff-inline-removed")).toHaveText("t");
  await expect(results.locator(".diff-inline-added")).toHaveText("r");
  await results.getByRole("button", { name: "搜索", exact: true }).click();
  const search = results.getByRole("searchbox");
  await search.fill("ca");
  await expect(results.locator(".search-count")).toHaveText("1/2");
  await search.press("Enter");
  await expect(results.locator(".search-count")).toHaveText("2/2");
  await search.press("Shift+Enter");
  await expect(results.locator(".search-count")).toHaveText("1/2");
  await expect(results.locator("mark.current-match")).toHaveText("ca");
  await expect(results.locator(".diff-inline-removed")).toHaveText("t");
  await expect(results.locator(".diff-inline-added")).toHaveText("r");
  await results.getByRole("button", { name: "Copy", exact: true }).click();
  const tableText = await results.locator("table tr").evaluateAll(rows => rows.map(row => Array.from(row.children, cell => cell.textContent ?? "").join("\t")).join("\n"));
  expect(await page.evaluate(() => window.testBridge.copied)).toEqual([tableText]);
  expect(tableText).toContain('修改\t.name\t"cat"\t"car"');
  await panel.getByRole("button", { name: "交换左右" }).click();
  await expect(results.locator(".diff-inline-removed")).toHaveText("r");
  await expect(results.locator(".diff-inline-added")).toHaveText("t");
  await expect(search).toHaveValue("ca");
  await expect(results.locator("mark")).toHaveCount(2);
  await expect(panel.locator(".editor-syntax").first()).toHaveText('{"name":"car"}');
  await search.fill("");
  await expect(results.locator("mark")).toHaveCount(0);
  await expect(results.locator(".diff-inline-removed")).toHaveText("r");
  await expect(results.locator(".diff-inline-added")).toHaveText("t");
  await search.fill("car");
  await search.press("Escape");
  await expect(results.locator("mark")).toHaveCount(0);

  const rewrites = await panel.evaluate(root => {
    const observer = new MutationObserver(() => {});
    observer.observe(root.querySelector("tbody")!, { subtree: true, childList: true });
    root.querySelector("form")!.requestSubmit();
    const records = observer.takeRecords();
    observer.disconnect();
    return records.filter(record => record.target instanceof HTMLPreElement).length;
  });
  expect(rewrites).toBe(0);
});

test("editor search scrolls overlays with the textarea and clipboard failures remain recoverable", async ({ page }) => {
  const panel = page.locator("#json-panel");
  const editor = panel.locator(".editor").first();
  const text = JSON.stringify(Array.from({ length: 100 }, (_, index) => ({ index, value: index === 99 ? "needle" : "x" })), null, 2);
  await editor.locator("textarea").fill(text);
  await editor.getByRole("button", { name: "搜索", exact: true }).click();
  await editor.getByRole("searchbox").fill("needle");
  await expect(editor.locator(".search-count")).toHaveText("1/1");
  await expect.poll(() => editor.locator("textarea").evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  const positions = await editor.evaluate(element => ["textarea", ".editor-highlight", ".editor-syntax"].map(selector => element.querySelector(selector)!.scrollTop));
  expect(positions[1]).toBe(positions[0]);
  expect(positions[2]).toBe(positions[0]);
  await page.evaluate(() => { window.testBridge.failCopy = true; });
  await editor.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(editor.locator(".copy-feedback")).toHaveText("复制失败");
  await page.evaluate(() => { window.testBridge.failCopy = false; });
  await editor.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(editor.locator(".copy-feedback")).toHaveText("已复制");
  expect(await page.evaluate(() => window.testBridge.copied)).toEqual([text]);
});

test("Diff search reveals collapsed URL details and refreshes after the inputs become equal", async ({ page }) => {
  await page.locator('[data-tool="diff"]').click();
  const panel = page.locator("#diff-panel");
  const left = '{"url":"https://example.com/?x=hello%20world"}';
  await panel.locator('[data-id="diff-left"]').fill(left);
  await panel.locator('[data-id="diff-right"]').fill('{"url":"https://example.com/?x=goodbye"}');
  const results = panel.locator('[data-id="diff-results"]');
  const details = results.locator("details");
  await expect(details).toBeVisible();
  await expect(details).not.toHaveAttribute("open", "");
  await results.getByRole("button", { name: "搜索", exact: true }).click();
  await results.getByRole("searchbox").fill("hello world");
  await expect(results.locator(".search-count")).toHaveText("1/1");
  await expect(details).toHaveAttribute("open", "");
  await expect(details.locator("mark.current-match")).toHaveText("hello world");
  const nested = panel.getByLabel("嵌套解析");
  await nested.check();
  await nested.uncheck();
  await expect(details.locator("summary")).toHaveText("URL 拆解 · 1 项变化");
  await expect(details.locator("mark.current-match")).toHaveText("hello world");
  await panel.getByRole("button", { name: "交换左右" }).click();
  await expect(details.locator(".url-diff-row pre:nth-child(3) mark")).toHaveText("hello world");
  await panel.locator('[data-id="diff-left"]').fill(left);
  await expect(panel.locator('[data-id="diff-status"]')).toHaveText("两份 JSON 结构和值一致.");
  await expect(results).toBeHidden();
  await expect(results.locator("tbody tr")).toHaveCount(0);
});

test("closing a tab cancels its pending debounce without starting a Go query", async ({ page }) => {
  await page.clock.pauseAt(new Date("2026-11-07T00:00:00Z"));
  const panel = page.locator("#json-panel");
  await panel.locator('[data-id="json-source"]').fill('{"a":1}');
  await panel.locator('[data-id="json-query"]').fill(".a");
  await page.clock.runFor(349);
  expect(await page.evaluate(() => window.testBridge.queries.length)).toBe(0);
  await panel.getByRole("button", { name: "关闭 Tab 1" }).click();
  await page.clock.runFor(1000);
  expect(await page.evaluate(() => window.testBridge.queries.length)).toBe(0);
  await expect(panel.getByRole("tab")).toHaveText("Tab 2");
  await expect(panel.locator('[data-id="json-result"]')).toHaveValue("");
});

test.describe("shared Beijing clock", () => {
  test.use({ timezoneId: "UTC" });

  test("sidebar and time tool stay in sync across Beijing midnight", async ({ page }) => {
    await page.locator('[data-tool="time"]').click();
    const before = new Date("2026-11-06T15:59:59Z");
    await page.clock.pauseAt(before);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(page.locator("#clock")).toHaveText("23:59:59");
    await expect(page.locator("#time-current-date")).toHaveText("2026.11.06 23:59:59");
    await page.locator("#copy-clock").click();
    expect(await page.evaluate(() => window.testBridge.copied.at(-1))).toBe("23:59:59");

    await page.clock.runFor(1000);
    await expect(page.locator("#clock")).toHaveText("00:00:00");
    await expect(page.locator("#time-current-date")).toHaveText("2026.11.07 00:00:00");
    await expect(page.locator("#time-current-date")).toHaveAttribute("datetime", "2026-11-06T16:00:00.000Z");
    await page.getByRole("button", { name: "复制当前北京时间", exact: true }).click();
    expect(await page.evaluate(() => window.testBridge.copied.at(-1))).toBe("2026.11.07 00:00:00");
    const stamp = String(before.getTime() / 1000 + 1);
    await expect(page.locator("#timestamp")).toHaveText(stamp);
    await expect(page.locator("#time-current-stamp")).toHaveText(stamp);
  });
});

test("header copy ignores a late failure after a newer copy succeeds", async ({ page }) => {
  const status = page.locator("#clock-copy-status");
  await page.evaluate(() => {
    const write = navigator.clipboard.writeText;
    navigator.clipboard.writeText = () => {
      navigator.clipboard.writeText = write;
      return new Promise<void>((_, reject) => {
        window.addEventListener("fail-first-copy", () => reject(new Error("late failure")), { once: true });
      });
    };
  });
  await page.locator("#copy-clock").click();
  await expect(status).toHaveText("正在复制…");
  await page.locator("#copy-timestamp").click();
  await expect(status).toHaveText("时间戳已复制");
  await page.evaluate(() => window.dispatchEvent(new Event("fail-first-copy")));
  await expect(status).toHaveText("时间戳已复制");
  await page.clock.fastForward(2000);
  await expect(status).toBeEmpty();
});

test("time rows convert and copy, and ignore pastes after typing or removing the row", async ({ page }) => {
  await page.locator('[data-tool="time"]').click();
  const panel = page.locator("#time-panel");
  const input = panel.getByLabel("时间 1", { exact: true });
  const copyInput = panel.getByRole("button", { name: "复制时间 1 输入", exact: true });
  await copyInput.click();
  await expect(copyInput).toHaveText("无内容");
  await page.clock.fastForward(1500);
  await expect(copyInput).toHaveText("复制");
  const paste = panel.getByRole("button", { name: "粘贴到时间 1", exact: true });
  await paste.click();
  await expect.poll(() => page.evaluate(() => window.testBridge.reads.length)).toBe(1);
  await page.evaluate(() => window.testBridge.reads[0]!.resolve("0"));
  await expect(input).toHaveValue("0");
  await expect(panel.locator(".time-output")).toContainText("1970.01.01 08:00:00");
  await panel.getByRole("button", { name: "复制时间 1 北京时间 (UTC+8)", exact: true }).click();
  expect(await page.evaluate(() => window.testBridge.copied)).toEqual(["1970.01.01 08:00:00"]);
  await paste.click();
  await expect.poll(() => page.evaluate(() => window.testBridge.reads.length)).toBe(2);
  await input.fill("1");
  await page.evaluate(() => window.testBridge.reads[1]!.resolve("999"));
  await expect(input).toHaveValue("1");
  await expect(panel.locator(".time-output")).toContainText("1970.01.01 08:00:01");
  await paste.click();
  await expect.poll(() => page.evaluate(() => window.testBridge.reads.length)).toBe(3);
  await panel.getByRole("button", { name: "删除时间 1", exact: true }).click();
  await panel.getByRole("button", { name: "+ 新增转换行", exact: true }).click();
  await page.evaluate(() => window.testBridge.reads[2]!.resolve("999"));
  await expect(panel.getByLabel("时间 2", { exact: true })).toHaveValue("");
  await expect(panel.locator(".time-output")).toBeEmpty();
});

test("tab initialization preserves content around the form template", async ({ page }) => {
  await page.route("**/", async route => {
    const response = await route.fetch();
    const body = await response.text();
    const html = body.replace(/<form\b[^>]*\bid="json-form"[^>]*>[\s\S]*?<\/form>/, form =>
      '<form aria-label="Panel settings"></form>' + form + '<p>Panel footer</p>');
    await route.fulfill({ response, body: html });
  });
  await page.reload();
  const panel = page.locator("#json-panel");
  await panel.getByRole("button", { name: "新建标签页" }).click();
  await expect(panel.locator(":scope > :first-child")).toHaveAccessibleName("Panel settings");
  await expect(panel.locator(":scope > :last-child")).toHaveText("Panel footer");
  await expect(panel.getByRole("tabpanel").locator('[data-id="json-source"]')).toBeVisible();
});

test("large JSON keeps visible syntax aligned when search jumps to the last line", async ({ page }) => {
  const editor = page.locator("#json-panel .editor").first();
  const textarea = editor.locator("textarea");
  await textarea.evaluate((input: HTMLTextAreaElement) => {
    input.value = '[\n' + '  {"name":"value"},\n'.repeat(9000) + '  {"name":"needle"}\n]';
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const syntax = editor.locator(".editor-syntax");
  await expect(syntax.locator(".hljs-attr").first()).toHaveText('"name"');
  expect(await syntax.locator(".hljs-attr").count()).toBeLessThan(100);
  await editor.getByRole("button", { name: "搜索", exact: true }).click();
  await editor.getByRole("searchbox").fill("needle");
  await expect(syntax.locator(".hljs-string").last()).toHaveText('"needle"');
  const token = await syntax.locator(".hljs-string").last().boundingBox();
  const match = await editor.locator(".current-match").boundingBox();
  expect(Math.abs(token!.y - match!.y)).toBeLessThan(2);
  await textarea.fill('{"short":true}');
  await expect(syntax.locator(".hljs-literal")).toHaveText("true");
  await expect(syntax).toHaveText('{"short":true}');
});

test("JSON result shows compact automatic gutter folding and preserves copy and search", async ({ page }) => {
  const panel = page.locator("#json-panel").getByRole("tabpanel");
  await panel.locator('[data-id="json-source"]').fill('{"nested":[{"needle":9007199254740993}],"next":true}');
  await page.clock.runFor(400);
  const result = panel.locator('[data-id="json-result"]');
  const original = await result.inputValue();
  const editor = result.locator("..").locator("..");
  const view = editor.locator(".json-fold-view");
  await expect(view).toBeVisible();
  await expect(editor.getByRole("button", { name: "折叠视图", exact: true })).toHaveCount(0);
  await expect(view.locator(".json-fold-line")).toHaveCount(original.split("\n").length);
  expect(await view.locator(".json-fold-code").allTextContents()).toEqual(original.split("\n"));
  const positions = await view.locator(".json-fold-line").evaluateAll(lines => lines.map(line => line.getBoundingClientRect().top));
  for (let i = 1; i < positions.length; i++) expect(positions[i]! - positions[i - 1]!).toBe(16);
  await view.getByRole("button", { name: "折叠第 2 行", exact: true }).click();
  await expect(view.getByText("9007199254740993", { exact: true })).toHaveCount(0);
  await expect(view.locator(".json-fold-code").nth(1)).toHaveText('  "nested": [ … ],');
  await expect(view.locator(".json-fold-line")).toHaveCount(4);
  await view.getByRole("button", { name: "展开第 2 行", exact: true }).click();
  await expect(view.getByText("9007199254740993", { exact: true })).toBeVisible();
  await view.getByRole("button", { name: "折叠第 1 行", exact: true }).click();
  await editor.getByRole("button", { name: "Copy", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.testBridge.copied.at(-1))).toBe(original);
  await editor.getByRole("button", { name: "搜索", exact: true }).click();
  await editor.getByRole("searchbox").fill("needle");
  await expect(view).toBeHidden();
  await expect(result).toHaveValue(original);
  await expect(editor.locator(".search-count")).toHaveText("1/1");
  await editor.getByRole("button", { name: "关闭搜索", exact: true }).click();
  await expect(view).toBeVisible();
  await view.getByRole("button", { name: "展开第 1 行", exact: true }).click();
});

test("gutter widens so six-digit line numbers are not clipped", async ({ page }) => {
  const panel = page.locator("#json-panel").getByRole("tabpanel");
  await panel.locator('[data-id="json-source"]').fill("[" + "1,".repeat(100001) + "1]");
  await page.clock.runFor(400);
  const result = panel.locator('[data-id="json-result"]');
  const editor = result.locator("..").locator("..");
  const view = editor.locator(".json-fold-view");
  const total = (await result.inputValue()).split("\n").length;
  expect(total).toBeGreaterThan(99999);
  await view.evaluate(element => { element.scrollTop = element.scrollHeight; });
  const number = view.locator(".json-fold-gutter > span").last();
  await expect(number).toHaveText(String(total));
  const numberBox = (await number.boundingBox())!;
  const gutterBox = (await view.locator(".json-fold-gutter").last().boundingBox())!;
  expect(gutterBox.width).toBeGreaterThan(62);
  expect(numberBox.x).toBeGreaterThanOrEqual(gutterBox.x);
});

test("text view supports keyboard partial selection and preserves folding across search", async ({ page, browserName }) => {
  const panel = page.locator("#json-panel").getByRole("tabpanel");
  await panel.locator('[data-id="json-source"]').fill('{"nested":{"value":1}}');
  await page.clock.runFor(400);
  const result = panel.locator('[data-id="json-result"]');
  const editor = result.locator("..").locator("..");
  const view = panel.locator(".json-fold-view");
  await view.getByRole("button", { name: "折叠第 2 行", exact: true }).click();
  await editor.getByRole("button", { name: "搜索", exact: true }).focus();
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  const toggle = editor.getByRole("button", { name: "文本视图", exact: true });
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(result).toBeFocused();
  await expect(view).toBeHidden();
  const original = await result.inputValue();
  await expect(result).toHaveAttribute("readonly", "");
  // WebKit does not extend selections with arrow keys in native readonly textareas.
  if (browserName !== "webkit") {
    await page.keyboard.press("Shift+ArrowRight");
    expect(await result.evaluate((element: HTMLTextAreaElement) => element.value.slice(element.selectionStart, element.selectionEnd))).toBe("{");
    await page.keyboard.press("Shift+ArrowDown");
    const selected = await result.evaluate((element: HTMLTextAreaElement) => element.value.slice(element.selectionStart, element.selectionEnd));
    expect(selected).toContain("\n");
    expect(selected.length).toBeLessThan(original.length);
  }
  await page.keyboard.press("x");
  await expect(result).toHaveValue(original);
  await editor.getByRole("button", { name: "搜索", exact: true }).click();
  await editor.getByRole("searchbox").fill("value");
  await editor.getByRole("searchbox").press("Escape");
  await expect(view).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(view).toBeFocused();
  await expect(view.getByRole("button", { name: "展开第 2 行", exact: true })).toBeVisible();
});

test("multiline output selection excludes gutter line numbers", async ({ page }) => {
  const panel = page.locator("#json-panel").getByRole("tabpanel");
  await panel.locator('[data-id="json-source"]').fill('{"a":1}');
  await page.clock.runFor(400);
  const view = panel.locator(".json-fold-view");
  const first = await view.locator(".json-fold-code").first().boundingBox();
  const last = await view.locator(".json-fold-code").last().boundingBox();
  await page.mouse.move(first!.x, first!.y + first!.height / 2);
  await page.mouse.down();
  await page.mouse.move(last!.x + last!.width, last!.y + last!.height / 2, { steps: 10 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.getSelection()!.toString())).toBe('{\n  "a": 1\n}');
  await expect(view).not.toHaveClass(/all-selected/);
});

test("large folded output renders visible rows and refreshes after replacing input", async ({ page }) => {
  const panel = page.locator("#json-panel").getByRole("tabpanel");
  const source = panel.locator('[data-id="json-source"]');
  await source.fill(JSON.stringify(Array.from({ length: 2000 }, (_, index) => ({ index }))));
  await page.clock.runFor(400);
  const view = panel.locator(".json-fold-view");
  expect(await view.locator(".json-fold-line").count()).toBeLessThan(100);
  await view.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect(view.locator(".json-fold-code").last()).toHaveText("]");
  await expect(view.getByText("1999", { exact: true })).toBeVisible();
  await source.fill('{"fresh": [1, 2]}');
  await page.clock.runFor(400);
  await expect(view.getByRole("button", { name: "折叠第 1 行", exact: true })).toBeVisible();
  await expect(view.locator(".json-fold-code").nth(1)).toContainText('"fresh"');
});

test("Select All and keyboard copy include the complete large folded result", async ({ page }) => {
  const panel = page.locator("#json-panel").getByRole("tabpanel");
  await panel.locator('[data-id="json-source"]').fill(JSON.stringify(Array.from({ length: 2000 }, (_, index) => ({ index }))));
  await page.clock.runFor(400);
  const original = await panel.locator('[data-id="json-result"]').inputValue();
  const view = panel.locator(".json-fold-view");
  // Observe the native copy event after the result handler populates its data.
  await page.evaluate(() => document.addEventListener("copy", event => {
    window.testBridge.copied.push(event.clipboardData!.getData("text/plain"));
  }));
  for (const modifier of ["Meta", "Control"]) {
    await page.evaluate(() => { window.testBridge.copied = []; });
    await view.focus();
    await view.press(`${modifier}+a`);
    await expect(view).toHaveClass(/all-selected/);
    expect(await page.evaluate(() => window.getSelection()!.toString())).toBe("");
    expect(await view.locator(".json-fold-line").count()).toBeLessThan(100);
    await view.press("ControlOrMeta+c");
    await expect.poll(() => page.evaluate(() => window.testBridge.copied.at(-1))).toBe(original);
    await view.press("Escape");
    await expect(view).not.toHaveClass(/all-selected/);
  }
  await view.getByRole("button", { name: "折叠第 1 行", exact: true }).click();
  await page.evaluate(() => { window.testBridge.copied = []; });
  await view.press("ControlOrMeta+a");
  await view.press("ControlOrMeta+c");
  await expect.poll(() => page.evaluate(() => window.testBridge.copied.at(-1))).toBe(original);
  await view.locator(".json-fold-code").click();
  await expect(view).not.toHaveClass(/all-selected/);
  await view.press("ControlOrMeta+a");
  await panel.locator('[data-id="json-source"]').focus();
  await expect(view).not.toHaveClass(/all-selected/);
});

test("empty JSON output preserves the placeholder", async ({ page }) => {
  const panel = page.locator("#json-panel").getByRole("tabpanel");
  const result = panel.locator('[data-id="json-result"]');
  const view = panel.locator(".json-fold-view");
  await expect(result).toBeVisible();
  await expect(result).toHaveAttribute("placeholder", "格式化结果显示在这里");
  await expect(view).toBeHidden();
  await expect(view.locator(".json-fold-line")).toHaveCount(0);
  await panel.locator('[data-id="json-source"]').fill('{"a":1}');
  await page.clock.runFor(400);
  await expect(view).toBeVisible();
  await panel.locator('[data-id="json-source"]').fill("");
  await page.clock.runFor(400);
  await expect(result).toBeVisible();
  await expect(result).toHaveValue("");
  await expect(view).toBeHidden();
  await expect(view.locator(".json-fold-line")).toHaveCount(0);
  await panel.locator('[data-id="json-source"]').fill('{"a":1}');
  await page.clock.runFor(400);
  await panel.locator('[data-id="json-query"]').fill("empty");
  await page.clock.runFor(400);
  await expect.poll(() => page.evaluate(() => window.testBridge.queries.length)).toBe(1);
  await page.evaluate(() => window.testBridge.queries[0]!.resolve(""));
  await expect(result).toHaveValue("");
  await expect(result).toBeVisible();
  await expect(view).toBeHidden();
  await expect(view.locator(".json-fold-line")).toHaveCount(0);
});

test("folded output preserves selection across virtual windows", async ({ page }) => {
  const panel = page.locator("#json-panel").getByRole("tabpanel");
  await panel.locator('[data-id="json-source"]').fill(JSON.stringify(Array.from({ length: 10000 }, (_, i) => `row-${i}`)));
  await page.clock.runFor(400);
  const view = panel.locator(".json-fold-view");
  await view.evaluate(element => {
    const code = element.querySelectorAll(".json-fold-code")[2]!;
    const text = code.querySelector("span")!.firstChild!;
    window.getSelection()!.setBaseAndExtent(text, 1, text, 6);
    element.scrollTop = 1;
    element.dispatchEvent(new Event("scroll"));
  });
  expect(await page.evaluate(() => window.getSelection()!.toString())).toBe("row-1");
  await view.evaluate(element => {
    element.scrollTop = 3200;
    element.dispatchEvent(new Event("scroll"));
  });
  expect(await page.evaluate(() => window.getSelection()!.toString())).toBe("row-1");
  await view.evaluate(element => {
    element.scrollTop = element.scrollHeight;
    element.dispatchEvent(new Event("scroll"));
  });
  expect(await page.evaluate(() => window.getSelection()!.toString())).toBe("row-1");
  expect(await view.locator(".json-fold-line").count()).toBeLessThan(100);
  await expect(view.locator('[data-row="10000"]')).toBeInViewport();
  await view.evaluate(element => {
    element.scrollTop = 3200;
    element.dispatchEvent(new Event("scroll"));
  });
  expect(await view.locator(".json-fold-line").count()).toBeLessThan(100);
  await view.evaluate(element => {
    const selection = window.getSelection()!;
    const code = element.querySelector('[data-row="200"] .json-fold-code')!;
    selection.extend(code, code.childNodes.length);
  });
  await page.clock.runFor(50);
  const selected = await page.evaluate(() => window.getSelection()!.toString());
  for (let i = 1; i < 200; i++) expect(selected).toContain(`row-${i}`);
  await panel.locator("label").first().evaluate(element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await page.clock.runFor(50);
  expect(await view.locator(".json-fold-line").count()).toBeLessThan(100);
});

test("folded output keeps horizontal extent when its longest row unmounts", async ({ page }) => {
  const panel = page.locator("#json-panel").getByRole("tabpanel");
  await panel.locator('[data-id="json-source"]').fill(JSON.stringify(["long".repeat(500), ...Array(1000).fill("short")]));
  await page.clock.runFor(400);
  const view = panel.locator(".json-fold-view");
  const before = await view.evaluate(element => {
    element.scrollLeft = 1000;
    return { width: element.scrollWidth, left: element.scrollLeft };
  });
  expect(before.left).toBe(1000);
  await view.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect(view.locator(".json-fold-code").last()).toHaveText("]");
  expect(await view.evaluate(element => ({ width: element.scrollWidth, left: element.scrollLeft }))).toEqual(before);
});

test("folding reuses measured widths and refreshes them for new output", async ({ page }) => {
  const panel = page.locator("#json-panel").getByRole("tabpanel");
  const source = panel.locator('[data-id="json-source"]');
  await source.fill(JSON.stringify({ nested: ["long".repeat(500)], other: 1 }));
  await page.clock.runFor(400);
  const view = panel.locator(".json-fold-view");
  const width = await view.evaluate(element => element.scrollWidth);
  await view.getByRole("button", { name: "折叠第 2 行", exact: true }).click();
  expect(await view.evaluate(element => element.scrollWidth)).toBeLessThan(width);
  await view.getByRole("button", { name: "展开第 2 行", exact: true }).click();
  expect(await view.evaluate(element => element.scrollWidth)).toBe(width);
  await page.evaluate(() => {
    const original = CanvasRenderingContext2D.prototype.measureText;
    CanvasRenderingContext2D.prototype.measureText = function (text) {
      document.body.dataset.measureCalls = String(Number(document.body.dataset.measureCalls ?? 0) + 1);
      return original.call(this, text);
    };
  });
  await view.getByRole("button", { name: "折叠第 2 行", exact: true }).click();
  await view.getByRole("button", { name: "展开第 2 行", exact: true }).click();
  expect(await page.evaluate(() => Number(document.body.dataset.measureCalls ?? 0))).toBe(0);
  await source.fill('{"fresh":1}');
  await page.clock.runFor(400);
  expect(await page.evaluate(() => Number(document.body.dataset.measureCalls ?? 0))).toBeGreaterThan(0);
  expect(await view.evaluate(element => element.scrollWidth)).toBeLessThan(width);
});

test("clicking folded output keeps virtualization while scrolling", async ({ page }) => {
  const panel = page.locator("#json-panel").getByRole("tabpanel");
  await panel.locator('[data-id="json-source"]').fill(JSON.stringify(Array.from({ length: 10000 }, (_, i) => `row-${i}`)));
  await page.clock.runFor(400);
  const view = panel.locator(".json-fold-view");
  await view.locator(".json-fold-code").nth(2).click();
  expect(await page.evaluate(() => window.getSelection()!.isCollapsed)).toBe(true);
  await view.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect(view.locator(".json-fold-code").last()).toHaveText("]");
  expect(await view.locator(".json-fold-line").count()).toBeLessThan(100);
});

test("folded output keeps a mouse drag anchor while scrolling", async ({ page }) => {
  const panel = page.locator("#json-panel").getByRole("tabpanel");
  await panel.locator('[data-id="json-source"]').fill(JSON.stringify(Array.from({ length: 1000 }, (_, i) => `row-${i}`)));
  await page.clock.runFor(400);
  const view = panel.locator(".json-fold-view");
  const start = await view.locator('.json-fold-code').nth(2).boundingBox();
  await page.mouse.move(start!.x + 20, start!.y + 8);
  await page.mouse.down();
  await page.mouse.move(start!.x + 50, start!.y + 24, { steps: 3 });
  const anchor = await page.evaluate(() => {
    const selection = window.getSelection()!;
    return { text: selection.anchorNode!.textContent, offset: selection.anchorOffset };
  });
  await view.evaluate(element => {
    element.scrollTop = 3200;
    element.dispatchEvent(new Event("scroll"));
  });
  const bounds = await view.boundingBox();
  await page.mouse.move(start!.x + 60, bounds!.y + 100, { steps: 3 });
  await page.mouse.up();
  const selection = await page.evaluate(() => {
    const selection = window.getSelection()!;
    return { anchor: { text: selection.anchorNode!.textContent, offset: selection.anchorOffset }, text: selection.toString() };
  });
  expect(selection.anchor).toEqual(anchor);
  expect(selection.text).toContain('row-100');
  expect(selection.text).toContain('row-200');
});

test("folded output retains a pressed caret only until pointer release", async ({ page }) => {
  const panel = page.locator("#json-panel").getByRole("tabpanel");
  await panel.locator('[data-id="json-source"]').fill(JSON.stringify(Array.from({ length: 1000 }, (_, i) => `row-${i}`)));
  await page.clock.runFor(400);
  const view = panel.locator(".json-fold-view");
  const start = await view.locator(".json-fold-code").nth(2).boundingBox();
  await page.mouse.move(start!.x + 20, start!.y + 8);
  await page.mouse.down();
  expect(await page.evaluate(() => window.getSelection()!.isCollapsed)).toBe(true);
  await view.evaluate(element => {
    element.scrollTop = 3200;
    element.dispatchEvent(new Event("scroll"));
  });
  await expect(view.locator('[data-row="2"]')).toHaveCount(1);
  expect(await page.evaluate(() => window.getSelection()!.anchorNode!.textContent)).toBe('"row-1"');
  await page.mouse.up();
  await expect(view.locator('[data-row="2"]')).toHaveCount(0);
  expect(await view.locator(".json-fold-line").count()).toBeLessThan(100);
});

test("selected output fields expose original jq paths and copy them in both views", async ({ page }) => {
  const panel = page.locator("#json-panel");
  const source = panel.locator('[data-id="json-source"]');
  const path = panel.getByRole("textbox", { name: "从原始 JSON 取值的 jq 语句" });
  const copy = panel.getByRole("button", { name: "Copy jq path", exact: true });
  await source.fill(JSON.stringify({ data: [{ lynx_data: '{"room_id":7712753769875786532}' }] }));
  await panel.locator('[data-id="json-nested"]').check();
  const field = panel.locator(".json-fold-code .hljs-attr").filter({ hasText: '"room_id"' });
  await field.dblclick();
  await expect(path).toHaveValue(".data[0].lynx_data | fromjson | .room_id");
  const copyValue = panel.getByRole("button", { name: "Copy value", exact: true });
  await copyValue.click();
  await expect.poll(() => page.evaluate(() => window.testBridge.copied.at(-1))).toBe("7712753769875786532");
  await expect(panel.locator('[data-id="json-path-feedback"]')).toHaveText("value copied");
  await page.clock.fastForward(2000);
  await expect(panel.locator('[data-id="json-path-feedback"]')).toHaveText("");
  await copyValue.click();
  await expect(panel.locator('[data-id="json-path-feedback"]')).toHaveText("value copied");
  await page.clock.fastForward(1000);
  await copy.click();
  await expect.poll(() => page.evaluate(() => window.testBridge.copied.at(-1))).toBe(".data[0].lynx_data | fromjson | .room_id");
  await expect(panel.locator('[data-id="json-path-feedback"]')).toHaveText("jq copied");
  await page.clock.fastForward(1000);
  await expect(panel.locator('[data-id="json-path-feedback"]')).toHaveText("jq copied");
  await page.clock.fastForward(1000);
  await expect(panel.locator('[data-id="json-path-feedback"]')).toHaveText("");
  await panel.getByRole("button", { name: "文本视图", exact: true }).click();
  await panel.locator('[data-id="json-result"]').evaluate((element: HTMLTextAreaElement) => {
    const start = element.value.indexOf('"room_id"') + 1;
    element.focus();
    element.setSelectionRange(start, start + 7);
    element.dispatchEvent(new Event("select"));
  });
  await expect(path).toHaveValue(".data[0].lynx_data | fromjson | .room_id");
  await source.fill('{"other":1}');
  await expect(path).toHaveValue("");
  await expect(copy).toBeDisabled();
  await expect(copyValue).toBeDisabled();
});

for (const rows of [100, 9000]) {
  test(`search aligns ${rows} rows before the resize observer runs`, async ({ page }) => {
    const editor = page.locator("#json-panel .editor").first();
    const text = '[\n' + '  {"name":"value"},\n'.repeat(rows) + '  {"name":"needle"}\n]';
    await editor.locator("textarea").evaluate((input: HTMLTextAreaElement, value) => {
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, text);
    await expect.poll(() => editor.evaluate(element => {
      const textarea = element.querySelector("textarea")!;
      return element.querySelector<HTMLElement>(".editor-highlight")!.clientHeight === textarea.clientHeight;
    })).toBe(true);
    const positions = await editor.evaluate(element => {
      // Open and search in one task, before ResizeObserver can update the overlays.
      const toggle = [...element.querySelectorAll("button")].find(button => button.textContent === "搜索")!;
      toggle.click();
      const input = element.querySelector<HTMLInputElement>('input[type="search"]')!;
      input.value = "needle";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      const textarea = element.querySelector("textarea")!;
      const overlay = element.querySelector<HTMLElement>(".editor-highlight")!;
      const syntax = element.querySelector<HTMLElement>(".editor-syntax")!;
      const token = [...syntax.querySelectorAll(".hljs-string")].at(-1)!;
      const match = overlay.querySelector(".current-match")!;
      return {
        textareaHeight: textarea.clientHeight,
        overlayHeight: overlay.clientHeight,
        syntaxHeight: syntax.clientHeight,
        textareaTop: textarea.scrollTop,
        overlayTop: overlay.scrollTop,
        gap: Math.abs(token.getBoundingClientRect().y - match.getBoundingClientRect().y),
      };
    });
    expect(positions.overlayHeight).toBe(positions.textareaHeight);
    expect(positions.syntaxHeight).toBe(positions.textareaHeight);
    expect(positions.textareaTop).toBeGreaterThan(0);
    expect(positions.overlayTop).toBe(positions.textareaTop);
    expect(positions.gap).toBeLessThan(2);
  });
}

test("Proto conversion preserves input, supports nested paths and resets to JSON", async ({ page }) => {
  const panel = page.locator("#json-panel");
  const source = page.locator("#json-source-1");
  const result = page.locator("#json-result-1");
  const raw = 'user:<id:3853832839514685587> params:"{\\"a\\":1}"';
  await source.fill(raw);
  await panel.getByLabel("Proto → JSON").check();
  await expect(panel.getByLabel("输入 Proto")).toHaveValue(raw);
  await expect(result).toHaveValue(/"params": "\{\\"a\\":1\}"/);
  await page.locator("#json-nested-1").check();
  await page.locator("#json-sort-1").check();
  await expect(result).toHaveValue('{\n  "params": {\n    "a": 1\n  },\n  "user": {\n    "id": 3853832839514685587\n  }\n}');
  await result.evaluate((el: HTMLTextAreaElement) => {
    el.setSelectionRange(el.value.indexOf('"a"'), el.value.indexOf('"a"') + 3);
    el.dispatchEvent(new Event("select"));
  });
  await expect(page.locator("#json-path-1")).toHaveValue(".params | fromjson | .a");
  await panel.getByRole("button", { name: "重置选项" }).click();
  await expect(panel.getByLabel("Proto → JSON")).not.toBeChecked();
  await expect(source).toHaveValue(raw);
  await expect(result).toHaveValue("");
  await expect(page.locator("#json-status-1")).toContainText("JSON 无效");
});
