import { useMemo } from 'react';
import { useQueries, useQueryClient, type QueryObserverResult } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { PolicyAdapter } from '@/adapters';
import { parametersFromPolicyJson } from '@/api/reformStore';
import { useParameterMetadata } from '@/hooks/useParameterMetadata';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import { useParallelQueries } from '@/hooks/utils/queryUtils';
import { mergedParameterPaths, pathsMissingFromModel } from '@/libs/flagship/missingParameters';
import { fetchV1Policy, readV1Policy } from '@/libs/flagship/policyChecks';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { policyParameterNames } from '@/libs/flagship/v3ParameterNames';
import { policyKeys, V1_POLICY_GC_TIME, v1PolicyKey } from '@/libs/queryKeys';
import type { RootState } from '@/store';
import type { Policy } from '@/types/ingredients/Policy';
import type { PolicyMetadata } from '@/types/metadata/policyMetadata';

/**
 * The policies a v3 report shows, in the app's model. A policy is parsed
 * against the metadata of the parameters it names (which types its
 * values). On the v1 routes each policy is read and parsed once the whole
 * metadata is in, as before v3 loaded parameters on demand. On the v2
 * routes each is first read as stored (`GET /{country}/policy/{id}`), then
 * the parameters it names load together, then it is parsed. A parameter
 * the catalog says it lacks keeps its stored values, so the policy's
 * changes still show. A policy that cannot be read or parsed, or whose
 * parameters fail to load, is listed as failed. Either way each policy is
 * read through the v1 policy query the missing-parameter check shares
 * (libs/flagship/policyChecks), so the page asks for it once.
 *
 * Only API v1 reports use it (useFlagshipReport): on the v2 routes,
 * V2ReportLinkPage opens every API v2 report on the API v2 report pages,
 * which read their policies from `/v2/policies` (useV2ReportPolicies), so
 * every policy read here is an API v1 policy, which only API v1 has.
 */
export interface V3Policies {
  policies: Policy[];
  /** The policies that failed to load or parse, with nothing to show. */
  failedPolicyIds: string[];
  /**
   * The parameters `policies` set that the catalog lacks, which keep their
   * stored values: a policy with any can be shown, but not sent to run.
   * Always empty on the v1 routes, where such a policy fails to parse.
   */
  catalogMissingParameters: string[];
  /** Waiting for a policy, or (on the v2 routes) for the parameters it names. */
  isLoading: boolean;
  /** Asks again for whatever failed. */
  retry: () => Promise<unknown>;
}

const NO_PARAMETERS: string[] = [];

function useV1Policies(countryId: string, policyIds: string[], enabled: boolean): V3Policies {
  const queryClient = useQueryClient();
  const { parameters, isReady } = useParameterMetadata(countryId);
  const results = useParallelQueries<Policy>(policyIds, {
    queryKey: policyKeys.byId,
    queryFn: async (policyId) =>
      PolicyAdapter.fromMetadata(await readV1Policy(queryClient, countryId, policyId), parameters),
    enabled: enabled && isReady && policyIds.length > 0,
    staleTime: 5 * 60 * 1000,
    structuralSharing: false,
  });
  return {
    policies: results.queries
      .map((query) => query.data)
      .filter((policy): policy is Policy => !!policy),
    failedPolicyIds: policyIds.filter((_, index) => {
      const query = results.queries[index];
      return !!query?.error && !query.data;
    }),
    catalogMissingParameters: NO_PARAMETERS,
    isLoading: results.isLoading,
    retry: () =>
      Promise.all(results.queries.filter((query) => query.error).map((query) => query.refetch())),
  };
}

interface StoredPolicies {
  data: (PolicyMetadata | undefined)[];
  /** Read and failed, with nothing to show. */
  failed: boolean[];
  isLoading: boolean;
  refetchFailed: () => Promise<unknown>;
}

/**
 * The stored policies' results, kept by the query library while nothing
 * changes (it compares this result deeply), so what is parsed from them
 * keeps its identity from render to render.
 */
function combineStoredPolicies(results: QueryObserverResult<PolicyMetadata>[]): StoredPolicies {
  return {
    data: results.map((result) => result.data),
    failed: results.map((result) => !!result.error && !result.data),
    isLoading: results.some((result) => result.isLoading),
    refetchFailed: () =>
      Promise.all(results.filter((result) => result.error).map((result) => result.refetch())),
  };
}

function namedParameters(stored: PolicyMetadata | undefined): string[] {
  return stored ? Object.keys(stored.policy_json ?? {}) : [];
}

/** What shows a stored policy: its parameters, and the indexes its values grow with. */
function shownParameters(stored: PolicyMetadata | undefined): string[] {
  try {
    return policyParameterNames(parametersFromPolicyJson(stored?.policy_json ?? {}));
  } catch {
    // It cannot be read, which `parse` then answers.
    return namedParameters(stored);
  }
}

function parse(
  stored: PolicyMetadata,
  parameters: RootState['metadata']['parameters'],
  catalogMissingNames: readonly string[]
) {
  const missing = pathsMissingFromModel(namedParameters(stored), parameters, catalogMissingNames);
  try {
    return { policy: PolicyAdapter.fromMetadata(stored, parameters, missing), missing };
  } catch {
    return null;
  }
}

function useV2Policies(countryId: string, policyIds: string[], enabled: boolean): V3Policies {
  const uniqueIds = [...new Set(policyIds)];
  const stored = useQueries({
    queries: uniqueIds.map((policyId) => ({
      queryKey: v1PolicyKey(countryId, policyId),
      queryFn: () => fetchV1Policy(countryId, policyId),
      enabled,
      staleTime: Infinity,
      gcTime: V1_POLICY_GC_TIME,
    })),
    combine: combineStoredPolicies,
  });
  const names = [...new Set(stored.data.flatMap(shownParameters))];
  const parameterStatus = useEnsureV3Parameters(names);
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const catalogMissingNames = useSelector(
    (state: RootState) => state.metadata.v2MissingParameterNames ?? NO_PARAMETERS
  );
  const ready = parameterStatus.status === 'ready';
  const parametersFailed = parameterStatus.status === 'error';

  // Undefined: not parsed yet; null: failed. A policy that names no
  // parameter (current law) needs none of them loaded.
  const parsed = useMemo(
    () =>
      stored.data.map((policy) =>
        policy && (ready || namedParameters(policy).length === 0)
          ? parse(policy, parameters, catalogMissingNames)
          : undefined
      ),
    [stored.data, ready, parameters, catalogMissingNames]
  );
  const policies = useMemo(() => parsed.flatMap((result) => result?.policy ?? []), [parsed]);
  const catalogMissingParameters = useMemo(
    () => mergedParameterPaths(...parsed.map((result) => result?.missing ?? NO_PARAMETERS)),
    [parsed]
  );

  const failedPolicyIds = uniqueIds.filter(
    (_, index) =>
      stored.failed[index] ||
      parsed[index] === null ||
      (parametersFailed && !!stored.data[index] && parsed[index] === undefined)
  );
  const waitingForParameters = parameterStatus.waiting && stored.data.some(Boolean);
  return {
    policies,
    failedPolicyIds,
    catalogMissingParameters,
    isLoading: enabled && (stored.isLoading || waitingForParameters),
    retry: () =>
      Promise.all([stored.refetchFailed(), parametersFailed ? parameterStatus.retry() : null]),
  };
}

/** The report's policies for the routes v3 uses (V3_API_ROUTES, a constant). */
export const useV3Policies: (
  countryId: string,
  policyIds: string[],
  enabled: boolean
) => V3Policies = V3_API_ROUTES === 'v2' ? useV2Policies : useV1Policies;
