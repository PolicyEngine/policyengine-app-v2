import { useEffect, useId, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import { ArticleColumn } from '@/components/article/ArticleColumn';
import { articleFigureVariables } from '@/components/article/articleStyles';
import ChartKindList, {
  ON_THE_PAGE,
  type DrawCard,
} from '@/components/flagship/publishedReport/ChartKindList';
import {
  chartedVariable,
  hasResults,
  isChartOfChoice,
  useLibraryCard,
  type LibraryHousehold,
  type LibrarySource,
} from '@/components/flagship/publishedReport/useLibraryCard';
import {
  useEarningsVariableOptions,
  VariablePicker,
} from '@/components/flagship/report/household/EarningsVariationSubPage';
import { HouseholdReportYear } from '@/components/flagship/report/household/householdOutputCards';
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
} from '@/components/ui';
import { ReportYearProvider } from '@/contexts/ReportYearContext';
import { spacing } from '@/designTokens';
import type { CountryId } from '@/libs/countries';
import { chartKindGroups, type ChartKind } from '@/libs/flagship/chartKinds';
import { chartedAmountLabel, type OutputCard } from '@/libs/flagship/outputCards';
import { cardIdentity, type ArrangedBlock } from '@/libs/flagship/publicationContent';
import type { RootState } from '@/store';

/** What the library shows, whether the author chose it or the library opened on it. */
export interface LibraryChoices {
  /** Until there is one, the library opens on the first kind that the page lacks. */
  kindId?: string;
  /** The household, by its report; until there is one, the first with results. */
  householdReportId?: string;
  /** What a chart across earnings is of. */
  amount?: string;
}

interface ChartLibraryProps extends LibrarySource {
  open: boolean;
  /** The page's blocks: it has each chart once. */
  arranged: ArrangedBlock[];
  /**
   * What the library shows, kept by the page that holds it: the preview, which
   * it is in, can be drawn again from scratch while it is open. The household
   * and the amount are the same when it opens again, as an author often adds
   * several charts of one.
   */
  choices: { current: LibraryChoices };
  drawCard: DrawCard;
  onAdd: (card: OutputCard) => void;
  onCancel: () => void;
  /** Once the library is gone, and the focus with it. */
  onClosed: () => void;
}

/** The button that opens the library, and the library's name. */
export const LIBRARY_NAME = 'Add chart or table';
/** What a chart across earnings is of until its author chooses. */
const FIRST_AMOUNT = 'household_net_income';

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
        <LibraryContent {...contentProperties} onCancel={onCancel} />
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
  choices,
  onAdd,
  onCancel,
}: Omit<ChartLibraryProps, 'open' | 'onClosed'>) {
  const withHouseholds = households.length > 0;
  const groups = useMemo(
    () => chartKindGroups(report, countryId, { withHouseholds }),
    [report, countryId, withHouseholds]
  );
  const kinds = groups.flatMap((group) => group.kinds);
  const firstHousehold = households.find(hasResults) ?? households[0];
  // It stays the one shown when another is read again meanwhile.
  const [chosenReportId, setChosenReportId] = useState(
    () => choices.current.householdReportId ?? firstHousehold?.household?.report_id
  );
  const [amount, setAmount] = useState(() => choices.current.amount ?? FIRST_AMOUNT);
  const household =
    households.find((offered) => offered.household?.report_id === chosenReportId) ?? firstHousehold;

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
  const [chosenId, setChosenId] = useState(
    () => choices.current.kindId ?? (kinds.find((kind) => !isOnPage(kind)) ?? kinds[0]).id
  );
  const chosen = kinds.find(({ id }) => id === chosenId) ?? kinds[0];
  // What is shown is kept, the kind and the household it opened on by itself too.
  const shownReportId = household?.household?.report_id;
  useEffect(() => {
    const shown: LibraryChoices = {
      kindId: chosen.id,
      householdReportId: shownReportId,
      amount,
    };
    Object.assign(choices.current, shown);
  }, [choices, chosen.id, shownReportId, amount]);
  const subject = { countryId, queryClient, household, amount };
  const { card, inItsPlace } = useLibraryCard({ ...subject, kind: chosen });
  const added = isOnPage(chosen);

  return (
    <>
      <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:sm:flex-row">
        <ChartKindList
          {...subject}
          groups={groups}
          chosenId={chosen.id}
          isOnPage={isOnPage}
          onChoose={setChosenId}
          drawCard={drawCard}
        />
        <div className="tw:flex tw:min-h-0 tw:min-w-0 tw:flex-1 tw:flex-col">
          {chosen.ofHousehold && (household.household || isChartOfChoice(chosen)) && (
            <KindChoices
              countryId={countryId}
              households={households}
              household={household}
              onChooseHousehold={setChosenReportId}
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
