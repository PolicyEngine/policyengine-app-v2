import { useMemo, useState } from 'react';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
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
  /** Its report, at the run that the page shows. */
  report: V2HouseholdReportItem;
  /** Whether it has a later run, which "Use the newer results" shows. */
  hasNewerRun: boolean;
}

/** Marks a request for a chart, so that the page can wait for one before it changes runs. */
export const ADD_CHART_KEY = ['add-household-chart'] as const;

/** The amounts offered first: the two charts that the household's own page starts with. */
const FIRST_AMOUNTS = ['marginal_tax_rate', 'household_net_income'];

interface HouseholdChartAdderProps {
  countryId: CountryId;
  households: ChartableHousehold[];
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
  const [chosenReportId, setChosenReportId] = useState<string>();
  const { countryId, households } = props;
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
              <ChartRow {...props} chosen={chosen} onChoose={setChosenReportId} />
            </ReportYearProvider>
          )}
        </HouseholdReportYear>
      </V3VariablesGate>
    </div>
  );
}

function ChartRow({
  countryId,
  households,
  isOnPage,
  disabled,
  onAdd,
  chosen,
  onChoose,
}: HouseholdChartAdderProps & {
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
  const [chosenAmount, setChosenAmount] = useState<string>();
  // A chart that the page has is no longer offered, so the next one is.
  const { household, report, hasNewerRun } = chosen;
  const left = amounts.filter(({ value }) => !isOnPage(household, value));
  const amount = left.find(({ value }) => value === chosenAmount) ?? left[0];

  const adding = useMutation({
    mutationKey: ADD_CHART_KEY,
    mutationFn: ({ chart, variable }: { chart: ChartableHousehold; variable: string }) =>
      calculateEarningsChart(
        { countryId, report: chart.report, runId: chart.report.run!.id, variable },
        queryClient
      ),
    onSuccess: (chart, request) =>
      onAdd({
        key: 'household_earnings_chart',
        title: OUTPUT_CARD_TITLES.household_earnings_chart,
        household: request.chart.household ?? undefined,
        chart,
      }),
  });
  // Also true of one asked for before this row was drawn again from scratch.
  const calculating = useIsMutating({ mutationKey: ADD_CHART_KEY }) > 0;
  const add = () => adding.mutate({ chart: chosen, variable: amount.value });
  // A failure is about the chart that was asked for, not one chosen since.
  const failure =
    adding.variables?.chart.report.id === report.id && adding.variables.variable === amount.value
      ? adding.error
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
        <div className="tw:flex tw:min-w-0 tw:flex-[0_1_320px]">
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
