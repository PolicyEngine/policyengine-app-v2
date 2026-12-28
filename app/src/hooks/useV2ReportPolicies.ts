import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { fetchV2PolicyItem, parametersFromV2Policy, type V2PolicyItem } from '@/api/reformStore';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import { V2_POLICY_GC_TIME, v2PolicyKey } from '@/libs/queryKeys';
import type { Policy } from '@/types/ingredients/Policy';

export interface V2ReportPolicies {
  /** The policies read, in the app's model; current law is none of them. */
  policies: Policy[];
  /** The policies that failed to load, or hold a change the app cannot read: nothing to show. */
  failedPolicyIds: string[];
  /**
   * The parameters the policies set that the current model no longer has,
   * as API v2 lists them for each policy (`missing_parameters`), sorted:
   * a report with any cannot be run again.
   */
  missingParameters: string[];
  /**
   * Whether API v2 has checked every policy's parameters against the
   * current model: each policy read, none with `missing_parameters` null
   * (the model's catalog unpublished, so nothing checked). A report with
   * no policy to read, comparing current law with itself, has nothing to check.
   * Each policy is read once, so a model released while the tab is open is
   * checked only when the tab is reloaded; API v2 refuses a run of a
   * policy that no longer runs, and the page shows that refusal.
   */
  missingParametersChecked: boolean;
  /**
   * A policy read hasn't answered yet, not even with a failure: until it
   * has, whether the report can be run again is unknown. A read that has
   * failed doesn't count, while it is tried again or read again later.
   */
  firstAnswerPending: boolean;
  isLoading: boolean;
  /** Asks again for whatever failed, or could not be read. */
  retry: () => Promise<unknown>;
}

/** A stored policy in the app's model; null when it holds a change the app cannot read. */
function readPolicy(item: V2PolicyItem): Policy | null {
  try {
    return {
      id: item.id,
      countryId: item.country_id as Policy['countryId'],
      parameters: parametersFromV2Policy(item),
    };
  } catch {
    return null;
  }
}

/**
 * A v2 report's policies (`GET /v2/policies/{id}`) as the report page
 * reads them: each with its dated values as parameters, under the same
 * query keys the reform store reads them with. Current law has no policy,
 * so nothing is read for it. Policies never change, so each is read once.
 * A part of a page that reads the policies its page has read already passes
 * `retryOnMount: false`, so that a read that failed stays failed, with its
 * "Try again", rather than starting over when the part appears.
 */
export function useV2ReportPolicies(
  countryId: string,
  policyIds: (string | undefined)[],
  { retryOnMount = true }: { retryOnMount?: boolean } = {}
): V2ReportPolicies {
  const ids = [
    ...new Set(
      policyIds.filter(
        (policyId): policyId is string => !!policyId && policyId !== V2_CURRENT_LAW_POLICY_ID
      )
    ),
  ];
  const stored = useQueries({
    queries: ids.map((policyId) => ({
      queryKey: v2PolicyKey(countryId, policyId),
      queryFn: () => fetchV2PolicyItem(countryId, policyId),
      staleTime: Infinity,
      gcTime: V2_POLICY_GC_TIME,
      retryOnMount,
    })),
    // Kept by the query library while nothing changes (it compares this
    // result deeply), so the policies keep their identity between renders.
    combine: (results) => ({
      items: results.map((result) => result.data),
      // Without a read, or with a read that wasn't checked: false.
      checked: results.every((result) => Array.isArray(result.data?.missing_parameters)),
      firstAnswerPending: results.some(
        (result) => result.isLoading && result.failureCount === 0 && result.errorUpdateCount === 0
      ),
      failed: results.map((result) => !!result.error && !result.data),
      isLoading: results.some((result) => result.isLoading),
      refetchFailed: () =>
        Promise.all(
          results
            .filter((result) => result.error || (result.data && !readPolicy(result.data)))
            .map((result) => result.refetch())
        ),
    }),
  });
  // Undefined: not read yet; null: it holds a change in a form the app cannot read.
  const read = useMemo(() => stored.items.map((item) => item && readPolicy(item)), [stored.items]);
  const policies = useMemo(() => read.flatMap((policy) => policy ?? []), [read]);
  const missingParameters = useMemo(
    () => [...new Set(stored.items.flatMap((item) => item?.missing_parameters ?? []))].sort(),
    [stored.items]
  );
  return {
    policies,
    failedPolicyIds: ids.filter((_, index) => stored.failed[index] || read[index] === null),
    missingParameters,
    missingParametersChecked: stored.checked,
    firstAnswerPending: stored.firstAnswerPending,
    isLoading: stored.isLoading,
    retry: stored.refetchFailed,
  };
}
