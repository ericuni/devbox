import { findMatches } from "../../editor/text-search";
import { diffParts, urlDifferences, type DiffPart } from "./diff-details";
import type { JSONDifference } from "./json-diff";

const inlineChanges = new WeakMap<JSONDifference, ReturnType<typeof diffParts>>();
const content = new WeakMap<HTMLElement, DiffPart[]>();
function createDiffValue(parts: DiffPart[]) {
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

export function createDiffRows(differences: readonly JSONDifference[]): DocumentFragment {
  const labels = { added: "新增", removed: "删除", changed: "修改" };
  const fragment = document.createDocumentFragment();
  for (const diff of differences) {
    const row = document.createElement("tr");
    row.className = `diff-${diff.kind}`;
    let parts = inlineChanges.get(diff);
    if (!parts) {
      parts = diffParts(diff.left, diff.right);
      inlineChanges.set(diff, parts);
    }
    for (const values of [[{ text: labels[diff.kind] }], [{ text: diff.path }], parts.left, parts.right]) {
      const cell = document.createElement("td");
      cell.append(createDiffValue(values));
      row.append(cell);
    }
    fragment.append(row);
    const urlRows = urlDifferences(diff.left, diff.right);
    if (urlRows) {
      const detailRow = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 4;
      const details = document.createElement("details");
      details.className = "url-diff";
      const summary = document.createElement("summary");
      summary.textContent = `URL 拆解 · ${urlRows.filter(item => item.left !== item.right).length} 项变化`;
      const hint = document.createElement("p");
      hint.textContent = "query 参数按名称比较, 值已解码; 同名参数按出现顺序保留. 完整 URL 差异见上方.";
      details.append(summary, hint);
      for (const item of urlRows) {
        const line = document.createElement("div");
        line.className = "url-diff-row";
        const values = diffParts(item.left, item.right);
        line.append(createDiffValue([{ text: item.name }]), createDiffValue(values.left), createDiffValue(values.right));
        details.append(line);
      }
      cell.append(details);
      detailRow.append(cell);
      fragment.append(detailRow);
    }
  }
  return fragment;
}
