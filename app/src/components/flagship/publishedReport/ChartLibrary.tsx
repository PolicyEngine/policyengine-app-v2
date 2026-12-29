import { useId, useMemo, useState, type ReactNode } from 'react';
import { IconCheck, IconEye } from '@tabler/icons-react';
import type { QueryClient } from '@tanstack/react-query';
import { Tooltip } from 'radix-ui';
import { useSelector } from 'react-redux';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import type { V2ReportItem } from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import { ArticleColumn } from '@/components/article/ArticleColumn';
import { articleFigureVariables } from '@/components/article/articleStyles';
import {
  useEarningsVariableOptions,
  VariablePicker,
} from '@/components/flagship/report/household/EarningsVariationSubPage';
import { HouseholdReportYear } from '@/components/flagship/report/household/householdOutputCards';
import { LoadingStatus } from '@/components/flagship/report/household/householdResultParts';
import { ErrorState } from '@/components/flagship/states';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
} from '@/components/ui';
import { ReportYearProvider } from '@/contexts/ReportYearContext';
import { colors, spacing } from '@/designTokens';
import type { PublishableHousehold } from '@/hooks/useReportHouseholdCards';
import { useCalculatedEarningsChart } from '@/hooks/useV2HouseholdVariation';
import type { CountryId } from '@/libs/countries';
import { chartKindGroups, type ChartKind } from '@/libs/flagship/chartKinds';
import {
  chartedAmountLabel,
  OUTPUT_CARD_HEIGHTS,
  type CardHousehold,
  type OutputCard,
} from '@/libs/flagship/outputCards';
import { cardIdentity, type ArrangedBlock } from '@/libs/flagship/publicationContent';
import type { RootState } from '@/store';

/** A household that the page can have cards of. */
export interface LibraryHousehold {
  /** As the page's cards name it; null for a household report's own, which they don't name. */
  household: CardHousehold | null;
  /** The run of it that the page shows. */
  runId: string;
  read: PublishableHousehold['read'];
  /** Whether it has a later run, which "Use the newer results" shows. */
  hasNewerRun: boolean;
}

/** What the library's charts are of. */
export interface LibrarySource {
  countryId: CountryId;
  report: V2ReportItem;
  /**
   * The app's own query cache, which keeps the charts calculated here while
   * the page is open. The preview around the library has a cache of its own.
   */
  queryClient: QueryClient;
  /** The report's households, or a household report's one. */
  households: LibraryHousehold[];
}

interface ChartLibraryProps extends LibrarySource {
  open: boolean;
  /** The page's blocks: it has each chart once. */
  arranged: ArrangedBlock[];
  /** Draws a card as the page would. */
  drawCard: (card: OutputCard) => ReactNode;
  onAdd: (card: OutputCard) => void;
  onCancel: () => void;
  /** Once the library is gone, and the focus with it. */
  onClosed: () => void;
}

/** The button that opens the library, and the library's name. */
export const LIBRARY_NAME = 'Add chart or table';
const ON_THE_PAGE = 'On the page';
/** What a chart across earnings is of until its author chooses. */
const FIRST_AMOUNT = 'household_net_income';

const hasResults = ({ read }: LibraryHousehold) => read.report?.run?.status === 'succeeded';

/**
 * The library of charts and tables that a report's page can have (Anthony's
 * request of 2026-12-29): every kind at its left, and at its right the one
 * chosen, drawn from the report as the page would draw it. A kind about a
 * household asks which. Until its chart is added, the page doesn't change.
 */
export default function ChartLibrary({
  open,
  onCancel,
  onClosed,
  ...contentProperties
}: ChartLibraryProps) {
  // Kept while the page is open: an author often adds several of one household.
  const [chosenReportId, setChosenReportId] = useState<string>();
  return (
    <Dialog open={open} onOpenChange={(opened) => !opened && onCancel()}>
      <DialogContent
        aria-describedby={undefined}
        className="tw:flex tw:h-dvh tw:max-w-none tw:flex-col tw:gap-0 tw:overflow-hidden tw:p-0 tw:max-sm:rounded-none tw:max-sm:border-0 tw:sm:h-[min(48rem,calc(100dvh-3rem))] tw:sm:max-w-[min(72rem,calc(100%-3rem))]"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement)
            .querySelector<HTMLElement>('[aria-pressed="true"]')
            ?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        <DialogTitle className="tw:border-b tw:border-gray-200 tw:p-lg">{LIBRARY_NAME}</DialogTitle>
        <LibraryContent
          {...contentProperties}
          chosenReportId={chosenReportId}
          onChooseHousehold={setChosenReportId}
          onCancel={onCancel}
        />
      </DialogContent>
    </Dialog>
  );
}

function LibraryContent({
  countryId,
  report,
  queryClient,
  households,
  arranged,
  drawCard,
  onAdd,
  onCancel,
  chosenReportId,
  onChooseHousehold,
}: Omit<ChartLibraryProps, 'open' | 'onClosed'> & {
  chosenReportId: string | undefined;
  onChooseHousehold: (reportId: string) => void;
}) {
  const idPrefix = useId();
  const onPageId = `${idPrefix}-on-page`;
  const withHouseholds = households.length > 0;
  const groups = useMemo(
    () => chartKindGroups(report, countryId, { withHouseholds }),
    [report, countryId, withHouseholds]
  );
  const kinds = groups.flatMap((group) => group.kinds);
  const [amount, setAmount] = useState(FIRST_AMOUNT);
  const household =
    households.find((offered) => offered.household?.report_id === chosenReportId) ??
    households.find(hasResults) ??
    households[0];

  const identitiesOnPage = new Set(
    arranged.flatMap(({ block }) => (block.type === 'output' ? [cardIdentity(block)] : []))
  );
  const isOnPage = (kind: ChartKind) => {
    const variable = chartedVariable(kind, amount);
    return identitiesOnPage.has(
      cardIdentity({
        output: kind.output,
        household: kind.ofHousehold ? household.household : null,
        chart: variable ? { variable } : null,
      })
    );
  };
  // It opens on the first kind that the page lacks.
  const [chosenId, setChosenId] = useState(
    () => (kinds.find((kind) => !isOnPage(kind)) ?? kinds[0]).id
  );
  const chosen = kinds.find(({ id }) => id === chosenId) ?? kinds[0];
  const subject = { countryId, queryClient, household, amount };
  const { card, inItsPlace } = useCardOf({ ...subject, kind: chosen });
  const added = isOnPage(chosen);

  return (
    <>
      <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:sm:flex-row">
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
                  chosen={kind.id === chosen.id}
                  onPageId={isOnPage(kind) ? onPageId : undefined}
                  onChoose={() => setChosenId(kind.id)}
                  picture={<KindPicture {...subject} kind={kind} drawCard={drawCard} />}
                />
              ))}
            </div>
          ))}
        </nav>
        <div className="tw:flex tw:min-h-0 tw:min-w-0 tw:flex-1 tw:flex-col">
          {chosen.ofHousehold && (household.household || isChartOfChoice(chosen)) && (
            <KindChoices
              countryId={countryId}
              households={households}
              household={household}
              onChooseHousehold={onChooseHousehold}
              amount={isChartOfChoice(chosen) ? amount : null}
              onChooseAmount={setAmount}
            />
          )}
          <ArticleColumn className="tw:min-h-0 tw:flex-1 tw:overflow-y-auto tw:px-lg tw:sm:px-xl">
            {card ? (
              <div
                key={identityOf(card)}
                style={{ ...articleFigureVariables, padding: `${spacing.sm} 0 ${spacing.xl}` }}
              >
                {drawCard(card)}
              </div>
            ) : (
              <div className="tw:py-xl">{inItsPlace}</div>
            )}
          </ArticleColumn>
        </div>
      </div>
      <div className="tw:flex tw:justify-end tw:gap-sm tw:border-t tw:border-gray-200 tw:p-md">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button disabled={added || !card} onClick={() => card && onAdd(card)}>
          {added ? ON_THE_PAGE : 'Add to the page'}
        </Button>
      </div>
    </>
  );
}

const identityOf = ({ key, household, chart }: OutputCard) =>
  cardIdentity({ output: key, household, chart });

/** Whether the author chooses what the kind's chart is of. */
const isChartOfChoice = ({ output, variable }: ChartKind) =>
  output === 'household_earnings_chart' && !variable;

/** What the kind charts across earnings; undefined for one that doesn't. */
const chartedVariable = (kind: ChartKind, amount: string) =>
  isChartOfChoice(kind) ? amount : kind.variable;

interface KindSubject extends Pick<LibrarySource, 'countryId' | 'queryClient'> {
  kind: ChartKind;
  /** The household chosen; undefined for a report without any, which has no kind about one. */
  household: LibraryHousehold | undefined;
  /** What a chart across earnings is of, where its kind doesn't say. */
  amount: string;
}

/**
 * The card of a kind, or what shows in its place until it has one. A chart
 * across earnings is calculated for it, as the report's own tab of it does
 * when it opens; those of the first amounts are one calculation, which the
 * report's page has already made.
 */
function useCardOf({ kind, household, amount, countryId, queryClient }: KindSubject): {
  card?: OutputCard;
  inItsPlace?: ReactNode;
} {
  const householdReport =
    kind.ofHousehold && household && hasResults(household) ? household.read.report : undefined;
  const variable = chartedVariable(kind, amount);
  const chart = useCalculatedEarningsChart(
    household && householdReport && variable
      ? { countryId, report: householdReport, runId: household.runId, variable }
      : null,
    queryClient
  );
  const card: OutputCard = {
    key: kind.output,
    title: kind.title,
    household: (kind.ofHousehold && household?.household) || undefined,
  };
  if (!kind.ofHousehold || !household) {
    return { card };
  }
  if (!householdReport) {
    return { inItsPlace: <WithoutResults household={household} /> };
  }
  if (!variable) {
    return { card };
  }
  if (chart.data) {
    return { card: { ...card, chart: chart.data } };
  }
  if (chart.isFetching || !chart.error) {
    return { inItsPlace: <LoadingStatus>Calculating the chart…</LoadingStatus> };
  }
  if (isV2ApiError(chart.error, 409)) {
    return {
      inItsPlace: (
        <ErrorState
          compact
          title={
            household.hasNewerRun
              ? 'Use the newer results to add this chart.'
              : 'Recalculate the report to add this chart.'
          }
        />
      ),
    };
  }
  return {
    inItsPlace: <ErrorState compact title={chart.error.message} onRetry={() => chart.refetch()} />,
  };
}

/** Why a household has no cards to add. */
function WithoutResults({ household: { household, read } }: { household: LibraryHousehold }) {
  const name = household?.name ?? 'The household';
  if (read.report) {
    return (
      <Text size="sm" style={{ margin: 0, color: colors.text.secondary }}>
        {`${name} has no results yet. Open the report to calculate it.`}
      </Text>
    );
  }
  return read.error ? (
    <ErrorState
      compact
      title={`Could not load ${name}`}
      description={read.error.message}
      onRetry={() => read.refetch()}
    />
  ) : (
    <LoadingStatus>Reading the household</LoadingStatus>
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
      <Tooltip.Provider delayDuration={150} disableHoverableContent>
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
              {picture}
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>
    </button>
  );
}

/** How wide a chart is drawn for its small picture, and at what part of that size it shows. */
const PICTURE_CHART_WIDTH = 720;
const PICTURE_SCALE = 0.5;
/** The space that a figure keeps above and below itself. */
const FIGURE_MARGINS = 56;
const PICTURE_MAXIMUM_HEIGHT = 300;

/** A small picture of a kind's chart, of the household and the amount chosen. */
function KindPicture({
  drawCard,
  ...subject
}: KindSubject & { drawCard: ChartLibraryProps['drawCard'] }) {
  const { card, inItsPlace } = useCardOf(subject);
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
        style={{
          width: PICTURE_CHART_WIDTH,
          padding: `0 ${spacing.xl}`,
          transform: `scale(${PICTURE_SCALE})`,
          transformOrigin: 'top left',
        }}
      >
        {drawCard(card)}
      </div>
    </div>
  );
}

/** What a kind about a household asks: which household, and, for a chart across earnings, of what. */
function KindChoices({
  countryId,
  households,
  household,
  onChooseHousehold,
  amount,
  onChooseAmount,
}: {
  countryId: CountryId;
  households: LibraryHousehold[];
  household: LibraryHousehold;
  onChooseHousehold: (reportId: string) => void;
  /** Null for a kind that asks for no amount. */
  amount: string | null;
  onChooseAmount: (amount: string) => void;
}) {
  const householdId = useId();
  const householdReport = household.read.report;
  return (
    <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-sm tw:border-b tw:border-gray-200 tw:px-lg tw:py-md tw:sm:px-xl">
      {household.household && (
        <Select value={household.household.report_id} onValueChange={onChooseHousehold}>
          <Label htmlFor={householdId}>Household</Label>
          <SelectTrigger
            id={householdId}
            size="sm"
            className="tw:w-auto tw:max-w-full tw:min-w-0 tw:cursor-pointer tw:bg-white"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" align="start">
            {households.map(
              ({ household: offered }) =>
                offered && (
                  <SelectItem key={offered.report_id} value={offered.report_id}>
                    {offered.name}
                  </SelectItem>
                )
            )}
          </SelectContent>
        </Select>
      )}
      {amount !== null && householdReport && (
        <div className="tw:flex tw:min-w-0 tw:flex-[0_1_320px]">
          <AmountChoice
            countryId={countryId}
            report={householdReport}
            amount={amount}
            onChoose={onChooseAmount}
          />
        </div>
      )}
    </div>
  );
}

/** Which amount a chart across earnings is of: any that the model calculates. */
function AmountChoice({
  countryId,
  report,
  ...choice
}: {
  countryId: CountryId;
  report: V2HouseholdReportItem;
  amount: string;
  onChoose: (amount: string) => void;
}) {
  return (
    <V3VariablesGate label="Loading the amounts to chart">
      <HouseholdReportYear countryId={countryId} report={report}>
        {(year) => (
          <ReportYearProvider year={year}>
            <AmountPicker {...choice} />
          </ReportYearProvider>
        )}
      </HouseholdReportYear>
    </V3VariablesGate>
  );
}

function AmountPicker({
  amount,
  onChoose,
}: {
  amount: string;
  onChoose: (amount: string) => void;
}) {
  const variables = useSelector((state: RootState) => state.metadata.variables);
  const offered = useEarningsVariableOptions({ variation: null, offerUncalculatedVariables: true });
  return (
    <VariablePicker
      options={offered}
      selected={{ value: amount, label: chartedAmountLabel(amount, variables) }}
      onSelect={onChoose}
    />
  );
}
