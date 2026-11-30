import { toolElements } from "../../app/tool-template";
import { setEditorValue } from "../../editor/editor-value";
import { formatParameter, parametersJSON, parseURL, type URLParameter } from "./url-parse";

export function initURLTool(root: HTMLElement) {
  const required = toolElements(root, "url");
  const source = required<HTMLTextAreaElement>("source");
  const result = required<HTMLTextAreaElement>("result");
  const plus = required<HTMLInputElement>("plus");
  const nested = required<HTMLInputElement>("nested");
  const status = required("status");
  const parts = required("parts");
  const parameters = required("parameters");
  const filter = required<HTMLInputElement>("filter");
  let rows: URLParameter[] = [];

  function renderRows(host: HTMLElement, values: URLParameter[], json = false) {
    host.replaceChildren();
    for (const { name, value } of values) {
      const row = document.createElement("tr");
      const key = document.createElement("th");
      key.scope = "row";
      key.textContent = name || "(空名称)";
      const cell = document.createElement("td");
      const text = document.createElement("pre");
      text.textContent = (json ? formatParameter(value, nested.checked) : value) || "(空)";
      cell.append(text);
      row.append(key, cell);
      host.append(row);
    }
  }
  function filterRows() {
    const query = filter.value.toLowerCase();
    renderRows(parameters, rows.filter(({ name, value }) =>
      name.toLowerCase().includes(query) || value.toLowerCase().includes(query)), true);
  }
  function render() {
    rows = [];
    parts.replaceChildren();
    parameters.replaceChildren();
    setEditorValue(result, "");
    status.classList.remove("error");
    source.removeAttribute("aria-invalid");
    if (!source.value.trim()) { status.textContent = "输入 URL 后自动解析, 支持 sslocal 等自定义协议."; return; }
    try {
      const parsed = parseURL(source.value, plus.checked);
      rows = parsed.parameters;
      renderRows(parts, parsed.parts.filter(({ value }) => value !== ""));
      filterRows();
      setEditorValue(result, parametersJSON(rows, nested.checked));
      status.textContent = `${rows.length} 个查询参数. ${parsed.malformed ? "部分百分号编码无效, 已保留原文." : "解析完成."}`;
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : String(error);
      status.classList.add("error");
      source.setAttribute("aria-invalid", "true");
    }
  }
  source.addEventListener("input", render);
  plus.addEventListener("change", render);
  nested.addEventListener("change", render);
  filter.addEventListener("input", filterRows);
  required("form").addEventListener("submit", event => { event.preventDefault(); render(); });
  required("clear").addEventListener("click", () => { source.value = ""; render(); source.focus(); });
  render();
  return () => {};
}
