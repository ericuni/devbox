import { findMatches } from "../../editor/text-search";
import type { DiffPart } from "./diff-details";

const content = new WeakMap<HTMLElement, DiffPart[]>();
export function createDiffValue(parts: DiffPart[]) {
  const pre = document.createElement("pre");
  content.set(pre, parts);
  renderDiffValue(pre, "");
  return pre;
}

export function renderDiffValue(pre: HTMLElement, query: string): HTMLElement[] {
  const parts = content.get(pre) ?? [{ text: pre.textContent ?? "" }];
  const text = parts.map(part => part.text).join("");
  const fragment = document.createDocumentFragment();
  let index = 0, offset = 0, position = 0;
  function appendUntil(parent: Node, end: number) {
    while (position < end && index < parts.length) {
      const part = parts[index]!;
      const length = Math.min(end - position, part.text.length - offset);
      const span = document.createElement("span");
      if (part.kind) span.className = `diff-inline-${part.kind}`;
      span.textContent = part.text.slice(offset, offset + length);
      parent.appendChild(span);
      offset += length;
      position += length;
      if (offset === part.text.length) { index++; offset = 0; }
    }
  }
  const marks: HTMLElement[] = [];
  for (const start of findMatches(text, query)) {
    appendUntil(fragment, start);
    const mark = document.createElement("mark");
    appendUntil(mark, start + query.length);
    fragment.append(mark);
    marks.push(mark);
  }
  appendUntil(fragment, text.length);
  pre.replaceChildren(fragment);
  return marks;
}
