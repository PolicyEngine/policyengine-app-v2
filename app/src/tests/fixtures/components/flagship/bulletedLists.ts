/** Options as a bulleted list reads: one a row, each after a dot. */
export const bullets = (...options: string[]): string =>
  options.map((option) => `• ${option}`).join('\n');

/** What a change takes out of a list, as it reads: "Removed", then the options. */
export const removed = (...options: string[]): string => `Removed\n${bullets(...options)}`;

/** What a change puts in a list, as it reads: "Added", then the options. */
export const added = (...options: string[]): string => `Added\n${bullets(...options)}`;

/**
 * What an element that holds a bulleted list shows, a row at a time: each
 * option after its dot, and every other text as it is. An element with no
 * list gives its text.
 */
export function shownText(element: Element): string {
  if (!element.querySelector('[role="listitem"], li')) {
    return element.textContent ?? '';
  }
  const rows: string[] = [];
  const visit = (node: Node) => {
    if (node instanceof Element && node.matches('[role="listitem"], li')) {
      rows.push(bullets(node.textContent ?? ''));
    } else if (node.nodeType === Node.TEXT_NODE) {
      rows.push(node.textContent ?? '');
    } else {
      node.childNodes.forEach(visit);
    }
  };
  visit(element);
  return rows.join('\n');
}
