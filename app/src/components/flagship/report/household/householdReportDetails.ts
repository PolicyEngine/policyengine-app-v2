import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import type { HouseholdBreakdownSource } from '@/components/flagship/report/household/HouseholdBreakdowns';
import { reportYearLabel } from '@/libs/flagship/draftLabels';
import { describeHousehold } from '@/libs/flagship/householdDescription';
import { householdAmountInputs } from '@/libs/flagship/householdReport';
import type { FlagshipHouseholdRun } from '@/libs/flagship/householdRun';
import type { Household } from '@/models/Household';
import type { RootState } from '@/store';
import type { V2HouseholdItem } from '@/types/v2Households';

/** What a household report's result is drawn from, beside the run itself. */
export interface HouseholdReportDetails {
  /** The year the report calculates. */
  year: string;
  /** Whether it compares a reform, or calculates the household under one policy alone. */
  runsReform: boolean;
  /** Who the result is for, e.g. "Married · 2 children · California · 2026". */
  summary: string;
  breakdowns: HouseholdBreakdownSource;
}

/** Who a report's household is, and its year: "Married · 2 children · California · 2026". */
export function householdReportSummary(
  household: Household,
  year: string,
  countryId: string,
  variables?: Parameters<typeof describeHousehold>[3]
): string {
  return [
    describeHousehold(household, year, countryId, variables),
    reportYearLabel(year, countryId),
  ].join(' · ');
}

export function householdReportDetails({
  countryId,
  report,
  stored,
  run,
  household,
  metadata,
}: {
  countryId: string;
  report: Pick<V2HouseholdReportItem, 'year' | 'baseline_simulation' | 'reform_simulation'>;
  /** The stored household the report calculated. */
  stored: Pick<V2HouseholdItem, 'default_year'>;
  run: FlagshipHouseholdRun;
  /** That household, as the app holds it. */
  household: Household;
  metadata: RootState['metadata'];
}): HouseholdReportDetails {
  const year = String(report.year ?? stored.default_year);
  const runsReform = !!report.reform_simulation;
  // The policies as app v3 holds them: the catalog's current-law ID for none.
  const currentLaw = String(metadata.currentLawId);
  const baselinePolicyId = report.baseline_simulation?.policy_id ?? currentLaw;
  return {
    year,
    runsReform,
    summary: householdReportSummary(household, year, countryId, metadata.variables),
    breakdowns: {
      countryId,
      year,
      householdId: run.householdId,
      baselinePolicyId,
      reformPolicyId: runsReform
        ? (report.reform_simulation?.policy_id ?? currentLaw)
        : baselinePolicyId,
      baseline: run.baseline,
      reform: runsReform ? run.reform : run.baseline,
      gains: runsReform && Math.round(run.netIncome.change) > 0,
      householdInputs: householdAmountInputs(household),
      report: run.report,
    },
  };
}
