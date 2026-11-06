import { setEditorValue } from "./editor-value";
import { convertJSONYAML, type ConversionDirection } from "./json-yaml";

const source = document.querySelector<HTMLTextAreaElement>("#yaml-source")!;
const result = document.querySelector<HTMLTextAreaElement>("#yaml-result")!;
const direction = document.querySelector<HTMLSelectElement>("#yaml-direction")!;
const status = document.querySelector<HTMLElement>("#yaml-status")!;
let timer: ReturnType<typeof setTimeout> | undefined;

function render() {
  clearTimeout(timer);
  const toYAML = direction.value === "json-yaml";
  document.querySelector("#yaml-source-label")!.textContent = toYAML ? "输入 JSON" : "输入 YAML";
  document.querySelector("#yaml-result-label")!.textContent = toYAML ? "输出 YAML" : "输出 JSON";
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
document.querySelector("#yaml-form")!.addEventListener("submit", event => { event.preventDefault(); render(); });
document.querySelector("#yaml-swap")!.addEventListener("click", () => {
  if (!result.value) return;
  setEditorValue(source, result.value);
  direction.value = direction.value === "json-yaml" ? "yaml-json" : "json-yaml";
  render();
});
