import { useMemo, type ComponentType, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import { fetchV2Household } from '@/api/v2Households';
import HouseholdBreakdowns from '@/components/flagship/report/household/HouseholdBreakdowns';
import {
  householdReportDetails,
  type HouseholdReportDetails,
} from '@/components/flagship/report/household/householdReportDetails';
import HouseholdReportPolicies from '@/components/flagship/report/household/HouseholdReportPolicies';
import HouseholdReportResult from '@/components/flagship/report/household/HouseholdReportResult';
import { LoadingStatus } from '@/components/flagship/report/household/householdResultParts';
import HouseholdSubPage from '@/components/flagship/report/household/HouseholdSubPage';
import { ReportFigure } from '@/components/flagship/report/ReportChartCard';
import ReportDynamics from '@/components/flagship/report/ReportDynamics';
import { ErrorState } from '@/components/flagship/states';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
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
function HouseholdRead({
  countryId,
  report,
  children,
}: HouseholdCardProperties & { children: (opened: OpenedHousehold) => ReactNode }) {
  const metadata = useSelector((state: RootState) => state.metadata);
  const stored = useQuery({
    queryKey: v2StoredHouseholdKeys.byId(countryId, report.household_id),
    queryFn: () => fetchV2Household(countryId, report.household_id),
    staleTime: Infinity,
    retry: false,
  });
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
    return (
      <ErrorState
        compact
        title="Could not load the household"
        description={plainV2HouseholdError(stored.error).message}
        onRetry={() => stored.refetch()}
      />
    );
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

/** The year a card without the stored household shows: the report's own. */
const reportYear = (report: V2HouseholdReportItem) => String(report.year);

function HouseholdPolicyCard({ countryId, report }: HouseholdCardProperties) {
  return (
    <ReportFigure title="Policy">
      <V3VariablesGate label="Loading the household report">
        <HouseholdReportPolicies
          countryId={countryId}
          year={reportYear(report)}
          baselinePolicyId={report.baseline_simulation?.policy_id ?? null}
          reformPolicyId={
            report.reform_simulation ? (report.reform_simulation.policy_id ?? null) : undefined
          }
        />
      </V3VariablesGate>
    </ReportFigure>
  );
}

function HouseholdDynamicsCard({ countryId, report }: HouseholdCardProperties) {
  return (
    <ReportDynamics
      countryId={countryId}
      year={reportYear(report)}
      baselineDynamicId={report.baseline_simulation?.dynamic_id}
      reformDynamicId={
        report.reform_simulation ? (report.reform_simulation.dynamic_id ?? null) : undefined
      }
    />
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
