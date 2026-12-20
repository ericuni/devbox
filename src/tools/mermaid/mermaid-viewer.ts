import { toolElements } from "../../app/tool-template";
import type { DiagramFigure } from "./mermaid-figure";

const maxNativeScale = 8;
const minManualZoom = 0.01;

function fitZoom(diagrams: DiagramFigure[], width: number, height: number) {
  let imageHeight = 0;
  let captionHeight = 0;
  for (const diagram of diagrams) {
    imageHeight += diagram.height * Math.min(1, width / diagram.width);
    captionHeight += diagram.caption.offsetHeight;
  }
  // 图片平均可用高度不足一行标题时, 按宽度显示并允许纵向滚动.
  const available = height - captionHeight;
  return available < captionHeight ? 1 : Math.min(1, available / imageHeight);
}

function initFullscreen(preview: HTMLElement, dialog: HTMLDialogElement, button: HTMLElement) {
  const container = preview.parentElement!;
  button.onclick = () => {
    if (dialog.open) {
      dialog.close();
      return;
    }
    dialog.append(preview);
    button.textContent = "退出全屏";
    dialog.showModal();
    button.focus({ preventScroll: true });
  };
  dialog.onclose = () => {
    container.append(preview);
    button.textContent = "全屏";
    button.focus({ preventScroll: true });
  };
}

export function initViewer(root: HTMLElement) {
  const required = toolElements(root, "mermaid");
  const canvas = required("canvas");
  const scale = required("scale");
  initFullscreen(canvas.parentElement!, required<HTMLDialogElement>("fullscreen"), required("expand"));
  let diagrams: DiagramFigure[] = [];
  let zoom = 1;
  let fit = false;

  function layout() {
    const viewportWidth = canvas.clientWidth;
    if (!viewportWidth) return;
    // 100% 表示适应宽度, 但放大上限按每张图的原始尺寸计算.
    const widest = diagrams.reduce((max, diagram) => Math.max(max, diagram.width), 0);
    const maxZoom = maxNativeScale * Math.max(1, widest / viewportWidth);
    if (fit && diagrams.length) zoom = fitZoom(diagrams, viewportWidth, canvas.clientHeight);
    zoom = Math.min(zoom, maxZoom);
    for (const { image, width } of diagrams) {
      const scaled = Math.min(viewportWidth, width) * zoom;
      image.style.width = `${Math.min(scaled, width * maxNativeScale)}px`;
    }
    scale.textContent = zoom < minManualZoom ? "<1%" : Math.round(zoom * 100) + "%";
  }

  function magnify(factor: number) {
    const viewport = canvas.getBoundingClientRect();
    const centerX = viewport.left + canvas.clientWidth / 2;
    const centerY = viewport.top + canvas.clientHeight / 2;
    // 标题栏不参与缩放. 中心落在标题栏时, 保持它到下方图片的距离.
    const anchor = diagrams.find(item => item.image.getBoundingClientRect().bottom >= centerY);
    const image = (anchor ?? diagrams.at(-1))?.image;
    if (!image) return;
    const before = image.getBoundingClientRect();
    if (!before.width || !before.height) return;
    const x = (centerX - before.left) / before.width;
    const y = centerY > before.bottom ? before.height / 2 : centerY - before.top;

    if (factor <= 1 && zoom <= minManualZoom) return;
    fit = false;
    zoom = Math.max(minManualZoom, zoom * factor);
    layout();

    const after = image.getBoundingClientRect();
    const offsetY = y < 0 ? y : y * after.height / before.height;
    canvas.scrollBy(
      after.left + x * after.width - viewport.left - canvas.clientWidth / 2,
      after.top + offsetY - viewport.top - canvas.clientHeight / 2,
    );
  }

  required("in").onclick = () => magnify(1.25);
  required("out").onclick = () => magnify(0.8);
  required("fit").onclick = () => {
    fit = true;
    layout();
    canvas.scrollTo(0, 0);
  };
  canvas.addEventListener("wheel", event => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    magnify(Math.exp(-event.deltaY / 300));
  }, { passive: false });

  // WebKit 的捏合事件给出相对手势起点的缩放比例.
  let gestureZoom = 1;
  canvas.addEventListener("gesturestart", event => {
    event.preventDefault();
    gestureZoom = zoom;
  });
  canvas.addEventListener("gesturechange", event => {
    event.preventDefault();
    const { scale } = event as Event & { scale: number };
    magnify(gestureZoom * scale / zoom);
  });

  let dragX = 0, dragY = 0;
  canvas.onpointerdown = event => {
    if (event.button !== 0 || (event.target as Element).closest("button")) return;
    canvas.setPointerCapture(event.pointerId);
    dragX = event.clientX + canvas.scrollLeft;
    dragY = event.clientY + canvas.scrollTop;
  };
  canvas.onpointermove = event => {
    if (canvas.hasPointerCapture(event.pointerId)) canvas.scrollTo(dragX - event.clientX, dragY - event.clientY);
  };

  function show(next: DiagramFigure[]) {
    diagrams = next;
    canvas.replaceChildren(...diagrams.map(item => item.figure));
    if (!diagrams.length) {
      fit = false;
      zoom = 1;
    }
    layout();
  }

  const observer = new ResizeObserver(layout);
  observer.observe(canvas);
  return { show, hasPreview: () => diagrams.length > 0, dispose: () => observer.disconnect() };
}
