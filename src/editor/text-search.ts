export function findMatches(text: string, query: string): number[] {
  if (!query) return [];
  const matches: number[] = [];
  for (let offset = text.indexOf(query); offset !== -1; offset = text.indexOf(query, offset + query.length)) {
    matches.push(offset);
  }
  return matches;
}

export function highlightText(container: HTMLElement, text: string, query: string): HTMLElement[] {
  const fragment = document.createDocumentFragment();
  const marks: HTMLElement[] = [];
  let end = 0;
  for (const start of findMatches(text, query)) {
    fragment.append(document.createTextNode(text.slice(end, start)));
    const mark = document.createElement("mark");
    mark.textContent = text.slice(start, start + query.length);
    fragment.append(mark);
    marks.push(mark);
    end = start + query.length;
  }
  fragment.append(document.createTextNode(text.slice(end)));
  container.replaceChildren(fragment);
  return marks;
}
