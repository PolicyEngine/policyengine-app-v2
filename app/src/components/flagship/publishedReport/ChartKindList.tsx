import { useId, type ReactNode } from 'react';
import { IconCheck, IconEye } from '@tabler/icons-react';
import { Tooltip } from 'radix-ui';
import { articleFigureVariables } from '@/components/article/articleStyles';
import { ColumnWidthContext, type ColumnWidthReader } from '@/components/article/columnWidth';
import {
  useLibraryCard,
  type KindSubject,
} from '@/components/flagship/publishedReport/useLibraryCard';
import { Text } from '@/components/ui';
import { OffersRetryContext } from '@/contexts/OffersRetryContext';
import { colors, spacing } from '@/designTokens';
import type { ChartKind, ChartKindGroup } from '@/libs/flagship/chartKinds';
import { OUTPUT_CARD_HEIGHTS, type OutputCard } from '@/libs/flagship/outputCards';

/** Draws a card as the page would. */
export type DrawCard = (card: OutputCard) => ReactNode;

/** What the library says of a kind that the page has. */
export const ON_THE_PAGE = 'On the page';

/** The library's list: every kind of chart and table, in its groups. */
export default function ChartKindList({
  groups,
  chosenId,
  isOnPage,
  onChoose,
  drawCard,
  ...subject
}: Omit<KindSubject, 'kind'> & {
  groups: ChartKindGroup[];
  chosenId: string;
  isOnPage: (kind: ChartKind) => boolean;
  onChoose: (kindId: string) => void;
  drawCard: DrawCard;
}) {
  const onPageId = useId();
  return (
    <nav
      aria-label="Charts and tables"
      className="tw:flex tw:max-h-[36dvh] tw:shrink-0 tw:flex-col tw:gap-md tw:overflow-y-auto tw:border-b tw:border-gray-200 tw:bg-gray-50 tw:p-md tw:sm:max-h-none tw:sm:w-72 tw:sm:border-r tw:sm:border-b-0"
    >
      <span id={onPageId} hidden>
        {ON_THE_PAGE}
      </span>
      {groups.map((group) => (
        <div key={group.label} role="group" aria-label={group.label}>
          <Text
            size="xs"
            weight="semibold"
            style={{ margin: `0 0 ${spacing.xs}`, color: colors.text.secondary }}
          >
            {group.label}
          </Text>
          {group.kinds.map((kind) => (
            <KindRow
              key={kind.id}
              kind={kind}
              chosen={kind.id === chosenId}
              onPageId={isOnPage(kind) ? onPageId : undefined}
              onChoose={() => onChoose(kind.id)}
              picture={<KindPicture {...subject} kind={kind} drawCard={drawCard} />}
            />
          ))}
        </div>
      ))}
    </nav>
  );
}

/**
 * A kind in the library's list. Its icon shows its chart beside the list while
 * the pointer is over it, for a look at one without choosing it.
 */
function KindRow({
  kind,
  chosen,
  onPageId,
  onChoose,
  picture,
}: {
  kind: ChartKind;
  chosen: boolean;
  /** Describes a kind that the page has already; undefined for one it lacks. */
  onPageId: string | undefined;
  onChoose: () => void;
  picture: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      aria-describedby={onPageId}
      onClick={onChoose}
      className="tw:flex tw:min-h-9 tw:w-full tw:cursor-pointer tw:items-center tw:gap-sm tw:rounded-md tw:border-none tw:bg-transparent tw:px-sm tw:py-xs tw:text-left tw:text-sm tw:hover:bg-gray-200 tw:aria-pressed:bg-primary-50 tw:aria-pressed:font-medium tw:aria-pressed:text-primary-700"
    >
      <span className="tw:min-w-0 tw:flex-1">{kind.title}</span>
      {onPageId && <IconCheck aria-hidden size={16} className="tw:shrink-0 tw:text-primary-600" />}
      <Tooltip.Provider delayDuration={300} disableHoverableContent>
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <span aria-hidden className="tw:shrink-0 tw:text-gray-400 tw:hover:text-gray-700">
              <IconEye size={18} />
            </span>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content
              // The name stands for the chart, which would be drawn twice without it.
              aria-label={`Preview: ${kind.title}`}
              side="right"
              sideOffset={12}
              collisionPadding={8}
              className="tw:pointer-events-none tw:z-50 tw:overflow-hidden tw:rounded-md tw:border tw:border-gray-200 tw:bg-white tw:shadow-lg"
            >
              <OffersRetryContext.Provider value={false}>{picture}</OffersRetryContext.Provider>
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>
    </button>
  );
}

/** How wide a chart is drawn for its small picture, and at what part of that size it shows. */
const PICTURE_CHART_WIDTH = 800;
const PICTURE_SCALE = 0.45;
/** So a picture has the layout for its own width, whatever the page's is. */
const PICTURE_COLUMN: ColumnWidthReader = {
  getWidth: () => PICTURE_CHART_WIDTH,
  subscribe: () => () => {},
};
/** The space that a figure keeps above and below itself. */
const FIGURE_MARGINS = 56;
const PICTURE_MAXIMUM_HEIGHT = 300;

/** A small picture of a kind's chart, of the household and the amount chosen. */
function KindPicture({ drawCard, ...subject }: KindSubject & { drawCard: DrawCard }) {
  const { card, inItsPlace } = useLibraryCard(subject);
  if (!card) {
    return <div className="tw:w-80 tw:p-md">{inItsPlace}</div>;
  }
  return (
    <div
      inert
      style={{
        ...articleFigureVariables,
        width: PICTURE_CHART_WIDTH * PICTURE_SCALE,
        height: Math.min(
          (OUTPUT_CARD_HEIGHTS[card.key] + FIGURE_MARGINS) * PICTURE_SCALE,
          PICTURE_MAXIMUM_HEIGHT
        ),
        overflow: 'hidden',
      }}
    >
      <div
        className="tw:@container/article"
        style={{
          width: PICTURE_CHART_WIDTH,
          transform: `scale(${PICTURE_SCALE})`,
          transformOrigin: 'top left',
        }}
      >
        {/* The margin is inside, so that the container is as wide as the column says. */}
        <div style={{ padding: `0 ${spacing.xl}` }}>
          <ColumnWidthContext.Provider value={PICTURE_COLUMN}>
            {drawCard(card)}
          </ColumnWidthContext.Provider>
        </div>
      </div>
    </div>
  );
}
