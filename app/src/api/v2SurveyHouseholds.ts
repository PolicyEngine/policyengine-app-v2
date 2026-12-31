import {
  createPublicApiClient,
  publicApiCountryId,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';

/**
 * The survey households a US nationwide or state report's run calculated,
 * from API v2's `/v2/reports/{id}/survey-households`: one list per value,
 * each in the same household order. A survey household is one record of the
 * dataset the run calculated (the national one, or the state's households of
 * the state dataset), whose weight is how many households it represents.
 */
export type V2SurveyHouseholds = components['schemas']['SurveyHouseholdsResult'];

/** The answer's lists: each has one value for every household. */
const HOUSEHOLD_LISTS = [
  'household_weight',
  'household_count_people',
  'congressional_district_geoid',
  'household_income_decile',
  'baseline_household_net_income',
  'reform_household_net_income',
] as const satisfies readonly (keyof V2SurveyHouseholds)[];

export interface SurveyHouseholdsReadOptions {
  /** The run to read: an economy report's report run, or a budget window's own run. */
  runId: string;
  /** The year to read, for a budget window; an economy report takes none. */
  year?: number;
  client?: PublicApiClient;
}

/**
 * Reads a run's survey households, and fails when a list lacks a value for
 * some household: the page would otherwise draw one household with another's
 * values.
 */
export async function fetchV2SurveyHouseholds(
  countryId: string,
  reportId: string,
  { runId, year, client = createPublicApiClient() }: SurveyHouseholdsReadOptions
): Promise<V2SurveyHouseholds> {
  const households = await requireResult(
    client.GET('/v2/reports/{report_id}/survey-households', {
      params: {
        path: { report_id: reportId },
        query: { country_id: publicApiCountryId(countryId), run_id: runId, year },
      },
    })
  );
  for (const list of HOUSEHOLD_LISTS) {
    const valueCount = households[list].length;
    if (valueCount !== households.household_count) {
      throw new Error(
        `API v2 answered ${valueCount} values of ${list} for ${households.household_count} households.`
      );
    }
  }
  return households;
}
