import { toolElements } from "../../app/tool-template";
import { setEditorValue } from "../../editor/editor-value";
import { createFigure } from "./mermaid-figure";
import { diagramSources, examples } from "./mermaid-source";
import { initViewer } from "./mermaid-viewer";

export function initMermaidTool(root: HTMLElement, createTab: () => HTMLElement) {
  const required = toolElements(root, "mermaid");
  const source = required<HTMLTextAreaElement>("source");
  const example = required<HTMLSelectElement>("example");
  const status = required("status");
  const viewer = initViewer(root);
  let timer: ReturnType<typeof setTimeout>;
  let revision = 0;

  async function renderPreview(current: number) {
    const diagrams = diagramSources(source.value);
    if (!diagrams.length) {
      viewer.show([]);
      status.textContent = "未找到非空的 Mermaid 图表";
      return;
    }
    let number = 0;
    try {
      const { prepare, renderSync } = await import("mermaid");
      const warnings: string[] = [];
      const figures = [];
      for (const text of diagrams) {
        if (current !== revision) return;
        number++;
        const options = { id: `diagram-${number}`, config: { securityLevel: "strict" as const } };
        // prepare 缓存解析结果, renderSync 复用同一份图表配置.
        const { config } = await prepare(text, options);
        if (current !== revision) return;
        const result = renderSync(text, options);
        for (const { code, message } of result.warnings) {
          warnings.push(`图 ${number} 警告 [${code}] ${message}`);
        }
        figures.push(await createFigure(result, number, config.theme));
      }
      if (current !== revision) return;
      viewer.show(figures);
      status.textContent = [`已渲染 ${number} 张图`, ...warnings].join("\n");
    } catch (error) {
      if (current !== revision) return;
      const stale = viewer.hasPreview() ? " (保留上次预览)" : "";
      status.classList.add("error");
      const action = number ? `图 ${number} 渲染` : "加载";
      status.textContent = `${action}失败${stale} · ${String(error)}`;
      source.setAttribute("aria-invalid", "true");
    }
  }

  function update() {
    clearTimeout(timer);
    const current = ++revision;
    source.removeAttribute("aria-invalid");
    status.classList.remove("error");
    if (!source.value.trim()) {
      viewer.show([]);
      status.textContent = "粘贴源码后自动渲染, 支持多个 Mermaid 代码块";
      return;
    }
    status.textContent = "渲染中…";
    timer = setTimeout(() => renderPreview(current), 300);
  }

  for (const [name, text] of Object.entries(examples)) example.add(new Option(name, text));
  example.onchange = () => {
    const text = example.value;
    example.selectedIndex = 0;
    if (!text) return;
    const target = source.value.trim() ? toolElements(createTab(), "mermaid") : required;
    setEditorValue(target("source"), text);
  };
  required("clear").onclick = () => {
    setEditorValue(source, "");
    source.focus();
  };
  source.addEventListener("input", update);
  source.addEventListener("editor-update", update);
  update();
  return () => {
    revision++;
    clearTimeout(timer);
    viewer.dispose();
  };
}
