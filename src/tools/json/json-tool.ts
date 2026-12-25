import { toolElements } from "../../app/tool-template";
import { setEditorValue } from "../../editor/editor-value";
import { JSONTool } from "../../mygo";
import { formatJSON } from "../../lib/json/json-format";
import { createJSONSelectionResolver } from "../../lib/json/json-path";
import { protoToJSON } from "../../lib/json/proto-text";
import { copyText } from "../../platform/clipboard";

export function initJSONTool(root: HTMLElement) {
  const required = toolElements(root, "json");
  const source = required<HTMLTextAreaElement>("source");
  const sourceLabel = required("source-label");
  const proto = required<HTMLInputElement>("proto");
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
  const feedback = required("path-feedback");
  // 延迟到首次选中字段时才解析, 避免未使用路径功能时重复解析整份 JSON.
  let resolvePathArgs: [source: string, output: string, nested: boolean] | undefined;
  let resolvePath: ReturnType<typeof createJSONSelectionResolver> | undefined;
  let getSelectedValue: (() => string) | undefined;
  let pathRevision = 0;
  let feedbackTimer: ReturnType<typeof setTimeout> | undefined;
  let lastOffset: number | undefined;
  function clearPath() {
    clearTimeout(feedbackTimer);
    ++pathRevision;
    resolvePathArgs = undefined;
    resolvePath = undefined;
    lastOffset = undefined;
    path.value = "";
    path.placeholder = "在输出中选中字段, 显示 jq 语句";
    copy.disabled = true;
    copyValue.disabled = true;
    getSelectedValue = undefined;
    feedback.textContent = "";
  }
  function selectOffset(offset: number) {
    if (!resolvePathArgs || offset === lastOffset) return;
    resolvePath ??= createJSONSelectionResolver(...resolvePathArgs);
    lastOffset = offset;
    clearTimeout(feedbackTimer);
    ++pathRevision;
    const selection = resolvePath(offset);
    path.value = selection?.path ?? "";
    getSelectedValue = selection?.value;
    copyValue.disabled = !getSelectedValue;
    copy.disabled = !path.value;
    feedback.textContent = "";
  }
  result.addEventListener("json-select-offset", event => selectOffset((event as CustomEvent<number>).detail));
  for (const event of ["select", "click", "keyup"]) {
    result.addEventListener(event, () => selectOffset(result.selectionStart));
  }
  async function copyWithFeedback(text: string, message: string) {
    clearTimeout(feedbackTimer);
    const current = ++pathRevision;
    try {
      await copyText(text);
      if (current === pathRevision) feedback.textContent = message;
    } catch {
      if (current === pathRevision) feedback.textContent = "复制失败";
    }
    if (current === pathRevision) {
      feedbackTimer = setTimeout(() => {
        if (current === pathRevision) feedback.textContent = "";
      }, 2000);
    }
  }
  copy.addEventListener("click", () => {
    if (path.value) void copyWithFeedback(path.value, "jq copied");
  });
  copyValue.addEventListener("click", () => {
    if (getSelectedValue) void copyWithFeedback(getSelectedValue(), "value copied");
  });
  let revision = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function render() {
    clearTimeout(timer);
    const current = ++revision;
    clearPath();
    setEditorValue(result, "");
    status.classList.remove("error");
    const type = proto.checked ? "Proto" : "JSON";
    sourceLabel.textContent = "输入 " + type;
    source.placeholder = "粘贴 " + type + "...";
    if (!source.value.trim()) {
      status.textContent = "请输入 " + type + ", 点击格式化 / 查询.";
      return;
    }
    status.textContent = "处理中…";
    try {
      const json = proto.checked ? protoToJSON(source.value) : source.value;
      const formatted = formatJSON(json, sortKeys.checked, nested.checked);
      const output = query.value === "" ? formatted : await JSONTool.query(formatted, query.value);
      if (current !== revision) return;
      setEditorValue(result, output);
      if (query.value === "") resolvePathArgs = [json, output, nested.checked];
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
  for (const checkbox of [sortKeys, nested, proto]) {
    checkbox.addEventListener("change", () => void render());
  }
  reset.addEventListener("click", () => {
    proto.checked = false;
    sortKeys.checked = false;
    nested.checked = false;
    query.value = "";
    void render();
  });
  if (source.value || proto.checked) void render();
  return () => { clearTimeout(timer); ++revision; clearPath(); };
}
