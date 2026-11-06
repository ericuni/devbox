import { expect, test } from "bun:test";
import { diffParts, urlDifferences } from "../src/tools/diff/diff-details";

test("highlights only inserted and removed characters and preserves both inputs", () => {
  const before = '标题: 买满100元, 返10金币 😀';
  const after = '标题: 买满200元, 返20金币 🎉';
  const parts = diffParts(before, after);
  expect(parts.left.map(p => p.text).join('')).toBe(before);
  expect(parts.right.map(p => p.text).join('')).toBe(after);
  expect(parts.left.filter(p => p.kind).map(p => p.text).join('')).toBe('11😀');
  expect(parts.right.filter(p => p.kind).map(p => p.text).join('')).toBe('22🎉');
  expect(diffParts(undefined, 'null').right).toEqual([{ text: 'null', kind: 'added' }]);
  expect(diffParts('""', undefined).left).toEqual([{ text: '""', kind: 'removed' }]);
});

test("large unrelated values retain their full text when detailed diff is bounded", () => {
  const a = 'a'.repeat(5000), b = 'b'.repeat(5000);
  expect(diffParts(a, b)).toEqual({left: [{text:a, kind:'removed'}], right: [{text:b, kind:'added'}]});
});

test("compares URL components and decoded query values without losing duplicates or empty values", () => {
  const a = JSON.stringify('https://old.example/a?tag=one&tag=two&empty=&remove=x&name=%E4%B8%AD%E6%96%87#old');
  const b = JSON.stringify('http://new.example:8080/b?name=中文&tag=one&tag=three&empty=&add=y#new');
  const rows = urlDifferences(a, b)!;
  expect(rows.find(r => r.name === 'host')).toEqual({name:'host',left:'old.example',right:'new.example:8080'});
  expect(rows.find(r => r.name === 'path')?.right).toBe('/b');
  expect(rows.find(r => r.name === 'query["tag"]')?.right).toBe('["one","three"]');
  expect(rows.find(r => r.name === 'query["empty"]')?.left).toBe('[""]');
  expect(rows.find(r => r.name === 'query["remove"]')?.right).toBeUndefined();
  expect(rows.find(r => r.name === 'query["add"]')?.left).toBeUndefined();
  expect(rows.find(r => r.name === 'query["name"]')?.left).toBe('["中文"]');
  expect(rows.find(r => r.name === 'hash')?.right).toBe('#new');
});

test("query ordering and encoding remain visible in full diff but do not change decoded parameter values", () => {
  const a = JSON.stringify('https://example.com/?a=hello%20world&b=2');
  const b = JSON.stringify('https://example.com/?b=2&a=hello+world');
  expect(urlDifferences(a,b)!.every(r => r.left === r.right)).toBe(true);
  expect(diffParts(a,b).left.some(p => p.kind === 'removed')).toBe(true);
});

test("does not mistake ordinary strings, objects or invalid URLs for URLs", () => {
  for (const value of ['123', '{}', '"plain text"', '"https://"', '"/relative"', undefined]) {
    expect(urlDifferences(value, '"https://example.com"')).toBeUndefined();
  }
  expect(urlDifferences('"app://open/item?id=1"', '"app://open/item?id=2"')).toBeDefined();
});
