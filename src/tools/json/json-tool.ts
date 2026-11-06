import { setEditorValue } from "../../editor/editor-value";
import { JSONTool } from "../../mygo";
import { formatJSON } from "../../lib/json/json-format";

export function initJSONTool(root: HTMLElement) {
  const source = root.querySelector<HTMLTextAreaElement>('[data-id=\"json-source\"]')!;
  const result = root.querySelector<HTMLTextAreaElement>('[data-id=\"json-result\"]')!;
  const sortKeys = root.querySelector<HTMLInputElement>('[data-id=\"json-sort\"]')!;
  const nested = root.querySelector<HTMLInputElement>('[data-id=\"json-nested\"]')!;
  const query = root.querySelector<HTMLInputElement>('[data-id=\"json-query\"]')!;
  const status = root.querySelector<HTMLElement>('[data-id=\"json-status\"]')!;
  let revision = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function render() {
    clearTimeout(timer);
    const current = ++revision;
    setEditorValue(result, "");
    status.classList.remove("error");
    if (!source.value.trim()) {
      status.textContent = "请输入 JSON, 点击格式化 / 查询.";
      return;
    }
    status.textContent = "处理中…";
    try {
      const formatted = formatJSON(source.value, sortKeys.checked, nested.checked);
      const output = query.value === "" ? formatted : await JSONTool.query(formatted, query.value);
      if (current !== revision) return;
      setEditorValue(result, output);
      status.textContent = output === "" ? "查询完成, 无结果." : "处理完成. 原始输入已保留.";
    } catch (error) {
      if (current !== revision) return;
      status.textContent = String(error);
      status.classList.add("error");
    }
  }

  root.querySelector('[data-id=\"json-form\"]')!.addEventListener("submit", (event) => {
    event.preventDefault();
    void render();
  });
  for (const input of [source, query]) {
    input.addEventListener("input", () => {
      ++revision;
      clearTimeout(timer);
      setEditorValue(result, "");
      status.classList.remove("error");
      status.textContent = "等待处理…";
      timer = setTimeout(() => void render(), 350);
    });
  }
  for (const checkbox of [sortKeys, nested]) {
    checkbox.addEventListener("change", () => void render());
  }
  root.querySelector('[data-id=\"json-reset\"]')!.addEventListener("click", () => {
    sortKeys.checked = false;
    nested.checked = false;
    query.value = "";
    void render();
  });
  return () => { clearTimeout(timer); ++revision; };
}
