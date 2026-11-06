import { expect, test } from "bun:test";
import { formatJSON } from "../src/tools/json/json-format";

test("preserves numeric literals, duplicate keys and integer-like key order", () => {
  const input = '{"z":9007199254740993,"10":1.2300,"2":1e400,"a":-0,"a":1}';
  expect(formatJSON(input)).toBe('{\n  "z": 9007199254740993,\n  "10": 1.2300,\n  "2": 1e400,\n  "a": -0,\n  "a": 1\n}');
  expect(formatJSON('{"2":2,"10":10,"1":1}', true)).toBe('{\n  "1": 1,\n  "10": 10,\n  "2": 2\n}');
});

test("recursively sorts objects without reordering arrays, restores original options", () => {
  const input = '{"z":0,"a":[{"z":2,"a":1},3,1]}';
  const original = formatJSON(input);
  expect(formatJSON(input, true)).toBe('{\n  "a": [\n    {\n      "a": 1,\n      "z": 2\n    },\n    3,\n    1\n  ],\n  "z": 0\n}');
  expect(formatJSON(input)).toBe(original);
});

test("recursively expands only valid object/array strings and preserves inner numbers", () => {
  const inner = '{"z":9007199254740993,"a":"[3,1]"}';
  const source = JSON.stringify({ data: inner, text: "123", broken: "{oops}", bool: "true", nil: "null" });
  const expanded = formatJSON(source, true, true);
  expect(expanded).toContain('"z": 9007199254740993');
  expect(expanded).toContain('"a": [\n      3,\n      1\n    ]');
  expect(expanded).toContain('"text": "123"');
  expect(expanded).toContain('"broken": "{oops}"');
  expect(expanded).toContain('"bool": "true"');
  expect(expanded).toContain('"nil": "null"');
  expect(formatJSON(source)).toContain(JSON.stringify(inner));
  expect(formatJSON(JSON.stringify('["{\\"a\\":1}"]'), false, true)).toBe('[\n  {\n    "a": 1\n  }\n]');
});

test("handles escaped keys and prototype names as JSON data", () => {
  const input = '{"__proto__":1,"\\u0061":2,"b":3}';
  expect(formatJSON(input, true)).toBe('{\n  "__proto__": 1,\n  "\\u0061": 2,\n  "b": 3\n}');
});

for (const source of ["", "{", "{} {}", "[1,]", '{"a":1,}', '{/* hi */"a":1}', "01", "+1", "NaN", "undefined", '"\\x20"']) {
  test(`rejects invalid JSON: ${source}`, () => expect(() => formatJSON(source)).toThrow());
}

for (const source of ["null", "true", "false", '"hello"', "[]", "{}", "-1.2e-3"]) {
  test(`supports top-level value: ${source}`, () => expect(formatJSON(source)).toBe(source));
}

test("limits depth including expanded strings", () => {
  expect(() => formatJSON("[".repeat(258) + "0" + "]".repeat(258))).toThrow("256");
  const nested = JSON.stringify("[0]");
  expect(() => formatJSON("[".repeat(256) + nested + "]".repeat(256), false, true)).toThrow("256");
});
