import { expect, test } from "bun:test";
import { jsonFoldRanges } from "../src/editor/json-fold";

test("fold offsets preserve nested containers, escaped strings and large numbers", () => {
  const text = '{"value":9007199254740993,"a":[{"s":"}\\\"["},[]]}';
  const slices = jsonFoldRanges(text).map(({ start, end }) => text.slice(start, end));
  expect(slices).toEqual([text, '[{"s":"}\\\"["},[]]', '{"s":"}\\\"["}', '[]']);
});

test("keeps outer ranges first when multiple containers start on one line", () => {
  const text = '[{\n  "a": 1\n}]\n[]';
  expect(jsonFoldRanges(text)).toEqual([
    { start: 0, end: 14 },
    { start: 1, end: 13 },
    { start: 15, end: 17 },
  ]);
});

test("supports jq streams and scalars and rejects incomplete containers", () => {
  expect(jsonFoldRanges('{}\n[]\n1')).toHaveLength(2);
  expect(jsonFoldRanges('"[text]"')).toEqual([]);
  for (const text of ['{', '[}', '}', '{"a":[]']) expect(jsonFoldRanges(text)).toEqual([]);
});
