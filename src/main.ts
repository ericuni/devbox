import "./json-tool";
import "./yaml-tool";
import "./diff-tool";
import "./navigation";
import { DemoService } from "./mygo";
import { isMyGo } from "mygo-runtime";
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const clock = $<HTMLTimeElement>("#clock");
const timestamp = $("#timestamp");
const copyStatus = $("#clock-copy-status");
let copyRevision = 0;
let copyTimer: ReturnType<typeof setTimeout> | undefined;
for (const [selector, value, label] of [
  ["#copy-clock", clock, "时间"],
  ["#copy-timestamp", timestamp, "时间戳"],
] as const) {
  $(selector).addEventListener("click", async () => {
    const current = ++copyRevision;
    const text = value.textContent!;
    clearTimeout(copyTimer);
    copyStatus.textContent = "正在复制…";
    try {
      if (isMyGo()) await DemoService.copyText(text);
      else await navigator.clipboard.writeText(text);
      if (current !== copyRevision) return;
      copyStatus.textContent = `${label}已复制`;
    } catch {
      if (current !== copyRevision) return;
      copyStatus.textContent = "复制失败, 请重试";
    }
    copyTimer = setTimeout(() => { copyStatus.textContent = ""; }, 2000);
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
try {
 const info = await DemoService.info(); $("#info").textContent = `${info.os}/${info.arch} · ${info.goVersion} · MyGo 0.5.5`;
} catch { $("#info").textContent = "本地模式 · jq 查询请使用桌面应用"; }
