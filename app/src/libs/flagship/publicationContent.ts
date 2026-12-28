import type { components } from '@/api/publicApi/schema';
import type { CardChart, CardHousehold, OutputCard } from './outputCards';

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

function cardBlock({ key, household, chart }: OutputCard): OutputBlock {
  return {
    type: 'output',
    output: key,
    width: 'full',
    caption: null,
    side_text: null,
    household: household ?? null,
    chart: chart ?? null,
  };
}

/**
 * What tells one card of a page from another, as API v2 does: which card it
 * is, of which household, and which variable it charts. A page has each once.
 */
export function cardIdentity({
  output,
  household,
  chart,
}: {
  output: string;
  household?: Pick<CardHousehold, 'report_id'> | null;
  chart?: Pick<CardChart, 'variable'> | null;
}): string {
  return JSON.stringify([output, household?.report_id ?? null, chart?.variable ?? null]);
}

/** The block that shows `card`, when the page has it. */
export function blockOfCard(blocks: ArrangedBlock[], card: OutputCard): ArrangedBlock | undefined {
  const identity = cardIdentity(cardBlock(card));
  return blocks.find(({ block }) => block.type === 'output' && cardIdentity(block) === identity);
}

/** The blocks a new page starts with: every card of the report, at full width. */
export function standardBlocks(cards: OutputCard[]): ArrangedBlock[] {
  return cards.map((card) => withKey(cardBlock(card)));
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
export function cardBlockFor(card: OutputCard): ArrangedBlock<OutputBlock> {
  return withKey(cardBlock(card));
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

/** The cards that the page leaves out, in the order given. */
export function cardsLeftOut(blocks: ArrangedBlock[], cards: OutputCard[]): OutputCard[] {
  return cards.filter((card) => !blockOfCard(blocks, card));
}

/** The households on the page, each once, as its first card names it. */
export function householdsOnPage(blocks: ContentBlock[]): CardHousehold[] {
  const byReport = new Map<string, CardHousehold>();
  for (const block of blocks) {
    if (block.type === 'output' && block.household && !byReport.has(block.household.report_id)) {
      byReport.set(block.household.report_id, block.household);
    }
  }
  return [...byReport.values()];
}

/** Changes each block that shows a card of the report or of its households. */
const withCards = (
  blocks: ArrangedBlock[],
  update: (block: OutputBlock) => OutputBlock
): ArrangedBlock[] =>
  blocks.map((arranged) =>
    arranged.block.type === 'output' ? { ...arranged, block: update(arranged.block) } : arranged
  );

/**
 * Puts the households' present names in their cards. Only one that its owner
 * named changes: "Household 2" is a place in the report's list, which changes
 * when an earlier household is taken off the report. Gives the same blocks when
 * every name is already there.
 */
export function withLinkedNames(
  blocks: ArrangedBlock[],
  households: ReadonlyArray<{ card: CardHousehold; hasOwnName: boolean }>
): ArrangedBlock[] {
  const nameByReport = new Map(
    households.flatMap(({ card, hasOwnName }) => (hasOwnName ? [[card.report_id, card.name]] : []))
  );
  const named = (block: OutputBlock): OutputBlock => {
    const { household } = block;
    const name = household && nameByReport.get(household.report_id);
    return name && name !== household.name
      ? { ...block, household: { ...household, name } }
      : block;
  };
  const isRenamed = ({ block }: ArrangedBlock) => block.type === 'output' && named(block) !== block;
  return blocks.some(isRenamed) ? withCards(blocks, named) : blocks;
}

/** A household's results at a newer run, for the cards of a page. */
export interface NewerResults {
  /** The household's report; null for the page's own, when it is a household report's. */
  reportId: string | null;
  runId: string;
  /** Its charts across earnings, calculated on that run, by the variable charted. */
  charts: ReadonlyMap<string, CardChart>;
}

/** Moves the cards and charts of the households given to their newer runs. */
export function withNewerRuns(
  blocks: ArrangedBlock[],
  results: readonly NewerResults[]
): ArrangedBlock[] {
  const resultsByReport = new Map(results.map((moved) => [moved.reportId, moved]));
  return withCards(blocks, (block) => {
    const moved = resultsByReport.get(block.household?.report_id ?? null);
    if (!moved) {
      return block;
    }
    return {
      ...block,
      household: block.household && { ...block.household, run_id: moved.runId },
      chart: block.chart && (moved.charts.get(block.chart.variable) ?? block.chart),
    };
  });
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
