import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

async function simulateExit(page: Page) {
  await page.evaluate(() => sessionStorage.setItem("workspace", window.snapshotWorkspace!()));
}

test("restores open tabs and raw inputs, starting on the first tool and tab", async ({ page }) => {
  const json = page.locator("#json-panel");
  const tabs = json.getByRole("tab");
  const add = json.locator(".tool-tab-add");
  const tabName = "用户登录接口返回的原始数据及调试信息草稿";
  await tabs.dblclick();
  await json.locator(".tool-tab-name").fill(tabName);
  await json.locator(".tool-tab-name").press("Enter");
  await page.locator("#json-source-1").fill('{"unfinished":\n');
  await page.locator("#json-query-1").fill(".items");
  await page.locator("#json-sort-1").check();
  await add.click();
  await page.locator("#json-source-2").fill("keep");
  await add.click();
  await page.locator("#json-source-3").fill("discard");
  await page.clock.runFor(1100);
  await page.locator("#json-source-3").fill("discard again");
  await json.getByRole("button", { name: "关闭 Tab 3" }).click();
  expect(await page.evaluate(() => sessionStorage.getItem("workspace"))).toBeNull();
  await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
  await page.locator('[data-tool="convert"]').click();
  await page.locator("#convert-source-1").fill('{"key":123}');
  await page.clock.runFor(1200);
  expect(await page.evaluate(() => sessionStorage.getItem("workspace"))).toBeNull();
  await simulateExit(page);
  expect(await page.evaluate(() => sessionStorage.getItem("workspace"))).not.toContain("discard");
  const snapshot = await page.evaluate(() => JSON.parse(sessionStorage.getItem("workspace")!));
  expect(Object.keys(snapshot).sort()).toEqual(["convert", "diff", "json", "mermaid", "url"]);
  expect(snapshot.json.map((tab: { name: string }) => tab.name)).toEqual([tabName, "Tab 2"]);
  await page.reload();
  await expect(json).toBeVisible();
  await expect(tabs.first()).toHaveAttribute("title", tabName);
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#convert-source-1")).toHaveCount(0);
  await expect(page.locator("#json-source-2")).toHaveCount(0);
  // Exit again without visiting the converter or the second JSON tab.
  await simulateExit(page);
  await page.reload();
  await page.locator('[data-tool="convert"]').click();
  await expect(page.locator("#convert-format-1")).toHaveValue("yaml");
  await expect(page.locator("#convert-result-1")).toHaveValue(/"key": 123/);
  await page.locator('[data-tool="json"]').click();
  await expect(tabs).toHaveText([tabName, "Tab 2"]);
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#json-source-1")).toHaveValue('{"unfinished":\n');
  await expect(page.locator("#json-query-1")).toHaveValue(".items");
  await expect(page.locator("#json-sort-1")).toBeChecked();
  await tabs.last().click();
  await expect(page.locator("#json-source-2")).toHaveValue("keep");
});

test("flush before close captures programmatic changes and skips derived fields", async ({ page }) => {
  const open = (tool: string) => page.locator(`[data-tool="${tool}"]`).click();
  await open("url");
  await page.locator("#url-source-1").fill("https://example.com/?a=1");
  await page.locator("#url-filter-1").fill("temporary");
  await page.locator("#url-plus-1").uncheck();
  await open("mermaid");
  await page.locator("#mermaid-source-1").fill("graph TD; A-->B");
  await open("diff");
  await page.locator("#diff-left-1").fill("1");
  await page.locator("#diff-right-1").fill("2");
  await page.locator("#diff-nested-1").check();
  await page.clock.runFor(1100);
  await page.locator("#diff-swap-1").click();
  await simulateExit(page);
  expect(await page.evaluate(() => sessionStorage.getItem("workspace"))).not.toMatch(/temporary|url-result/);
  await page.reload();
  await open("diff");
  await expect(page.locator("#diff-results-1")).toBeVisible();
  await expect(page.locator("#diff-left-1")).toHaveValue("2");
  await expect(page.locator("#diff-right-1")).toHaveValue("1");
  await expect(page.locator("#diff-nested-1")).toBeChecked();
  await open("url");
  await expect(page.locator("#url-source-1")).toHaveValue("https://example.com/?a=1");
  await expect(page.locator("#url-plus-1")).not.toBeChecked();
  await open("mermaid");
  await expect(page.locator("#mermaid-source-1")).toHaveValue("graph TD; A-->B");
});

test("corrupt cache falls back to a blank workspace and resets persist", async ({ page }) => {
  await page.evaluate(() => sessionStorage.setItem("workspace", "{"));
  await page.reload();
  await expect(page.locator("#json-source-1")).toHaveValue("");
  await page.locator("#json-sort-1").check();
  await page.locator("#json-source-1").fill('{"key":42}');
  await page.locator("#json-query-1").fill(".key");
  await page.clock.runFor(1100);
  await page.locator("#json-reset-1").click();
  await page.clock.runFor(1100);
  await simulateExit(page);
  await page.reload();
  await expect(page.locator("#json-sort-1")).not.toBeChecked();
  await expect(page.locator("#json-query-1")).toHaveValue("");
  await page.locator('[data-tool="time"]').click();
  await simulateExit(page);
  await page.reload();
  await expect(page.locator("#json-panel")).toBeVisible();
  await expect(page.locator("#json-result-1")).toHaveValue('{\n  "key": 42\n}');
});

test("migrates Proto and both YAML directions before saving unvisited tabs", async ({ page }) => {
  await page.evaluate(() => sessionStorage.setItem("workspace", JSON.stringify({
    json: [{ name: "log", fields: { "json-proto": true, "json-source": "id:42" } }],
    yaml: [
      { name: "config", fields: { "yaml-direction": "yaml-json", "yaml-source": "x: 3" } },
      { name: "export", fields: { "yaml-direction": "json-yaml", "yaml-source": '{"x":4}' } },
    ],
  })));
  await page.reload();
  await simulateExit(page);
  await page.reload();
  await expect(page.locator("#json-format-1")).toHaveValue("proto");
  await expect(page.locator("#json-result-1")).toHaveValue(/"id": 42/);
  await page.getByRole("tab", { name: "config" }).click();
  await expect(page.locator("#json-format-2")).toHaveValue("yaml");
  await expect(page.locator("#json-result-2")).toHaveValue(/"x": 3/);
  await page.locator('[data-tool="convert"]').click();
  await expect(page.getByRole("tab", { name: "export" })).toBeVisible();
  await expect(page.locator("#convert-result-1")).toHaveValue(/"x": 4/);
});
