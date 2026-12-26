import { toolElements } from "../../app/tool-template";
import { setEditorValue } from "../../editor/editor-value";
import { diffParts, urlDifferences } from "./diff-details";
import { initDiffSearch } from "./diff-search";
import { diffJSON } from "./json-diff";
import { createDiffRows } from "./diff-view";

function prepareComparison(left: string, right: string, nested: boolean) {
  const { differences, truncated } = diffJSON(left, right, nested);
  const counts = { added: 0, removed: 0, changed: 0 };
  const rows = differences.map(({ kind, path, left, right }) => {
    counts[kind]++;
    const details = urlDifferences(left, right);
    const url = details && {
      changed: details.filter(item => item.left !== item.right).length,
      rows: details.map(item => ({ name: item.name, parts: diffParts(item.left, item.right) })),
    };
    return { kind, path, parts: diffParts(left, right), url };
  });
  return { rows, counts, truncated };
}

export function initDiffTool(root: HTMLElement) {
  const required = toolElements(root, "diff");
  const left = required<HTMLTextAreaElement>("left");
  const right = required<HTMLTextAreaElement>("right");
  const nested = required<HTMLInputElement>("nested");
  const status = required("status");
  const results = required("results");
  const tbody = required<HTMLTableSectionElement>("rows");
  const form = required("form");
  const swap = required("swap");
  const search = initDiffSearch(results);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const comparisons = new Map<boolean, ReturnType<typeof prepareComparison>>();

  function clearResults() {
    tbody.replaceChildren();
    results.hidden = true;
    search.refreshSearch();
    status.classList.remove("error");
  }
  function render() {
    clearTimeout(timer);
    clearResults();
    if (!left.value.trim() || !right.value.trim()) { status.textContent = "请输入左右两份 JSON."; return; }
    try {
      let comparison = comparisons.get(nested.checked);
      if (!comparison) {
        comparison = prepareComparison(left.value, right.value, nested.checked);
        comparisons.set(nested.checked, comparison);
      }
      const { rows, counts, truncated } = comparison;
      tbody.append(createDiffRows(rows));
      search.refreshSearch();
      results.hidden = rows.length === 0;
      status.textContent = rows.length === 0 ? "两份 JSON 结构和值一致."
        : `${truncated ? "差异超过 1000 项, 仅展示前 1000 项. " : ""}新增 ${counts.added} 项 · 删除 ${counts.removed} 项 · 修改 ${counts.changed} 项`;
    } catch (error) {
      status.textContent = String(error);
      status.classList.add("error");
    }
  }
  for (const input of [left, right]) {
    input.addEventListener("input", () => {
      comparisons.clear();
      clearTimeout(timer);
      clearResults();
      status.textContent = "等待比较…";
      timer = setTimeout(render, 350);
    });
  }
  nested.addEventListener("change", render);
  form.addEventListener("submit", event => { event.preventDefault(); render(); });
  swap.addEventListener("click", () => {
    comparisons.clear();
    const previousLeft = left.value;
    setEditorValue(left, right.value);
    setEditorValue(right, previousLeft);
    render();
  });
  if (left.value || right.value) render();
  return () => { clearTimeout(timer); search.dispose(); };
}
