import { useMemo, useState } from 'react';
import {
  useMutation,
  useMutationState,
  useQueryClient,
  type MutationKey,
} from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import { isV2ApiError } from '@/api/v2UserClient';
import {
  useEarningsVariableOptions,
  VariablePicker,
} from '@/components/flagship/report/household/EarningsVariationSubPage';
import { HouseholdReportYear } from '@/components/flagship/report/household/householdOutputCards';
import { ErrorState } from '@/components/flagship/states';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
} from '@/components/ui';
import { ReportYearProvider } from '@/contexts/ReportYearContext';
import { calculateEarningsChart } from '@/hooks/useV2HouseholdVariation';
import type { CountryId } from '@/libs/countries';
import {
  chartedAmountLabel,
  OUTPUT_CARD_TITLES,
  type CardHousehold,
  type OutputCard,
} from '@/libs/flagship/outputCards';
import type { RootState } from '@/store';

/** A household that the page can have a chart of. */
export interface ChartableHousehold {
  /** As the page's cards name it; null for a household report's own household. */
  household: CardHousehold | null;
  report: V2HouseholdReportItem;
  /** The run of it that the page shows. */
  runId: string;
  /** Whether it has a later run, which "Use the newer results" shows. */
  hasNewerRun: boolean;
}

/** The amounts offered first: the two charts that the household's own page starts with. */
const FIRST_AMOUNTS = ['marginal_tax_rate', 'household_net_income'];

/** A chart that was asked for: of which household, and of which amount. */
interface ChartRequest {
  chartable: ChartableHousehold;
  variable: string;
}

interface HouseholdChartAdderProps {
  countryId: CountryId;
  households: ChartableHousehold[];
  /**
   * The query client keeps the request for a chart, and what came of it, under
   * this key: this row goes away during a full preview.
   */
  addChartKey: MutationKey;
  /** Whether the page already has this chart of the household. */
  isOnPage: (household: CardHousehold | null, variable: string) => boolean;
  disabled: boolean;
  /** Adds the chart to the page. It can come after this row is gone, such as in a full preview. */
  onAdd: (card: OutputCard) => void;
}

/**
 * The row that adds a chart across a household's earnings to a page: which
 * household, when there are several, and which amount. The chart is
 * calculated before it is added; only this row waits.
 */
export default function HouseholdChartAdder(props: HouseholdChartAdderProps) {
  const { countryId, households, addChartKey } = props;
  const lastRequest = useLastChartRequest(addChartKey);
  const [chosenReportId, setChosenReportId] = useState(lastRequest?.chartable.report.id);
  const chosen = households.find(({ report }) => report.id === chosenReportId) ?? households[0];
  return (
    <div
      role="group"
      aria-label={OUTPUT_CARD_TITLES.household_earnings_chart}
      className="tw:flex tw:flex-col tw:gap-sm"
    >
      <Text size="sm" weight="medium" style={{ margin: 0 }}>
        {OUTPUT_CARD_TITLES.household_earnings_chart}
      </Text>
      <V3VariablesGate label="Loading the amounts to chart">
        <HouseholdReportYear countryId={countryId} report={chosen.report}>
          {(year) => (
            <ReportYearProvider year={year}>
              <ChartRow
                {...props}
                lastRequest={lastRequest}
                chosen={chosen}
                onChoose={setChosenReportId}
              />
            </ReportYearProvider>
          )}
        </HouseholdReportYear>
      </V3VariablesGate>
    </div>
  );
}

/** The last chart that was asked for, and how its calculation stands. */
export function useLastChartRequest(addChartKey: MutationKey) {
  return useMutationState({
    filters: { mutationKey: addChartKey, exact: true },
    select: ({ state: { status, variables, error } }) => ({
      ...(variables as ChartRequest),
      status,
      error,
    }),
  }).at(-1);
}

function ChartRow({
  countryId,
  households,
  addChartKey,
  isOnPage,
  disabled,
  onAdd,
  lastRequest,
  chosen,
  onChoose,
}: HouseholdChartAdderProps & {
  lastRequest: ReturnType<typeof useLastChartRequest>;
  chosen: ChartableHousehold;
  onChoose: (reportId: string) => void;
}) {
  const queryClient = useQueryClient();
  const variables = useSelector((state: RootState) => state.metadata.variables);
  const offered = useEarningsVariableOptions({ variation: null, offerUncalculatedVariables: true });
  const amounts = useMemo(() => {
    const others = offered
      .map(({ value }) => value)
      .filter((name) => !FIRST_AMOUNTS.includes(name));
    return [...FIRST_AMOUNTS, ...others].map((value) => ({
      value,
      label: chartedAmountLabel(value, variables),
    }));
  }, [offered, variables]);
  const [chosenAmount, setChosenAmount] = useState(lastRequest?.variable);
  // A chart that the page has is no longer offered, so the next one is.
  const { household, report, runId, hasNewerRun } = chosen;
  const left = amounts.filter(({ value }) => !isOnPage(household, value));
  const amount = left.find(({ value }) => value === chosenAmount) ?? left[0];

  const { mutate: request } = useMutation({
    mutationKey: addChartKey,
    mutationFn: ({ chartable, variable }: ChartRequest) =>
      calculateEarningsChart(
        { countryId, report: chartable.report, runId: chartable.runId, variable },
        queryClient
      ),
    onSuccess: (chart, { chartable }) =>
      onAdd({
        key: 'household_earnings_chart',
        title: OUTPUT_CARD_TITLES.household_earnings_chart,
        household: chartable.household ?? undefined,
        chart,
      }),
  });
  const calculating = lastRequest?.status === 'pending';
  const add = () => request({ chartable: chosen, variable: amount.value });
  // A failure is about the chart that was asked for, not one chosen since.
  const failure =
    lastRequest?.chartable.report.id === report.id &&
    lastRequest.chartable.runId === runId &&
    lastRequest.variable === amount.value
      ? lastRequest.error
      : null;
  const otherVersion = isV2ApiError(failure, 409);

  return (
    <>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-sm">
        {households.length > 1 && (
          <Select value={report.id} onValueChange={onChoose}>
            <SelectTrigger
              aria-label="Household"
              size="sm"
              className="tw:w-auto tw:max-w-full tw:cursor-pointer tw:bg-white"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="start">
              {households.map((offeredHousehold) => (
                <SelectItem key={offeredHousehold.report.id} value={offeredHousehold.report.id}>
                  {offeredHousehold.household?.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div role="group" aria-label="Amount" className="tw:flex tw:min-w-0 tw:flex-[0_1_320px]">
          <VariablePicker options={left} selected={amount} onSelect={setChosenAmount} />
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled || calculating}
          aria-busy={calculating || undefined}
          onClick={add}
        >
          {calculating ? 'Calculating the chart…' : 'Add chart'}
        </Button>
      </div>
      {failure &&
        (otherVersion ? (
          <ErrorState
            compact
            title={
              hasNewerRun
                ? 'Use the newer results to add this chart.'
                : 'Recalculate the report to add this chart.'
            }
          />
        ) : (
          <ErrorState compact title={failure.message} onRetry={add} />
        ))}
    </>
  );
}
