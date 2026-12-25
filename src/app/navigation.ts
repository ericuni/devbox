import type { WorkspaceController } from "./workspace";

export function initNavigation(workspace: WorkspaceController) {
  const buttons = document.querySelectorAll<HTMLButtonElement>("[data-tool]");
  for (const button of buttons) {
    button.addEventListener("click", () => {
      workspace.state.tool = button.dataset.tool!;
      for (const item of buttons) {
        const selected = item === button;
        item.classList.toggle("active", selected);
        if (selected) item.setAttribute("aria-current", "page");
        else item.removeAttribute("aria-current");
        document.getElementById(item.getAttribute("aria-controls")!)!.hidden = !selected;
      }
    });
  }
  const selected = [...buttons].find(button => button.dataset.tool === workspace.state.tool);
  (selected ?? buttons[0])?.click();
}
