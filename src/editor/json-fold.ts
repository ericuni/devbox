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

export function initJSONFold(textarea: HTMLTextAreaElement, surface: HTMLElement, heading: HTMLElement) {
  const view = document.createElement("div");
  view.className = "json-fold-view";
  view.setAttribute("aria-label", "JSON 结果");
  view.tabIndex = 0;
  const spacer = document.createElement("div");
  const lines = document.createElement("div");
  lines.className = "json-fold-lines";
  view.append(spacer, lines);
  surface.append(view);
  const collapsed = new Set<number>();
  let sourceLines: string[] = [];
  let offsets: number[] = [];
  let ranges = new Map<number, FoldRange>();
  let rows: { number: number; text: string; range?: FoldRange }[] = [];
  const lineHeight = 16;
  const mounted = new Map<number, HTMLElement>();
  const measure = document.createElement("canvas").getContext("2d")!;
  const widths = new Map<string, number>();
  let measuredFont = "";
  let measuredGutter = "";
  let gutterWidth = 62;
  let paintedWindow = "";
  let hadSelection = false;
  let dragPointer: number | undefined;
  let allSelected = false;
  let textMode = false;
  let searching = false;
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "secondary editor-action";
  toggle.textContent = "文本视图";
  toggle.title = "使用文本光标选择和复制部分内容";
  toggle.setAttribute("aria-pressed", "false");
  heading.append(toggle);
  function updateView() {
    clearSelectAll();
    view.hidden = textMode || searching || textarea.value === "";
    surface.classList.toggle("folding", !view.hidden);
    if (!view.hidden) paint();
  }
  toggle.addEventListener("click", () => {
    textMode = !textMode;
    toggle.setAttribute("aria-pressed", String(textMode));
    updateView();
    (view.hidden ? textarea : view).focus();
    if (textMode) textarea.setSelectionRange(0, 0);
  });

  function clearSelectAll() {
    allSelected = false;
    view.classList.remove("all-selected");
  }
  view.addEventListener("keydown", event => {
    if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "a") {
      event.preventDefault();
      window.getSelection()?.removeAllRanges();
      allSelected = true;
      view.classList.add("all-selected");
    } else if (event.key === "Escape" || event.key.startsWith("Arrow") || event.key === "Home" || event.key === "End") {
      clearSelectAll();
    }
  });
  view.addEventListener("copy", event => {
    if (!allSelected || !event.clipboardData) return;
    event.preventDefault();
    // Copy the source, including folded and unmounted rows, without the gutter.
    event.clipboardData.setData("text/plain", textarea.value);
  });
  view.addEventListener("pointerdown", event => {
    clearSelectAll();
    if (event.button === 0 && (event.target as Element).closest(".json-fold-code")) dragPointer = event.pointerId;
  });
  function endDrag(event?: PointerEvent) {
    if (dragPointer === undefined || (event && event.pointerId !== dragPointer)) return;
    dragPointer = undefined;
    paint();
  }
  document.addEventListener("pointerup", endDrag);
  document.addEventListener("pointercancel", endDrag);
  const onBlur = () => endDrag();
  window.addEventListener("blur", onBlur);
  view.addEventListener("focusout", clearSelectAll);

  function selectionRow(node: Node | null) {
    const element = node instanceof Element ? node : node?.parentElement;
    const line = element?.closest<HTMLElement>(".json-fold-line");
    return line && lines.contains(line) ? Number(line.dataset.row) : undefined;
  }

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
    let first = Math.max(0, Math.floor(view.scrollTop / lineHeight) - 8);
    const end = Math.min(rows.length, first + Math.ceil(view.clientHeight / lineHeight) + 16);
    // Retain selected rows separately from the viewport after dragging ends.
    const selection = window.getSelection();
    const selectedRows = selection && (!selection.isCollapsed || dragPointer !== undefined)
      ? [selectionRow(selection.anchorNode), selectionRow(selection.focusNode)]
        .filter((index): index is number => index !== undefined) : [];
    hadSelection = selectedRows.length > 0;
    const windows: [number, number][] = [[first, end]];
    if (hadSelection) {
      const selectedFirst = Math.min(...selectedRows);
      const selectedEnd = Math.max(...selectedRows) + 1;
      if (dragPointer !== undefined) {
        windows[0] = [Math.min(first, selectedFirst), Math.max(end, selectedEnd)];
      } else {
        windows.push([selectedFirst, selectedEnd]);
      }
    }
    windows.sort((a, b) => a[0] - b[0]);
    if (windows.length === 2 && windows[1]![0] <= windows[0]![1]) {
      windows[0]![1] = Math.max(windows[0]![1], windows[1]![1]);
      windows.pop();
    }
    const windowKey = windows.map(([start, stop]) => `${start}:${stop}`).join(",");
    if (windowKey === paintedWindow) return;
    paintedWindow = windowKey;
    first = windows[0]![0];
    lines.style.top = `${first * lineHeight}px`;
    for (const [index, line] of mounted) {
      if (!windows.some(([start, stop]) => index >= start && index < stop)) {
        line.remove();
        mounted.delete(index);
      }
    }
    let previous: HTMLElement | undefined;
    let previousIndex = first - 1;
    for (const [start, stop] of windows) for (let index = start; index < stop; index++) {
      const marginTop = `${(index - previousIndex - 1) * lineHeight}px`;
      previousIndex = index;
      const existing = mounted.get(index);
      if (existing) {
        existing.style.marginTop = marginTop;
        previous = existing;
        continue;
      }
      const row = rows[index]!;
      const line = document.createElement("div");
      line.className = "json-fold-line";
      line.dataset.row = String(index);
      line.style.marginTop = marginTop;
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
      lines.insertBefore(line, previous ? previous.nextSibling : lines.firstChild);
      mounted.set(index, line);
      previous = line;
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
    // Measure all projected rows, independently of the virtual window.
    measure.font = getComputedStyle(view).font;
    if (measure.font !== measuredFont) {
      widths.clear();
      measuredFont = measure.font;
    }
    // Size the gutter from the widest line number so long numbers are not clipped.
    const gutterKey = `${measure.font}:${sourceLines.length}`;
    if (gutterKey !== measuredGutter) {
      gutterWidth = Math.max(62, Math.ceil(measure.measureText(String(sourceLines.length)).width) + 24);
      measuredGutter = gutterKey;
    }
    lines.style.setProperty("--json-gutter-width", `${gutterWidth}px`);
    let width = 0;
    for (const row of rows) {
      let rowWidth = widths.get(row.text);
      if (rowWidth === undefined) {
        let extra = 0;
        const text = row.text.replace(/\t/g, (_tab, offset: number) => {
          const count = 8 - (offset + extra) % 8;
          extra += count - 1;
          return " ".repeat(count);
        });
        rowWidth = measure.measureText(text).width;
        widths.set(row.text, rowWidth);
      }
      width = Math.max(width, rowWidth);
    }
    spacer.style.width = `${Math.ceil(width) + gutterWidth + 6}px`;
    lines.style.minWidth = `max(100%, ${Math.ceil(width) + gutterWidth + 6}px)`;
    mounted.clear();
    paintedWindow = "";
    lines.replaceChildren();
    spacer.style.height = `${rows.length * lineHeight}px`;
    paint();
  }
  function refresh() {
    widths.clear();
    clearSelectAll();
    collapsed.clear();
    sourceLines = textarea.value ? textarea.value.split("\n") : [];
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
    updateView();
  }
  const resize = new ResizeObserver(paint);
  resize.observe(view);
  view.addEventListener("scroll", paint);
  function selectionChanged() {
    const selection = window.getSelection();
    if (hadSelection || selectionRow(selection?.anchorNode ?? null) !== undefined || selectionRow(selection?.focusNode ?? null) !== undefined) paint();
    if (!selection || allSelected || view.hidden) return;
    const rowIndex = selectionRow(selection.anchorNode);
    if (rowIndex === undefined || selectionRow(selection.focusNode) !== rowIndex) return;
    const code = mounted.get(rowIndex)?.querySelector<HTMLElement>(".json-fold-code");
    if (!code || !code.contains(selection.anchorNode) || !code.contains(selection.focusNode)) return;
    const range = document.createRange();
    range.selectNodeContents(code);
    range.setEnd(selection.anchorNode!, selection.anchorOffset);
    const anchor = range.toString().length;
    range.setEnd(selection.focusNode!, selection.focusOffset);
    const column = Math.min(anchor, range.toString().length);
    const row = rows[rowIndex]!;
    const offset = offsets[row.number - 1]! + column;
    // Synthetic collapsed text has no corresponding source offset.
    if (row.range && collapsed.has(row.range.start) && offset > row.range.start) return;
    textarea.dispatchEvent(new CustomEvent("json-select-offset", { detail: offset }));
  }
  document.addEventListener("selectionchange", selectionChanged);
  textarea.addEventListener("editor-update", refresh);
  refresh();
  return {
    search(active: boolean) {
      searching = active;
      toggle.disabled = active;
      updateView();
    },
    dispose() {
      toggle.remove();
      resize.disconnect();
      document.removeEventListener("selectionchange", selectionChanged);
      document.removeEventListener("pointerup", endDrag);
      document.removeEventListener("pointercancel", endDrag);
      window.removeEventListener("blur", onBlur);
      textarea.removeEventListener("editor-update", refresh);
    },
  };
}
