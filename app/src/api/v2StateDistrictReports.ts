import { districtsOf } from '@/adapters/congressional-district/congressionalDistrictDataAdapter';
import {
  createPublicApiClient,
  publicApiCountryId,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import { societyWideOutputFromResult } from '@/api/societyWideCalculation';
import { policyChoice, type V2EconomyReportItem } from '@/api/v2Reports';
import type { USCongressionalDistrictBreakdownItem } from '@/types/metadata/ReportOutputSocietyWideByCongressionalDistrict';

/**
 * A US nationwide report's state reports on API v2's `/v2/reports`. The
 * simulation service calculates congressional districts only for a
 * `state/` region, on that state's own data, so a nationwide report's
 * districts come from one economy report per state (the 50 states and
 * DC) with the nationwide report's policies, dynamics and year. Each is
 * an ordinary report, found again by its definition: there is no
 * user-report association, page or link for it.
 */

/** The error when API v2 answers a state report of another kind than economy. */
export const NOT_ECONOMY_STATE_REPORT_MESSAGE =
  'API v2 answered a state report that is not an economy report.';

/** What a state report copies from its nationwide report. */
export type NationwideReportDefinition = Pick<
  V2EconomyReportItem,
  'country_id' | 'year' | 'baseline_simulation' | 'reform_simulation'
>;

/**
 * Creates a nationwide report's report for one state (`state/ca`): the
 * same policies, dynamics and year, on the state's region, with no
 * options. The simulation service finds or creates it by its definition
 * and answers its run on the current versions: one that already
 * succeeded, one under way, which this joins, or a new one, also after a
 * failed run. Asking twice joins one report and run.
 */
export async function submitV2StateReport(
  nationwide: NationwideReportDefinition,
  stateCode: string,
  client: PublicApiClient = createPublicApiClient()
): Promise<V2EconomyReportItem> {
  const { year } = nationwide;
  if (year === null) {
    throw new Error('The nationwide report names no year to calculate its states for.');
  }
  const country = publicApiCountryId(nationwide.country_id);
  const result = await requireResult(
    client.POST('/v2/reports', {
      params: { query: { country_id: country } },
      body: {
        kind: 'economy',
        country_id: country,
        year,
        region_code: stateCode,
        baseline: policyChoice(
          nationwide.baseline_simulation?.policy_id,
          nationwide.baseline_simulation?.dynamic_id
        ),
        reform: policyChoice(
          nationwide.reform_simulation?.policy_id,
          nationwide.reform_simulation?.dynamic_id
        ),
        include_cliffs: false,
      },
    })
  );
  if (result.item.kind !== 'economy') {
    throw new Error(NOT_ECONOMY_STATE_REPORT_MESSAGE);
  }
  return result.item;
}

/**
 * A succeeded state report's congressional districts, with normalised
 * IDs; null while its run has not succeeded, or for a result without any.
 */
export function stateReportDistricts(
  report: Pick<V2EconomyReportItem, 'status' | 'result'>
): USCongressionalDistrictBreakdownItem[] | null {
  if (report.status !== 'succeeded' || !report.result) {
    return null;
  }
  return districtsOf(societyWideOutputFromResult(report.result));
}
