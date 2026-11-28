import { toolElements } from "../../app/tool-template";
import { setEditorValue } from "../../editor/editor-value";
import { JSONTool } from "../../mygo";
import { formatJSON } from "../../lib/json/json-format";
import { createJSONPathResolver } from "../../lib/json/json-path";
import { copyText } from "../../platform/clipboard";

export function initJSONTool(root: HTMLElement) {
  const required = toolElements(root, "json");
  const source = required<HTMLTextAreaElement>("source");
  const result = required<HTMLTextAreaElement>("result");
  const sortKeys = required<HTMLInputElement>("sort");
  const nested = required<HTMLInputElement>("nested");
  const query = required<HTMLInputElement>("query");
  const status = required("status");
  const form = required("form");
  const reset = required("reset");
  const path = required<HTMLInputElement>("path");
  const copy = required<HTMLButtonElement>("path-copy");
  const feedback = required("path-feedback");
  let resolvePath: ReturnType<typeof createJSONPathResolver> | undefined;
  let pathRevision = 0;
  let lastOffset: number | undefined;
  function clearPath() {
    ++pathRevision;
    resolvePath = undefined;
    lastOffset = undefined;
    path.value = "";
    path.placeholder = "在输出中选中字段, 显示 jq 语句";
    copy.disabled = true;
    feedback.textContent = "";
  }
  function selectOffset(offset: number) {
    if (!resolvePath || offset === lastOffset) return;
    lastOffset = offset;
    ++pathRevision;
    path.value = resolvePath(offset) ?? "";
    copy.disabled = !path.value;
    feedback.textContent = "";
  }
  result.addEventListener("json-select-offset", event => selectOffset((event as CustomEvent<number>).detail));
  for (const event of ["select", "click", "keyup"]) {
    result.addEventListener(event, () => selectOffset(result.selectionStart));
  }
  copy.addEventListener("click", async () => {
    if (!path.value) return;
    const current = ++pathRevision;
    try {
      await copyText(path.value);
      if (current === pathRevision) feedback.textContent = "已复制";
    } catch {
      if (current === pathRevision) feedback.textContent = "复制失败";
    }
  });
  let revision = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function render() {
    clearTimeout(timer);
    const current = ++revision;
    clearPath();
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
      if (query.value === "") resolvePath = createJSONPathResolver(source.value, output, nested.checked);
      else path.placeholder = "自定义查询结果无法直接反推原始字段路径";
      status.textContent = output === "" ? "查询完成, 无结果." : "处理完成. 原始输入已保留.";
    } catch (error) {
      if (current !== revision) return;
      status.textContent = String(error);
      status.classList.add("error");
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void render();
  });
  for (const input of [source, query]) {
    input.addEventListener("input", () => {
      ++revision;
      clearPath();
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
  reset.addEventListener("click", () => {
    sortKeys.checked = false;
    nested.checked = false;
    query.value = "";
    void render();
  });
  return () => { clearTimeout(timer); ++revision; clearPath(); };
}
