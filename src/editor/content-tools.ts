import { copyText } from "../platform/clipboard";

function button(text: string, title: string) {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "secondary editor-action";
  element.textContent = text;
  element.title = title;
  return element;
}

export function initContentTools(host: HTMLElement, label: HTMLElement, getText: () => string, search: (query: string) => HTMLElement[], reveal: (mark: HTMLElement) => void) {
  const heading = document.createElement("div");
  heading.className = "editor-heading";
  label.before(heading);
  heading.append(label);
  const feedback = document.createElement("span");
  feedback.className = "copy-feedback";
  feedback.setAttribute("role", "status");
  const copy = button("Copy", "复制全部内容");
  const toggle = button("搜索", "搜索字符串 (区分大小写)");
  toggle.setAttribute("aria-expanded", "false");
  heading.append(feedback, copy, toggle);
  let revision = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  copy.addEventListener("click", async () => {
    const current = ++revision;
    clearTimeout(timer);
    try {
      await copyText(getText());
      if (current !== revision) return;
      feedback.textContent = "已复制";
    } catch {
      if (current !== revision) return;
      feedback.textContent = "复制失败";
    }
    timer = setTimeout(() => { feedback.textContent = ""; }, 2000);
  });
  const bar = document.createElement("div");
  bar.className = "editor-search";
  bar.hidden = true;
  const input = document.createElement("input");
  input.type = "search";
  input.placeholder = "搜索字符串 (区分大小写)";
  input.setAttribute("aria-label", "搜索字符串 (区分大小写)");
  const count = document.createElement("span");
  count.className = "search-count";
  count.setAttribute("role", "status");
  const previous = button("↑", "上一个匹配");
  previous.setAttribute("aria-label", "上一个匹配");
  const next = button("↓", "下一个匹配");
  next.setAttribute("aria-label", "下一个匹配");
  const close = button("×", "关闭搜索");
  close.setAttribute("aria-label", "关闭搜索");
  bar.append(input, count, previous, next, close);
  heading.after(bar);
  let matches: HTMLElement[] = [];
  let active = -1;
  function show(index: number, scroll: boolean) {
    matches[active]?.classList.remove("current-match");
    active = matches.length ? (index + matches.length) % matches.length : -1;
    const mark = matches[active];
    mark?.classList.add("current-match");
    count.textContent = input.value ? `${active + 1}/${matches.length}` : "";
    previous.disabled = next.disabled = matches.length === 0;
    if (mark && scroll) reveal(mark);
  }
  function refresh(scroll = false) {
    matches = search(input.value);
    active = -1;
    show(0, scroll);
  }
  function hide() {
    bar.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    input.value = "";
    refresh();
    toggle.focus();
  }
  toggle.addEventListener("click", () => {
    if (!bar.hidden) { hide(); return; }
    bar.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    input.focus();
    refresh();
  });
  close.addEventListener("click", hide);
  input.addEventListener("input", () => refresh(true));
  input.addEventListener("keydown", event => {
    if (event.key === "Enter") { event.preventDefault(); show(active + (event.shiftKey ? -1 : 1), true); }
    if (event.key === "Escape") { event.preventDefault(); hide(); }
  });
  previous.addEventListener("click", () => show(active - 1, true));
  next.addEventListener("click", () => show(active + 1, true));
  return {
    refreshSearch() {
      if (input.value) refresh();
    },
    dispose() { ++revision; clearTimeout(timer); },
  };
}
