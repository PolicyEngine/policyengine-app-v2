import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { IconArrowDown, IconArrowUp, IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import type { DrawnBlock } from '@/components/flagship/publishedReport/PublishedReportContent';
import { Button, Group, Input, SegmentedControl, Text, Textarea } from '@/components/ui';
import { colors } from '@/designTokens';
import { OUTPUT_CARD_TITLES, type OutputCard } from '@/libs/flagship/outputCards';
import {
  cardBlockFor,
  cardsLeftOut,
  MAXIMUM_CAPTION_LENGTH,
  MAXIMUM_CONTENT_BLOCKS,
  MAXIMUM_MARKDOWN_LENGTH,
  textBlock,
  withBlock,
  withBlockBelow,
  withBlockMoved,
  withCardChanges,
  withCardWidth,
  withoutBlock,
  type ArrangedBlock,
  type OutputBlock,
} from '@/libs/flagship/publicationContent';

/** The markdown that the author opens to write, and where it goes. */
export type MarkdownDraft = { markdown: string } & (
  | {
      kind: 'new';
      belowKey: string | null;
      /** The gap, or the block's "Text below", which takes the focus back on "Cancel". */
      openedFrom: 'gap' | 'block';
    }
  | { kind: 'edit'; key: string }
  | { kind: 'beside'; key: string }
);

/** Changes the page's blocks as they are when the change is made. */
export type BlocksChange = (change: (blocks: ArrangedBlock[]) => ArrangedBlock[]) => void;

export interface PublicationBlocksProps {
  /** The page's blocks as the preview draws them. */
  drawnBlocks: DrawnBlock[];
  /** The blocks that the preview draws, with their keys, in the page's order. */
  arranged: ArrangedBlock[];
  /** The report's cards, in their standard order. */
  cards: OutputCard[];
  /** The markdown being written; null when none is. */
  draft: MarkdownDraft | null;
  onDraftChange: (draft: MarkdownDraft | null) => void;
  /**
   * What is written in the open editor, kept as it is typed, by the page that
   * outlives this list: the editor is drawn again from scratch when the
   * article moves its blocks, at a phone's width, or after a full preview.
   */
  written: { current: string };
  onChange: BlocksChange;
}

const WIDTH_OPTIONS: Array<{ label: string; value: OutputBlock['width'] }> = [
  { label: 'Full width', value: 'full' },
  { label: 'Half width', value: 'half' },
];

const ADD_SECTION_TEXT = 'Add new markdown section';

/** A block's controls (`data-block-control`) that are on. */
const BLOCK_CONTROLS_ON = '[data-block-control]:not(:disabled)';

/** The controls of a block that take the focus back after a change. */
type BlockControl = 'edit' | 'edit-beside' | 'add-beside' | 'add-below' | 'up' | 'down';

/** A card's name; its key, when the report no longer has the card. */
export function cardTitle(cards: OutputCard[], output: string): string {
  return (
    cards.find((card) => card.key === output)?.title ??
    (OUTPUT_CARD_TITLES as Record<string, string>)[output] ??
    output
  );
}

/** Each block's name: a card's title, or "Text" with its number among the texts. */
function blockNames(blocks: ArrangedBlock[], cards: OutputCard[]): string[] {
  let textCount = 0;
  return blocks.map(({ block }) => {
    if (block.type === 'output') {
      return cardTitle(cards, block.output);
    }
    textCount += 1;
    return `Text ${textCount}`;
  });
}

const keysOf = (blocks: ArrangedBlock[]) => blocks.map(({ key }) => key).join(' ');

/**
 * Where the focus goes once the preview draws the blocks a change gives: the
 * browser drops the focus of an element that React moves or takes away.
 */
interface FocusAfter {
  /** The blocks' keys once the preview draws the change. */
  keys: string;
  /** Whether the preview draws the change, when that changes no key. */
  drawn?: (shown: ArrangedBlock[]) => boolean;
  find: (editor: HTMLElement) => HTMLElement | null | undefined;
}

/** A card's text beside it, in `blocks`; null when it has none. */
function sideTextOf(blocks: ArrangedBlock[], key: string) {
  const found = blocks.find((arrangedBlock) => arrangedBlock.key === key)?.block;
  return (found?.type === 'output' && found.side_text) || null;
}

/** A block's control, or its first control that is on. */
function controlOf(item: Element | null | undefined, control?: BlockControl) {
  const chosen = control
    ? item?.querySelector<HTMLButtonElement>(`[data-control="${control}"]`)
    : null;
  return chosen && !chosen.disabled
    ? chosen
    : item?.querySelector<HTMLButtonElement>(BLOCK_CONTROLS_ON);
}

/**
 * The page's blocks, edited where the preview draws them, as in a page editor:
 * each block's controls show while the pointer is over it or the focus is in
 * it, and a new markdown section can be added in the gap between two blocks.
 * A section is drawn, as its readers will see it, once it is confirmed.
 */
export default function PublicationBlocks({
  drawnBlocks,
  arranged,
  cards,
  draft,
  onDraftChange,
  written,
  onChange,
}: PublicationBlocksProps) {
  const names = blockNames(arranged, cards);
  const leftOut = cardsLeftOut(arranged, cards);
  const full = arranged.length >= MAXIMUM_CONTENT_BLOCKS;
  // One thing at a time: while markdown is being written, the other controls wait.
  const writing = draft !== null;

  const editor = useRef<HTMLDivElement>(null);
  const focusAfter = useRef<FocusAfter | null>(null);
  const shownKeys = keysOf(arranged);
  useLayoutEffect(() => {
    const pending = focusAfter.current;
    if (
      !pending ||
      pending.keys !== shownKeys ||
      (pending.drawn && !pending.drawn(arranged)) ||
      !editor.current
    ) {
      return;
    }
    focusAfter.current = null;
    // The author has gone on to write elsewhere while the preview caught up.
    const active = document.activeElement;
    if (
      active &&
      active !== document.body &&
      (!editor.current.contains(active) || active.matches('input, textarea, [contenteditable]'))
    ) {
      return;
    }
    const target =
      pending.find(editor.current) ??
      editor.current.querySelector<HTMLElement>('[data-gap="top"] button');
    target?.focus();
  });

  const itemOf = (root: HTMLElement, key: string) =>
    root.querySelector(`[data-block-key="${key}"]`);
  /**
   * Makes a change, and gives the focus to what `find` names once it is drawn.
   * The keys it waits for are those of the blocks the change is made to, which
   * are ahead of the preview's when a change comes before it draws the last.
   */
  const change = (
    update: (blocks: ArrangedBlock[]) => ArrangedBlock[],
    find: FocusAfter['find'],
    drawn?: FocusAfter['drawn']
  ) =>
    onChange((blocks) => {
      const changed = update(blocks);
      focusAfter.current = { keys: keysOf(changed), drawn, find };
      return changed;
    });

  const move = (key: string, step: -1 | 1) => () =>
    change(
      (blocks) => withBlockMoved(blocks, key, step),
      (root) => controlOf(itemOf(root, key), step < 0 ? 'up' : 'down')
    );
  const remove = (key: string, position: number) => () =>
    change(
      (blocks) => withoutBlock(blocks, key),
      (root) => {
        // The block that takes its place, or the one before it, takes the focus.
        const items = root.querySelectorAll('[data-block-key]');
        return controlOf(items[position] ?? items[position - 1]);
      }
    );
  const addCard = (output: string) => () => {
    const added = cardBlockFor(output);
    let addedKey = added.key;
    change(
      (blocks) => {
        // A second press can come before the preview draws the card: it is there once.
        const present = blocks.find(
          ({ block }) => block.type === 'output' && block.output === output
        );
        addedKey = present?.key ?? added.key;
        return present ? blocks : [...blocks, added];
      },
      (root) => controlOf(itemOf(root, addedKey))
    );
  };

  const open = (opened: MarkdownDraft) => onDraftChange(opened);
  /** Closes the editor, and gives the focus back to what opened it, or to its new block. */
  const close = (
    update: ((blocks: ArrangedBlock[]) => ArrangedBlock[]) | null,
    find: FocusAfter['find'],
    drawn?: FocusAfter['drawn']
  ) => {
    onDraftChange(null);
    if (update) {
      change(update, find, drawn);
    } else {
      focusAfter.current = { keys: keysOf(arranged), find };
    }
  };
  const confirm = (markdown: string) => {
    if (!draft) {
      return;
    }
    if (draft.kind === 'new') {
      const added = textBlock(markdown);
      close(
        (blocks) => withBlockBelow(blocks, draft.belowKey, added),
        (root) => controlOf(itemOf(root, added.key), 'edit')
      );
    } else if (draft.kind === 'edit') {
      close(
        (blocks) => withBlock(blocks, draft.key, { type: 'markdown', markdown }),
        (root) => controlOf(itemOf(root, draft.key), 'edit')
      );
    } else {
      const sideText = markdown.trim() ? markdown : null;
      close(
        (blocks) => withCardChanges(blocks, draft.key, { side_text: sideText }),
        (root) => controlOf(itemOf(root, draft.key), sideText ? 'edit-beside' : 'add-beside'),
        // The card's control for its text changes once the preview draws the text.
        (shown) => sideTextOf(shown, draft.key) === sideText
      );
    }
  };
  const cancel = () => {
    if (!draft) {
      return;
    }
    if (draft.kind === 'new' && draft.openedFrom === 'block' && draft.belowKey) {
      // A touch screen opens no gap: the block's own "Text below" takes the focus.
      const { belowKey } = draft;
      close(null, (root) => controlOf(itemOf(root, belowKey), 'add-below'));
    } else if (draft.kind === 'new') {
      const gap = draft.belowKey ?? 'top';
      close(null, (root) => root.querySelector<HTMLElement>(`[data-gap="${gap}"] button`));
    } else if (draft.kind === 'edit') {
      close(null, (root) => controlOf(itemOf(root, draft.key), 'edit'));
    } else {
      const control = sideTextOf(arranged, draft.key) ? 'edit-beside' : 'add-beside';
      close(null, (root) => controlOf(itemOf(root, draft.key), control));
    }
  };
  const draftEditor = (label: string, allowEmpty = false) =>
    draft && (
      <MarkdownEditor
        label={label}
        written={written}
        allowEmpty={allowEmpty}
        onConfirm={confirm}
        onCancel={cancel}
      />
    );
  const gapOrEditor = (belowKey: string | null, label: string) =>
    draft?.kind === 'new' && draft.belowKey === belowKey ? (
      draftEditor('New markdown section')
    ) : (
      <BlockGap
        gap={belowKey ?? 'top'}
        label={label}
        offered={!writing && !full}
        openOnTouch={belowKey === null}
        onAdd={() => open({ kind: 'new', belowKey, openedFrom: 'gap', markdown: '' })}
      />
    );

  return (
    <div ref={editor}>
      {gapOrEditor(null, `${ADD_SECTION_TEXT} at the top`)}
      <ol aria-label="The page's blocks" className="tw:m-0 tw:list-none tw:p-0">
        {drawnBlocks.map(({ position, block, drawn, drawWithBeside }) => {
          const { key } = arranged[position];
          const name = names[position];
          let content: ReactNode = drawn;
          if (block.type === 'markdown' && draft?.kind === 'edit' && draft.key === key) {
            content = draftEditor(name);
          } else if (block.type === 'output' && drawWithBeside) {
            if (draft?.kind === 'beside' && draft.key === key) {
              content = drawWithBeside(draftEditor('Text beside the chart', true));
            } else if (!block.side_text && !writing) {
              content = drawWithBeside(
                <AddBeside name={name} onAdd={() => open({ kind: 'beside', key, markdown: '' })} />
              );
            }
          }
          return (
            <li key={key} aria-label={name} data-block-key={key}>
              <BlockFrame
                controls={
                  writing ? null : (
                    <>
                      <Text
                        size="xs"
                        weight="medium"
                        style={{ margin: 0, color: colors.text.secondary }}
                      >
                        {name}
                      </Text>
                      {block.type === 'markdown' ? (
                        <Button
                          variant="ghost"
                          size="xs"
                          data-block-control
                          data-control="edit"
                          aria-label={`Edit ${name}`}
                          onClick={() => open({ kind: 'edit', key, markdown: block.markdown })}
                        >
                          <IconPencil aria-hidden />
                          Edit
                        </Button>
                      ) : (
                        <CardControls
                          blockKey={key}
                          name={name}
                          block={block}
                          onChange={onChange}
                          onEditBeside={() =>
                            open({ kind: 'beside', key, markdown: block.side_text ?? '' })
                          }
                        />
                      )}
                      {/* A screen without hover opens no gap: the block offers it. */}
                      <span className="tw:hidden tw:pointer-coarse:inline-flex">
                        <Button
                          variant="ghost"
                          size="xs"
                          data-control="add-below"
                          aria-label={`Add text below ${name}`}
                          disabled={full}
                          onClick={() =>
                            open({ kind: 'new', belowKey: key, openedFrom: 'block', markdown: '' })
                          }
                        >
                          <IconPlus aria-hidden />
                          Text below
                        </Button>
                      </span>
                      <Group gap="xs" wrap="nowrap">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          data-block-control
                          data-control="up"
                          aria-label={`Move ${name} up`}
                          disabled={position === 0}
                          onClick={move(key, -1)}
                        >
                          <IconArrowUp aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          data-block-control
                          data-control="down"
                          aria-label={`Move ${name} down`}
                          disabled={position === arranged.length - 1}
                          onClick={move(key, 1)}
                        >
                          <IconArrowDown aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          data-block-control
                          aria-label={`Remove ${name}`}
                          onClick={remove(key, position)}
                        >
                          <IconTrash aria-hidden />
                        </Button>
                      </Group>
                    </>
                  )
                }
              >
                {content}
              </BlockFrame>
              {gapOrEditor(key, `${ADD_SECTION_TEXT} below ${name}`)}
            </li>
          );
        })}
      </ol>
      {leftOut.length > 0 && (
        <div
          role="group"
          aria-label="Charts and tables left out"
          className="tw:mt-lg tw:flex tw:flex-col tw:gap-sm tw:rounded-md tw:border-2 tw:border-dashed tw:border-gray-300 tw:p-md"
        >
          <Text size="sm" weight="medium" style={{ margin: 0 }}>
            Left out of the page
          </Text>
          <div className="tw:grid tw:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] tw:gap-sm">
            {leftOut.map((card) => (
              <Button
                key={card.key}
                variant="outline"
                size="sm"
                disabled={writing || full}
                onClick={addCard(card.key)}
              >
                <IconPlus aria-hidden />
                {`Add ${card.title}`}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * A block as its readers see it, outlined while the pointer is over it or the
 * focus is in it, with its controls above it then. A tap or a click on it
 * gives it the focus, so a touch screen, which has no pointer over anything,
 * shows its controls too.
 */
function BlockFrame({ controls, children }: { controls: ReactNode; children: ReactNode }) {
  return (
    <div
      tabIndex={-1}
      className="tw:group/block tw:relative tw:-mx-sm tw:rounded-md tw:px-sm tw:py-xs tw:outline-2 tw:outline-transparent tw:hover:outline-primary-300 tw:focus-within:outline-primary-300"
    >
      {controls && (
        <div className="tw:pointer-events-none tw:absolute tw:bottom-full tw:left-0 tw:z-20 tw:flex tw:flex-wrap tw:items-center tw:gap-sm tw:rounded-md tw:border tw:border-gray-200 tw:bg-white tw:px-sm tw:py-xs tw:opacity-0 tw:shadow-md tw:group-hover/block:pointer-events-auto tw:group-hover/block:opacity-100 tw:group-focus-within/block:pointer-events-auto tw:group-focus-within/block:opacity-100">
          {controls}
        </div>
      )}
      {children}
    </div>
  );
}

/** A card's width, its caption, and the way to the text beside it. */
function CardControls({
  blockKey,
  name,
  block,
  onChange,
  onEditBeside,
}: {
  blockKey: string;
  name: string;
  block: OutputBlock;
  onChange: BlocksChange;
  onEditBeside: () => void;
}) {
  // Kept here, so typing stays quick while the preview catches up with it.
  const [caption, setCaption] = useState(block.caption ?? '');
  return (
    <>
      <SegmentedControl
        size="xs"
        value={block.width}
        onValueChange={(chosen) => {
          const width = chosen as OutputBlock['width'];
          onChange((blocks) => withCardWidth(blocks, blockKey, width));
          // A half-width card needs its text beside it: its field opens at once.
          if (width === 'half' && !block.side_text) {
            onEditBeside();
          }
        }}
        options={WIDTH_OPTIONS}
      />
      <Input
        aria-label="Caption"
        placeholder="Caption"
        className="tw:h-7 tw:w-56 tw:text-xs"
        maxLength={MAXIMUM_CAPTION_LENGTH}
        value={caption}
        onChange={(event) => {
          const written = event.target.value;
          setCaption(written);
          onChange((blocks) => withCardChanges(blocks, blockKey, { caption: written || null }));
        }}
      />
      {block.width === 'half' && (
        <Text size="xs" style={{ margin: 0, color: colors.text.secondary }}>
          On a phone, the text goes below the chart.
        </Text>
      )}
      {block.width === 'half' && block.side_text && (
        <Button
          variant="ghost"
          size="xs"
          data-block-control
          data-control="edit-beside"
          aria-label={`Edit the text beside ${name}`}
          onClick={onEditBeside}
        >
          <IconPencil aria-hidden />
          Edit text beside it
        </Button>
      )}
    </>
  );
}

/**
 * The gap below a block, or above the first. While the pointer is over it or
 * the focus is in it, it opens a dashed box of buttons, each as wide as the
 * others, that add a block there.
 */
function BlockGap({
  gap,
  label,
  offered,
  openOnTouch,
  onAdd,
}: {
  gap: string;
  label: string;
  offered: boolean;
  /**
   * Open throughout on a touch screen, which has no hover; this is the gap
   * above the first block, which no block's controls offer.
   */
  openOnTouch: boolean;
  onAdd: () => void;
}) {
  if (!offered) {
    return <div className="tw:h-lg" />;
  }
  // It opens while the pointer is over it, or the focus is in it, as after a tap on it.
  return (
    <div data-gap={gap} tabIndex={-1} className="tw:group/gap tw:py-sm tw:outline-none">
      <div
        className={`tw:grid tw:h-0 tw:auto-cols-fr tw:grid-flow-col tw:gap-sm tw:overflow-hidden tw:rounded-md tw:border-dashed tw:border-gray-300 tw:opacity-0 tw:group-hover/gap:h-[72px] tw:group-hover/gap:border-2 tw:group-hover/gap:p-sm tw:group-hover/gap:opacity-100 tw:group-focus-within/gap:h-[72px] tw:group-focus-within/gap:border-2 tw:group-focus-within/gap:p-sm tw:group-focus-within/gap:opacity-100 ${
          openOnTouch
            ? 'tw:pointer-coarse:h-[72px] tw:pointer-coarse:border-2 tw:pointer-coarse:p-sm tw:pointer-coarse:opacity-100'
            : ''
        }`}
      >
        <Button variant="ghost" className="tw:h-full tw:w-full" aria-label={label} onClick={onAdd}>
          <IconPlus aria-hidden />
          {ADD_SECTION_TEXT}
        </Button>
      </div>
    </div>
  );
}

/** The place of a half-width card's text, before it is written. */
function AddBeside({ name, onAdd }: { name: string; onAdd: () => void }) {
  return (
    <div className="tw:flex tw:h-full tw:min-h-[72px] tw:rounded-md tw:border-2 tw:border-dashed tw:border-gray-300 tw:p-sm">
      <Button
        variant="ghost"
        className="tw:h-full tw:w-full"
        data-block-control
        data-control="add-beside"
        aria-label={`Add text beside ${name}`}
        onClick={onAdd}
      >
        <IconPlus aria-hidden />
        Add text beside the chart
      </Button>
    </div>
  );
}

/**
 * Markdown being written. "Confirm" gives it to the page, which draws it as
 * its readers will see it (`ArticleMarkdown`): HTML shows as text, and a link
 * to anything but a web, email or phone address shows as plain text.
 */
function MarkdownEditor({
  label,
  written,
  allowEmpty,
  onConfirm,
  onCancel,
}: {
  label: string;
  /** What is written, kept outside the editor, which starts from it when drawn again. */
  written: { current: string };
  /** "Confirm" with nothing written, such as to take a card's text away. */
  allowEmpty: boolean;
  onConfirm: (markdown: string) => void;
  onCancel: () => void;
}) {
  const [markdown, setMarkdown] = useState(() => written.current);
  const textarea = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    // It is where the author is reading, as after "Back to editing": nothing scrolls.
    textarea.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div
      role="group"
      aria-label={label}
      className="tw:my-sm tw:flex tw:flex-col tw:gap-sm tw:rounded-md tw:border-2 tw:border-primary-300 tw:bg-white tw:p-md"
    >
      <Textarea
        ref={textarea}
        aria-label={label}
        rows={8}
        maxLength={MAXIMUM_MARKDOWN_LENGTH}
        className="tw:font-mono tw:text-sm"
        value={markdown}
        onChange={(event) => {
          written.current = event.target.value;
          setMarkdown(event.target.value);
        }}
      />
      <Text size="xs" style={{ margin: 0, color: colors.text.secondary }}>
        Write in Markdown: it can have headings, lists, links, quotes, tables and footnotes.
      </Text>
      <Group justify="end" gap="sm">
        <Button variant="outline" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          size="sm"
          disabled={!allowEmpty && !markdown.trim()}
          onClick={() => onConfirm(markdown)}
        >
          Confirm
        </Button>
      </Group>
    </div>
  );
}
