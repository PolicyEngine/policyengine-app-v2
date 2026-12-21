import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from '@tabler/icons-react';
import { flushSync } from 'react-dom';
import PublicationField from '@/components/flagship/publishedReport/PublicationField';
import {
  Button,
  Group,
  Input,
  SegmentedControl,
  Stack,
  Text,
  Textarea,
  Title,
} from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { OUTPUT_CARD_TITLES, type OutputCard } from '@/libs/flagship/outputCards';
import {
  cardsLeftOut,
  MAXIMUM_CAPTION_LENGTH,
  MAXIMUM_CONTENT_BLOCKS,
  MAXIMUM_MARKDOWN_LENGTH,
  withBlock,
  withBlockMoved,
  withCard,
  withCardWidth,
  withoutBlock,
  withTextBelow,
  type ArrangedBlock,
  type OutputBlock,
} from '@/libs/flagship/publicationContent';

/** A block's move and remove buttons (`data-block-control`) that are on. */
const BLOCK_CONTROLS_ON = '[data-block-control]:not(:disabled)';

const WIDTH_OPTIONS: Array<{ label: string; value: OutputBlock['width'] }> = [
  { label: 'Full width', value: 'full' },
  { label: 'Half width', value: 'half' },
];

interface PublicationBlocksProps {
  blocks: ArrangedBlock[];
  /** The report's cards, in their standard order. */
  cards: OutputCard[];
  onChange: (blocks: ArrangedBlock[]) => void;
}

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

/** The page's blocks, as its author arranges them: their own texts, and the report's cards. */
export default function PublicationBlocks({ blocks, cards, onChange }: PublicationBlocksProps) {
  const names = blockNames(blocks, cards);
  const leftOut = cardsLeftOut(blocks, cards);
  const full = blocks.length >= MAXIMUM_CONTENT_BLOCKS;
  // A new text is written in at once.
  const [newTextKey, setNewTextKey] = useState<string | null>(null);

  const addText = (belowKey: string | null) => {
    const { blocks: withText, added } = withTextBelow(blocks, belowKey);
    setNewTextKey(added.key);
    onChange(withText);
  };
  // When the button pressed goes, or is turned off, the focus goes to a
  // block's first move or remove button that is on, or to "Add text at the
  // top" when no block is left.
  const list = useRef<HTMLOListElement>(null);
  const addAtTop = useRef<HTMLButtonElement>(null);
  const focusBlock = (item: Element | null | undefined, pressed?: HTMLButtonElement) => {
    const target =
      pressed && !pressed.disabled
        ? pressed
        : item?.querySelector<HTMLButtonElement>(BLOCK_CONTROLS_ON);
    (target ?? addAtTop.current)?.focus();
  };
  const move = (key: string, step: -1 | 1) => (event: MouseEvent<HTMLButtonElement>) => {
    const button = event.currentTarget;
    flushSync(() => onChange(withBlockMoved(blocks, key, step)));
    // The browser drops the focus of a block that React puts elsewhere in the
    // list, and of a button turned off in the first or last place.
    focusBlock(button.closest('li'), button);
  };
  const remove = (key: string, position: number) => () => {
    flushSync(() => onChange(withoutBlock(blocks, key)));
    // The block that takes its place, or the one before it, takes the focus.
    const items = list.current?.children;
    focusBlock(items?.[position] ?? items?.[position - 1]);
  };
  const addCard = (output: string) => () => {
    flushSync(() => onChange(withCard(blocks, output)));
    // The button pressed goes; the card added, at the end, takes the focus.
    focusBlock(list.current?.lastElementChild);
  };

  return (
    <Stack gap="md">
      <Stack gap="xs">
        <Title order={2} style={{ margin: 0, fontSize: typography.fontSize.base }}>
          Charts and text
        </Title>
        <Text size="xs" style={{ margin: 0, color: colors.text.secondary }}>
          Write text in Markdown: it can have headings, lists, links, quotes, tables and footnotes.
          On a phone, the text beside a half-width chart goes below it.
        </Text>
      </Stack>
      <div>
        <Button
          ref={addAtTop}
          variant="outline"
          size="sm"
          disabled={full}
          onClick={() => addText(null)}
        >
          <IconPlus aria-hidden />
          Add text at the top
        </Button>
      </div>
      <ol
        ref={list}
        aria-label="The page's charts and text"
        className="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-3 tw:p-0"
      >
        {blocks.map(({ key, block }, position) => {
          const name = names[position];
          return (
            <li
              key={key}
              aria-label={name}
              className="tw:rounded-md tw:border tw:bg-white"
              style={{ padding: spacing.md }}
            >
              <Stack gap="sm">
                <Group gap="xs" justify="space-between">
                  <Text weight="medium" size="sm" style={{ margin: 0 }}>
                    {name}
                  </Text>
                  <Group gap="xs" wrap="nowrap">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      data-block-control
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
                      aria-label={`Move ${name} down`}
                      disabled={position === blocks.length - 1}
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
                </Group>
                {block.type === 'markdown' ? (
                  <MarkdownText
                    label={name}
                    focusWhenAdded={key === newTextKey}
                    value={block.markdown}
                    onChange={(markdown) =>
                      onChange(withBlock(blocks, key, { type: 'markdown', markdown }))
                    }
                  />
                ) : (
                  <CardLayout
                    block={block}
                    onChange={(changed) => onChange(withBlock(blocks, key, changed))}
                    onWidthChange={(width) => onChange(withCardWidth(blocks, key, width))}
                  />
                )}
                <div>
                  <Button variant="ghost" size="xs" disabled={full} onClick={() => addText(key)}>
                    <IconPlus aria-hidden />
                    Add text below
                  </Button>
                </div>
              </Stack>
            </li>
          );
        })}
      </ol>
      {leftOut.length > 0 && (
        <Stack gap="xs" role="group" aria-label="Charts and tables left out">
          <Text size="sm" weight="medium" style={{ margin: 0 }}>
            Left out of the page
          </Text>
          {leftOut.map((card) => (
            <div key={card.key}>
              <Button variant="outline" size="sm" disabled={full} onClick={addCard(card.key)}>
                <IconPlus aria-hidden />
                {`Add ${card.title}`}
              </Button>
            </div>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

function MarkdownText({
  label,
  value,
  focusWhenAdded,
  onChange,
}: {
  label: string;
  value: string;
  focusWhenAdded: boolean;
  onChange: (markdown: string) => void;
}) {
  const textarea = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focusWhenAdded) {
      textarea.current?.focus();
    }
  }, [focusWhenAdded]);
  return (
    <Textarea
      ref={textarea}
      aria-label={label}
      rows={4}
      maxLength={MAXIMUM_MARKDOWN_LENGTH}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** A card's width, the text beside it at half width, and its caption. */
function CardLayout({
  block,
  onChange,
  onWidthChange,
}: {
  block: OutputBlock;
  onChange: (block: OutputBlock) => void;
  onWidthChange: (width: OutputBlock['width']) => void;
}) {
  return (
    <Stack gap="sm">
      <div>
        <SegmentedControl
          size="xs"
          value={block.width}
          onValueChange={(width) => onWidthChange(width as OutputBlock['width'])}
          options={WIDTH_OPTIONS}
        />
      </div>
      {block.width === 'half' && (
        <PublicationField label="Text beside the chart">
          {(field) => (
            <Textarea
              {...field}
              rows={4}
              maxLength={MAXIMUM_MARKDOWN_LENGTH}
              value={block.side_text ?? ''}
              onChange={(event) => onChange({ ...block, side_text: event.target.value || null })}
            />
          )}
        </PublicationField>
      )}
      <PublicationField label="Caption">
        {(field) => (
          <Input
            {...field}
            maxLength={MAXIMUM_CAPTION_LENGTH}
            value={block.caption ?? ''}
            onChange={(event) => onChange({ ...block, caption: event.target.value || null })}
          />
        )}
      </PublicationField>
    </Stack>
  );
}
