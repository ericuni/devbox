import "./json-tool";
import { DemoService, events } from "./mygo";
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
try {
 const info = await DemoService.info(); $("#info").textContent = `${info.os}/${info.arch} · ${info.goVersion} · MyGo 0.5.5`;
 events.tick.on((time) => { $("#clock").textContent = new Date(time).toLocaleTimeString(); });
} catch (error) { $("#info").textContent = `连接失败：${String(error)}。请从 macOS App 打开。`; }
