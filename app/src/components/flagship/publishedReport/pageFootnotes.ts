/**
 * The numbers of a published report's footnotes on its page.
 *
 * Each text of the page (a Markdown block, or the text beside a half-width
 * card) is its own Markdown document, whose footnotes would be numbered from 1
 * and listed below it. The page numbers them all together instead, as the
 * Markdown reader numbers one document's footnotes, and lists them once,
 * after its last text (`ArticleFootnotes`). Each text keeps its own labels, so
 * texts never mix up each other's notes.
 */
import type { Nodes, Root } from 'mdast';
import { defaultHandlers, toHast } from 'mdast-util-to-hast';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { ARTICLE_REMARK_PLUGINS, type FootnoteNumbers } from '@/components/article/ArticleMarkdown';

/** Renames every footnote label under `node` to the one `pageLabelOf` gives. */
function relabelFootnotes(node: Nodes, pageLabelOf: (identifier: string) => string): void {
  if (node.type === 'footnoteReference' || node.type === 'footnoteDefinition') {
    node.identifier = pageLabelOf(node.identifier);
  }
  if ('children' in node) {
    for (const child of node.children) {
      relabelFootnotes(child, pageLabelOf);
    }
  }
}

/**
 * Each text's footnotes' numbers on the page, by label (`identifier`), in the
 * order given. A footnote that the reader doesn't draw a call to, such as a
 * note that nothing calls, has no number and isn't listed.
 *
 * The numbers come from the reader itself: it reads the texts as one document,
 * each text's labels renamed to labels of their own on the page, and numbers
 * each footnote as it first draws a call to it, as `ArticleFootnotes` will.
 */
export function pageFootnoteNumbers(texts: readonly string[]): FootnoteNumbers[] {
  const parser = unified().use(remarkParse).use(ARTICLE_REMARK_PLUGINS);
  // Each footnote of each text, by its label on the page: `f0`, `f1`, ...
  const footnotes: { textIndex: number; identifier: string }[] = [];
  const pageLabelsByText = texts.map(() => new Map<string, string>());
  const page: Root = {
    type: 'root',
    children: texts.flatMap((text, textIndex) => {
      const tree = parser.parse(text);
      const pageLabels = pageLabelsByText[textIndex];
      relabelFootnotes(tree, (identifier) => {
        let pageLabel = pageLabels.get(identifier);
        if (pageLabel === undefined) {
          pageLabel = `f${footnotes.length}`;
          pageLabels.set(identifier, pageLabel);
          footnotes.push({ textIndex, identifier });
        }
        return pageLabel;
      });
      return tree.children;
    }),
  };

  const drawnInOrder = new Set<string>();
  toHast(page, {
    handlers: {
      footnoteReference(state, node) {
        drawnInOrder.add(node.identifier);
        return defaultHandlers.footnoteReference(state, node);
      },
    },
  });

  const numbersByText = texts.map(() => new Map<string, number>());
  [...drawnInOrder].forEach((pageLabel, index) => {
    const { textIndex, identifier } = footnotes[Number(pageLabel.slice(1))];
    numbersByText[textIndex].set(identifier, index + 1);
  });
  return numbersByText.map((numbers) => Object.fromEntries(numbers));
}
