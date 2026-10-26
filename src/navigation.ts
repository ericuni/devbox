const buttons = document.querySelectorAll<HTMLButtonElement>("[data-tool]");
for (const button of buttons) {
  button.addEventListener("click", () => {
    for (const item of buttons) {
      const selected = item === button;
      item.classList.toggle("active", selected);
      if (selected) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
      document.getElementById(item.getAttribute("aria-controls")!)!.hidden = !selected;
    }
    document.querySelector("#page-title")!.textContent = document.getElementById(button.getAttribute("aria-controls")!)!.getAttribute("aria-label");
  });
}
