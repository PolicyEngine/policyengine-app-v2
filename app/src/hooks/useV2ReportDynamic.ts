import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchV2DynamicItem, parametersFromV2Dynamic } from '@/api/v2Dynamics';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { dynamicsFromPolicy } from '@/libs/flagship/reportProvenance';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { V2_POLICY_GC_TIME, v2DynamicKey } from '@/libs/queryKeys';

export type V2ReportDynamic =
  /** The report ran with no dynamic. */
  | { status: 'none'; dynamics: [] }
  | { status: 'loading'; dynamics: [] }
  /** The dynamic, a value in it, or the dynamic-parameter category that names its values, could not be read. */
  | { status: 'error'; dynamics: []; retry: () => unknown }
  | {
      status: 'ready';
      dynamics: RunReportProvision[];
      /**
       * The parameters it sets that the current model no longer has, as API
       * v2 lists them (`missing_parameters`): it can't be run again.
       */
      missingParameters: string[];
    };

/**
 * The values of the dynamic a v2 report ran with (`GET /v2/dynamics/{id}`,
 * named by its simulations' `dynamic_id`), as the Adjust panel's "Model
 * assumptions" control and Build show them: each a dynamic parameter in
 * the report's year. Reports store no values of their own, so the page
 * reads them from the dynamic. A dynamic never changes, so it is read once.
 */
export function useV2ReportDynamic(
  countryId: string,
  dynamicId: string | null | undefined,
  year: string
): V2ReportDynamic {
  const { catalog, status: categoryStatus, retry: retryCategory } = useV3ModelAssumptions();
  const query = useQuery({
    queryKey: v2DynamicKey(countryId, dynamicId ?? ''),
    queryFn: () => fetchV2DynamicItem(countryId, dynamicId!),
    enabled: !!dynamicId,
    staleTime: Infinity,
    gcTime: V2_POLICY_GC_TIME,
  });
  const item = query.data;
  // Null when the dynamic holds a value in a form the app cannot read.
  const dynamics = useMemo(() => {
    if (!item || categoryStatus !== 'ready') {
      return [];
    }
    try {
      return dynamicsFromPolicy(parametersFromV2Dynamic(item), catalog, year, countryId);
    } catch {
      return null;
    }
  }, [item, categoryStatus, catalog, year, countryId]);

  if (!dynamicId) {
    return { status: 'none', dynamics: [] };
  }
  if ((query.error && !item) || categoryStatus === 'error' || dynamics === null) {
    return {
      status: 'error',
      dynamics: [],
      retry: () =>
        Promise.all([
          query.error || dynamics === null ? query.refetch() : undefined,
          categoryStatus === 'error' ? retryCategory() : undefined,
        ]),
    };
  }
  if (!item || categoryStatus !== 'ready') {
    return { status: 'loading', dynamics: [] };
  }
  return { status: 'ready', dynamics, missingParameters: item.missing_parameters ?? [] };
}
