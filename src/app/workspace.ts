import { DefaultService } from "../mygo";

type Fields = Record<string, string | boolean>;
export type SavedTab = { name: string; fields: Fields };
export type Workspace = Record<string, SavedTab[]>;

declare global {
  interface Window {
    snapshotWorkspace?: () => string;
  }
}

export async function loadWorkspace(): Promise<Workspace> {
  try {
    const data = await DefaultService.loadWorkspace();
    if (!data) return {};
    const state = JSON.parse(data);
    for (const tabs of Object.values<SavedTab[]>(state)) {
      if (!Array.isArray(tabs)) return {};
      for (const tab of tabs) {
        if (typeof tab?.name !== "string" || !tab.fields || typeof tab.fields !== "object") return {};
      }
    }
    return state;
  } catch (error) {
    console.warn("Cannot restore workspace", error);
    return {};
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
