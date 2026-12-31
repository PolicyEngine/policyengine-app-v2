import { useQuery, type QueryClient } from '@tanstack/react-query';
import { ReportAdapter, SimulationAdapter } from '@/adapters';
import { DuplicateAreaError } from '@/adapters/societyWideOutputNormalizer';
import { fetchReportById } from '@/api/report';
import { fetchSimulationById } from '@/api/simulation';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useV3Policies } from '@/hooks/useV3Policies';
import { isNotFoundError, retryUnlessNotFound } from '@/libs/flagship/loadError';
import { combinedMissingParameters } from '@/libs/flagship/missingParameters';
import { fetchV1Policy } from '@/libs/flagship/policyChecks';
import type { ReportRecords } from '@/libs/flagship/runReport';
import { GC_TIME_5_MIN } from '@/libs/queryConfig';
import { Policy } from '@/types/ingredients/Policy';
import { Report } from '@/types/ingredients/Report';
import { Simulation } from '@/types/ingredients/Simulation';
import type { PolicyMetadata } from '@/types/metadata/policyMetadata';
import { reportKeys, simulationKeys, V1_POLICY_GC_TIME, v1PolicyKey } from '../libs/queryKeys';
import { extractUniqueIds, useParallelQueries } from './utils/queryUtils';

/**
 * Whether an ID is a v1 report's number. With accounts, a flagship report
 * URL carries the saved report's ID instead (see reportLink); without
 * them, it carries the v1 report's number. Links from the legacy
 * calculator carried its browser association ID ("sur-…"); v3 does not
 * read that storage, so they no longer open.
 */
export function isApiReportId(id: string): boolean {
  return /^\d+$/.test(id);
}

export interface FlagshipReportData {
  report: Report | undefined;
  simulations: Simulation[];
  policies: Policy[];
  isLoading: boolean;
  /**
   * Why the report or one of its simulations failed to load; null while
   * neither has. A policy that fails only costs the provision detail, so
   * it does not count: the run goes on without it. Nor does a refetch
   * that fails after the data is in.
   */
  error: Error | null;
  /** The report id resolves to no report (a bad or deleted link). */
  notFound: boolean;
  /**
   * The policies that failed to load, with nothing to show. A missing
   * baseline policy leaves what the report compares with unknown.
   */
  failedPolicyIds: string[];
  /**
   * Every policy has been read for the parameters it sets that the model
   * no longer has, or could not be read (nothing is then known to be
   * missing). Until then nothing may start the report's calculation.
   */
  policiesChecked: boolean;
  /**
   * The parameters the report's policies set that the current model no
   * longer has, as the API reports them. While there are any, nothing may
   * run the report.
   */
  missingParameters: string[];
  /** Asks again for whatever failed; settles when the answers are in. */
  retry: () => Promise<unknown>;
}

// Keep the same failure on creation and read. A duplicate is a result error,
// so the page need not fetch the same record again to find out what happened.
function readReport(
  metadata: ReportRecords['report']
): Report & { areaError?: DuplicateAreaError } {
  try {
    return ReportAdapter.fromMetadata(metadata);
  } catch (error) {
    if (!(error instanceof DuplicateAreaError)) {
      throw error;
    }
    return {
      ...ReportAdapter.fromMetadata({ ...metadata, status: 'error', output: null }),
      areaError: error,
    };
  }
}

/**
 * Puts a report and its simulations, as the Public API answered their
 * creation, where useFlagshipReport reads them, in the shape its reads
 * give. A create answers with the record as stored, the same as reading
 * it back, so a report page opened on them reads neither back. Throws,
 * putting none in place, when one cannot be read as the page reads it.
 */
export function cacheCreatedReport(
  queryClient: QueryClient,
  { report, simulations }: ReportRecords
): void {
  const reportRead = readReport(report);
  const simulationReads = simulations.map((simulation) =>
    SimulationAdapter.fromMetadata(simulation)
  );
  queryClient.setQueryData(reportKeys.byId(String(report.id)), reportRead);
  simulations.forEach((simulation, index) =>
    queryClient.setQueryData(simulationKeys.byId(String(simulation.id)), simulationReads[index])
  );
}

/**
 * Resolves a flagship report by its API report id: the report, its
 * simulations, and their policies come straight from the PolicyEngine
 * API, so the report opens on any device. Any other id resolves to
 * nothing.
 */
export function useFlagshipReport(id: string): FlagshipReportData {
  const country = useCurrentCountry();
  const direct = isApiReportId(id);

  const {
    data: read,
    isLoading: reportLoading,
    error: reportError,
    refetch: refetchReport,
  } = useQuery({
    queryKey: reportKeys.byId(id),
    queryFn: async () => readReport(await fetchReportById(country, id)),
    enabled: direct,
    staleTime: 5 * 60 * 1000,
    // A missing report stays missing: say so at once rather than retrying.
    retry: retryUnlessNotFound,
  });

  const report = read?.areaError ? undefined : read;
  const simulationIds = direct ? (report?.simulationIds ?? []) : [];
  const simulationResults = useParallelQueries<Simulation>(simulationIds, {
    queryKey: simulationKeys.byId,
    queryFn: async (simulationId) =>
      SimulationAdapter.fromMetadata(await fetchSimulationById(country, simulationId)),
    enabled: direct && simulationIds.length > 0,
    staleTime: Infinity,
    gcTime: GC_TIME_5_MIN,
  });
  const simulations = simulationResults.queries
    .map((q) => q.data)
    .filter((s): s is Simulation => !!s);

  const policyIds = extractUniqueIds(simulations, 'policyId');
  // Each policy is read as stored, the parameters it names are loaded (on
  // the v2 routes) or already in (v1), and then it is parsed.
  const policyResults = useV3Policies(country, policyIds, direct);
  const { policies, failedPolicyIds } = policyResults;
  // Whether each policy sets parameters the model no longer has: read at
  // once, not after the parameter metadata, because the report's run
  // waits for it.
  // A policy that cannot be read settles the check at its first failure,
  // with nothing known to be missing, as before the check existed. On the
  // v1 routes nothing retries this read. On the v2 routes it is the same
  // query useV3Policies reads above, whose options (the client's retries)
  // govern the request because it is called first; policiesChecked below
  // counts a first failure as checked, so the retries do not hold it.
  const policyContentResults = useParallelQueries<PolicyMetadata>(policyIds, {
    queryKey: (policyId) => v1PolicyKey(country, policyId),
    queryFn: (policyId) => fetchV1Policy(country, policyId),
    enabled: direct && policyIds.length > 0,
    staleTime: Infinity,
    gcTime: V1_POLICY_GC_TIME,
    retry: false,
  });
  // Every simulation is in (or failed) and every policy it names was read.
  // A policy read once stays checked while it is asked for again (a refetch
  // of a failed read, say), so the page does not go back to loading.
  const policiesChecked =
    simulationIds.length > 0 &&
    simulationResults.queries.every((query) => !query.isPending) &&
    policyContentResults.queries.every(
      (query) =>
        !query.isPending ||
        query.dataUpdatedAt > 0 ||
        query.errorUpdatedAt > 0 ||
        // On the v2 routes the policy read shares this query and keeps
        // its retries: the check settles at its first failure.
        query.failureCount > 0
    );
  const missingParameters = combinedMissingParameters(
    policyContentResults.queries.map((query) => query.data)
  );

  if (!direct) {
    return {
      report: undefined,
      simulations: [],
      policies: [],
      isLoading: false,
      // The page says an id that is not an API report id cannot open.
      error: null,
      notFound: false,
      failedPolicyIds: [],
      policiesChecked: false,
      missingParameters: [],
      retry: async () => undefined,
    };
  }
  // A failed background refetch keeps the data it had (TanStack keeps
  // `data` and sets `error`): that is not a failed load, and the run the
  // report shows goes on. Only a query with nothing to show counts.
  const unloadedReportError = report ? null : (reportError as Error | null);
  const error =
    read?.areaError ??
    unloadedReportError ??
    simulationResults.queries.find((query) => query.error && !query.data)?.error ??
    null;
  return {
    report,
    simulations,
    policies,
    isLoading: reportLoading || simulationResults.isLoading || policyResults.isLoading,
    error,
    notFound: !read?.areaError && !!unloadedReportError && isNotFoundError(unloadedReportError),
    failedPolicyIds,
    policiesChecked,
    missingParameters,
    retry: () =>
      Promise.all([
        reportError || read?.areaError ? refetchReport() : null,
        ...simulationResults.queries.filter((query) => query.error).map((query) => query.refetch()),
        policyResults.retry(),
      ]),
  };
}
