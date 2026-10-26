import { expect, test } from "bun:test";
import { diffJSON } from "../src/json-diff";

test("ignores formatting, key order and equivalent string escapes", () => {
  expect(diffJSON('{"a":"a","b":1}', '{ "b": 1, "a": "\\u0061" }').differences).toEqual([]);
});

test("reports additions, removals, changes and distinguishes missing from null", () => {
  expect(diffJSON('{"removed":null,"value":1,"same":false}', '{"added":null,"value":"1","same":false}').differences).toEqual([
    { kind: "removed", path: "/removed", left: "null", right: undefined },
    { kind: "changed", path: "/value", left: "1", right: '"1"' },
    { kind: "added", path: "/added", left: undefined, right: "null" },
  ]);
});

test("compares arrays by index and reports root type changes", () => {
  expect(diffJSON('[1,2]', '[2,1,3]').differences.map(d => [d.kind, d.path])).toEqual([
    ["changed", "/0"], ["changed", "/1"], ["added", "/2"],
  ]);
  expect(diffJSON('[]', '{}').differences).toEqual([{ kind: "changed", path: "", left: "[]", right: "{}" }]);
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
  expect(original.differences[0]!.path).toBe('/data');
  expect(diffJSON(left, right, true).differences).toEqual([{ kind: "changed", path: "/data/list/0/value", left: "1", right: "2" }]);
  expect(diffJSON(left, right, false)).toEqual(original);
  expect(diffJSON('{"a":"{}"}', '{"a":{}}', true).differences).toEqual([]);
  expect(diffJSON('"123"', '123', true).differences).toHaveLength(1);
  expect(diffJSON('"{bad}"', '"{bad}"', true).differences).toEqual([]);
});

test("escapes JSON Pointer keys and handles prototype names", () => {
  expect(diffJSON('{"a/b":{"~":1},"__proto__":1,"":0}', '{"a/b":{"~":2},"__proto__":2,"":1}').differences.map(d => d.path)).toEqual(['/a~1b/~0', '/__proto__', '/']);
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
