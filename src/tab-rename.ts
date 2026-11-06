let dismissMenu = () => {};

export function initTabRename(button: HTMLButtonElement, close: HTMLButtonElement) {
  let input: HTMLInputElement | undefined;
  let finish: ((save: boolean, focus?: boolean) => void) | undefined;
  function rename() {
    dismissMenu();
    if (input) { input.focus(); return; }
    const editor = document.createElement("input");
    input = editor;
    editor.className = "tool-tab-name";
    editor.setAttribute("aria-label", "标签页名称");
    editor.value = button.textContent ?? "";
    editor.maxLength = 80;
    button.before(editor);
    button.hidden = true;
    finish = (save, focus = false) => {
      if (!input) return;
      const name = editor.value.trim();
      if (save && name) {
        button.textContent = name;
        button.title = name;
        close.setAttribute("aria-label", `关闭 ${name}`);
      }
      input = undefined;
      button.hidden = false;
      editor.remove();
      if (focus) button.focus();
    };
    editor.addEventListener("blur", () => finish?.(true));
    editor.addEventListener("keydown", event => {
      if (event.isComposing) return;
      if (event.key === "Enter" || event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        finish?.(event.key === "Enter", true);
      }
    });
    editor.focus();
    editor.select();
  }
  button.addEventListener("dblclick", rename);
  button.addEventListener("contextmenu", event => {
    event.preventDefault();
    dismissMenu();
    const menu = document.createElement("div");
    menu.className = "tool-tab-menu";
    menu.setAttribute("role", "menu");
    const action = document.createElement("button");
    action.type = "button";
    action.setAttribute("role", "menuitem");
    action.textContent = "rename";
    menu.append(action);
    document.body.append(menu);
    const rect = button.getBoundingClientRect();
    const x = event.clientX || rect.left;
    const y = event.clientY || rect.bottom;
    menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - menu.offsetWidth - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - menu.offsetHeight - 4))}px`;
    const controller = new AbortController();
    dismissMenu = () => {
      menu.remove();
      controller.abort();
      dismissMenu = () => {};
    };
    const options = { signal: controller.signal };
    action.addEventListener("click", rename);
    document.addEventListener("pointerdown", e => {
      if (!menu.contains(e.target as Node)) dismissMenu();
    }, options);
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" || e.key === "Tab") {
        e.preventDefault();
        dismissMenu();
        button.focus();
      }
    }, options);
    window.addEventListener("resize", () => dismissMenu(), options);
    document.addEventListener("scroll", () => dismissMenu(), { ...options, capture: true });
    action.focus();
  });
  return () => { dismissMenu(); finish?.(false); };
}
