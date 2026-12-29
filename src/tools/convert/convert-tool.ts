import { toolElements } from "../../app/tool-template";
import { setEditorValue } from "../../editor/editor-value";
import { jsonToYAML } from "../../lib/json/json-yaml";

export function initConvertTool(root: HTMLElement) {
  const required = toolElements(root, "convert");
  const source = required<HTMLTextAreaElement>("source");
  const result = required<HTMLTextAreaElement>("result");
  const status = required("status");
  const form = required("form");
  let timer: ReturnType<typeof setTimeout> | undefined;

  function render() {
    clearTimeout(timer);
    status.classList.remove("error");
    setEditorValue(result, "");
    if (!source.value.trim()) { status.textContent = "输入内容后自动转换."; return; }
    try {
      setEditorValue(result, jsonToYAML(source.value));
      status.textContent = "转换完成. 原始输入已保留.";
    } catch (error) {
      status.textContent = String(error);
      status.classList.add("error");
    }
  }
  source.addEventListener("input", () => {
    clearTimeout(timer);
    setEditorValue(result, "");
    status.classList.remove("error");
    status.textContent = "等待转换…";
    timer = setTimeout(render, 350);
  });
  form.addEventListener("submit", event => { event.preventDefault(); render(); });
  render();
  return () => { clearTimeout(timer); };
}
