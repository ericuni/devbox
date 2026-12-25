import { DefaultService } from "../mygo";

type Fields = Record<string, string | boolean>;
export type SavedTab = { name: string; fields: Fields };
type ToolState = { active: number; tabs: SavedTab[] };
type Workspace = { tool: string; tools: Record<string, ToolState> };

declare global {
  interface Window {
    snapshotWorkspace?: () => string;
  }
}

export async function loadWorkspace(): Promise<Workspace> {
  const empty = { tool: "json", tools: {} };
  try {
    const data = await DefaultService.loadWorkspace();
    if (!data) return empty;
    const state = JSON.parse(data);
    if (typeof state?.tool !== "string" || !state.tools) return empty;
    for (const tool of Object.values<ToolState>(state.tools)) {
      if (!Array.isArray(tool?.tabs) || !Number.isInteger(tool.active) || !tool.tabs[tool.active]) return empty;
      for (const tab of tool.tabs) {
        if (typeof tab?.name !== "string" || !tab.fields || typeof tab.fields !== "object") return empty;
      }
    }
    return state;
  } catch (error) {
    console.warn("Cannot restore workspace", error);
    return empty;
  }
}

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export function initFields(form: HTMLFormElement, saved: Fields | undefined) {
  const fields = form.querySelectorAll<Field>("[data-persist]");
  for (const field of fields) {
    const value = saved?.[field.dataset.id!];
    if (field instanceof HTMLInputElement && field.type === "checkbox") {
      if (typeof value === "boolean") field.checked = value;
    } else if (typeof value === "string") {
      if (!(field instanceof HTMLSelectElement) || [...field.options].some(option => option.value === value)) {
        field.value = value;
      }
    }
  }
  return () => {
    const values: Fields = {};
    for (const field of fields) {
      values[field.dataset.id!] = field instanceof HTMLInputElement && field.type === "checkbox"
        ? field.checked : field.value;
    }
    return values;
  };
}

export type WorkspaceController = ReturnType<typeof createWorkspace>;

export function createWorkspace(state: Workspace) {
  const readers = new Map<string, () => ToolState>();
  return { state, readers };
}

export function snapshotWorkspace({ state, readers }: WorkspaceController) {
  const tools = Object.fromEntries([...readers].map(([id, read]) => [id, read()]));
  return JSON.stringify({ tool: state.tool, tools });
}
