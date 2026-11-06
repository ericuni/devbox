import { initDiffSearch } from "./diff-search";
import { diffJSON } from "./json-diff";
import { diffParts, urlDifferences } from "./diff-details";
import { createDiffValue } from "./diff-view";

export function initDiffTool(root: HTMLElement) {
  const left = root.querySelector<HTMLTextAreaElement>('[data-id=\"diff-left\"]')!;
  const right = root.querySelector<HTMLTextAreaElement>('[data-id=\"diff-right\"]')!;
  const nested = root.querySelector<HTMLInputElement>('[data-id=\"diff-nested\"]')!;
  const status = root.querySelector<HTMLElement>('[data-id=\"diff-status\"]')!;
  const results = root.querySelector<HTMLElement>('[data-id=\"diff-results\"]')!;
  const rows = root.querySelector<HTMLTableSectionElement>('[data-id=\"diff-rows\"]')!;
  const disposeSearch = initDiffSearch(results);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function clearResults() {
    rows.replaceChildren();
    results.hidden = true;
    results.dispatchEvent(new Event("editor-update"));
    status.classList.remove("error");
  }
  function render() {
    clearTimeout(timer);
    clearResults();
    if (!left.value.trim() || !right.value.trim()) { status.textContent = "请输入左右两份 JSON."; return; }
    try {
      const { differences, truncated } = diffJSON(left.value, right.value, nested.checked);
      const labels = { added: "新增", removed: "删除", changed: "修改" };
      const counts = { added: 0, removed: 0, changed: 0 };
      const fragment = document.createDocumentFragment();
      for (const diff of differences) {
        counts[diff.kind]++;
        const row = document.createElement("tr");
        row.className = `diff-${diff.kind}`;
        const parts = diffParts(diff.left, diff.right);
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
      rows.append(fragment);
      results.dispatchEvent(new Event("editor-update"));
      results.hidden = differences.length === 0;
      status.textContent = differences.length === 0 ? "两份 JSON 结构和值一致."
        : `${truncated ? "差异超过 1000 项, 仅展示前 1000 项. " : ""}新增 ${counts.added} 项 · 删除 ${counts.removed} 项 · 修改 ${counts.changed} 项`;
    } catch (error) {
      status.textContent = String(error);
      status.classList.add("error");
    }
  }
  for (const input of [left, right]) {
    input.addEventListener("input", () => {
      clearTimeout(timer);
      clearResults();
      status.textContent = "等待比较…";
      timer = setTimeout(render, 350);
    });
  }
  nested.addEventListener("change", render);
  root.querySelector('[data-id=\"diff-form\"]')!.addEventListener("submit", event => { event.preventDefault(); render(); });
  root.querySelector('[data-id=\"diff-swap\"]')!.addEventListener("click", () => {
    [left.value, right.value] = [right.value, left.value];
    left.dispatchEvent(new Event("editor-update"));
    right.dispatchEvent(new Event("editor-update"));
    render();
  });
  return () => { clearTimeout(timer); disposeSearch(); };
}
