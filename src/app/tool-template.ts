// 模板中 form 及其带 id 的子元素使用稳定的工具前缀 ID.
// 克隆后 data-id 保留模板 ID, 供工具控制器在 root 内查询.
// 实际 DOM ID 和 label[for] 添加标签页序号, 避免不同标签页相互引用.
// 当前模板仅使用 label[for] 引用内部 ID; 新增其他引用属性时需同步映射.
export function cloneToolForm(template: HTMLFormElement, number: number): HTMLFormElement {
  const form = template.cloneNode(true) as HTMLFormElement;
  for (const element of [form, ...form.querySelectorAll<HTMLElement>("[id]")]) {
    element.dataset.id = element.id;
    element.id = `${element.id}-${number}`;
  }
  for (const label of form.querySelectorAll<HTMLLabelElement>("label[for]")) {
    label.htmlFor += `-${number}`;
  }
  return form;
}
