import { test as base, expect } from "@playwright/test";

declare global {
  interface Window {
    snapshotWorkspace?: () => string;
    testBridge: {
      queries: { source: string; query: string; resolve: (value: string) => void; reject: (error: Error) => void }[];
      copied: string[];
      failCopy: boolean;
      reads: { resolve: (value: string) => void; reject: (error: Error) => void }[];
    };
  }
}

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.clock.install({ time: new Date("2026-11-06T00:00:00Z") });
    await page.addInitScript(() => {
      window.testBridge = { queries: [], copied: [], failCopy: false, reads: [] };
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            if (window.testBridge.failCopy) throw new Error("Clipboard unavailable");
            window.testBridge.copied.push(text);
          },
          readText: () => new Promise<string>((resolve, reject) => window.testBridge.reads.push({ resolve, reject })),
        },
      });
    });
    await page.route("**/src/mygo.ts", route => route.fulfill({
      contentType: "application/javascript",
      body: `
        export const DefaultService = {
          loadWorkspace: async () => sessionStorage.getItem("workspace") ?? "",
          info: async () => ({ os: "test", arch: "test", goVersion: "test" })
        };
        export const JSONTool = {
          query: (source, query) => new Promise((resolve, reject) => {
            window.testBridge.queries.push({ source, query, resolve, reject });
          })
        };
      `,
    }));
    await page.goto("/");
    await expect(page.locator("#info")).toContainText("test/test");
    await use(page);
    expect(errors, "No uncaught browser errors").toEqual([]);
  },
});

export { expect };
