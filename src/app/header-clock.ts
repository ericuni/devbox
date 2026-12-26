import { createCopyFeedback } from "../lib/copy-feedback";

export function initHeaderClock() {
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
    const now = new Date();
    clock.textContent = now.toLocaleTimeString();
    clock.dateTime = now.toISOString();
    timestamp.textContent = String(Math.floor(now.getTime() / 1000));
  }
  updateClock();
  setInterval(updateClock, 1000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updateClock();
  });
}
