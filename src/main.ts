import { initNavigation } from "./app/navigation";
import { DefaultService } from "./mygo";
import { initHeaderClock } from "./app/header-clock";
import { initTimeTool } from "./tools/time/time-tool";
import { initToolTabs } from "./app/tool-tabs";
import { initJSONTool } from "./tools/json/json-tool";
import { initYAMLTool } from "./tools/yaml/yaml-tool";
import { initDiffTool } from "./tools/diff/diff-tool";
import { initMermaidTool } from "./tools/mermaid/mermaid-tool";
import { initURLTool } from "./tools/url/url-tool";
import { createWorkspace, loadWorkspace, snapshotWorkspace } from "./app/workspace";

const workspace = createWorkspace(await loadWorkspace());
initNavigation(workspace);
initToolTabs([
  { id: "json", init: initJSONTool },
  { id: "yaml", init: initYAMLTool },
  { id: "diff", init: initDiffTool },
  { id: "url", init: initURLTool },
  { id: "mermaid", init: initMermaidTool },
], workspace);
initTimeTool();
initHeaderClock();
window.snapshotWorkspace = () => snapshotWorkspace(workspace);

const infoLabel = document.querySelector<HTMLElement>("#info")!;
try {
  const info = await DefaultService.info();
  infoLabel.textContent = `${info.os}/${info.arch} · ${info.goVersion} · MyGo 0.5.5`;
} catch {
  infoLabel.textContent = "本地模式 · jq 查询请使用桌面应用";
}
