import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import {
  calculateV2HouseholdRunSides,
  fetchV2HouseholdRunCalculation,
  type V2HouseholdRunCalculationItem,
  type V2HouseholdRunSides,
} from '@/api/v2HouseholdRunCalculations';
import { fetchV2Household } from '@/api/v2Households';
import type { CountryId } from '@/libs/countries';
import {
  HOUSEHOLD_VARIATION_VARIABLES,
  MARGINAL_TAX_RATE_AT_EARNINGS,
} from '@/libs/flagship/householdTabVariables';
import type { CardChart } from '@/libs/flagship/outputCards';
import {
  plainV2HouseholdError,
  spmOfV2Calculation,
  type V2HouseholdReportRun,
} from '@/libs/flagship/v2HouseholdRun';
import { v2HouseholdVariationKeys, v2StoredHouseholdKeys } from '@/libs/queryKeys';
import {
  householdDataFromV2Calculation,
  householdFromV2Item,
} from '@/models/household/v2DocumentCodec';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';
import type { V2HouseholdItem } from '@/types/v2Households';
import { v2EarningsVariationAxes, type EarningsAxis } from '@/utils/householdVariationAxes';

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

/** The stored household, which a variation's axis and names come from: from the query cache, else read. */
const storedHousehold = (queryClient: QueryClient, countryId: string, householdId: string) =>
  queryClient.fetchQuery({
    queryKey: v2StoredHouseholdKeys.byId(countryId, householdId),
    queryFn: () => fetchV2Household(countryId, householdId),
    staleTime: Infinity,
    // Kept as long as the variation that reads it.
    gcTime: VARIATION_GC_TIME,
  });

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
        const stored = await storedHousehold(queryClient, countryId, householdId);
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
        return variationOutputs(countryId, stored, sides);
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

/** Each side's calculation across earnings, as the variation pages read it. */
function variationOutputs(
  countryId: string,
  stored: V2HouseholdItem,
  { baseline, reform }: V2HouseholdRunSides
): V2HouseholdRunVariation {
  return {
    baseline: variationOutput(countryId, stored, baseline),
    reform: reform && variationOutput(countryId, stored, reform),
  };
}

function variationOutput(
  countryId: string,
  stored: V2HouseholdItem,
  calculation: V2HouseholdRunCalculationItem
): HouseholdCalculationOutput {
  const output = calculation.result!;
  return {
    id: stored.id,
    countryId: countryId as CountryId,
    householdData: householdDataFromV2Calculation(
      countryId,
      stored.household_data,
      output.household
    ),
    ...spmOfV2Calculation(output),
  };
}

/** The household report and run that a chart across earnings is of. */
export interface EarningsChartRun {
  report: Pick<V2HouseholdReportItem, 'id' | 'household_id' | 'year'>;
  runId: string;
}

/**
 * Calculates a chart of one variable across the earnings of a household's
 * head, for both sides of its report's run, and gives the stored
 * calculations' IDs, for a published page to draw. The requests are those
 * that the household's own page sends for the same chart (the same person,
 * axis and variables), so API v2 answers with the calculations it already
 * has when that page made them. Rejects with a side's reason when it fails,
 * and with API v2's refusal of a run on versions other than its own (409).
 */
export async function calculateEarningsChart(
  {
    countryId,
    report,
    runId,
    variable,
  }: EarningsChartRun & { countryId: string; variable: string },
  queryClient: QueryClient
): Promise<CardChart> {
  try {
    const stored = await storedHousehold(queryClient, countryId, report.household_id);
    const year = String(report.year ?? stored.default_year);
    const isShared = HOUSEHOLD_VARIATION_VARIABLES.includes(variable);
    const run = { countryId, reportId: report.id, runId };
    const [acrossEarnings, atOwnEarnings] = await Promise.all([
      calculateV2HouseholdRunSides({
        ...run,
        variables: isShared
          ? HOUSEHOLD_VARIATION_VARIABLES
          : [...HOUSEHOLD_VARIATION_VARIABLES, variable],
        axes: v2EarningsVariationAxes(
          stored.household_data,
          year,
          householdFromV2Item(stored).getHeadPersonName(year)
        ),
        // A variable that the model lacks is refused, not left out of its own chart.
        unknownVariables: isShared ? undefined : 'refuse',
      }),
      // The chart marks each side's rate at the household's own earnings.
      variable === 'marginal_tax_rate'
        ? calculateV2HouseholdRunSides({
            ...run,
            variables: MARGINAL_TAX_RATE_AT_EARNINGS,
            axes: null,
          })
        : null,
    ]);
    return {
      variable,
      across_earnings: calculationIds(acrossEarnings),
      at_own_earnings: atOwnEarnings && calculationIds(atOwnEarnings),
    };
  } catch (error) {
    throw plainV2HouseholdError(error);
  }
}

/**
 * The same, for an author who looks at the chart before adding it to a page;
 * null asks for none. A calculation goes on when nothing shows it any more, and
 * its chart is kept in `queryClient`, so looking again finds it.
 */
export function useCalculatedEarningsChart(
  charted: (EarningsChartRun & { countryId: string; variable: string }) | null,
  queryClient: QueryClient
) {
  return useQuery(
    {
      queryKey: v2HouseholdVariationKeys.calculated(
        charted?.countryId ?? '',
        charted?.report.id ?? '',
        charted?.runId ?? '',
        charted?.variable ?? ''
      ),
      queryFn: () => calculateEarningsChart(charted!, queryClient),
      // A failed calculation waits for "Try again", also when it is looked at again.
      enabled: ({ state }) => charted !== null && state.status !== 'error',
      // A stored calculation never changes.
      staleTime: Infinity,
      gcTime: VARIATION_GC_TIME,
      retry: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
    queryClient
  );
}

const calculationIds = ({ baseline, reform }: V2HouseholdRunSides) => ({
  baseline: baseline.id,
  reform: reform?.id ?? null,
});

/** A published chart across earnings, read from its stored calculations. */
export interface StoredEarningsChart {
  acrossEarnings: V2HouseholdRunVariation;
  /** The household at its own earnings, for the chart that marks its rates there. */
  atOwnEarnings: V2HouseholdRunVariation | null;
  /** The earnings that the calculations varied; null when they don't say. */
  axis: EarningsAxis | null;
}

/**
 * Reads a published chart's calculations by their IDs, and the household they
 * are of. It never asks for a calculation: one that has no results, which
 * API v2 doesn't let a page have, is an error.
 */
export function useStoredEarningsChart(countryId: string, householdId: string, chart: CardChart) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: v2HouseholdVariationKeys.stored(countryId, householdId, chart),
    queryFn: async (): Promise<StoredEarningsChart> => {
      const readCalculation = async (calculationId: string) => {
        const calculation = await fetchV2HouseholdRunCalculation(countryId, calculationId);
        if (!calculation.result) {
          throw new Error('The chart has no results.');
        }
        return calculation;
      };
      const readSides = async (ids: CardChart['across_earnings']): Promise<V2HouseholdRunSides> => {
        const [baseline, reform] = await Promise.all([
          readCalculation(ids.baseline),
          ids.reform ? readCalculation(ids.reform) : null,
        ]);
        return { baseline, reform };
      };
      try {
        const [stored, acrossEarnings, atOwnEarnings] = await Promise.all([
          storedHousehold(queryClient, countryId, householdId),
          readSides(chart.across_earnings),
          chart.at_own_earnings ? readSides(chart.at_own_earnings) : null,
        ]);
        return {
          acrossEarnings: variationOutputs(countryId, stored, acrossEarnings),
          atOwnEarnings: atOwnEarnings && variationOutputs(countryId, stored, atOwnEarnings),
          axis: (acrossEarnings.baseline.axes?.[0]?.[0] as EarningsAxis | undefined) ?? null,
        };
      } catch (error) {
        throw plainV2HouseholdError(error);
      }
    },
    // A stored calculation never changes.
    staleTime: Infinity,
    gcTime: VARIATION_GC_TIME,
    retry: false,
  });
}
