import { useMemo, type ComponentType, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import { fetchV2Household } from '@/api/v2Households';
import HouseholdInputsTable from '@/components/flagship/household/HouseholdInputsTable';
import HouseholdBreakdowns, {
  useBreakdownInputs,
  type HouseholdBreakdownSource,
} from '@/components/flagship/report/household/HouseholdBreakdowns';
import HouseholdChangesTable from '@/components/flagship/report/household/HouseholdChangesTable';
import {
  householdReportDetails,
  type HouseholdReportDetails,
} from '@/components/flagship/report/household/householdReportDetails';
import HouseholdReportPolicies from '@/components/flagship/report/household/HouseholdReportPolicies';
import HouseholdReportResult from '@/components/flagship/report/household/HouseholdReportResult';
import { LoadingStatus } from '@/components/flagship/report/household/householdResultParts';
import HouseholdVariationPage from '@/components/flagship/report/household/HouseholdVariationPage';
import { ReportFigure } from '@/components/flagship/report/ReportChartCard';
import ReportDynamics from '@/components/flagship/report/ReportDynamics';
import { ErrorState } from '@/components/flagship/states';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import { ReportYearProvider } from '@/contexts/ReportYearContext';
import { useFlagshipHouseholdPolicies } from '@/hooks/useFlagshipHousehold';
import { useStoredEarningsChart } from '@/hooks/useV2HouseholdVariation';
import { useV2ReportBaselineName } from '@/hooks/useV2ReportBaselineName';
import type { CountryId } from '@/libs/countries';
import type { FlagshipHouseholdRun } from '@/libs/flagship/householdRun';
import { explainHouseholdChanges } from '@/libs/flagship/netIncomeTree';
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
  /** The name of the reform the report was compared with; null when it has no custom baseline. */
  baselineName: string | null;
  /** What a chart across earnings draws; none for the other cards. */
  chart?: CardChart | null;
}

/** What the household a report calculated is read from. */
type HouseholdSource = Pick<HouseholdCardProperties, 'countryId' | 'report'>;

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
function storedHouseholdQuery({ countryId, report }: HouseholdSource) {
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
  whileUnread = (content) => content,
  children,
}: HouseholdSource & {
  /** Draws what shows until the household is read, for `children` that draw their own card. */
  whileUnread?: (content: ReactNode) => ReactNode;
  children: (opened: OpenedHousehold) => ReactNode;
}) {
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
    return whileUnread(
      <HouseholdReadError error={stored.error} onRetry={() => stored.refetch()} />
    );
  }
  if (!opened) {
    return whileUnread(<LoadingStatus>Reading the household</LoadingStatus>);
  }
  if (opened instanceof Error) {
    return whileUnread(
      <ErrorState compact title="Could not read the household" description={opened.message} />
    );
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

function HouseholdChangesCard({ countryId, report }: HouseholdCardProperties) {
  return (
    <ReportFigure title={OUTPUT_CARD_TITLES.household_changes}>
      <V3VariablesGate label="Loading the household report">
        <HouseholdRead countryId={countryId} report={report}>
          {({ run, breakdowns }) => (
            <HouseholdCardChanges run={run} source={breakdowns} countryId={countryId} />
          )}
        </HouseholdRead>
      </V3VariablesGate>
    </ReportFigure>
  );
}

export function HouseholdCardChanges({
  run,
  source,
  countryId,
  children,
}: {
  run: FlagshipHouseholdRun;
  source: HouseholdBreakdownSource;
  countryId: CountryId;
  /** A link picture shows the largest changes in place of the table. */
  children?: (explained: FlagshipHouseholdRun) => ReactNode;
}) {
  const metadata = useSelector((state: RootState) => state.metadata);
  const { baselinePolicyId, reformPolicyId, year } = source;
  const comparing = baselinePolicyId !== reformPolicyId;
  const query = useFlagshipHouseholdPolicies({
    countryId,
    policyIds: comparing ? [baselinePolicyId, reformPolicyId] : [],
    enabled: comparing,
    forBreakdown: true,
  });
  const impact =
    !comparing || query.error || query.isLoading
      ? run
      : explainHouseholdChanges(run, countryId, year, metadata, {
          baseline: query.policies.find(({ id }) => id === baselinePolicyId),
          reform: query.policies.find(({ id }) => id === reformPolicyId),
        });
  return children ? (
    children(impact)
  ) : (
    <HouseholdChangesTable impact={impact} countryId={countryId} />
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
  const variables = useSelector((state: RootState) => state.metadata.variables);
  return (
    <ReportFigure title={OUTPUT_CARD_TITLES.household_inputs}>
      <V3VariablesGate label="Loading the household report">
        <HouseholdRead countryId={countryId} report={report}>
          {({ household }) => <HouseholdInputsTable household={household} variables={variables} />}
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
}: HouseholdSource & { children: (year: string) => ReactNode }) {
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

/**
 * Whether the report's baseline has a policy or a dynamic of its own: its
 * Policy and Model assumptions cards then both show a Baseline column.
 */
function hasCustomBaseline(report: HouseholdCardProperties['report']): boolean {
  return (
    Boolean(report.baseline_simulation?.policy_id) ||
    Boolean(report.baseline_simulation?.dynamic_id)
  );
}

function HouseholdPolicyCard({ countryId, report, baselineName }: HouseholdCardProperties) {
  return (
    <ReportFigure title={OUTPUT_CARD_TITLES.reform_changes}>
      <V3VariablesGate label="Loading the household report">
        <HouseholdReportPolicies
          countryId={countryId}
          baselinePolicyId={report.baseline_simulation?.policy_id ?? null}
          reformPolicyId={
            report.reform_simulation ? (report.reform_simulation.policy_id ?? null) : undefined
          }
          baselineName={baselineName}
          customBaseline={hasCustomBaseline(report)}
        />
      </V3VariablesGate>
    </ReportFigure>
  );
}

function HouseholdDynamicsCard({ countryId, report, baselineName }: HouseholdCardProperties) {
  const baselineColumnName = useV2ReportBaselineName(
    countryId,
    report.baseline_simulation?.policy_id,
    baselineName
  );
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
          customBaseline={hasCustomBaseline(report)}
          baselineName={baselineColumnName}
        />
      )}
    </HouseholdReportYear>
  );
}

/** What a chart's card shows until its chart, which draws a card of its own, is there. */
const inChartFigure = (content: ReactNode) => (
  <ReportFigure title={OUTPUT_CARD_TITLES.household_earnings_chart}>{content}</ReportFigure>
);

/**
 * A chart across the household's earnings, from the calculations that the
 * page names: it reads them, and asks for none. The page draws it once the
 * model's variables are read, whose labels its title has.
 */
function HouseholdEarningsChartCard({ countryId, report, chart }: HouseholdCardProperties) {
  return (
    <HouseholdRead countryId={countryId} report={report} whileUnread={inChartFigure}>
      {({ breakdowns }) =>
        chart && <StoredEarningsChart countryId={countryId} breakdowns={breakdowns} chart={chart} />
      }
    </HouseholdRead>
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
    return inChartFigure(
      <ErrorState
        compact
        title="Could not load the chart"
        description={stored.error.message}
        onRetry={() => stored.refetch()}
      />
    );
  }
  if (!stored.data) {
    return inChartFigure(<LoadingStatus>Reading the chart</LoadingStatus>);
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
  household_changes: HouseholdChangesCard,
  household_net_income: HouseholdNetIncomeCard,
  household_inputs: HouseholdInputsCard,
  reform_changes: HouseholdPolicyCard,
  dynamics: HouseholdDynamicsCard,
  household_earnings_chart: HouseholdEarningsChartCard,
};
