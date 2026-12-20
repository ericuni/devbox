import { initJSONFold } from "./json-fold";
import { initContentTools } from "./content-tools";
import { highlightText } from "./text-search";
import { highlightCode } from "./syntax-highlight";

// Token markup for large documents can cost more than formatting and comparison combined.
const viewportHighlightThreshold = 128 * 1024;

// Textareas declare data-language (defaults to JSON); editor-update refreshes text and language.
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
    let lineStarts: number[] = [];
    const visibleCode = document.createElement("span");
    let firstLine = -1, endLine = -1;
    let lineHeight = 0;
    let viewportWidth = -1, viewportHeight = -1;

    function syncScroll() {
      // 搜索栏改变布局后, 先同步尺寸, 避免旧视口限制高亮层的滚动范围.
      const width = textarea.clientWidth, height = textarea.clientHeight;
      if (width !== viewportWidth || height !== viewportHeight) {
        viewportWidth = width;
        viewportHeight = height;
        overlay.style.width = syntax.style.width = `${width}px`;
        overlay.style.height = syntax.style.height = `${height}px`;
      }
      overlay.scrollTop = textarea.scrollTop;
      overlay.scrollLeft = textarea.scrollLeft;
      if (!lineStarts.length) {
        syntax.scrollTop = textarea.scrollTop;
        syntax.scrollLeft = textarea.scrollLeft;
        return;
      }
      const top = Math.max(0, textarea.scrollTop);
      const firstVisible = Math.floor(top / lineHeight);
      const endVisible = Math.min(lineStarts.length, Math.ceil((top + textarea.clientHeight) / lineHeight) + 1);
      if (firstLine < 0 || firstVisible < firstLine || endVisible > endLine) {
        firstLine = Math.max(0, firstVisible - 8);
        endLine = Math.min(lineStarts.length, endVisible + 8);
        const source = lastText!.slice(lineStarts[firstLine], lineStarts[endLine]);
        visibleCode.innerHTML = highlightCode(source, "json") + "\n";
      }
      visibleCode.style.transform = `translate(${-textarea.scrollLeft}px, ${firstLine * lineHeight - top}px)`;
    }

    function updateSyntax() {
      const language = textarea.dataset.language ?? "json";
      const text = textarea.value;
      if (lastText === text && lastLanguage === language) return;
      lastText = text;
      lastLanguage = language;
      lineStarts = [];
      firstLine = endLine = -1;
      const windowed = language === "json" && text.length > viewportHighlightThreshold;
      surface.classList.toggle("windowed-json", windowed);
      if (windowed) {
        lineHeight = parseFloat(getComputedStyle(textarea).lineHeight);
        lineStarts.push(0);
        for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) {
          lineStarts.push(i + 1);
        }
        syntax.replaceChildren(visibleCode);
        syntax.scrollTop = syntax.scrollLeft = 0;
      } else {
        if (language === "plain") syntax.textContent = text + "\n";
        else syntax.innerHTML = highlightCode(text, language === "yaml" ? "yaml" : "json") + "\n";
      }
      syncScroll();
    }
    const resize = new ResizeObserver(syncScroll);
    resize.observe(textarea);
    cleanups.push(() => resize.disconnect());
    textarea.addEventListener("scroll", syncScroll);
    updateSyntax();
    let folding: ReturnType<typeof initJSONFold> | undefined;
    const content = initContentTools(host, label, () => textarea.value, query => {
      folding?.search(Boolean(query));
      const matches = highlightText(overlay, query ? textarea.value : "", query);
      overlay.append(document.createTextNode("\n"));
      syncScroll();
      return matches;
    }, mark => {
      textarea.scrollTop = Math.max(0, mark.offsetTop - 30);
      textarea.scrollLeft = Math.max(0, mark.offsetLeft - 30);
      syncScroll();
    });
    if (textarea.dataset.id === "json-result") {
      folding = initJSONFold(textarea, surface, host.querySelector<HTMLElement>(".editor-heading")!);
      cleanups.push(folding.dispose);
    }
    function refresh() {
      updateSyntax();
      content.refreshSearch();
    }
    textarea.addEventListener("input", refresh);
    textarea.addEventListener("editor-update", refresh);
    cleanups.push(content.dispose);
  }
  return () => cleanups.forEach(cleanup => cleanup());
}
