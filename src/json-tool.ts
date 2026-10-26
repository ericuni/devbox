import { setEditorValue } from "./editor-value";
import { JSONTool } from "./mygo";
import { formatJSON } from "./json-format";

const source = document.querySelector<HTMLTextAreaElement>("#json-source")!;
const result = document.querySelector<HTMLTextAreaElement>("#json-result")!;
const sortKeys = document.querySelector<HTMLInputElement>("#json-sort")!;
const nested = document.querySelector<HTMLInputElement>("#json-nested")!;
const query = document.querySelector<HTMLInputElement>("#json-query")!;
const status = document.querySelector<HTMLElement>("#json-status")!;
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

document.querySelector("#json-form")!.addEventListener("submit", (event) => {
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
document.querySelector("#json-reset")!.addEventListener("click", () => {
  sortKeys.checked = false;
  nested.checked = false;
  query.value = "";
  void render();
});
