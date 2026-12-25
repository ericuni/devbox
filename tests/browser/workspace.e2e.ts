import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

async function simulateExit(page: Page) {
  await page.evaluate(() => sessionStorage.setItem("workspace", window.snapshotWorkspace!()));
}

test("restores the selected tool, ordered tabs and raw inputs, excluding closed tabs", async ({ page }) => {
  const json = page.locator("#json-panel");
  const tabs = json.getByRole("tab");
  const add = json.locator(".tool-tab-add");
  await tabs.dblclick();
  await json.locator(".tool-tab-name").fill("草稿");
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
  await tabs.first().click();
  await page.locator('[data-tool="yaml"]').click();
  await page.locator("#yaml-direction-1").selectOption("json-yaml");
  await page.locator("#yaml-source-1").fill('{"key":123}');
  await page.clock.runFor(1200);
  expect(await page.evaluate(() => sessionStorage.getItem("workspace"))).toBeNull();
  await simulateExit(page);
  expect(await page.evaluate(() => sessionStorage.getItem("workspace"))).not.toContain("discard");
  await page.reload();
  await expect(page.locator("#yaml-direction-1")).toHaveValue("json-yaml");
  await expect(page.locator("#yaml-result-1")).toHaveValue(/"key": 123/);
  // Another exit without visiting JSON must preserve its unmounted tabs.
  await simulateExit(page);
  await page.reload();
  await page.locator('[data-tool="json"]').click();
  await expect(tabs).toHaveText(["草稿", "Tab 2"]);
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
  await expect(page.locator("#time-panel")).toBeVisible();
});
