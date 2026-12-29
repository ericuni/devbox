import { isMyGo } from "mygo-runtime";
import { createCopyFeedback } from "../../lib/copy-feedback";
import { toolElements } from "../../app/tool-template";
import { yamlToJSON } from "../../lib/json/json-yaml";
import { refreshEditor, setEditorValue } from "../../editor/editor-value";
import { JSONTool } from "../../mygo";
import { formatJSON } from "../../lib/json/json-format";
import { createJSONSelectionResolver } from "../../lib/json/json-path";
import { protoToJSON } from "../../lib/json/proto-text";

type SelectionResolver = ReturnType<typeof createJSONSelectionResolver>;
type PathState = {
  resolve: SelectionResolver;
  lastOffset?: number;
  selection?: ReturnType<SelectionResolver>;
};

export function initJSONTool(root: HTMLElement) {
  const required = toolElements(root, "json");
  const source = required<HTMLTextAreaElement>("source");
  const sourceLabel = required("source-label");
  const format = required<HTMLSelectElement>("format");
  const result = required<HTMLTextAreaElement>("result");
  const sortKeys = required<HTMLInputElement>("sort");
  const nested = required<HTMLInputElement>("nested");
  const query = required<HTMLInputElement>("query");
  const status = required("status");
  const form = required("form");
  const reset = required("reset");
  const path = required<HTMLInputElement>("path");
  const copy = required<HTMLButtonElement>("path-copy");
  const copyValue = required<HTMLButtonElement>("value-copy");
  const feedback = createCopyFeedback(required("path-feedback"));

  let pathState: PathState | undefined;
  function updatePath() {
    feedback.clear();
    path.value = pathState?.selection?.path ?? "";
    copy.disabled = copyValue.disabled = !pathState?.selection;
  }
  function clearPath() {
    pathState = undefined;
    path.placeholder = "在输出中选中字段, 显示 jq 语句";
    updatePath();
  }
  function selectOffset(offset: number) {
    if (!pathState || offset === pathState.lastOffset) return;
    pathState.lastOffset = offset;
    pathState.selection = pathState.resolve(offset);
    updatePath();
  }
  result.addEventListener("json-select-offset", event => selectOffset((event as CustomEvent<number>).detail));
  for (const event of ["select", "click", "keyup"]) {
    result.addEventListener(event, () => selectOffset(result.selectionStart));
  }
  function copyField(action: string, selection = pathState?.selection) {
    if (!selection) return;
    if (action === "jq") void feedback.copy(selection.path, "jq copied");
    if (action === "value") void feedback.copy(selection.value(), "value copied");
  }
  copy.addEventListener("click", () => copyField("jq"));
  copyValue.addEventListener("click", () => copyField("value"));
  // WebKit 会在右键按下后, contextmenu 触发前自动选中单词.
  let fieldClick = false;
  form.addEventListener("mousedown", event => {
    fieldClick = (event.button === 2 || event.ctrlKey) && isMyGo() && !!pathState
      && event.target instanceof Element && !!event.target.closest(".json-fold-code");
  });
  form.addEventListener("selectstart", event => {
    if (fieldClick) event.preventDefault();
  });
  form.addEventListener("contextmenu", async event => {
    fieldClick = false;
    if (!isMyGo() || !pathState || !(event.target instanceof Element)) return;
    const code = event.target.closest<HTMLElement>(".json-fold-code");
    if (!code || !window.getSelection()?.isCollapsed || code.closest(".all-selected")) return;
    const selection = pathState.resolve(Number(code.dataset.offset));
    if (!selection) return;
    event.preventDefault();
    const snapshot = pathState;
    try {
      const action = await JSONTool.fieldMenu();
      if (pathState === snapshot) copyField(action, selection);
    } catch (error) {
      console.error("Cannot open JSON field menu", error);
    }
  });

  let activeQuery: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancelPending() {
    clearTimeout(timer);
    activeQuery?.abort();
    activeQuery = undefined;
    clearPath();
  }

  async function render() {
    cancelPending();
    setEditorValue(result, "");
    status.classList.remove("error");
    const type = format.value === "proto" ? "Proto" : format.value.toUpperCase();
    const language = format.value === "yaml" ? "yaml" : "json";
    if (source.dataset.language !== language) {
      source.dataset.language = language;
      refreshEditor(source);
    }
    sourceLabel.textContent = "输入 " + type;
    source.placeholder = "粘贴 " + type + "...";
    if (!source.value.trim()) {
      status.textContent = "请输入 " + type + ", 点击格式化 / 查询.";
      return;
    }
    status.textContent = "处理中…";
    const request = query.value ? new AbortController() : undefined;
    activeQuery = request;
    try {
      let json = source.value;
      if (format.value === "proto") json = protoToJSON(json);
      if (format.value === "yaml") json = yamlToJSON(json);
      const formatted = formatJSON(json, sortKeys.checked, nested.checked);
      const output = request ? await JSONTool.query.with({ signal: request.signal })(formatted, query.value) : formatted;
      if (request?.signal.aborted) return;
      setEditorValue(result, output);
      if (!request) pathState = { resolve: createJSONSelectionResolver(json, output, nested.checked) };
      else path.placeholder = "自定义查询结果无法直接反推原始字段路径";
      status.textContent = output === "" ? "查询完成, 无结果." : "处理完成. 原始输入已保留.";
    } catch (error) {
      if (request?.signal.aborted) return;
      status.textContent = String(error);
      status.classList.add("error");
    } finally {
      if (activeQuery === request) activeQuery = undefined;
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void render();
  });
  for (const input of [source, query]) {
    input.addEventListener("input", () => {
      cancelPending();
      setEditorValue(result, "");
      status.classList.remove("error");
      status.textContent = "等待处理…";
      timer = setTimeout(() => void render(), 350);
    });
  }
  for (const option of [sortKeys, nested, format]) {
    option.addEventListener("change", () => void render());
  }
  reset.addEventListener("click", () => {
    format.value = "json";
    sortKeys.checked = false;
    nested.checked = false;
    query.value = "";
    void render();
  });
  if (source.value || format.value !== "json") void render();
  return cancelPending;
}
