import type { components } from '@/api/publicApi/schema';
import type { OutputCard } from './outputCards';

/**
 * The blocks of a public page as its author arranges them: their own texts and
 * the report's cards. Each function gives a new list and leaves the one it is
 * given alone.
 */

type Schemas = components['schemas'];
export type ContentBlock = Schemas['PublicationItem']['content'][number];
export type MarkdownBlock = Extract<ContentBlock, { type: 'markdown' }>;
export type OutputBlock = Extract<ContentBlock, { type: 'output' }>;

/** A block, with a key of its own that stays the same when it moves. */
export interface ArrangedBlock<Block extends ContentBlock = ContentBlock> {
  key: string;
  block: Block;
}

/** API v2's limits on a page's blocks. */
export const MAXIMUM_CONTENT_BLOCKS = 100;
export const MAXIMUM_MARKDOWN_LENGTH = 20_000;
export const MAXIMUM_CAPTION_LENGTH = 500;

function withKey<Block extends ContentBlock>(block: Block): ArrangedBlock<Block> {
  return { key: crypto.randomUUID(), block };
}

function cardBlock(output: string): OutputBlock {
  return {
    type: 'output',
    output,
    width: 'full',
    caption: null,
    side_text: null,
    household: null,
    chart: null,
  };
}

/** The blocks a new page starts with: every card of the report, at full width. */
export function standardBlocks(cards: OutputCard[]): ArrangedBlock[] {
  return cards.map((card) => withKey(cardBlock(card.key)));
}

/** The blocks of a page that is published already. */
export function arrangedBlocks(content: ContentBlock[]): ArrangedBlock[] {
  return content.map(withKey);
}

/** A new text, with its key. */
export function textBlock(markdown: string): ArrangedBlock<MarkdownBlock> {
  return withKey<MarkdownBlock>({ type: 'markdown', markdown });
}

/** Puts `added` below the block `key`; at the top without one. */
export function withBlockBelow(
  blocks: ArrangedBlock[],
  key: string | null,
  added: ArrangedBlock
): ArrangedBlock[] {
  const position = blocks.findIndex((arranged) => arranged.key === key) + 1;
  return [...blocks.slice(0, position), added, ...blocks.slice(position)];
}

/** A card at full width, with its key. */
export function cardBlockFor(output: string): ArrangedBlock<OutputBlock> {
  return withKey(cardBlock(output));
}

export function withoutBlock(blocks: ArrangedBlock[], key: string): ArrangedBlock[] {
  return blocks.filter((arranged) => arranged.key !== key);
}

/** Moves a block one place up (-1) or down (1); at the end of the list, it stays. */
export function withBlockMoved(
  blocks: ArrangedBlock[],
  key: string,
  step: -1 | 1
): ArrangedBlock[] {
  const position = blocks.findIndex((arranged) => arranged.key === key);
  const target = position + step;
  if (position < 0 || target < 0 || target >= blocks.length) {
    return blocks;
  }
  const moved = [...blocks];
  [moved[position], moved[target]] = [moved[target], moved[position]];
  return moved;
}

/**
 * Puts the block `key` names below the block `belowKey` names, or first for
 * null: where a block dragged in the page is dropped.
 */
export function withBlockPlacedBelow(
  blocks: ArrangedBlock[],
  key: string,
  belowKey: string | null
): ArrangedBlock[] {
  const placed = blocks.find((arranged) => arranged.key === key);
  const others = blocks.filter((arranged) => arranged.key !== key);
  if (!placed || (belowKey !== null && !others.some((arranged) => arranged.key === belowKey))) {
    return blocks;
  }
  return withBlockBelow(others, belowKey, placed);
}

/** Puts `block` in place of the one `key` names. */
export function withBlock(
  blocks: ArrangedBlock[],
  key: string,
  block: ContentBlock
): ArrangedBlock[] {
  return blocks.map((arranged) => (arranged.key === key ? { key, block } : arranged));
}

/** Changes the card `key`'s caption or the text beside it. */
export function withCardChanges(
  blocks: ArrangedBlock[],
  key: string,
  changes: Partial<Pick<OutputBlock, 'caption' | 'side_text'>>
): ArrangedBlock[] {
  return blocks.map((arranged) =>
    arranged.key === key && arranged.block.type === 'output'
      ? { key, block: { ...arranged.block, ...changes } }
      : arranged
  );
}

/**
 * Gives a card its width. A full-width card has no text beside it, so what its
 * author wrote there becomes a text of its own, directly below the card.
 */
export function withCardWidth(
  blocks: ArrangedBlock[],
  key: string,
  width: OutputBlock['width']
): ArrangedBlock[] {
  return blocks.flatMap((arranged) => {
    const { block } = arranged;
    if (arranged.key !== key || block.type !== 'output') {
      return [arranged];
    }
    if (width === 'half') {
      return [{ key, block: { ...block, width } }];
    }
    const card: ArrangedBlock = { key, block: { ...block, width, side_text: null } };
    return block.side_text?.trim()
      ? [card, withKey<MarkdownBlock>({ type: 'markdown', markdown: block.side_text })]
      : [card];
  });
}

/** The cards of the report that the page leaves out, in their standard order. */
export function cardsLeftOut(blocks: ArrangedBlock[], cards: OutputCard[]): OutputCard[] {
  const shown = new Set(
    blocks.flatMap(({ block }) => (block.type === 'output' ? [block.output] : []))
  );
  return cards.filter((card) => !shown.has(card.key));
}

/** The blocks as API v2 stores them: a caption or a text of only blanks is none. */
export function storedContent(blocks: ArrangedBlock[]): ContentBlock[] {
  return blocks.map(({ block }) =>
    block.type === 'markdown'
      ? { type: 'markdown', markdown: block.markdown }
      : {
          type: 'output',
          output: block.output,
          width: block.width,
          caption: block.caption?.trim() ? block.caption : null,
          side_text: block.side_text?.trim() ? block.side_text : null,
          household: block.household ?? null,
          chart: block.chart ?? null,
        }
  );
}
