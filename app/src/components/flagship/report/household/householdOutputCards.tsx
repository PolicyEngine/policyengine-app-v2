import { useMemo, type ComponentType, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import { fetchV2Household } from '@/api/v2Households';
import HouseholdBreakdowns, {
  useBreakdownInputs,
  type HouseholdBreakdownSource,
} from '@/components/flagship/report/household/HouseholdBreakdowns';
import {
  householdReportDetails,
  type HouseholdReportDetails,
} from '@/components/flagship/report/household/householdReportDetails';
import HouseholdReportPolicies from '@/components/flagship/report/household/HouseholdReportPolicies';
import HouseholdReportResult from '@/components/flagship/report/household/HouseholdReportResult';
import { LoadingStatus } from '@/components/flagship/report/household/householdResultParts';
import HouseholdSubPage from '@/components/flagship/report/household/HouseholdSubPage';
import HouseholdVariationPage from '@/components/flagship/report/household/HouseholdVariationPage';
import { ReportFigure } from '@/components/flagship/report/ReportChartCard';
import ReportDynamics from '@/components/flagship/report/ReportDynamics';
import { ErrorState } from '@/components/flagship/states';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import { ReportYearProvider } from '@/contexts/ReportYearContext';
import { useStoredEarningsChart } from '@/hooks/useV2HouseholdVariation';
import type { CountryId } from '@/libs/countries';
import type { FlagshipHouseholdRun } from '@/libs/flagship/householdRun';
import {
  OUTPUT_CARD_TITLES,
  type CardChart,
  type OutputCardKey,
} from '@/libs/flagship/outputCards';
import { householdRunFromV2Report, plainV2HouseholdError } from '@/libs/flagship/v2HouseholdRun';
import { v2StoredHouseholdKeys } from '@/libs/queryKeys';
import type { Household } from '@/models/Household';
import { householdFromV2Item } from '@/models/household/v2DocumentCodec';
import type { RootState } from '@/store';

/** What a card of a household report is drawn from. */
export interface HouseholdCardProperties {
  countryId: CountryId;
  /** The report at the run the page shows. */
  report: V2HouseholdReportItem;
  /** What a chart across earnings draws; none for the other cards. */
  chart?: CardChart | null;
}

interface OpenedHousehold extends HouseholdReportDetails {
  run: FlagshipHouseholdRun;
  household: Household;
}

/**
 * Reads the household the report calculated, then draws `children` from it
 * and the report's results. It starts no calculation: a figure that the
 * run lacks, because an older model calculated it, stays missing.
 */
/** The read of the household a report calculated; every card shares it. */
function storedHouseholdQuery({ countryId, report }: HouseholdCardProperties) {
  return {
    queryKey: v2StoredHouseholdKeys.byId(countryId, report.household_id),
    queryFn: () => fetchV2Household(countryId, report.household_id),
    staleTime: Infinity,
    retry: false,
  };
}

/** Says that the household could not be read, with a button to read it again. */
export function HouseholdReadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <ErrorState
      compact
      title="Could not load the household"
      description={plainV2HouseholdError(error).message}
      onRetry={onRetry}
    />
  );
}

export function HouseholdRead({
  countryId,
  report,
  children,
}: HouseholdCardProperties & { children: (opened: OpenedHousehold) => ReactNode }) {
  const metadata = useSelector((state: RootState) => state.metadata);
  const stored = useQuery(storedHouseholdQuery({ countryId, report }));
  const opened = useMemo((): OpenedHousehold | Error | null => {
    if (!stored.data) {
      return null;
    }
    try {
      const run = householdRunFromV2Report(report, stored.data);
      const household = householdFromV2Item(stored.data);
      return {
        run,
        household,
        ...householdReportDetails({
          countryId,
          report,
          stored: stored.data,
          run,
          household,
          metadata,
        }),
      };
    } catch (error) {
      return plainV2HouseholdError(error);
    }
  }, [countryId, report, stored.data, metadata]);
  if (stored.isError) {
    return <HouseholdReadError error={stored.error} onRetry={() => stored.refetch()} />;
  }
  if (!opened) {
    return <LoadingStatus>Reading the household</LoadingStatus>;
  }
  if (opened instanceof Error) {
    return <ErrorState compact title="Could not read the household" description={opened.message} />;
  }
  return children(opened);
}

function HouseholdResultCard({ countryId, report }: HouseholdCardProperties) {
  return (
    <V3VariablesGate label="Loading the household report">
      <HouseholdRead countryId={countryId} report={report}>
        {({ run, summary, runsReform }) => (
          <HouseholdReportResult
            run={run}
            countryId={countryId}
            summary={summary}
            runsReform={runsReform}
          />
        )}
      </HouseholdRead>
    </V3VariablesGate>
  );
}

function HouseholdNetIncomeCard({ countryId, report }: HouseholdCardProperties) {
  return (
    <ReportFigure title={OUTPUT_CARD_TITLES.household_net_income}>
      <V3VariablesGate label="Loading the household report">
        <HouseholdRead countryId={countryId} report={report}>
          {({ breakdowns }) => <HouseholdBreakdowns view="net-income" source={breakdowns} />}
        </HouseholdRead>
      </V3VariablesGate>
    </ReportFigure>
  );
}

function HouseholdInputsCard({ countryId, report }: HouseholdCardProperties) {
  return (
    <ReportFigure title={OUTPUT_CARD_TITLES.household_inputs}>
      <V3VariablesGate label="Loading the household report">
        <HouseholdRead countryId={countryId} report={report}>
          {({ household }) => <HouseholdSubPage baselineHousehold={household} />}
        </HouseholdRead>
      </V3VariablesGate>
    </ReportFigure>
  );
}

/**
 * Draws `children` in the year the report calculates: its own, or, for a
 * report that names none, its household's default year, as the saved
 * household report page has it. Reads the household only in that case.
 */
export function HouseholdReportYear({
  countryId,
  report,
  children,
}: HouseholdCardProperties & { children: (year: string) => ReactNode }) {
  const stored = useQuery({
    ...storedHouseholdQuery({ countryId, report }),
    enabled: report.year === null,
  });
  if (report.year !== null) {
    return children(String(report.year));
  }
  if (stored.isError) {
    return <HouseholdReadError error={stored.error} onRetry={() => stored.refetch()} />;
  }
  if (!stored.data) {
    return <LoadingStatus>Reading the household</LoadingStatus>;
  }
  return children(String(stored.data.default_year));
}

function HouseholdPolicyCard({ countryId, report }: HouseholdCardProperties) {
  return (
    <ReportFigure title="Policy">
      <V3VariablesGate label="Loading the household report">
        <HouseholdReportYear countryId={countryId} report={report}>
          {(year) => (
            <HouseholdReportPolicies
              countryId={countryId}
              year={year}
              baselinePolicyId={report.baseline_simulation?.policy_id ?? null}
              reformPolicyId={
                report.reform_simulation ? (report.reform_simulation.policy_id ?? null) : undefined
              }
            />
          )}
        </HouseholdReportYear>
      </V3VariablesGate>
    </ReportFigure>
  );
}

function HouseholdDynamicsCard({ countryId, report }: HouseholdCardProperties) {
  return (
    <HouseholdReportYear countryId={countryId} report={report}>
      {(year) => (
        <ReportDynamics
          countryId={countryId}
          year={year}
          baselineDynamicId={report.baseline_simulation?.dynamic_id}
          reformDynamicId={
            report.reform_simulation ? (report.reform_simulation.dynamic_id ?? null) : undefined
          }
        />
      )}
    </HouseholdReportYear>
  );
}

/**
 * A chart across the household's earnings, from the calculations that the
 * page names: it reads them, and asks for none. The page draws it once the
 * model's variables are read, whose labels its title has.
 */
function HouseholdEarningsChartCard({ countryId, report, chart }: HouseholdCardProperties) {
  return (
    <ReportFigure title={OUTPUT_CARD_TITLES.household_earnings_chart}>
      <HouseholdRead countryId={countryId} report={report}>
        {({ breakdowns }) =>
          chart && (
            <StoredEarningsChart countryId={countryId} breakdowns={breakdowns} chart={chart} />
          )
        }
      </HouseholdRead>
    </ReportFigure>
  );
}

function StoredEarningsChart({
  countryId,
  breakdowns,
  chart,
}: {
  countryId: CountryId;
  breakdowns: HouseholdBreakdownSource;
  chart: CardChart;
}) {
  const { baseline, reform, simulations } = useBreakdownInputs(breakdowns);
  const stored = useStoredEarningsChart(countryId, breakdowns.householdId, chart);
  if (stored.isError) {
    return (
      <ErrorState
        compact
        title="Could not load the chart"
        description={stored.error.message}
        onRetry={() => stored.refetch()}
      />
    );
  }
  if (!stored.data) {
    return <LoadingStatus>Reading the chart</LoadingStatus>;
  }
  const { acrossEarnings, atOwnEarnings, axis } = stored.data;
  return (
    <ReportYearProvider year={breakdowns.year}>
      <HouseholdVariationPage
        view={chart.variable === 'marginal_tax_rate' ? 'marginal-tax-rates' : 'earnings-variation'}
        // The marginal tax rates mark each side's rate at the household's own earnings.
        baseline={atOwnEarnings?.baseline ?? baseline}
        reform={reform && (atOwnEarnings?.reform ?? reform)}
        simulations={simulations}
        baselineVariation={acrossEarnings.baseline}
        reformVariation={reform && acrossEarnings.reform}
        selectedVariable={chart.variable}
        earningsAxis={axis}
      />
    </ReportYearProvider>
  );
}

/** The cards of a household report, by their keys. */
export const householdOutputCards: Partial<
  Record<OutputCardKey, ComponentType<HouseholdCardProperties>>
> = {
  household_result: HouseholdResultCard,
  household_net_income: HouseholdNetIncomeCard,
  household_inputs: HouseholdInputsCard,
  reform_changes: HouseholdPolicyCard,
  dynamics: HouseholdDynamicsCard,
  household_earnings_chart: HouseholdEarningsChartCard,
};
