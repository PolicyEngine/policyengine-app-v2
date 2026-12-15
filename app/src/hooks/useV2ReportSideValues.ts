import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { fetchV2PolicyItem, type V2PolicyItem } from '@/api/reformStore';
import { fetchV2DynamicItem, type V2DynamicItem } from '@/api/v2Dynamics';
import { V2_CURRENT_LAW_POLICY_ID, type V2ReportSimulation } from '@/api/v2Reports';
import { V2_POLICY_GC_TIME, v2DynamicKey, v2PolicyKey } from '@/libs/queryKeys';
import {
  reformDictFromV2Values,
  type EconomyReproductionSide,
  type ReformDict,
} from '@/utils/reproducibilityCode';

/** One side of a report: its simulation, null when the report names none, undefined while unread. */
type SideSimulation = Pick<V2ReportSimulation, 'policy_id' | 'dynamic_id'> | null | undefined;

export type V2ReportSideValues =
  | { status: 'loading' }
  /** A side's policy or dynamic could not be read; `retry` reads what failed again. */
  | { status: 'error'; retry: () => Promise<unknown> }
  | { status: 'ready'; baseline: EconomyReproductionSide; reform: EconomyReproductionSide };

/** A stored record a side runs with: a policy or a dynamic, by its ID. */
interface SideRecord {
  kind: 'policy' | 'dynamic';
  id: string;
}

const recordKey = (record: SideRecord) => `${record.kind}:${record.id}`;

/** The policy a side runs, none for current law. */
function sidePolicyId(simulation: SideSimulation): string | null {
  const policyId = simulation?.policy_id;
  return policyId && policyId !== V2_CURRENT_LAW_POLICY_ID ? policyId : null;
}

/**
 * The values each side of an API v2 report runs with, for its Python code:
 * the side's policy (`GET /v2/policies/{id}`; none for current law) and its
 * dynamic (`GET /v2/dynamics/{id}`; none without one), each with the periods
 * the simulation service gives its values (`reformDictFromV2Values`). They
 * are read under the query keys and settings `useV2ReportPolicies` and
 * `useV2ReportDynamic` use, so the page sends no request of its own unless
 * the baseline's dynamic differs from the reform's. Policies and dynamics
 * never change, so each is read once. Loading until the report is read.
 */
export function useV2ReportSideValues(
  countryId: string,
  baselineSimulation: SideSimulation,
  reformSimulation: SideSimulation
): V2ReportSideValues {
  const reportRead = baselineSimulation !== undefined && reformSimulation !== undefined;
  const baselinePolicyId = sidePolicyId(baselineSimulation);
  const baselineDynamicId = baselineSimulation?.dynamic_id ?? null;
  const reformPolicyId = sidePolicyId(reformSimulation);
  const reformDynamicId = reformSimulation?.dynamic_id ?? null;
  // Each record once, even when both sides run it.
  const records = useMemo(() => {
    const named: SideRecord[] = [
      ...[baselinePolicyId, reformPolicyId].map((id) => id && { kind: 'policy' as const, id }),
      ...[baselineDynamicId, reformDynamicId].map((id) => id && { kind: 'dynamic' as const, id }),
    ].filter((record): record is SideRecord => !!record);
    return [...new Map(named.map((record) => [recordKey(record), record])).values()];
  }, [baselinePolicyId, baselineDynamicId, reformPolicyId, reformDynamicId]);

  const stored = useQueries({
    queries: records.map((record) => ({
      queryKey:
        record.kind === 'policy'
          ? v2PolicyKey(countryId, record.id)
          : v2DynamicKey(countryId, record.id),
      queryFn: (): Promise<V2PolicyItem | V2DynamicItem> =>
        record.kind === 'policy'
          ? fetchV2PolicyItem(countryId, record.id)
          : fetchV2DynamicItem(countryId, record.id),
      staleTime: Infinity,
      gcTime: V2_POLICY_GC_TIME,
    })),
    // Kept by the query library while nothing changes (it compares this
    // result deeply), so the values keep their identity between renders.
    combine: (results) => ({
      items: results.map((result) => result.data),
      failed: results.some((result) => !!result.error && !result.data),
      refetchFailed: () =>
        Promise.all(results.filter((result) => result.error).map((result) => result.refetch())),
    }),
  });

  const sides = useMemo(() => {
    const valuesByRecord = new Map<string, ReformDict>();
    records.forEach((record, index) => {
      const item = stored.items[index];
      if (item) {
        valuesByRecord.set(recordKey(record), reformDictFromV2Values(item.parameter_values));
      }
    });
    if (valuesByRecord.size < records.length) {
      return null;
    }
    const valuesOf = (kind: SideRecord['kind'], id: string | null): ReformDict =>
      id ? valuesByRecord.get(recordKey({ kind, id }))! : {};
    return {
      baseline: {
        policy: valuesOf('policy', baselinePolicyId),
        dynamic: valuesOf('dynamic', baselineDynamicId),
      },
      reform: {
        policy: valuesOf('policy', reformPolicyId),
        dynamic: valuesOf('dynamic', reformDynamicId),
      },
    };
  }, [records, stored.items, baselinePolicyId, baselineDynamicId, reformPolicyId, reformDynamicId]);

  if (!reportRead) {
    return { status: 'loading' };
  }
  if (stored.failed) {
    return { status: 'error', retry: stored.refetchFailed };
  }
  if (!sides) {
    return { status: 'loading' };
  }
  return { status: 'ready', ...sides };
}
