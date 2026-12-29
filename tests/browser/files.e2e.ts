import { test, expect } from "./fixtures";

const file = (name: string, text: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) });

test("open a JSON file in a named tab without overwriting the draft", async ({ page }) => {
  await page.locator("#json-source-1").fill("unfinished");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "打开文件" }).click();
  const text = '{"id":9007199254740993}';
  await (await chooser).setFiles(file("原始.v2.JSON", "\uFEFF" + text));
  await expect(page.getByRole("tab", { name: "原始.v2", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#json-source-2")).toHaveValue(text);
  await expect(page.locator("#json-result-2")).toHaveValue(/9007199254740993/);
  await expect(page.locator("#json-source-1")).toHaveValue("unfinished");
  await page.evaluate(() => sessionStorage.setItem("workspace", window.snapshotWorkspace!()));
  await page.reload();
  await page.getByRole("tab", { name: "原始.v2", exact: true }).click();
  await expect(page.locator("#json-source-2")).toHaveValue(text);
});

test("Cmd+O opens exactly two JSON files as an ordered comparison", async ({ page }) => {
  const chooser = page.waitForEvent("filechooser");
  await page.locator("#json-source-1").press("Meta+o");
  await (await chooser).setFiles([file("before.json", '{"id":1}'), file("after.json", '{"id":2}')]);
  await expect(page.getByRole("tab", { name: "before ↔ after", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#diff-left-2")).toHaveValue('{"id":1}');
  await expect(page.locator("#diff-right-2")).toHaveValue('{"id":2}');
  await expect(page.locator("#diff-status-2")).toContainText("修改 1 项");
});

test("dropping mixed files routes each supported file and reports errors", async ({ page }) => {
  await page.locator("#json-source-1").evaluate(el => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(["x: 3"], "config.yml"));
    dataTransfer.items.add(new File(["ignored"], "bad.bin"));
    dataTransfer.items.add(new File(["graph TD\n A-->B"], "graph.mmd"));
    el.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
  });
  await expect(page.getByRole("alert")).toContainText("bad.bin");
  await expect(page.getByRole("tab", { name: "graph", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#mermaid-source-2")).toHaveValue("graph TD\n A-->B");
  await page.locator('[data-tool="json"]').click();
  await expect(page.getByRole("tab", { name: "config", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#json-format-2")).toHaveValue("yaml");
  await expect(page.locator("#json-result-2")).toHaveValue(/"x": 3/);
  await expect(page.locator("#json-source-1")).toHaveValue("");
});

test("opening a file exits Mermaid fullscreen and keeps the imported tab interactive", async ({ page }) => {
  const mermaid = page.locator('[data-tool="mermaid"]');
  await mermaid.click();
  const source = page.locator("#mermaid-source-1");
  await source.fill("graph TD\n A-->B");
  const expand = page.locator("#mermaid-expand-1");
  await expand.click();
  await page.getByRole("dialog").evaluate(el => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['{"id":1}'], "example.json"));
    el.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
  });
  const imported = page.locator("#json-source-2");
  await expect(imported).toHaveValue('{"id":1}');
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await imported.click();
  await expect(imported).toBeFocused();
  await mermaid.click();
  await expect(expand).toHaveText("全屏");
  await expect(source).toHaveValue("graph TD\n A-->B");
});
