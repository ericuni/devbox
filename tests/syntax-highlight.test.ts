import { expect, test } from "bun:test";
import { highlightCode } from "../src/editor/syntax-highlight";

test("colors JSON strings, exact large numbers and literals without interpreting HTML", () => {
  const html = highlightCode('{"name":"<script>&中文","id":7355717987237740595,"ok":true,"empty":null}', "json");
  expect(html).toContain('class="hljs-string"');
  expect(html).toContain('<span class="hljs-number">7355717987237740595</span>');
  expect(html).toContain('class="hljs-literal"');
  expect(html).toContain('>true</span>');
  expect(html).toContain('&lt;script&gt;&amp;中文');
  expect(html).not.toContain('<script>');
});

test("supports YAML and incomplete editor input", () => {
  expect(highlightCode('name: hello\nactive: true\ncount: 12\n# note', "yaml")).toContain('class="hljs-comment"');
  expect(highlightCode('{"name": "unfinished', "json")).toContain('unfinished');
  expect(highlightCode('', "json")).toBe('');
});
