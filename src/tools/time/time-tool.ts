import { copyText, readText } from "../../platform/clipboard";
import { convertTime, formatBeijing } from "./time-convert";

function copyButton(getText: () => string, label: string) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "secondary time-copy";
  button.textContent = "复制";
  button.setAttribute("aria-label", label);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let revision = 0;
  button.addEventListener("click", async () => {
    const current = ++revision;
    clearTimeout(timer);
    const text = getText();
    if (!text) { button.textContent = "无内容"; }
    else {
      try {
        await copyText(text);
        if (current !== revision || !button.isConnected) return;
        button.textContent = "已复制";
      } catch {
        if (current !== revision || !button.isConnected) return;
        button.textContent = "复制失败";
      }
    }
    timer = setTimeout(() => { button.textContent = "复制"; }, 1500);
  });
  return button;
}

export function initTimeTool() {
  const currentDate = document.querySelector<HTMLElement>("#time-current-date")!;
  const currentStamp = document.querySelector<HTMLElement>("#time-current-stamp")!;
  for (const [element, label] of [[currentDate, "复制当前北京时间"], [currentStamp, "复制当前时间戳"]] as const) {
    const value = document.createElement("div");
    value.className = "time-current-value";
    element.before(value);
    value.append(element, copyButton(() => element.textContent ?? "", label));
  }
  function update() {
    const now = Math.floor(Date.now() / 1000);
    currentDate.textContent = formatBeijing(now * 1000);
    currentStamp.textContent = String(now);
  }
  update();
  setInterval(update, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); });
  const rows = document.querySelector<HTMLElement>("#time-rows")!;
  let sequence = 0;
  function addRow() {
    const number = ++sequence;
    const row = document.createElement("div");
    row.className = "time-row";
    const label = document.createElement("label");
    label.textContent = `时间 ${number}`;
    const input = document.createElement("input");
    input.id = `time-input-${number}`;
    input.type = "text";
    input.spellcheck = false;
    input.autocomplete = "off";
    input.placeholder = "2026.11.06 22:48:30 或时间戳";
    label.htmlFor = input.id;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `删除时间 ${number}`);
    const output = document.createElement("div");
    output.className = "time-output";
    output.setAttribute("role", "status");
    output.id = `time-output-${number}`;
    input.setAttribute("aria-describedby", output.id);
    const actions = document.createElement("div");
    actions.className = "time-row-actions";
    const paste = document.createElement("button");
    paste.type = "button";
    paste.className = "secondary";
    paste.textContent = "粘贴";
    paste.setAttribute("aria-label", `粘贴到时间 ${number}`);
    let revision = 0;
    paste.addEventListener("click", async () => {
      const current = ++revision;
      paste.disabled = true;
      try {
        const text = await readText();
        if (current !== revision || !row.isConnected) return;
        if (!text) { paste.textContent = "剪贴板为空"; return; }
        input.value = text;
        input.dispatchEvent(new Event("input"));
        input.focus();
      } catch {
        if (current === revision && row.isConnected) paste.textContent = "粘贴失败";
      } finally {
        paste.disabled = false;
      }
    });
    actions.append(copyButton(() => input.value, `复制时间 ${number} 输入`), paste, remove);
    function render() {
      output.replaceChildren();
      output.classList.remove("error");
      input.removeAttribute("aria-invalid");
      if (!input.value.trim()) return;
      try {
        const result = convertTime(input.value);
        const values = result.source === "date"
          ? [["时间戳 (秒)", result.seconds], ["时间戳 (毫秒)", result.milliseconds]]
          : [["北京时间 (UTC+8)", result.beijing], ["输入单位", result.source === "seconds" ? "秒" : "毫秒"]];
        for (const [name, value] of values) {
          const group = document.createElement("span");
          const title = document.createElement("span");
          title.className = "time-output-label";
          title.textContent = `${name}: `;
          const text = document.createElement("code");
          text.textContent = value!;
          group.append(title, text);
          if (name !== "输入单位") group.append(copyButton(() => value!, `复制时间 ${number} ${name}`));
          output.append(group);
        }
      } catch (error) {
        output.textContent = error instanceof Error ? error.message : String(error);
        output.classList.add("error");
        input.setAttribute("aria-invalid", "true");
      }
    }
    input.addEventListener("input", () => {
      ++revision;
      paste.textContent = "粘贴";
      render();
    });
    remove.addEventListener("click", () => row.remove());
    row.append(label, input, actions, output);
    rows.append(row);
    if (number > 1) input.focus();
  }
  document.querySelector("#time-add")!.addEventListener("click", addRow);
  addRow();
}
