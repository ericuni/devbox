import { toolElements } from "../../app/tool-template";
import { setEditorValue } from "../../editor/editor-value";
import { convertJSONYAML, type ConversionDirection } from "./json-yaml";

export function initYAMLTool(root: HTMLElement) {
  const required = toolElements(root, "yaml");
  const source = required<HTMLTextAreaElement>("source");
  const result = required<HTMLTextAreaElement>("result");
  const direction = required<HTMLSelectElement>("direction");
  const status = required("status");
  const sourceLabel = required("source-label");
  const resultLabel = required("result-label");
  const form = required("form");
  const swap = required("swap");
  let timer: ReturnType<typeof setTimeout> | undefined;

  function updateLanguages() {
    const toYAML = direction.value === "json-yaml";
    source.dataset.language = toYAML ? "json" : "yaml";
    result.dataset.language = toYAML ? "yaml" : "json";
  }
  updateLanguages();

  function render() {
    clearTimeout(timer);
    updateLanguages();
    const toYAML = direction.value === "json-yaml";
    sourceLabel.textContent = toYAML ? "输入 JSON" : "输入 YAML";
    resultLabel.textContent = toYAML ? "输出 YAML" : "输出 JSON";
    source.placeholder = toYAML ? "粘贴 JSON..." : "粘贴 YAML...";
    source.dispatchEvent(new Event("editor-update"));
    status.classList.remove("error");
    setEditorValue(result, "");
    if (!source.value.trim()) { status.textContent = "输入内容后自动转换."; return; }
    try {
      setEditorValue(result, convertJSONYAML(source.value, direction.value as ConversionDirection));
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
  direction.addEventListener("change", render);
  form.addEventListener("submit", event => { event.preventDefault(); render(); });
  swap.addEventListener("click", () => {
    if (!result.value) return;
    setEditorValue(source, result.value);
    direction.value = direction.value === "json-yaml" ? "yaml-json" : "json-yaml";
    render();
  });
  return () => { clearTimeout(timer);  };
}
