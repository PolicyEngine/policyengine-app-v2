/**
 * A published report's footnotes, numbered across the page and listed once,
 * at its end.
 *
 * Each text of the page (a Markdown block, or the text beside a half-width
 * card) is its own Markdown document, whose footnotes would be numbered from 1
 * and listed below it. Here each text's footnotes are renamed to their numbers
 * on the page, in the order the page first calls them, so that every text
 * draws its calls with the page's numbers. The notes themselves are gathered
 * into one Markdown text, drawn after the last text.
 */
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { ARTICLE_REMARK_PLUGINS } from '@/components/article/ArticleMarkdown';

export interface PageFootnotes {
  /** Each text, in the order given, with its footnotes renamed to their numbers on the page. */
  texts: string[];
  /**
   * The page's notes, in order, each called once so that the Markdown reader
   * lists it; empty when the page has none. Draw it with `footnotesOnly`.
   */
  footnotesMarkdown: string;
}

/** The parts of a parsed Markdown text that are read here. */
interface MarkdownNode {
  type: string;
  children?: MarkdownNode[];
  /** A footnote's label, as compared: the label without case. */
  identifier?: string;
  /** A footnote's label, as typed. */
  label?: string;
  position?: { start: { offset?: number }; end: { offset?: number } };
}

/** One part of a text, from `start` up to `end`, replaced with `replacement`. */
interface TextEdit {
  start: number;
  end: number;
  replacement: string;
}

/** The nodes of a parsed text, each before its children, in the order they are typed. */
function nodesInOrder(node: MarkdownNode): MarkdownNode[] {
  return [node, ...(node.children ?? []).flatMap(nodesInOrder)];
}

/** The part of `text` from `from` up to `to`, with the edits inside that part made. */
function editedPart(text: string, edits: TextEdit[], from: number, to: number): string {
  const inside = edits
    .filter((edit) => edit.start >= from && edit.end <= to)
    .sort((first, second) => second.start - first.start);
  let part = text.slice(from, to);
  for (const edit of inside) {
    part = part.slice(0, edit.start - from) + edit.replacement + part.slice(edit.end - from);
  }
  return part;
}

export function pageFootnotes(texts: readonly string[]): PageFootnotes {
  const parser = unified().use(remarkParse).use(ARTICLE_REMARK_PLUGINS);
  // The note of each footnote on the page, by its number less one.
  const notes: string[] = [];

  const renamedTexts = texts.map((typedText) => {
    // The parser drops leading byte-order marks and counts positions without them.
    const text = typedText.replace(/^\uFEFF+/, '');
    const nodes = nodesInOrder(parser.parse(text) as MarkdownNode);

    // As the Markdown reader does, a label's first note is the one it uses.
    const definitions = new Map<string, MarkdownNode>();
    for (const node of nodes) {
      if (node.type === 'footnoteDefinition' && !definitions.has(node.identifier!)) {
        definitions.set(node.identifier!, node);
      }
    }

    const numbers = new Map<string, number>();
    const edits: TextEdit[] = [];
    for (const node of nodes) {
      if (node.type !== 'footnoteReference' || !definitions.has(node.identifier!)) {
        continue;
      }
      if (!numbers.has(node.identifier!)) {
        numbers.set(node.identifier!, notes.length + numbers.size + 1);
      }
      edits.push({
        start: node.position!.start.offset!,
        end: node.position!.end.offset!,
        replacement: `[^${numbers.get(node.identifier!)}]`,
      });
    }

    const noteRanges: { pageNumber: number; start: number; end: number }[] = [];
    for (const [identifier, definition] of definitions) {
      const pageNumber = numbers.get(identifier);
      if (pageNumber === undefined) {
        continue; // Nothing calls it, so the Markdown reader leaves it out.
      }
      const typedLabel = `[^${definition.label}]`;
      const labelStart = text.indexOf(typedLabel, definition.position!.start.offset!);
      edits.push({
        start: labelStart,
        end: labelStart + typedLabel.length,
        replacement: `[^${pageNumber}]`,
      });
      noteRanges.push({ pageNumber, start: labelStart, end: definition.position!.end.offset! });
    }
    for (const { pageNumber, start, end } of noteRanges) {
      notes[pageNumber - 1] = editedPart(text, edits, start, end);
    }

    return edits.length > 0 ? editedPart(text, edits, 0, text.length) : typedText;
  });

  const calls = notes.map((_note, index) => `[^${index + 1}]`).join(' ');
  return {
    texts: renamedTexts,
    footnotesMarkdown: notes.length > 0 ? [calls, ...notes].join('\n\n') : '',
  };
}
