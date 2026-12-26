import { initNavigation } from "./app/navigation";
import { DefaultService } from "./mygo";
import { initClock } from "./app/clock";
import { initTimeTool } from "./tools/time/time-tool";
import { initToolTabs } from "./app/tool-tabs";
import { initJSONTool } from "./tools/json/json-tool";
import { initYAMLTool } from "./tools/yaml/yaml-tool";
import { initDiffTool } from "./tools/diff/diff-tool";
import { initMermaidTool } from "./tools/mermaid/mermaid-tool";
import { initURLTool } from "./tools/url/url-tool";
import { loadWorkspace } from "./app/workspace";

const workspace = await loadWorkspace();
const tabs = initToolTabs([
  { id: "json", init: initJSONTool },
  { id: "yaml", init: initYAMLTool },
  { id: "diff", init: initDiffTool },
  { id: "url", init: initURLTool },
  { id: "mermaid", init: initMermaidTool },
], workspace);
initNavigation(tabs.activate);
window.snapshotWorkspace = tabs.snapshotWorkspace;
const updateTimeTool = initTimeTool();
initClock(updateTimeTool);

const infoLabel = document.querySelector<HTMLElement>("#info")!;
try {
  const info = await DefaultService.info();
  infoLabel.textContent = `${info.os}/${info.arch} · ${info.goVersion} · MyGo 0.5.5`;
} catch {
  infoLabel.textContent = "本地模式 · jq 查询请使用桌面应用";
}
