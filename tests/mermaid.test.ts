import { expect, test } from "bun:test";
import { render } from "mermaid";
import { diagramSources, examples } from "../src/tools/mermaid/mermaid-source";

for (const [name, code] of Object.entries(examples)) {
  test(`Mermaid renders ${name} as SVG`, async () => {
    const result = await render("diagram", code);
    expect(result.svg).toStartWith("<svg");
    expect(result.width).toBeGreaterThan(0);
    expect(result.height).toBeGreaterThan(0);
    expect(result.warnings).toEqual([]);
  });
}

test("extracts Markdown diagrams in order and ignores unrelated code", () => {
  const input = ["# Title", "```js", "test", "```", "  ```mermaid", "graph LR", "  ```",
    "text", "~~~Mermaid", "pie", "~~~"].join("\r\n");
  expect(diagramSources(input)).toEqual(["graph LR", "pie"]);
});

test("strips the terminal size warning without swallowing syntax errors", () => {
  const warning = "This Mermaid diagram exceeds the terminal renderer's size limits.";
  expect(diagramSources(warning + "\n  flowchart TD\n  A --> B")).toEqual(["flowchart TD\n  A --> B"]);
  expect(diagramSources("bad input")).toEqual(["bad input"]);
  expect(diagramSources("  ")).toEqual([]);
});

test("nested examples inside a Markdown code block are not rendered", () => {
  const markdown = "````markdown\n```mermaid\nexample\n```\n````\n~~~mermaid\ngraph LR\n~~~";
  expect(diagramSources(markdown)).toEqual(["graph LR"]);
});

test("an open Mermaid fence extends to the end of input", () => {
  const first = "graph LR\nA --> B";
  for (const fence of ["```", "~~~~", "````"]) {
    const input = "# Intro\n" + fence + "mermaid\n" + first;
    expect(diagramSources(input)).toEqual([first]);
  }
});

test("indented Markdown fences preserve YAML and diagram nesting", async () => {
  const code = "---\ntitle: Demo\n---\nflowchart TD\n  A --> B";
  const block = ["~~~mermaid", ...code.split("\n"), "~~~"].map(line => "  " + line).join("\r\n");
  for (const prefix of ["", "- Diagram\n"]) {
    const sources = diagramSources(prefix + block);
    expect(sources).toEqual([code]);
    expect((await render("diagram", sources[0]!)).svg).toContain("Demo");
  }
});

test("extracts Mermaid fences with metadata alongside plain diagrams", () => {
  const input = ['```mermaid title="订单流程"', "graph LR", "```",
    "~~~mermaid-extra", "skip", "~~~", "~~~Mermaid", "pie", "~~~"].join("\n");
  expect(diagramSources(input)).toEqual(["graph LR", "pie"]);
});

test("inline backticks do not swallow later diagrams or invalidate tilde fences", () => {
  const input = ["```inline```", "", "```mermaid", "graph LR", "```",
    '~~~mermaid title="`example`"', "pie", "~~~"].join("\n");
  expect(diagramSources(input)).toEqual(["graph LR", "pie"]);
});

test("extracts indented TUI output from an open Markdown block with CRLF", () => {
  const markdown = ["# Payment", "~~~js", "ignore()", "~~~", "  ````Mermaid title=Order",
    "  This Mermaid diagram exceeds the terminal renderer's size limits.",
    "  flowchart TD", "    A --> B"].join("\r\n");
  expect(diagramSources(markdown)).toEqual(["flowchart TD\n  A --> B"]);
});

test("a list marker can share a line with a Mermaid fence", () => {
  for (const marker of ["- ", "1. "]) {
    const pad = " ".repeat(marker.length);
    const markdown = [marker + "```mermaid", pad + "graph LR", pad + "A --> B", pad + "```",
      "", "```mermaid", "graph TD", "C --> D", "```"].join("\n");
    expect(diagramSources(markdown)).toEqual(["graph LR\nA --> B", "graph TD\nC --> D"]);
  }
});

test("standalone flowcharts retain invisible links", async () => {
  const code = "flowchart TD\nA\n~~~ B";
  expect((await render("invisible", code)).svg).toContain('data-id="B"');
  for (const prefix of ["", "%% comment\n", "---\ntitle: Links\n---\n"]) {
    const first = prefix + code;
    expect(diagramSources(first)).toEqual([first]);
  }
});

test("Markdown with only unrelated or empty fences yields no diagrams", () => {
  expect(diagramSources("~~~js\nhi\n~~~")).toEqual([]);
  expect(diagramSources("```mermaid\n\n```")).toEqual([]);
});
