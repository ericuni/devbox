import { expect, test } from "bun:test";
import { findMatches } from "../src/editor/text-search";
import { setEditorValue } from "../src/editor/editor-value";

test("searches literal, case-sensitive strings without regex interpretation", () => {
  expect(findMatches('a.b aXb a.b A.B', 'a.b')).toEqual([0, 8]);
  expect(findMatches('[x] .* [x]', '[x]')).toEqual([0, 7]);
  expect(findMatches('aaaa', 'aa')).toEqual([0, 2]);
});

test("supports Unicode and multiline searches and handles no matches", () => {
  expect(findMatches('中文 中文', '中文')).toEqual([0, 3]);
  expect(findMatches('a\nb\na\nb', 'a\nb')).toEqual([0, 4]);
  expect(findMatches('hello', '')).toEqual([]);
  expect(findMatches('hello', 'missing')).toEqual([]);
});

test("programmatic output updates refresh search without simulating user edits", () => {
  const editor = Object.assign(new EventTarget(), { value: 'old' });
  let updated = '', inputCount = 0;
  editor.addEventListener('editor-update', () => { updated = editor.value; });
  editor.addEventListener('input', () => { inputCount++; });
  setEditorValue(editor as unknown as HTMLTextAreaElement, 'new result');
  expect(updated).toBe('new result');
  expect(inputCount).toBe(0);
});
