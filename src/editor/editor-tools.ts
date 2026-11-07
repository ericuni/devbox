import { initContentTools } from "./content-tools";
import { highlightText } from "./text-search";
import { highlightCode } from "./syntax-highlight";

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
    function updateSyntax() {
      const language = textarea.dataset.language === "yaml" ? "yaml" : "json";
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
    host.addEventListener("editor-update", updateSyntax);
    updateSyntax();
    cleanups.push(initContentTools(host, label, () => textarea.value, query => {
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
  return () => cleanups.forEach(cleanup => cleanup());
}
