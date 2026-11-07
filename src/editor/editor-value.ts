export function refreshEditor(editor: HTMLTextAreaElement) {
  editor.dispatchEvent(new Event("editor-update"));
}

export function setEditorValue(editor: HTMLTextAreaElement, value: string) {
  editor.value = value;
  refreshEditor(editor);
}
