import "./app/navigation";
import { DefaultService } from "./mygo";
import { copyText } from "./platform/clipboard";
import { initTimeTool } from "./tools/time/time-tool";
import { initToolTabs } from "./app/tool-tabs";
import { initJSONTool } from "./tools/json/json-tool";
import { initYAMLTool } from "./tools/yaml/yaml-tool";
import { initDiffTool } from "./tools/diff/diff-tool";

initToolTabs([
  { id: "json", init: initJSONTool },
  { id: "yaml", init: initYAMLTool },
  { id: "diff", init: initDiffTool },
]);
initTimeTool();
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
      await copyText(text);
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
 const info = await DefaultService.info(); $("#info").textContent = `${info.os}/${info.arch} · ${info.goVersion} · MyGo 0.5.5`;
} catch { $("#info").textContent = "本地模式 · jq 查询请使用桌面应用"; }
