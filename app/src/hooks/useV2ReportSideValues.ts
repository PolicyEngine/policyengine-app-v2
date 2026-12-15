import type { V2ReportSimulation } from '@/api/v2Reports';
import type { EconomyReproductionSide } from '@/utils/reproducibilityCode';

/** One side of a report: its simulation, null when the report names none, undefined while unread. */
type SideSimulation = Pick<V2ReportSimulation, 'policy_id' | 'dynamic_id'> | null | undefined;

export type V2ReportSideValues =
  | { status: 'loading' }
  | { status: 'error'; retry: () => Promise<unknown> }
  | { status: 'ready'; baseline: EconomyReproductionSide; reform: EconomyReproductionSide };

/** Not built yet: the next commit builds it. */
export function useV2ReportSideValues(
  _countryId: string,
  _baselineSimulation: SideSimulation,
  _reformSimulation: SideSimulation
): V2ReportSideValues {
  return { status: 'loading' };
}
