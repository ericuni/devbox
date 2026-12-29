import { initOpenFiles } from "./app/open-files";
import { initNavigation } from "./app/navigation";
import { initClock } from "./app/clock";
import { initTimeTool } from "./tools/time/time-tool";
import { initToolTabs } from "./app/tool-tabs";
import { initJSONTool } from "./tools/json/json-tool";
import { initConvertTool } from "./tools/convert/convert-tool";
import { initDiffTool } from "./tools/diff/diff-tool";
import { initMermaidTool } from "./tools/mermaid/mermaid-tool";
import { initURLTool } from "./tools/url/url-tool";
import { loadWorkspace } from "./app/workspace";

const workspace = await loadWorkspace();
const tabs = initToolTabs([
  { id: "json", init: initJSONTool },
  { id: "convert", init: initConvertTool },
  { id: "diff", init: initDiffTool },
  { id: "url", init: initURLTool },
  { id: "mermaid", init: initMermaidTool },
], workspace);
initNavigation(tabs.activate);
window.snapshotWorkspace = tabs.snapshotWorkspace;
const updateTimeTool = initTimeTool();
initClock(updateTimeTool);
initOpenFiles(tabs.open);
