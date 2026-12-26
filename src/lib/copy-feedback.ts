import { copyText } from "../platform/clipboard";

export function createCopyFeedback(target: HTMLElement, options: { duration?: number; empty?: string; pending?: string } = {}) {
  const initial = target.textContent;
  let revision = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function clear() {
    ++revision;
    clearTimeout(timer);
    target.textContent = initial;
  }

  async function copy(text: string, message = "已复制", failure = "复制失败") {
    const current = ++revision;
    clearTimeout(timer);
    if (!text && options.empty) {
      message = options.empty;
    } else {
      if (options.pending) target.textContent = options.pending;
      try {
        await copyText(text);
      } catch {
        message = failure;
      }
    }
    if (current !== revision || !target.isConnected) return;
    target.textContent = message;
    timer = setTimeout(clear, options.duration ?? 2000);
  }

  return { copy, clear };
}
