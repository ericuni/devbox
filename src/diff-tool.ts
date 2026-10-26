import { diffJSON } from "./json-diff";

const left = document.querySelector<HTMLTextAreaElement>("#diff-left")!;
const right = document.querySelector<HTMLTextAreaElement>("#diff-right")!;
const nested = document.querySelector<HTMLInputElement>("#diff-nested")!;
const status = document.querySelector<HTMLElement>("#diff-status")!;
const results = document.querySelector<HTMLElement>("#diff-results")!;
const rows = document.querySelector<HTMLTableSectionElement>("#diff-rows")!;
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
      for (const text of [labels[diff.kind], diff.path, diff.left ?? "(不存在)", diff.right ?? "(不存在)"]) {
        const cell = document.createElement("td");
        const value = document.createElement("pre");
        value.textContent = text;
        cell.append(value);
        row.append(cell);
      }
      fragment.append(row);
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
document.querySelector("#diff-form")!.addEventListener("submit", event => { event.preventDefault(); render(); });
document.querySelector("#diff-swap")!.addEventListener("click", () => {
  [left.value, right.value] = [right.value, left.value];
  left.dispatchEvent(new Event("editor-update"));
  right.dispatchEvent(new Event("editor-update"));
  render();
});
