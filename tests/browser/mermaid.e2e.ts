import type { Locator } from "@playwright/test";
import { examples } from "../../src/tools/mermaid/mermaid-source";
import { test as base, expect } from "./fixtures";

const orderFlow = `This Mermaid diagram exceeds the terminal renderer's size limits.
flowchart TD
    A[财经 CDNOORDER 回调] --> B[校验事件类型和 UID]
    B --> C[merchant_id 映射 AppID]
    C --> D[根据苹果商品 ID 查询会员商品]
    D --> E{VipSubType}
    E -->|0| F[SVIP]
    E -->|非 0| G[多类型会员]
    F --> H{是否自动续费商品}
    G --> H
    H -->|否| I[创建普通订单]
    H -->|是| J[查询相同商品的有效签约]
    J --> K{是否已有有效签约}
    K -->|否| L[创建订单和新签约]
    K -->|是| M[复用原签约创建订单]
    I --> N[Trade 订单落库]
    L --> N
    M --> N
    N --> O[调用财经补下单接口]
    O -->|成功| P[返回 success]
    O -->|失败| Q[返回错误]
    O -.支付结果通知.-> R[支付回调]
    R --> S[确认订单并发放会员权益]`;

const test = base.extend<{ panel: Locator }>({
  panel: async ({ page }, use) => {
    await page.getByRole("button", { name: "Mermaid" }).click();
    await use(page.locator("#mermaid-panel"));
  },
});

function flowchartChain(count: number) {
  return Array.from({ length: count }, (_, i) => "A" + i).join(" --> ");
}

function markdown(...diagrams: string[]) {
  return diagrams.map(code => `~~~mermaid\n${code}\n~~~`).join("\n");
}

async function svgSize(image: Locator) {
  return image.evaluate((img: HTMLImageElement) => {
    const xml = decodeURIComponent(img.src.split(",")[1]!);
    const svg = new DOMParser().parseFromString(xml, "image/svg+xml").documentElement;
    return [Number(svg.getAttribute("width")), Number(svg.getAttribute("height"))] as const;
  });
}

async function readDownload(button: Locator) {
  const pending = button.page().waitForEvent("download");
  await button.click();
  const download = await pending;
  const stream = await download.createReadStream();
  return { name: download.suggestedFilename(), bytes: Buffer.concat(await stream.toArray()) };
}

test("all nine examples render as images in a single Markdown preview", async ({ panel }) => {
  const types = ["flowchart-v2", "sequence", "classDiagram", "stateDiagram", "er", "gantt", "mindmap", "pie", "gitGraph"];
  await panel.getByLabel("Mermaid 源码").fill(markdown(...Object.values(examples)));
  await expect(panel.locator(".status")).toHaveText("已渲染 9 张图", { timeout: 15000 });
  for (const [i, type] of types.entries()) {
    const img = panel.getByRole("img", { name: `图 ${i + 1} · ${type}`, exact: true });
    await expect(img).toBeVisible();
    expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0 && el.naturalHeight > 0)).toBe(true);
  }
});

test("examples reuse an empty tab and leave existing source and zoom untouched", async ({ panel }) => {
  const view = panel.getByRole("tabpanel");
  const source = view.getByLabel("Mermaid 源码");
  const select = view.getByLabel("打开示例");
  await expect(select.locator("option")).toHaveText(["打开示例", ...Object.keys(examples)]);
  await select.selectOption({ label: "流程图" });
  await expect(panel.getByRole("tab")).toHaveCount(1);
  await expect(source).toHaveValue(examples["流程图"]);
  await expect(view.locator("img")).toBeVisible();
  await view.getByLabel("放大").click();
  await select.selectOption({ label: "饼图" });
  await expect(panel.getByRole("tab")).toHaveCount(2);
  await expect(source).toHaveValue(examples["饼图"]);
  await expect(view.getByRole("img", { name: /pie/ })).toBeVisible();
  await panel.getByRole("tab", { name: "Tab 1" }).click();
  await expect(source).toHaveValue(examples["流程图"]);
  await expect(view.getByText("125%")).toBeVisible();

  const unfinished = "# Notes\n~~~mermaid\nflowchart TD\nA[";
  await source.fill(unfinished);
  await select.selectOption({ label: "流程图" });
  await expect(source).toHaveValue(examples["流程图"]);
  await panel.getByRole("tab", { name: "Tab 1" }).click();
  await expect(source).toHaveValue(unfinished);
  await expect(view.locator(".status")).toContainText("渲染失败");
});

test("TUI flowchart supports scrolling, zoom, fit, fullscreen and exports", async ({ page, panel }) => {
  await page.setViewportSize({ width: 960, height: 640 });
  await panel.getByLabel("Mermaid 源码").fill(orderFlow);
  const canvas = panel.locator(".mermaid-canvas");
  await expect(canvas.locator("img")).toBeVisible();
  expect(await canvas.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  await panel.getByLabel("放大").click();
  await expect(panel.locator('[data-id="mermaid-scale"]')).toHaveText("125%");
  await panel.getByText("适应").click();
  expect(await canvas.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await panel.getByText("全屏").click();
  await expect(panel.getByText("退出全屏")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel.getByText("全屏", { exact: true })).toBeVisible();
  const original = await svgSize(canvas.locator("img"));
  for (const format of ["SVG", "PNG"]) {
    const { name, bytes } = await readDownload(panel.getByText("导出 " + format));
    expect(name).toBe("mermaid-1." + format.toLowerCase());
    if (format === "SVG") expect(bytes.toString().replace(/<[^>]+>/g, "")).toContain("确认订单并发放会员权益");
    else {
      expect(bytes.subarray(1, 4).toString()).toBe("PNG");
      // PNG IHDR stores the original dimensions regardless of viewer zoom.
      expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual(original);
    }
  }
});

test("errors preserve the last preview and tabs stay isolated", async ({ panel }) => {
  const view = panel.getByRole("tabpanel");
  const source = view.getByLabel("Mermaid 源码");
  await source.fill("graph LR\n A --> B");
  await expect(view.locator("img")).toBeVisible();
  await source.fill("flowchart TD\n A[");
  await expect(view.locator(".status")).toContainText("保留上次预览");
  await expect(view.locator("img")).toBeVisible();
  await panel.getByLabel("新建标签页").click();
  await expect(source).toHaveValue("");
  await panel.getByRole("tab", { name: "Tab 1" }).click();
  await expect(source).toHaveAttribute("aria-invalid", "true");
  await view.getByText("清空").click();
  await expect(view.locator("img")).toHaveCount(0);
});

test("wide diagrams start within the viewport and can zoom to native size", async ({ panel }) => {
  const chain = flowchartChain(50);
  await panel.getByLabel("Mermaid 源码").fill("flowchart LR\n" + chain);
  const image = panel.locator("img");
  await expect(image).toBeVisible();
  const [nativeWidth] = await svgSize(image);
  const viewport = await panel.locator(".mermaid-canvas").evaluate(el => el.clientWidth);
  expect(nativeWidth).toBeGreaterThan(viewport * 8);
  expect(await image.evaluate(el => el.clientWidth)).toBeLessThanOrEqual(viewport);
  for (let i = 0; i < 18; i++) await panel.getByLabel("放大").click();
  expect(await image.evaluate(el => el.clientWidth)).toBeGreaterThanOrEqual(nativeWidth);
});

test("external images report an offline error without making a request", async ({ page, panel }) => {
  const requests: string[] = [];
  await page.route("https://example.com/**", route => {
    requests.push(route.request().url());
    return route.abort();
  });
  await panel.getByLabel("Mermaid 源码").fill('flowchart TD\nA@{ img: "https://example.com/a.png" }');
  await expect(panel.locator(".status")).toContainText("不支持外部图片");
  await expect(panel.locator("figure")).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("repeated zoom keeps the same point centered on a later diagram", async ({ panel }) => {
  const block = markdown("flowchart TD\nA --> B --> C");
  await panel.getByLabel("Mermaid 源码").fill(Array(6).fill(block).join("\n"));
  const image = panel.locator(".mermaid-canvas img").nth(4);
  await expect(image).toBeVisible();
  await image.evaluate(el => el.scrollIntoView({ block: "center" }));
  for (let i = 0; i < 6; i++) await panel.getByLabel("放大").click();
  const offset = await image.evaluate(el => {
    const canvas = el.closest(".mermaid-canvas")!;
    const viewport = canvas.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2 - viewport.left - canvas.clientWidth / 2,
      y: rect.top + rect.height / 2 - viewport.top - canvas.clientHeight / 2,
    };
  });
  expect(Math.abs(offset.x)).toBeLessThan(10);
  expect(Math.abs(offset.y)).toBeLessThan(10);
});

test("Escape closes fullscreen after clicking or dragging the canvas", async ({ page, panel }) => {
  await panel.getByLabel("Mermaid 源码").fill(orderFlow);
  const canvas = panel.locator(".mermaid-canvas");
  await expect(canvas.locator("img")).toBeVisible();
  const fullscreen = panel.getByText("全屏", { exact: true });
  for (const drag of [false, true]) {
    await fullscreen.click();
    await canvas.hover();
    if (drag) {
      await page.mouse.down();
      await page.mouse.move(500, 180, { steps: 5 });
      await page.mouse.up();
      expect(await canvas.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    } else {
      await canvas.click();
    }
    await page.keyboard.press("Escape");
    await expect(fullscreen).toBeVisible();
  }
});

test("fit scales long diagrams below one percent without clipping", async ({ page, panel }) => {
  await page.setViewportSize({ width: 960, height: 640 });
  const chain = flowchartChain(220);
  const block = markdown(`flowchart TD\n${chain}`);
  await panel.getByLabel("Mermaid 源码").fill(Array(3).fill(block).join("\n"));
  const canvas = panel.locator(".mermaid-canvas");
  await expect(canvas.locator("img")).toHaveCount(3, { timeout: 15000 });
  await panel.getByText("适应").click();
  await expect.poll(() => canvas.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  const scale = panel.locator('[data-id="mermaid-scale"]');
  await expect(scale).toHaveText("<1%");
  await expect(canvas.locator("img").last()).toBeInViewport({ ratio: 0.99 });
  await panel.getByLabel("缩小").click();
  await expect(scale).toHaveText("<1%");
  await panel.getByLabel("放大").click();
  await expect(scale).toHaveText("1%");
});

test("missing icons warn by diagram number and keep both previews", async ({ panel }) => {
  const source = panel.getByLabel("Mermaid 源码");
  await source.fill(markdown("graph LR\nA --> B", 'flowchart TD\nA@{ icon: "fa:user" }'));
  await expect(panel.locator(".status")).toContainText(/图 2.*ICON_NOT_RENDERED/);
  await expect(panel.locator("img")).toHaveCount(2);
  await source.fill("graph LR\nA --> B");
  await expect(panel.locator(".status")).toHaveText("已渲染 1 张图");
});

for (const theme of ["dark", "github-dark"]) {
  test(`sequence diagrams use the effective background for ${theme} in preview and exports`, async ({ panel }) => {
    const diagram = "sequenceDiagram\nAlice->>Bob: hello";
    await panel.getByLabel("Mermaid 源码").fill(
      markdown(diagram, `---\nconfig:\n  theme: ${theme}\n---\n${diagram}`),
    );
    const pictures = panel.locator("img");
    await expect(pictures).toHaveCount(2);
    if (theme === "github-dark") {
      await expect(panel.locator(".status")).toContainText("THEME_UNAVAILABLE");
    }
    const { bytes: svg } = await readDownload(panel.getByText("导出 SVG").last());
    const preview = await pictures.last().evaluate((img: HTMLImageElement) => decodeURIComponent(img.src.split(",")[1]!));
    expect(svg.toString()).toBe(preview);

    const { bytes: png } = await readDownload(panel.getByText("导出 PNG").last());
    const [light, themed, exported] = await pictures.evaluateAll(async (images, base64) => {
      const file = new Image();
      file.src = "data:image/png;base64," + base64;
      await file.decode();
      const ctx = document.createElement("canvas").getContext("2d")!;
      return [...images, file].map(image => {
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, 1, 1);
        ctx.drawImage(image as HTMLImageElement, 0, 0);
        return ctx.getImageData(0, 0, 1, 1).data[0];
      });
    }, png.toString("base64"));
    expect(light).toBe(255);
    if (theme === "dark") expect(themed).toBeLessThan(100);
    else expect(themed).toBe(light);
    expect(exported).toBe(themed);
  });
}

test("horizontal pan keeps export actions visible for wide and narrow figures", async ({ page, panel }) => {
  await page.setViewportSize({ width: 960, height: 640 });
  const chain = flowchartChain(50);
  const canvas = panel.locator(".mermaid-canvas");
  await panel.getByLabel("Mermaid 源码").fill(
    markdown(`graph LR\n${chain}`, "graph LR\nA"),
  );
  await expect(canvas.locator("img")).toHaveCount(2);
  for (let i = 0; i < 6; i++) await panel.getByLabel("放大").click();
  for (const width of [960, 720]) {
    await page.setViewportSize({ width, height: 640 });
    await canvas.evaluate(el => el.scrollTo(el.scrollWidth, 0));
    expect(await canvas.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await expect.poll(() => canvas.evaluate(el => {
      const left = el.getBoundingClientRect().left;
      return [...el.querySelectorAll("button")].every(button => {
        const rect = button.getBoundingClientRect();
        return rect.left >= left - 1 && rect.right <= left + el.clientWidth + 1;
      });
    })).toBe(true);
  }
  const { name } = await readDownload(canvas.getByText("导出 SVG").first());
  expect(name).toBe("mermaid-1.svg");
});

test("fit falls back to readable width when captions fill the viewport", async ({ page, panel }) => {
  await page.setViewportSize({ width: 960, height: 640 });
  const block = markdown("graph LR\nA --> B");
  await panel.getByLabel("Mermaid 源码").fill(Array(14).fill(block).join("\n"));
  const canvas = panel.locator(".mermaid-canvas");
  await expect(canvas.locator("img")).toHaveCount(14);
  const first = canvas.locator("img").first();
  const initial = await first.evaluate(el => el.clientWidth);
  await panel.getByLabel("放大").click();
  await panel.getByText("适应").click();
  await expect.poll(() => first.evaluate(el => el.clientWidth)).toBe(initial);
  expect(await canvas.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  await page.setViewportSize({ width: 960, height: 1500 });
  await expect.poll(() => canvas.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
});

test("fullscreen isolates the editor and restores keyboard focus on exit", async ({ page, panel }) => {
  const source = panel.getByLabel("Mermaid 源码");
  await source.fill(orderFlow);
  await expect(panel.locator("img")).toBeVisible();
  const enter = panel.getByText("全屏", { exact: true });
  await enter.click();
  for (const key of ["Shift+Tab", "Tab"]) {
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press(key);
      const escaped = await page.evaluate(() => {
        const active = document.activeElement;
        if (active === document.body || active?.closest("dialog:modal")) return null;
        return active?.outerHTML.slice(0, 100);
      });
      expect(escaped).toBeNull();
    }
  }
  await page.keyboard.press("Escape");
  await expect(enter).toBeFocused();
  await expect(source).toHaveValue(orderFlow);
  await enter.click();
  await panel.getByText("退出全屏").click();
  await expect(enter).toBeFocused();
  await source.fill("graph LR\nA --> B");
  await expect(source).toBeFocused();
});

test("a hidden tab keeps only its latest render and clears stale errors", async ({ panel }) => {
  const source = panel.getByLabel("Mermaid 源码");
  await source.fill("graph LR\nA --> B");
  await expect(panel.locator("img")).toHaveCount(1);
  await source.fill(markdown("graph LR\nC --> D", "flowchart TD\nA["));
  await expect(panel.locator(".status")).toContainText("图 2 渲染失败");
  await expect(panel.locator("img")).toHaveCount(1);
  await source.fill(orderFlow);
  await source.fill("pie\n  \"ok\" : 10");
  await panel.getByLabel("新建标签页").click();
  await expect(panel.getByRole("tabpanel").locator("img")).toHaveCount(0);
  await expect(panel.locator("img")).toHaveAttribute("alt", /pie/);
  await panel.getByRole("tab", { name: "Tab 1" }).click();
  await expect(panel.getByRole("tabpanel").locator(".status")).toHaveText("已渲染 1 张图");
  await expect(panel.getByRole("img", { name: /pie/ })).toBeVisible();
});

test("fullscreen reports a failed update and unrelated Markdown clears the preview", async ({ page, panel }) => {
  const source = panel.getByLabel("Mermaid 源码");
  await source.fill("graph LR\nA --> B");
  await expect(panel.locator("img")).toBeVisible();
  await source.fill("flowchart TD\nA[");
  await panel.getByText("全屏", { exact: true }).click();
  const dialog = panel.getByRole("dialog");
  await expect(dialog.locator(".status")).toContainText("保留上次预览");
  await expect(dialog.locator("img")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await source.fill("~~~js\nhi\n~~~");
  await expect(panel.locator(".status")).toContainText("未找到");
  await expect(panel.locator("figure")).toHaveCount(0);
  await expect(source).not.toHaveAttribute("aria-invalid", "true");
});
