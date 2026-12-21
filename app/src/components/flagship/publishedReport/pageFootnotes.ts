/**
 * The numbers of a published report's footnotes on its page.
 *
 * Each text of the page (a Markdown block, or the text beside a half-width
 * card) is its own Markdown document, whose footnotes would be numbered from 1
 * and listed below it. The page numbers them all together instead, as the
 * Markdown reader would if the texts were one document, and lists them once,
 * after its last text (`ArticleFootnotes`). Each text keeps its own labels, so
 * texts never mix up each other's notes.
 */
import type { FootnoteDefinition, Nodes } from 'mdast';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { ARTICLE_REMARK_PLUGINS, type FootnoteNumbers } from '@/components/article/ArticleMarkdown';

/**
 * The footnotes called under `node`, by label, in the order they are typed.
 * Notes are left out: the reader draws a note's content only in the list.
 */
function footnoteCalls(node: Nodes): string[] {
  if (node.type === 'footnoteReference') {
    return [node.identifier];
  }
  if (node.type === 'footnoteDefinition' || !('children' in node)) {
    return [];
  }
  const calls: string[] = [];
  for (const child of node.children) {
    calls.push(...footnoteCalls(child));
  }
  return calls;
}

/** Each label's note, as the reader picks it: the first typed with that label. */
function footnoteDefinitions(
  node: Nodes,
  found = new Map<string, FootnoteDefinition>()
): Map<string, FootnoteDefinition> {
  if (node.type === 'footnoteDefinition' && !found.has(node.identifier)) {
    found.set(node.identifier, node);
  }
  if ('children' in node) {
    for (const child of node.children) {
      footnoteDefinitions(child, found);
    }
  }
  return found;
}

/**
 * Each text's footnotes' numbers on the page, by label, in the order given.
 *
 * As the Markdown reader numbers one document's footnotes: first those the
 * texts call, in the order they first call them; then those that only notes
 * call, in the order the list reaches them. A note that nothing calls has no
 * number, and isn't listed.
 */
export function pageFootnoteNumbers(texts: readonly string[]): FootnoteNumbers[] {
  const parser = unified().use(remarkParse).use(ARTICLE_REMARK_PLUGINS);
  const trees = texts.map((text) => parser.parse(text));
  const numbersByText = texts.map(() => new Map<string, number>());
  // The page's notes in order: the text each is in, and its label there.
  const listed: { textIndex: number; label: string }[] = [];
  const giveNumber = (textIndex: number, label: string) => {
    if (!numbersByText[textIndex].has(label)) {
      listed.push({ textIndex, label });
      numbersByText[textIndex].set(label, listed.length);
    }
  };

  trees.forEach((tree, textIndex) => {
    footnoteCalls(tree).forEach((label) => giveNumber(textIndex, label));
  });
  const definitionsByText = trees.map((tree) => footnoteDefinitions(tree));
  // The list grows while it is read, as a note may call one not yet listed.
  for (let listIndex = 0; listIndex < listed.length; listIndex++) {
    const { textIndex, label } = listed[listIndex];
    for (const child of definitionsByText[textIndex].get(label)?.children ?? []) {
      footnoteCalls(child).forEach((called) => giveNumber(textIndex, called));
    }
  }

  return numbersByText.map((numbers) => Object.fromEntries(numbers));
}
