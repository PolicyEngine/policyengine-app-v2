import { useMemo } from 'react';
import { districtsOf } from '@/adapters/congressional-district/congressionalDistrictDataAdapter';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import type { CongressionalDistrictScope } from '@/contexts/congressional-district/utils';
import { useCongressionalDistrictData } from '@/contexts/CongressionalDistrictDataContext';
import { useReportCalculationRoutes } from '@/contexts/ReportCalculationRoutesContext';
import { useReportRerun } from '@/contexts/ReportRerunContext';
import { useV2ShownReport } from '@/contexts/V2ShownReportContext';
import { useStateDistrictRuns, type StateDistrictRuns } from '@/hooks/useStateDistrictRuns';
import { useV2StateDistrictRuns, type V2StateDistrictBlock } from '@/hooks/useV2StateDistrictRuns';
import type { USCongressionalDistrictBreakdownItem } from '@/types/metadata/ReportOutputSocietyWideByCongressionalDistrict';

export interface CongressionalDistrictImpacts {
  /** The report's districts: every state's, one state's, or none. */
  scope: CongressionalDistrictScope | null;
  /**
   * The districts to map, with normalised IDs: a state report's own, or,
   * for a nationwide report, the states' runs so far; null while there are
   * none.
   */
  districts: USCongressionalDistrictBreakdownItem[] | null;
  /** A nationwide report's state runs, for the compute panel; null otherwise. */
  runs: StateDistrictRuns | null;
  /** States whose districts are still to come, which the map does not call missing. */
  pendingStates: string[];
  /** States whose districts failed, which the map marks. */
  failedStates: string[];
  /**
   * Why a nationwide report on the API v2 routes shows no states' districts
   * (useV2StateDistrictRuns); null otherwise.
   */
  blocked: V2StateDistrictBlock | null;
}

export interface CongressionalDistrictImpactsOptions {
  /**
   * Whether the view is open now. On the API v2 routes a nationwide
   * report's states are asked for only while it is; what was answered
   * stays shown. Open unless said otherwise.
   */
  open?: boolean;
}

const NO_STATES: string[] = [];

/**
 * What a congressional district view shows, shared by the v3 Districts tab
 * and the v2 overview card and district pages. A state report maps its own
 * result's districts, with no lookup. A nationwide report maps each
 * state's own run (useStateDistrictRuns), and ignores any districts stored
 * on the nationwide result, so a district reads the same as in its state's
 * report. Any other scope has none. Reads the report's scope, policies
 * and year from the CongressionalDistrictDataProvider around it.
 *
 * On an API v2 report page, or a bill's page once its full results are in
 * on API v2 (ReportCalculationRoutesContext 'v2', with the shown report in
 * V2ShownReportContext), a nationwide report maps each
 * state's API v2 report instead (useV2StateDistrictRuns), asked for as
 * the page's reader while the view is open. Elsewhere on the API v2
 * routes the policies are v2 policies, which the states' API v1 runs
 * cannot take: a nationwide report maps the districts its own result
 * holds, as a state report does, and runs no state.
 */
export function useCongressionalDistrictImpacts(
  output: SocietyWideReportOutput | null | undefined,
  { open = true }: CongressionalDistrictImpactsOptions = {}
): CongressionalDistrictImpacts {
  const { scope, reformPolicyId, baselinePolicyId, year } = useCongressionalDistrictData();
  const routes = useReportCalculationRoutes();
  const shownReport = useV2ShownReport()?.report ?? null;
  const reportRerun = useReportRerun();
  // Only a nationwide report asks for its states: API v1 reports on the
  // API v1 routes, API v2 reports on an API v2 report page.
  const runsV1States = scope === 'nationwide' && routes === 'v1';
  const runsV2States = scope === 'nationwide' && routes === 'v2' && !!shownReport;
  const v1Runs = useStateDistrictRuns(
    runsV1States ? { reformPolicyId, baselinePolicyId, year } : {}
  );
  const v2Runs = useV2StateDistrictRuns({
    national: runsV2States ? shownReport : null,
    enabled: runsV2States && open,
    nationalRerun: reportRerun,
  });
  const runsStates = runsV1States || runsV2States;
  const ownDistricts = useMemo(
    () =>
      scope === 'state' || (scope === 'nationwide' && !runsStates) ? districtsOf(output) : null,
    [scope, runsStates, output]
  );

  if (runsStates) {
    const runs = runsV2States ? v2Runs.runs : v1Runs;
    const blocked = runsV2States ? v2Runs.blocked : null;
    return {
      scope,
      districts: !blocked && runs.completedCount > 0 ? runs.districts : null,
      runs,
      pendingStates: runs.pendingStates,
      failedStates: runs.failedStates,
      blocked,
    };
  }
  return {
    scope,
    districts: ownDistricts,
    runs: null,
    pendingStates: NO_STATES,
    failedStates: NO_STATES,
    blocked: null,
  };
}
