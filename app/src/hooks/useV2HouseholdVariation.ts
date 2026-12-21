import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  calculateV2HouseholdRunSides,
  type V2HouseholdRunCalculationItem,
} from '@/api/v2HouseholdRunCalculations';
import { fetchV2Household } from '@/api/v2Households';
import type { CountryId } from '@/libs/countries';
import {
  plainV2HouseholdError,
  spmOfV2Calculation,
  type V2HouseholdReportRun,
} from '@/libs/flagship/v2HouseholdRun';
import { v2HouseholdVariationKeys, v2StoredHouseholdKeys } from '@/libs/queryKeys';
import { householdDataFromV2Calculation } from '@/models/household/v2DocumentCodec';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';
import type { V2HouseholdItem } from '@/types/v2Households';
import { v2EarningsVariationAxes } from '@/utils/householdVariationAxes';

export interface V2HouseholdRunVariationArgs {
  countryId: string;
  year: string;
  /** The stored v2 household the report calculated. */
  householdId: string;
  /** The household report and run it varies; nothing is calculated without one. */
  report: V2HouseholdReportRun | undefined;
  /** The person whose earnings vary: the household's head. */
  personName: string | null;
  /**
   * The variables calculated at each point: those the charts read
   * (HOUSEHOLD_VARIATION_VARIABLES), and a variable picked on Varying
   * earnings that they lack.
   */
  variables: readonly string[];
  /**
   * Across the head's earnings (the default), or for the household as
   * entered, with no axes: the marginal tax rate chart's rate at the
   * household's own earnings.
   */
  acrossEarnings?: boolean;
  /** Whether variables the model API v2 runs lacks are dropped (the default) or refused. */
  unknownVariables?: 'drop' | 'refuse';
  enabled: boolean;
}

/** Each side of a report's run across earnings, in the v1 names; no reform side for a report of the baseline alone. */
export interface V2HouseholdRunVariation {
  baseline: HouseholdCalculationOutput;
  reform: HouseholdCalculationOutput | null;
}

/** How long a variation stays fresh, and in memory: as long as v1's variation does. */
const VARIATION_STALE_TIME = 30 * 60 * 1000;
const VARIATION_GC_TIME = 35 * 60 * 1000;

/**
 * A household report's run calculated across earnings: the household's
 * head's employment income varies along one axis, and the variables asked
 * for are calculated at each point, for both sides at once, as a stored
 * extra calculation of the run (API v2 keeps it, so anyone opening the
 * report later reads it at once). The earnings variation, the marginal tax
 * rates and the Household tab's background variation read the same
 * calculation (the same variables), so it is kept as long as v1's
 * variation is, and never fetched again on its own. The stored household,
 * which the axis is set from, comes from the query cache, where the run
 * puts it, else from `GET /v2/households/{id}`. Each side comes back in
 * the household's v1 names, as the variation pages read it.
 */
export function useV2HouseholdRunVariation({
  countryId,
  year,
  householdId,
  report,
  personName,
  variables,
  acrossEarnings = true,
  unknownVariables,
  enabled,
}: V2HouseholdRunVariationArgs) {
  const queryClient = useQueryClient();
  const reportId = report?.reportId ?? '';
  const runId = report?.runId ?? '';
  return useQuery({
    queryKey: acrossEarnings
      ? v2HouseholdVariationKeys.byRun(countryId, reportId, runId, year, personName, variables)
      : v2HouseholdVariationKeys.pointByRun(countryId, reportId, runId, variables),
    queryFn: async ({ signal }): Promise<V2HouseholdRunVariation> => {
      try {
        const stored = await queryClient.fetchQuery({
          queryKey: v2StoredHouseholdKeys.byId(countryId, householdId),
          queryFn: () => fetchV2Household(countryId, householdId),
          staleTime: Infinity,
          // Kept as long as the variation that reads it.
          gcTime: VARIATION_GC_TIME,
        });
        const sides = await calculateV2HouseholdRunSides(
          {
            countryId,
            reportId: report!.reportId,
            runId: report!.runId,
            variables,
            axes: acrossEarnings
              ? v2EarningsVariationAxes(stored.household_data, year, personName)
              : null,
            unknownVariables,
          },
          { signal }
        );
        return {
          baseline: variationOutput(countryId, householdId, stored, sides.baseline),
          reform: sides.reform
            ? variationOutput(countryId, householdId, stored, sides.reform)
            : null,
        };
      } catch (error) {
        throw plainV2HouseholdError(error);
      }
    },
    enabled: enabled && !!report,
    staleTime: VARIATION_STALE_TIME,
    gcTime: VARIATION_GC_TIME,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });
}

/** One side's calculation across earnings, as the variation pages read it. */
function variationOutput(
  countryId: string,
  householdId: string,
  stored: V2HouseholdItem,
  calculation: V2HouseholdRunCalculationItem
): HouseholdCalculationOutput {
  const output = calculation.result!;
  return {
    id: householdId,
    countryId: countryId as CountryId,
    householdData: householdDataFromV2Calculation(
      countryId,
      stored.household_data,
      output.household
    ),
    ...spmOfV2Calculation(output),
  };
}
