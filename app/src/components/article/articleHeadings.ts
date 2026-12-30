import type { Heading, Nodes, Root } from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

const parser = unified().use(remarkParse).use(remarkGfm);

function plainText(node: Nodes): string {
  if ('children' in node) {
    return node.children.map(plainText).join('');
  }
  if (node.type === 'image' || node.type === 'imageReference') {
    return node.alt ?? '';
  }
  return node.type === 'text' || node.type === 'inlineCode' ? node.value : '';
}

function articleHeadings(tree: Root) {
  const headings: { node: Heading; text: string; slug: string }[] = [];
  function collect(node: Nodes) {
    if (node.type === 'heading') {
      const text = plainText(node);
      const slug = text.replace(/[/,]/g, '').trim().replace(/\s+/g, '-').toLowerCase();
      headings.push({ node, text, slug: slug || 'heading' });
    } else if ('children' in node) {
      node.children.forEach(collect);
    }
  }
  collect(tree);

  // Reserve even later headings like "Costs 2" before numbering repeats of "Costs".
  const reserved = new Set(headings.map(({ slug }) => slug));
  const nextSuffix = new Map<string, number>();
  return headings.map(({ node, text, slug }) => {
    let suffix = nextSuffix.get(slug) ?? 1;
    let id = slug;
    if (suffix > 1) {
      while (reserved.has(`${slug}-${suffix}`)) {
        suffix++;
      }
      id = `${slug}-${suffix}`;
    }
    nextSuffix.set(slug, suffix + 1);
    return { node, text, id };
  });
}

export function contentsHeadings(markdown: string) {
  return articleHeadings(parser.parse(markdown)).filter(({ node }) => node.depth > 1);
}

export function remarkHeadingIds() {
  return (tree: Root) => {
    for (const { node, id } of articleHeadings(tree)) {
      node.data ??= {};
      node.data.hProperties = { ...node.data.hProperties, id };
    }
  };
}
