import { initContentTools } from "../../editor/content-tools";
import { renderDiffValue } from "./diff-view";

export function initDiffSearch(host: HTMLElement) {
  const title = document.createElement("span");
  title.textContent = "差异详情";
  host.prepend(title);
  return initContentTools(host, title, () => {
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
  });
}
