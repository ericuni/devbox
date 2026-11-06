import { initJSONTool } from "../tools/json/json-tool";
import { initYAMLTool } from "../tools/yaml/yaml-tool";
import { initDiffTool } from "../tools/diff/diff-tool";
import { initEditorTools } from "../editor/editor-tools";
import { initTabRename } from "./tab-rename";

export function initToolTabs() {
  for (const [tool, init] of [["json", initJSONTool], ["yaml", initYAMLTool], ["diff", initDiffTool]] as const) {
    const panel = document.getElementById(`${tool}-panel`)!;
    const template = panel.querySelector("form")!.cloneNode(true) as HTMLFormElement;
    panel.replaceChildren();
    const toolbar = document.createElement("div");
    toolbar.className = "tool-tabs";
    const list = document.createElement("div");
    list.className = "tool-tab-list";
    list.setAttribute("role", "tablist");
    list.setAttribute("aria-label", `${panel.getAttribute("aria-label")} 标签页`);
    const add = document.createElement("button");
    add.type = "button";
    add.className = "secondary tool-tab-add";
    add.textContent = "+";
    add.setAttribute("aria-label", "新建标签页");
    toolbar.append(list, add);
    panel.append(toolbar);
    let sequence = 0;
    let active: Tab | undefined;
    type Tab = { item: HTMLElement; button: HTMLButtonElement; view: HTMLElement; dispose: () => void };
    const tabs: Tab[] = [];
    function select(tab: Tab, focus = false) {
      active = tab;
      for (const item of tabs) {
        const selected = item === tab;
        item.view.hidden = !selected;
        item.button.setAttribute("aria-selected", String(selected));
        item.button.tabIndex = selected ? 0 : -1;
        item.item.classList.toggle("active", selected);
      }
      if (focus) tab.button.focus();
      tab.button.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    function create() {
      const number = ++sequence;
      const id = `${tool}-tab-${number}`;
      const view = document.createElement("div");
      view.className = "tool-tab-view";
      view.id = `${id}-panel`;
      view.setAttribute("role", "tabpanel");
      view.setAttribute("aria-labelledby", id);
      const form = template.cloneNode(true) as HTMLFormElement;
      for (const element of [form, ...form.querySelectorAll<HTMLElement>("[id]")]) {
        element.dataset.id = element.id;
        element.id = `${element.id}-${number}`;
      }
      for (const label of form.querySelectorAll<HTMLLabelElement>("label[for]")) label.htmlFor += `-${number}`;
      view.append(form);
      panel.append(view);
      const item = document.createElement("div");
      item.className = "tool-tab";
      item.setAttribute("role", "presentation");
      const button = document.createElement("button");
      button.type = "button";
      button.id = id;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", view.id);
      button.textContent = `Tab ${number}`;
      const close = document.createElement("button");
      close.type = "button";
      close.className = "tool-tab-close";
      close.textContent = "×";
      close.setAttribute("aria-label", `关闭 Tab ${number}`);
      item.append(button, close);
      list.append(item);
      const disposeTool = init(view);
      const disposeEditors = initEditorTools(view);
      const disposeRename = initTabRename(button, close);
      const tab: Tab = { item, button, view, dispose: () => { disposeRename(); disposeTool(); disposeEditors(); } };
      tabs.push(tab);
      button.addEventListener("click", () => select(tab));
      button.addEventListener("keydown", event => {
        const index = tabs.indexOf(tab);
        let next: number;
        if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tabs.length - 1;
        else return;
        event.preventDefault();
        select(tabs[next]!, true);
      });
      close.addEventListener("click", () => {
        const index = tabs.indexOf(tab);
        tabs.splice(index, 1);
        tab.dispose();
        item.remove();
        view.remove();
        if (!tabs.length) create();
        else if (active === tab) select(tabs[Math.min(index, tabs.length - 1)]!, true);
      });
      select(tab, number > 1);
    }
    add.addEventListener("click", create);
    create();
  }
}
