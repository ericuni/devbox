import { expect, test } from "bun:test";
import { diffJSON } from "../src/tools/diff/json-diff";

test("ignores formatting, key order and equivalent string escapes", () => {
  expect(diffJSON('{"a":"a","b":1}', '{ "b": 1, "a": "\\u0061" }').differences).toEqual([]);
});

test("reports additions, removals, changes and distinguishes missing from null", () => {
  expect(diffJSON('{"removed":null,"value":1,"same":false}', '{"added":null,"value":"1","same":false}').differences).toEqual([
    { kind: "removed", path: ".removed", left: "null", right: undefined },
    { kind: "changed", path: ".value", left: "1", right: '"1"' },
    { kind: "added", path: ".added", left: undefined, right: "null" },
  ]);
});

test("compares arrays by index and reports root type changes", () => {
  expect(diffJSON('[1,2]', '[2,1,3]').differences.map(d => [d.kind, d.path])).toEqual([
    ["changed", ".[0]"], ["changed", ".[1]"], ["added", ".[2]"],
  ]);
  expect(diffJSON('[]', '{}').differences).toEqual([{ kind: "changed", path: ".", left: "[]", right: "{}" }]);
  expect(diffJSON('null', 'null').differences).toEqual([]);
});

test("compares decimal numbers exactly without precision loss", () => {
  for (const [left, right] of [['1', '1.00'], ['1e400', '10e399'], ['-0', '0'], ['123e-2', '1.23'], ['-1e-10', '-0.0000000001']]) {
    expect(diffJSON(left!, right!).differences).toEqual([]);
  }
  for (const [left, right] of [['9007199254740992', '9007199254740993'], ['1.00000000000000001', '1.00000000000000002'], ['1e400', '2e400']]) {
    expect(diffJSON(left!, right!).differences).toHaveLength(1);
  }
});

test("recursively parses nested JSON strings and restores when unchecked", () => {
  const left = JSON.stringify({ data: JSON.stringify({ list: '[{"value":1}]' }) });
  const right = JSON.stringify({ data: { list: [{ value: 2 }] } });
  const original = diffJSON(left, right);
  expect(original.differences[0]!.path).toBe('.data');
  expect(diffJSON(left, right, true).differences).toEqual([{ kind: "changed", path: ".data.list[0].value", left: "1", right: "2" }]);
  expect(diffJSON(left, right, false)).toEqual(original);
  expect(diffJSON('{"a":"{}"}', '{"a":{}}', true).differences).toEqual([]);
  expect(diffJSON('"123"', '123', true).differences).toHaveLength(1);
  expect(diffJSON('"{bad}"', '"{bad}"', true).differences).toEqual([]);
});

test("quotes special jq keys and handles prototype names", () => {
  expect(diffJSON('{"a/b":{"~":1},"__proto__":1,"":0}', '{"a/b":{"~":2},"__proto__":2,"":1}').differences.map(d => d.path)).toEqual(['.["a/b"]["~"]', '.__proto__', '.[""]']);
});

test("invalid input identifies side and rejects ambiguous duplicate keys", () => {
  expect(() => diffJSON('{', '{}')).toThrow('左侧 JSON');
  expect(() => diffJSON('{}', '{')).toThrow('右侧 JSON');
  expect(() => diffJSON('{"a":1,"a":2}', '{}')).toThrow('重复键');
  expect(() => diffJSON('{}', '{"added":{"a":1,"a":2}}')).toThrow('重复键');
  expect(() => diffJSON('[]', '[1,]')).toThrow();
});

test("limits rendered differences and reports truncation accurately", () => {
  const thousand = JSON.stringify(Array(1000).fill(0));
  expect(diffJSON('[]', thousand).truncated).toBe(false);
  const result = diffJSON('[]', JSON.stringify(Array(1001).fill(0)));
  expect(result.truncated).toBe(true);
  expect(result.differences).toHaveLength(1000);
});

test("formats each side independently of its original nesting depth", () => {
  const left = '{"outer":{"value":{"x":123,"items":[1,2]}}}';
  const right = '{"outer":{"value":[{"y":9007199254740993}]}}';
  const expectedLeft = '{\n  "x": 123,\n  "items": [\n    1,\n    2\n  ]\n}';
  const expectedRight = '[\n  {\n    "y": 9007199254740993\n  }\n]';
  expect(diffJSON(left, right).differences[0]).toEqual({
    kind: "changed", path: ".outer.value", left: expectedLeft, right: expectedRight,
  });
  expect(diffJSON(left, '{"outer":{}}').differences[0]!.left).toBe(expectedLeft);
  expect(diffJSON('{"outer":{}}', right).differences[0]!.right).toBe(expectedRight);
});

test("uses jq paths for identifiers, arrays and escaped object keys", () => {
  const value = { users: [{ name: "Alice" }], "0": 1, 'a"b': 2, "a.b": 3, "line\nbreak": 4, "中文": 5 };
  const changed = { users: [{ name: "Bob" }], "0": 2, 'a"b': 3, "a.b": 4, "line\nbreak": 5, "中文": 6 };
  expect(diffJSON(JSON.stringify(value), JSON.stringify(changed)).differences.map(d => d.path)).toEqual([
    '.["0"]', '.users[0].name', '.["a\\"b"]', '.["a.b"]', '.["line\\nbreak"]', '.["中文"]',
  ]);
});

test("validates identical embedded documents before skipping matching subtrees", () => {
  const source = JSON.stringify({ list: [' {"id":1,"id":2}'] });
  expect(diffJSON(source, source).differences).toEqual([]);
  expect(() => diffJSON(source, source, true)).toThrow("重复键");
});

test("renders a removed embedded subtree with its own source offsets and exact numbers", () => {
  const inner = '{"data":"[9007199254740993]"}';
  const source = JSON.stringify({ list: [inner] });
  expect(diffJSON(source, '{"list":[]}', true).differences).toEqual([{
    kind: "removed", path: ".list[0]", left: '{\n  "data": [\n    9007199254740993\n  ]\n}', right: undefined,
  }]);
});
