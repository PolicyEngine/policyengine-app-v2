import { useMemo, type ComponentType, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import { fetchV2Household } from '@/api/v2Households';
import HouseholdInputsTable from '@/components/flagship/household/HouseholdInputsTable';
import HouseholdBreakdowns from '@/components/flagship/report/household/HouseholdBreakdowns';
import {
  householdReportDetails,
  type HouseholdReportDetails,
} from '@/components/flagship/report/household/householdReportDetails';
import HouseholdReportPolicies from '@/components/flagship/report/household/HouseholdReportPolicies';
import HouseholdReportResult from '@/components/flagship/report/household/HouseholdReportResult';
import { LoadingStatus } from '@/components/flagship/report/household/householdResultParts';
import { ReportFigure } from '@/components/flagship/report/ReportChartCard';
import ReportDynamics from '@/components/flagship/report/ReportDynamics';
import { ErrorState } from '@/components/flagship/states';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import { useV2ReportBaselineName } from '@/hooks/useV2ReportBaselineName';
import type { CountryId } from '@/libs/countries';
import type { FlagshipHouseholdRun } from '@/libs/flagship/householdRun';
import { OUTPUT_CARD_TITLES, type OutputCardKey } from '@/libs/flagship/outputCards';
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
function HouseholdReadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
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
}: HouseholdSource & { children: (opened: OpenedHousehold) => ReactNode }) {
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
function HouseholdReportYear({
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

/** The cards of a household report, by their keys. */
export const householdOutputCards: Partial<
  Record<OutputCardKey, ComponentType<HouseholdCardProperties>>
> = {
  household_result: HouseholdResultCard,
  household_net_income: HouseholdNetIncomeCard,
  household_inputs: HouseholdInputsCard,
  reform_changes: HouseholdPolicyCard,
  dynamics: HouseholdDynamicsCard,
};
