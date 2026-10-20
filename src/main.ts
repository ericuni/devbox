import { Channel } from "mygo-runtime";
import { Greeter, events } from "./mygo";
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const start = $<HTMLButtonElement>("#start"), stop = $<HTMLButtonElement>("#stop"), output = $("#output");
let active: Channel<string> | undefined;
let stopped = false;
$("#greet").addEventListener("submit", async (e) => {
 e.preventDefault();
 try { $("#greeting").textContent = await Greeter.greet($<HTMLInputElement>("#name").value); }
 catch (error) { $("#greeting").textContent = `调用失败：${String(error)}`; }
});
start.addEventListener("click", async () => {
 if (active) return;
 const channel = new Channel<string>(); active = channel; stopped = false;
 start.disabled = true; stop.disabled = false; output.textContent = ""; $("#status").textContent = "正在接收…";
 const completion = Greeter.stream(channel).then(() => ({error: undefined}), (error: unknown) => ({error}));
 try {
  for await (const line of channel) { output.textContent += line + "\n"; output.scrollTop = output.scrollHeight; }
  const result = await completion;
  if (result.error && !stopped) throw result.error;
  $("#status").textContent = stopped ? "已停止 · 后端任务已取消" : "完成 · 已收到 40 条日志";
 } catch (error) { channel.close(); $("#status").textContent = `输出失败：${String(error)}`; }
 finally { active = undefined; start.disabled = false; stop.disabled = true; }
});
stop.addEventListener("click", () => { stopped = true; stop.disabled = true; active?.close(); });
try {
 const info = await Greeter.info(); $("#info").textContent = `${info.os}/${info.arch} · ${info.goVersion} · MyGo 0.5.5`;
 events.tick.on((time) => { $("#clock").textContent = new Date(time).toLocaleTimeString(); });
} catch (error) { $("#info").textContent = `连接失败：${String(error)}。请从 macOS App 打开。`; }
