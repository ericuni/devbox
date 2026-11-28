import { createScanner, SyntaxKind } from "jsonc-parser";
import { highlightCode } from "./syntax-highlight";

export interface FoldRange { start: number; end: number; children: FoldRange[] }

// Scan source offsets to preserve number precision and multiple jq results.
export function jsonFoldRanges(text: string): FoldRange[] {
  const roots: FoldRange[] = [];
  const stack: { kind: SyntaxKind; range: FoldRange }[] = [];
  const scanner = createScanner(text, true);
  for (let token = scanner.scan(); token !== SyntaxKind.EOF; token = scanner.scan()) {
    if (scanner.getTokenError()) return [];
    if (token === SyntaxKind.OpenBraceToken || token === SyntaxKind.OpenBracketToken) {
      const range = { start: scanner.getTokenOffset(), end: 0, children: [] };
      (stack.at(-1)?.range.children ?? roots).push(range);
      stack.push({ kind: token, range });
    } else if (token === SyntaxKind.CloseBraceToken || token === SyntaxKind.CloseBracketToken) {
      const entry = stack.pop();
      if (!entry || (entry.kind === SyntaxKind.OpenBraceToken) !== (token === SyntaxKind.CloseBraceToken)) return [];
      entry.range.end = scanner.getTokenOffset() + 1;
    }
  }
  return stack.length ? [] : roots;
}

export function initJSONFold(textarea: HTMLTextAreaElement, surface: HTMLElement) {
  const view = document.createElement("div");
  view.className = "json-fold-view";
  view.setAttribute("aria-label", "JSON 结果");
  view.tabIndex = 0;
  const spacer = document.createElement("div");
  const lines = document.createElement("div");
  lines.className = "json-fold-lines";
  view.append(spacer, lines);
  surface.append(view);
  surface.classList.add("folding");
  const collapsed = new Set<number>();
  let sourceLines: string[] = [];
  let offsets: number[] = [];
  let ranges = new Map<number, FoldRange>();
  let rows: { number: number; text: string; range?: FoldRange }[] = [];
  const lineHeight = 16;

  function lineAt(offset: number) {
    let low = 0, high = offsets.length;
    while (low + 1 < high) {
      const middle = (low + high) >>> 1;
      if (offsets[middle]! <= offset) low = middle;
      else high = middle;
    }
    return low;
  }
  function paint() {
    const first = Math.max(0, Math.floor(view.scrollTop / lineHeight) - 8);
    const end = Math.min(rows.length, first + Math.ceil(view.clientHeight / lineHeight) + 16);
    lines.style.top = `${first * lineHeight}px`;
    lines.replaceChildren();
    for (let index = first; index < end; index++) {
      const row = rows[index]!;
      const line = document.createElement("div");
      line.className = "json-fold-line";
      const gutter = document.createElement("span");
      gutter.className = "json-fold-gutter";
      const number = document.createElement("span");
      number.textContent = String(row.number);
      gutter.append(number);
      if (row.range) {
        const range = row.range;
        const button = document.createElement("button");
        button.type = "button";
        const closed = collapsed.has(range.start);
        button.textContent = closed ? "▸" : "▾";
        button.setAttribute("aria-label", `${closed ? "展开" : "折叠"}第 ${row.number} 行`);
        button.setAttribute("aria-expanded", String(!closed));
        button.addEventListener("click", () => {
          if (closed) collapsed.delete(range.start);
          else collapsed.add(range.start);
          project();
          lines.querySelector<HTMLButtonElement>(`[aria-label="${closed ? "折叠" : "展开"}第 ${row.number} 行"]`)?.focus({ preventScroll: true });
        });
        gutter.append(button);
      }
      const code = document.createElement("span");
      code.className = "json-fold-code";
      code.innerHTML = highlightCode(row.text, "json");
      line.append(gutter, code);
      lines.append(line);
    }
  }
  function project() {
    rows = [];
    for (let index = 0; index < sourceLines.length; index++) {
      const range = ranges.get(index);
      let text = sourceLines[index]!;
      const number = index + 1;
      if (range && collapsed.has(range.start)) {
        const closingLine = lineAt(range.end - 1);
        text = text.slice(0, range.start - offsets[index]! + 1) + " … " + sourceLines[closingLine]!.slice(range.end - 1 - offsets[closingLine]!);
        index = closingLine;
      }
      rows.push({ number, text, range });
    }
    spacer.style.height = `${rows.length * lineHeight}px`;
    paint();
  }
  function refresh() {
    collapsed.clear();
    sourceLines = textarea.value.split("\n");
    offsets = [];
    let offset = 0;
    for (const line of sourceLines) { offsets.push(offset); offset += line.length + 1; }
    ranges = new Map();
    const pending = [...jsonFoldRanges(textarea.value)].reverse();
    while (pending.length) {
      const range = pending.pop()!;
      const first = lineAt(range.start);
      if (first !== lineAt(range.end - 1) && !ranges.has(first)) ranges.set(first, range);
      for (let index = range.children.length - 1; index >= 0; index--) pending.push(range.children[index]!);
    }
    view.scrollTop = 0;
    project();
  }
  const resize = new ResizeObserver(paint);
  resize.observe(view);
  view.addEventListener("scroll", paint);
  textarea.addEventListener("editor-update", refresh);
  refresh();
  return {
    search(active: boolean) {
      view.hidden = active;
      surface.classList.toggle("folding", !active);
      if (!active) paint();
    },
    dispose() {
      resize.disconnect();
      textarea.removeEventListener("editor-update", refresh);
    },
  };
}
