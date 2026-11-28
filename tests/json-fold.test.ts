import { expect, test } from "bun:test";
import { jsonFoldRanges } from "../src/editor/json-fold";

test("fold offsets preserve nested containers, escaped strings and large numbers", () => {
  const text = '{"value":9007199254740993,"a":[{"s":"}\\\"["},[]]}';
  const [root] = jsonFoldRanges(text);
  expect(text.slice(root!.start, root!.end)).toBe(text);
  const array = root!.children[0]!;
  expect(array.children.map(range => text.slice(range.start, range.end))).toEqual(['{"s":"}\\\"["}', '[]']);
});

test("supports jq streams and scalars and rejects incomplete containers", () => {
  expect(jsonFoldRanges('{}\n[]\n1')).toHaveLength(2);
  expect(jsonFoldRanges('"[text]"')).toEqual([]);
  for (const text of ['{', '[}', '}', '{"a":[]']) expect(jsonFoldRanges(text)).toEqual([]);
});
