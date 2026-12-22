import { initEditorTools } from "../editor/editor-tools";
import { initTabRename } from "./tab-rename";
import { cloneToolForm } from "./tool-template";

interface ToolTabDefinition {
  id: string;
  init: (root: HTMLElement, createTab: () => HTMLElement) => () => void;
}

export function initToolTabs(tools: readonly ToolTabDefinition[]) {
  for (const { id: tool, init } of tools) {
    const panel = document.getElementById(`${tool}-panel`)!;
    const template = panel.querySelector<HTMLFormElement>(":scope > form[data-tab-template]");
    if (!template) throw new Error(`Missing tab template for ${tool}`);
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
    template.replaceWith(toolbar);
    template.removeAttribute("data-tab-template");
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
    const create = () => {
      const number = ++sequence;
      const id = `${tool}-tab-${number}`;
      const view = document.createElement("div");
      view.className = "tool-tab-view";
      view.id = `${id}-panel`;
      view.setAttribute("role", "tabpanel");
      view.setAttribute("aria-labelledby", id);
      const form = cloneToolForm(template, number);
      view.append(form);
      const previousView = tabs.at(-1)?.view ?? toolbar;
      previousView.after(view);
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
      const disposeTool = init(view, create);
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
      return view;
    };
    add.addEventListener("click", create);
    create();
  }
}
