import { copyText } from "../platform/clipboard";
import { highlightText } from "./text-search";
import { highlightCode } from "./syntax-highlight";
import { renderDiffValue } from "../tools/diff/diff-view";

function button(text: string, title: string) {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "secondary editor-action";
  element.textContent = text;
  element.title = title;
  return element;
}

function addTools(host: HTMLElement, label: HTMLElement, getText: () => string, search: (query: string) => HTMLElement[], reveal: (mark: HTMLElement) => void) {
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
  host.addEventListener("editor-update", () => refresh());
  return () => { ++revision; clearTimeout(timer); };
}

export function initEditorTools(root: HTMLElement) {
  const cleanups: (() => void)[] = [];
  for (const textarea of root.querySelectorAll<HTMLTextAreaElement>(".editor textarea")) {
    const host = textarea.parentElement!;
    const label = host.querySelector<HTMLElement>("label")!;
    const surface = document.createElement("div");
    surface.className = "editor-surface";
    const overlay = document.createElement("pre");
    overlay.className = "editor-highlight";
    overlay.setAttribute("aria-hidden", "true");
    const syntax = document.createElement("pre");
    syntax.className = "editor-syntax";
    syntax.setAttribute("aria-hidden", "true");
    textarea.before(surface);
    surface.append(syntax, overlay, textarea);
    let lastText: string | undefined;
    let lastLanguage: string | undefined;
    function updateSyntax() {
      const toYAML = root.querySelector<HTMLSelectElement>('[data-id="yaml-direction"]')?.value === "json-yaml";
      const language = (textarea.dataset.id === "yaml-source" && !toYAML) || (textarea.dataset.id === "yaml-result" && toYAML) ? "yaml" : "json";
      if (lastText === textarea.value && lastLanguage === language) return;
      lastText = textarea.value;
      lastLanguage = language;
      syntax.innerHTML = highlightCode(textarea.value, language) + "\n";
    }
    function syncScroll() {
      overlay.scrollTop = textarea.scrollTop;
      overlay.scrollLeft = textarea.scrollLeft;
      syntax.scrollTop = textarea.scrollTop;
      syntax.scrollLeft = textarea.scrollLeft;
    }
    const resize = new ResizeObserver(() => {
      overlay.style.width = `${textarea.clientWidth}px`;
      overlay.style.height = `${textarea.clientHeight}px`;
      syntax.style.width = `${textarea.clientWidth}px`;
      syntax.style.height = `${textarea.clientHeight}px`;
      syncScroll();
    });
    resize.observe(textarea);
    cleanups.push(() => resize.disconnect());
    textarea.addEventListener("scroll", syncScroll);
    textarea.addEventListener("input", () => host.dispatchEvent(new Event("editor-update")));
    textarea.addEventListener("editor-update", () => host.dispatchEvent(new Event("editor-update")));
    root.querySelector('[data-id="yaml-direction"]')?.addEventListener("change", updateSyntax);
    host.addEventListener("editor-update", updateSyntax);
    updateSyntax();
    cleanups.push(addTools(host, label, () => textarea.value, query => {
      const matches = highlightText(overlay, query ? textarea.value : "", query);
      overlay.append(document.createTextNode("\n"));
      syncScroll();
      return matches;
    }, mark => {
      textarea.scrollTop = Math.max(0, mark.offsetTop - 30);
      textarea.scrollLeft = Math.max(0, mark.offsetLeft - 30);
      syncScroll();
    }));
  }
  const host = root.querySelector<HTMLElement>('[data-id="diff-results"]');
  if (!host) return () => cleanups.forEach(cleanup => cleanup());
  const title = document.createElement("span");
  title.textContent = "差异详情";
  host.prepend(title);
  cleanups.push(addTools(host, title, () => {
    const rows = host.querySelectorAll("table tr");
    return Array.from(rows, row => Array.from(row.children, cell => cell.textContent ?? "").join("\t")).join("\n");
  }, query => {
    const matches: HTMLElement[] = [];
    for (const pre of host.querySelectorAll<HTMLElement>("tbody pre")) {
      matches.push(...renderDiffValue(pre, query));
    }
    return matches;
  }, mark => {
    const details = mark.closest("details");
    if (details) details.open = true;
    mark.scrollIntoView({ block: "nearest", inline: "nearest" });
  }));
  return () => cleanups.forEach(cleanup => cleanup());
}
