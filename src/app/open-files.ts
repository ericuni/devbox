import { isMyGo } from "mygo-runtime";
import { events, FileService, type OpenedFile } from "../mygo";
import type { SavedTab } from "./workspace";

function tabName(name: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

function fileType(name: string) {
  const ext = name.slice(name.lastIndexOf(".")).toLowerCase();
  switch (ext) {
    case ".json": return "json";
    case ".yaml": case ".yml": return "yaml";
    case ".mmd": case ".mermaid": case ".md": case ".markdown": return "mermaid";
  }
}

async function readFile(file: File): Promise<OpenedFile> {
  const name = file.name;
  if (!fileType(name)) return { name, text: "", error: "不支持的文件类型" };
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    return { name, text, error: "" };
  } catch {
    return { name, text: "", error: "读取失败，请检查文件及 UTF-8 编码" };
  }
}

export function initOpenFiles(open: (tool: string, tab: SavedTab) => void) {
  const picker = document.querySelector<HTMLInputElement>("#file-picker")!;
  const error = document.getElementById("file-error")!;
  function showError(message: string) {
    error.textContent = message;
    error.hidden = !message;
  }

  function openBatch(files: OpenedFile[]) {
    const failed = files.filter(file => file.error);
    showError(failed.map(file => `${file.name}：${file.error}`).join("；"));
    if (files.length === 2 && !failed.length && files.every(file => fileType(file.name) === "json")) {
      const left = files[0]!, right = files[1]!;
      open("diff", {
        name: `${tabName(left.name)} ↔ ${tabName(right.name)}`,
        fields: { "diff-left": left.text, "diff-right": right.text },
      });
      return;
    }
    for (const file of files) {
      const type = fileType(file.name);
      if (!type || file.error) continue;
      const name = tabName(file.name);
      if (type === "mermaid") open("mermaid", { name, fields: { "mermaid-source": file.text } });
      else open("json", { name, fields: { "json-source": file.text, "json-format": type } });
    }
  }

  function readFiles(files: FileList) {
    void Promise.all(Array.from(files, readFile)).then(openBatch);
  }
  document.getElementById("open-files")!.onclick = () => picker.click();
  picker.onchange = () => {
    if (picker.files?.length) readFiles(picker.files);
    picker.value = "";
  };
  document.addEventListener("keydown", event => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "o") return;
    event.preventDefault();
    if (!event.repeat) picker.click();
  });
  document.addEventListener("dragover", event => {
    if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
  });
  document.addEventListener("drop", event => {
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    readFiles(event.dataTransfer.files);
  });

  if (isMyGo()) {
    async function receive() {
      try {
        for (const batch of await FileService.takeFiles()) openBatch(batch);
      } catch {
        showError("无法读取系统打开的文件");
      }
    }
    events.filesPending.on(receive);
    void receive();
  }
}
