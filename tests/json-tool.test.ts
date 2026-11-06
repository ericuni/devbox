import { expect, mock, test } from "bun:test";

class Element extends EventTarget {
  value = "";
  checked = false;
  textContent = "";
  classList = { add() {}, remove() {} };
}
const elements = new Map<string, Element>();
for (const id of ["source", "result", "sort", "nested", "query", "status", "form", "reset"]) {
  elements.set(`[data-id="json-${id}"]`, new Element());
}
const get = (id: string) => elements.get(`[data-id="json-${id}"]`)!;
const pending: { args: unknown[]; resolve: (value: string) => void; reject: (error: Error) => void }[] = [];
mock.module("../src/mygo", () => ({
  JSONTool: { query: (...args: unknown[]) => new Promise<string>((resolve, reject) => pending.push({ args, resolve, reject })) },
}));
const { initJSONTool } = await import("../src/tools/json/json-tool");
initJSONTool({ querySelector: (selector: string) => elements.get(selector) } as unknown as HTMLElement);
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

test("local formatting and reversible options do not call Go; jq ignores stale responses", async () => {
  const originalSource = '{"z":9007199254740993,"a":"[]"}';
  get("source").value = originalSource;
  get("form").dispatchEvent(new Event("submit", { cancelable: true }));
  const original = get("result").value;
  expect(original).toContain("9007199254740993");
  expect(pending).toHaveLength(0);

  get("sort").checked = true;
  get("sort").dispatchEvent(new Event("change"));
  expect(get("result").value.indexOf('"a"')).toBeLessThan(get("result").value.indexOf('"z"'));
  get("sort").checked = false;
  get("sort").dispatchEvent(new Event("change"));
  expect(get("result").value).toBe(original);
  get("nested").checked = true;
  get("nested").dispatchEvent(new Event("change"));
  expect(get("result").value).toContain('"a": []');
  get("nested").checked = false;
  get("nested").dispatchEvent(new Event("change"));
  expect(get("result").value).toBe(original);
  expect(pending).toHaveLength(0);

  get("query").value = ".a";
  get("nested").checked = true;
  get("form").dispatchEvent(new Event("submit", { cancelable: true }));
  expect(pending[0]!.args).toEqual(['{\n  "z": 9007199254740993,\n  "a": []\n}', ".a"]);
  get("nested").checked = false;
  get("nested").dispatchEvent(new Event("change"));
  expect(pending[1]!.args).toEqual([original, ".a"]);
  pending[1]!.resolve('"[]"');
  await flush();
  pending[0]!.resolve("stale");
  await flush();
  expect(get("result").value).toBe('"[]"');

  get("sort").checked = true;
  get("sort").dispatchEvent(new Event("change"));
  get("reset").dispatchEvent(new Event("click"));
  expect(get("result").value).toBe(original);
  expect(get("query").value).toBe("");
  expect(get("sort").checked).toBe(false);
  expect(get("nested").checked).toBe(false);
  pending[2]!.reject(new Error("stale error"));
  await flush();
  expect(get("result").value).toBe(original);
  expect(get("source").value).toBe(originalSource);

  get("query").value = ".";
  get("form").dispatchEvent(new Event("submit", { cancelable: true }));
  pending[3]!.reject(new Error("query failed"));
  await flush();
  expect(get("result").value).toBe("");
  expect(get("status").textContent).toContain("query failed");
  get("source").value = "{";
  get("form").dispatchEvent(new Event("submit", { cancelable: true }));
  expect(get("status").textContent).toContain("JSON 无效");
  expect(pending).toHaveLength(4);
});

test("tab instances isolate options and pending queries, and disposal ignores late results", async () => {
  function instance() {
    const fields = new Map<string, Element>();
    for (const id of ["source", "result", "sort", "nested", "query", "status", "form", "reset"]) fields.set(`[data-id="json-${id}"]`, new Element());
    const dispose = initJSONTool({ querySelector: (selector: string) => fields.get(selector) } as unknown as HTMLElement);
    return { get: (id: string) => fields.get(`[data-id="json-${id}"]`)!, dispose };
  }
  const a = instance(), b = instance();
  a.get("source").value = '{"a":1}';
  b.get("source").value = '{"b":2}';
  a.get("query").value = '.a';
  const index = pending.length;
  a.get("form").dispatchEvent(new Event("submit"));
  b.get("form").dispatchEvent(new Event("submit"));
  expect(b.get("result").value).toContain('"b": 2');
  pending[index]!.resolve('1');
  await flush();
  expect(a.get("result").value).toBe('1');
  expect(b.get("query").value).toBe('');
  expect(b.get("result").value).toContain('"b": 2');
  a.get("form").dispatchEvent(new Event("submit"));
  a.dispose();
  pending[index + 1]!.resolve('late');
  await flush();
  expect(a.get("result").value).toBe('');
  expect(b.get("result").value).toContain('"b": 2');
  b.dispose();
});
