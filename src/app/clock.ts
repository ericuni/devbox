import { formatBeijing } from "../lib/time-convert";
import { createCopyFeedback } from "../lib/copy-feedback";

export function initClock(onTick: (beijing: string, timestamp: string, iso: string) => void) {
  const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
  const clock = $<HTMLTimeElement>("#clock");
  const timestamp = $("#timestamp");
  const feedback = createCopyFeedback($("#clock-copy-status"), { pending: "正在复制…" });
  for (const [selector, value, label] of [
    ["#copy-clock", clock, "时间"],
    ["#copy-timestamp", timestamp, "时间戳"],
  ] as const) {
    $(selector).addEventListener("click", () => {
      void feedback.copy(value.textContent!, `${label}已复制`, "复制失败, 请重试");
    });
  }
  function updateClock() {
    const seconds = Math.floor(Date.now() / 1000);
    const beijing = formatBeijing(seconds * 1000);
    const iso = new Date(seconds * 1000).toISOString();
    const stamp = String(seconds);
    clock.textContent = beijing.slice(-8);
    clock.dateTime = iso;
    timestamp.textContent = stamp;
    onTick(beijing, stamp, iso);
  }
  updateClock();
  setInterval(updateClock, 1000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updateClock();
  });
}
