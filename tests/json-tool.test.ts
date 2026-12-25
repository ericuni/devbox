import { afterEach, expect, mock, spyOn, test } from "bun:test";

import { JSONTool } from "../src/mygo";
import { initJSONTool } from "../src/tools/json/json-tool";
import * as jsonPath from "../src/lib/json/json-path";

class Element extends EventTarget {
  value = "";
  checked = false;
  textContent = "";
  selectionStart = 0;
  classList = { add() {}, remove() {} };
}

function instance() {
  const elements = new Map<string, Element>();
  for (const id of ["source", "source-label", "proto", "result", "sort", "nested", "query", "status", "form", "reset", "path", "path-copy", "value-copy", "path-feedback"]) {
    elements.set(`[data-id="json-${id}"]`, new Element());
  }
  const get = (id: string) => elements.get(`[data-id="json-${id}"]`)!;
  const dispose = initJSONTool({ querySelector: (selector: string) => elements.get(selector) } as unknown as HTMLElement);
  return { get, dispose };
}

function mockQueries() {
  const pending: { args: [string, string]; resolve: (value: string) => void; reject: (error: Error) => void }[] = [];
  spyOn(JSONTool, "query").mockImplementation((...args) =>
    new Promise<string>((resolve, reject) => pending.push({ args, resolve, reject })));
  return pending;
}

afterEach(() => mock.restore());
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

test("creates the path resolver on first selection using the rendered snapshot and reuses it", () => {
  const create = spyOn(jsonPath, "createJSONSelectionResolver");
  const { get, dispose } = instance();
  try {
    const source = JSON.stringify({ data: '{"a":1,"b":2}' });
    get("source").value = source;
    get("form").dispatchEvent(new Event("submit"));
    get("nested").checked = true;
    get("nested").dispatchEvent(new Event("change"));
    const output = get("result").value;
    expect(create).not.toHaveBeenCalled();

    // Change controls without rendering to verify that selection uses the saved snapshot.
    get("source").value = '{"other":3}';
    get("nested").checked = false;
    get("result").selectionStart = output.indexOf('"a"');
    get("result").dispatchEvent(new Event("select"));
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenLastCalledWith(source, output, true);
    expect(get("path").value).toBe(".data | fromjson | .a");
    get("result").selectionStart = output.indexOf('"b"');
    get("result").dispatchEvent(new Event("select"));
    expect(create).toHaveBeenCalledTimes(1);
    expect(get("path").value).toBe(".data | fromjson | .b");

    get("form").dispatchEvent(new Event("submit"));
    expect(create).toHaveBeenCalledTimes(1);
    expect(get("path").value).toBe("");
    const nextOutput = get("result").value;
    get("result").selectionStart = nextOutput.indexOf('"other"');
    get("result").dispatchEvent(new Event("select"));
    expect(create).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenLastCalledWith('{"other":3}', nextOutput, false);
    expect(get("path").value).toBe(".other");
  } finally {
    dispose();
  }
});

test("discards unconsumed path snapshots during edits, queries, invalid input and disposal", async () => {
  const create = spyOn(jsonPath, "createJSONSelectionResolver");
  const pending = mockQueries();
  const { get, dispose } = instance();
  const renderSource = () => {
    get("source").value = '{"a":1}';
    get("form").dispatchEvent(new Event("submit"));
    get("result").selectionStart = get("result").value.indexOf('"a"');
  };
  const select = () => {
    get("result").dispatchEvent(new Event("select"));
    expect(create).not.toHaveBeenCalled();
    expect(get("path").value).toBe("");
  };
  try {
    renderSource();
    get("source").dispatchEvent(new Event("input"));
    select();
    renderSource();
    get("query").value = ".";
    get("form").dispatchEvent(new Event("submit"));
    select();
    pending[0]!.resolve('{"a":1}');
    await flush();
    select();
    get("query").value = "";
    for (const source of ["{", ""]) {
      renderSource();
      get("source").value = source;
      get("form").dispatchEvent(new Event("submit"));
      select();
    }
    renderSource();
    dispose();
    select();
  } finally {
    dispose();
  }
});

test("deduplicates selection events and resets the offset when output changes", () => {
  const create = jsonPath.createJSONSelectionResolver;
  const resolvers: ReturnType<typeof mock>[] = [];
  spyOn(jsonPath, "createJSONSelectionResolver").mockImplementation((...args) => {
    const resolve = mock(create(...args));
    resolvers.push(resolve);
    return resolve;
  });
  const { get, dispose } = instance();
  get("source").value = '{"a":1,"b":2}';
  get("form").dispatchEvent(new Event("submit"));
  const result = get("result");
  result.selectionStart = result.value.indexOf('"a"');
  for (const event of ["select", "click", "keyup"]) result.dispatchEvent(new Event(event));
  result.dispatchEvent(new CustomEvent("json-select-offset", { detail: result.selectionStart }));
  expect(resolvers[0]).toHaveBeenCalledTimes(1);
  expect(get("path").value).toBe(".a");
  result.selectionStart = result.value.indexOf('"b"');
  result.dispatchEvent(new Event("select"));
  expect(resolvers[0]).toHaveBeenCalledTimes(2);
  expect(get("path").value).toBe(".b");
  get("source").value = '{"a":1,"c":2}';
  get("form").dispatchEvent(new Event("submit"));
  expect(get("path").value).toBe("");
  result.dispatchEvent(new Event("select"));
  expect(resolvers[1]).toHaveBeenCalledTimes(1);
  expect(get("path").value).toBe(".c");
  dispose();
});

test("local formatting and reversible options do not call Go; jq ignores stale responses", async () => {
  const pending = mockQueries();
  const { get, dispose } = instance();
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
  dispose();
});

test("tab instances isolate options and pending queries, and disposal ignores late results", async () => {
  const pending = mockQueries();
  const a = instance(), b = instance();
  a.get("source").value = '{"a":1}';
  b.get("source").value = '{"b":2}';
  a.get("query").value = '.a';
  a.get("form").dispatchEvent(new Event("submit"));
  b.get("form").dispatchEvent(new Event("submit"));
  expect(b.get("result").value).toContain('"b": 2');
  pending[0]!.resolve('1');
  await flush();
  expect(a.get("result").value).toBe('1');
  expect(b.get("query").value).toBe('');
  expect(b.get("result").value).toContain('"b": 2');
  a.get("form").dispatchEvent(new Event("submit"));
  a.dispose();
  pending[1]!.resolve('late');
  await flush();
  expect(a.get("result").value).toBe('');
  expect(b.get("result").value).toContain('"b": 2');
  b.dispose();
});

test("jq receives converted Proto after nested expansion, with exact integers", async () => {
  const pending = mockQueries();
  const { get, dispose } = instance();
  try {
    const source = 'params:\'{"id":3853832839514685587}\'';
    get("source").value = source;
    get("query").value = ".params.id";
    get("nested").checked = true;
    get("proto").checked = true;
    get("proto").dispatchEvent(new Event("change"));
    expect(pending[0]!.args).toEqual(['{\n  "params": {\n    "id": 3853832839514685587\n  }\n}', ".params.id"]);
    pending[0]!.resolve("3853832839514685587");
    await flush();
    expect(get("result").value).toBe("3853832839514685587");
    expect(get("source").value).toBe(source);
  } finally {
    dispose();
  }
});
