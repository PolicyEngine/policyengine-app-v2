/**
 * Shared utility for fetching base report ingredients from user associations
 *
 * This hook contains the common logic for fetching Report, Simulations, Policies,
 * Households, and Geographies. It's used by both:
 * - useUserReportById (for owned reports from localStorage)
 * - useSharedReportData (for shared reports from URL-encoded data)
 *
 * The key insight is that user associations contain the IDs needed to fetch
 * base ingredients from the API. This utility takes user associations as input
 * and returns the fully-hydrated base ingredients.
 */

import { PolicyAdapter, ReportAdapter, SimulationAdapter } from '@/adapters';
import { fetchHouseholdById } from '@/api/household';
import { fetchPolicyById } from '@/api/policy';
import { fetchReportById } from '@/api/report';
import { fetchSimulationById } from '@/api/simulation';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useParameterMetadata } from '@/hooks/useParameterMetadata';
import { useRegions } from '@/hooks/useRegions';
import { GC_TIME_5_MIN } from '@/libs/queryConfig';
import { householdKeys, policyKeys, reportKeys, simulationKeys } from '@/libs/queryKeys';
import { buildCanonicalGeography, type SavedGeographySelection } from '@/models/geography';
import { Household as HouseholdModel } from '@/models/Household';
import type { Region } from '@/models/region';
import { Geography } from '@/types/ingredients/Geography';
import { Policy } from '@/types/ingredients/Policy';
import { Report } from '@/types/ingredients/Report';
import { Simulation } from '@/types/ingredients/Simulation';
import { UserPolicy } from '@/types/ingredients/UserPolicy';
import { UserHouseholdPopulation } from '@/types/ingredients/UserPopulation';
import { UserReport } from '@/types/ingredients/UserReport';
import { UserSimulation } from '@/types/ingredients/UserSimulation';
import { combineLoadingStates, extractUniqueIds, useParallelQueries } from './queryUtils';

/**
 * Construct Geography objects from geography-type simulations
 *
 * Extracts geography metadata from simulations and builds Geography objects.
 * For subnational regions, looks up display names from canonical region records.
 *
 * @param simulations - Array of simulations to extract geographies from
 * @param geographyOptions - Region metadata for name lookups
 * @returns Array of Geography objects
 */
export function buildGeographiesFromSimulations(
  simulations: Simulation[],
  regions: Region[] | undefined
): Geography[] {
  return simulations.flatMap((sim) => {
    if (!(sim.populationType === 'geography' && sim.populationId && sim.countryId)) {
      return [];
    }

    return [
      buildCanonicalGeography({
        countryId: sim.countryId,
        scope: sim.populationId === sim.countryId ? 'national' : 'subnational',
        geographyId: sim.populationId,
        regions,
      }),
    ];
  });
}

/**
 * Shareable user association types - excludes fields that don't make sense for sharing
 * Uses Omit<> to automatically include all other fields from the base types
 *
 * Note: ShareableUserReport makes `id` optional since shared reports can use
 * `reportId` as a fallback (see getShareDataUserReportId in shareUtils.ts)
 */
export type ShareableUserReport = Omit<UserReport, 'userId' | 'createdAt' | 'updatedAt' | 'id'> & {
  id?: string;
};
export type ShareableUserSimulation = Omit<UserSimulation, 'userId' | 'createdAt' | 'updatedAt'>;
export type ShareableUserPolicy = Omit<UserPolicy, 'userId' | 'createdAt' | 'updatedAt'>;
export type ShareableUserHousehold = Omit<
  UserHouseholdPopulation,
  'userId' | 'createdAt' | 'updatedAt'
>;
export type ShareableUserGeography = SavedGeographySelection;

/**
 * Input for useFetchReportIngredients
 * Contains the user associations (either from localStorage or decoded from URL)
 */
export interface ReportIngredientsInput {
  userReport: ShareableUserReport;
  userSimulations: ShareableUserSimulation[];
  userPolicies: ShareableUserPolicy[];
  userHouseholds: ShareableUserHousehold[];
  userGeographies: ShareableUserGeography[];
}

/**
 * Result from useFetchReportIngredients
 * Contains fetched base ingredients
 */
export interface ReportIngredientsResult {
  report: Report | undefined;
  simulations: Simulation[];
  policies: Policy[];
  households: HouseholdModel[];
  geographies: Geography[];
  isLoading: boolean;
  error: Error | null;
}

/**
 * Expand shareable user associations to full types
 * Adds userId field for shared view
 */
export function expandUserAssociations(
  input: ReportIngredientsInput,
  userId: string = 'shared'
): {
  userReport: UserReport;
  userSimulations: UserSimulation[];
  userPolicies: UserPolicy[];
  userHouseholds: UserHouseholdPopulation[];
  userGeographies: SavedGeographySelection[];
} {
  return {
    userReport: {
      ...input.userReport,
      id: input.userReport.id ?? input.userReport.reportId, // Fallback to reportId if id not set
      userId,
    },
    userSimulations: input.userSimulations.map((s) => ({
      ...s,
      userId,
    })),
    userPolicies: input.userPolicies.map((p) => ({
      ...p,
      userId,
    })),
    userHouseholds: input.userHouseholds.map((h) => ({
      ...h,
      userId,
    })),
    userGeographies: input.userGeographies.map((g) => ({
      ...g,
    })),
  };
}

/** Owned and shared reports must check their policies before hydration or calculation. */
export function useReportPolicies(country: string, simulations: Simulation[], enabled: boolean) {
  const { parameters, isReady, error } = useParameterMetadata(country);
  const policyIds = enabled ? extractUniqueIds(simulations, 'policyId') : [];
  const results = useParallelQueries<Policy>(policyIds, {
    queryKey: policyKeys.byId,
    queryFn: async (id) =>
      PolicyAdapter.fromMetadata(await fetchPolicyById(country, id), parameters),
    enabled: isReady && policyIds.length > 0,
    staleTime: 5 * 60 * 1000,
    structuralSharing: false,
  });
  // A policy waiting for metadata is pending but not yet fetching.
  const waitingForMetadata = !isReady && results.queries.some((query) => query.isPending);
  return {
    policies: results.queries
      .map((query) => query.data)
      .filter((policy): policy is Policy => !!policy),
    isLoading: results.isLoading || (waitingForMetadata && !error),
    error: waitingForMetadata && error ? new Error(error) : results.error,
  };
}

/**
 * Hook for fetching base report ingredients from user associations
 *
 * Takes user associations as input (which contain the IDs) and fetches
 * the corresponding base ingredients from the API.
 *
 * @param input - User associations containing IDs for fetching
 * @param options - Query options (enabled flag)
 * @returns Fetched base ingredients with loading/error states
 */
export function useFetchReportIngredients(
  input: ReportIngredientsInput | null,
  options?: { enabled?: boolean }
): ReportIngredientsResult {
  const isEnabled = options?.enabled !== false && input !== null;
  const currentCountry = useCurrentCountry();
  // Use country from input if available (for shared reports), otherwise use current country
  const country = input?.userReport.countryId ?? currentCountry;
  const { data: regions } = useRegions(country, {
    enabled: isEnabled,
  });

  // Step 1: Fetch the base Report using reportId from userReport
  const reportId = input?.userReport.reportId;

  const reportResults = useParallelQueries<Report>(reportId ? [reportId] : [], {
    queryKey: reportKeys.byId,
    queryFn: async (id) => {
      const metadata = await fetchReportById(country, id);
      return ReportAdapter.fromMetadata(metadata);
    },
    enabled: isEnabled && !!reportId,
    staleTime: 5 * 60 * 1000,
  });

  const report = reportResults.queries[0]?.data;

  // Step 2: Fetch Simulations using simulationIds from the Report
  // Note: We use report.simulationIds (from the fetched report) rather than
  // userSimulations because the report is the source of truth for which
  // simulations belong to it
  const simulationIds = report?.simulationIds ?? [];

  const simulationResults = useParallelQueries<Simulation>(isEnabled ? simulationIds : [], {
    queryKey: simulationKeys.byId,
    queryFn: async (id) => {
      const metadata = await fetchSimulationById(country, id);
      return SimulationAdapter.fromMetadata(metadata);
    },
    enabled: isEnabled && simulationIds.length > 0,
    staleTime: Infinity,
    gcTime: GC_TIME_5_MIN,
  });

  const simulations = simulationResults.queries
    .map((q) => q.data)
    .filter((s): s is Simulation => !!s);

  // Step 3: Fetch Policies using policyIds from Simulations
  const { policies, ...policyStatus } = useReportPolicies(country, simulations, isEnabled);

  // Step 4: Fetch Households for household-type simulations
  const householdSimulations = simulations.filter((s) => s.populationType === 'household');
  const householdIds = extractUniqueIds(householdSimulations, 'populationId');

  const householdResults = useParallelQueries<HouseholdModel>(isEnabled ? householdIds : [], {
    queryKey: householdKeys.byId,
    queryFn: async (id) => {
      const metadata = await fetchHouseholdById(country, id);
      return HouseholdModel.fromV1Metadata(metadata);
    },
    enabled: isEnabled && householdIds.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  const households = householdResults.queries
    .map((q) => q.data)
    .filter((h): h is HouseholdModel => !!h);

  // Step 5: Construct Geography objects from geography-type simulations
  const geographies = buildGeographiesFromSimulations(simulations, regions);

  // Combine loading states
  const { isLoading, error } = combineLoadingStates(
    { isLoading: reportResults.isLoading, error: reportResults.error },
    { isLoading: simulationResults.isLoading, error: simulationResults.error },
    policyStatus,
    { isLoading: householdResults.isLoading, error: householdResults.error }
  );

  return {
    report,
    simulations,
    policies,
    households,
    geographies,
    isLoading,
    error,
  };
}
