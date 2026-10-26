import "./json-tool";
import "./yaml-tool";
import "./diff-tool";
import "./navigation";
import { DemoService, events } from "./mygo";
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
try {
 const info = await DemoService.info(); $("#info").textContent = `${info.os}/${info.arch} · ${info.goVersion} · MyGo 0.5.5`;
 events.tick.on((time) => { $("#clock").textContent = new Date(time).toLocaleTimeString(); });
} catch { $("#info").textContent = "本地模式 · jq 查询请使用桌面应用"; }
