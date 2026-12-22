import type { RenderResult } from "mermaid";

export interface DiagramFigure {
  figure: HTMLElement;
  image: HTMLImageElement;
  caption: HTMLElement;
  width: number;
  height: number;
}

function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

function png(image: HTMLImageElement, { width, height }: RenderResult): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("无法创建画布");
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("图片过大, 请导出 SVG")));
  });
}

export async function createFigure(result: RenderResult, number: number, requestedTheme = "default"): Promise<DiagramFigure> {
  // 固定 SVG 的原始尺寸, 让 PNG 导出与预览缩放无关.
  const svg = new DOMParser().parseFromString(result.svg, "image/svg+xml").documentElement;
  for (const image of svg.querySelectorAll("image")) {
    const href = (image.getAttribute("href") ?? image.getAttribute("xlink:href"))?.trim();
    if (href && !href.startsWith("#") && !/^data:image\//i.test(href)) {
      throw new Error("离线预览和导出不支持外部图片, 请移除图片引用或改用内嵌图片");
    }
  }
  // 主题不可用时 Mermaid 回退到默认主题, 但配置仍保留请求的名称.
  const theme = result.warnings.some(warning => warning.code === "THEME_UNAVAILABLE") ? "default" : requestedTheme;
  if (theme.split("-").includes("dark") || theme === "auto") {
    const style = svg.ownerDocument.createElementNS(svg.namespaceURI, "style");
    const dark = ":root { background-color: #1f2329; }";
    style.textContent = theme === "auto" ? `@media (prefers-color-scheme: dark) { ${dark} }` : dark;
    svg.append(style);
  }
  svg.setAttribute("width", String(result.width));
  svg.setAttribute("height", String(result.height));
  const xml = new XMLSerializer().serializeToString(svg);
  const image = new Image();
  image.alt = `图 ${number} · ${result.diagramType}`;
  image.draggable = false;
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
  await image.decode();

  const figure = document.createElement("figure");
  const caption = document.createElement("figcaption");
  caption.textContent = image.alt;
  const error = document.createElement("span");
  for (const format of ["SVG", "PNG"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary editor-action";
    button.textContent = `导出 ${format}`;
    button.onclick = async () => {
      error.textContent = "";
      try {
        const blob = format === "SVG" ? new Blob([xml], { type: "image/svg+xml" }) : await png(image, result);
        download(blob, `mermaid-${number}.${format.toLowerCase()}`);
      } catch (e) {
        error.textContent = String(e);
      }
    };
    caption.append(button);
  }
  caption.append(error);
  figure.append(caption, image);
  return { figure, image, caption, width: result.width, height: result.height };
}
