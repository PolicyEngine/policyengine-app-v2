import { useMemo } from 'react';
import {
  breakdownLevelsWithheld,
  localAreaOutput,
  outputServesLocalAreaBreakdowns,
  withheldUKAreasOf,
  type UKBreakdownWithheldAreas,
} from '@/adapters/ukLocalAreaBreakdownAdapter';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import {
  useUKLocalAreaBreakdown,
  type UKLocalAreaBreakdownState,
  type UKReportLocalAreaRequest,
} from '@/hooks/useUKLocalAreaBreakdown';
import type { LocalAreaBreakdown } from '@/types/metadata/LocalAreaBreakdown';

export interface UKLocalAreaOutput {
  /**
   * Whether the views may offer the breakdown: the result came from a .py
   * release that serves breakdowns (6.10.0 on), and the report's policies
   * are known. Otherwise views show their level as they did before.
   */
  canCompute: boolean;
  /** The report's breakdown run, for the compute panel and button. */
  breakdown: UKLocalAreaBreakdownState;
  /**
   * The result with each level it holds, and each level it lacks from the
   * completed breakdown; null until either level has areas. A level still
   * lacking stays absent, for its view to offer the breakdown.
   */
  areaOutput: SocietyWideReportOutput | null;
  /**
   * The areas withheld at each level the breakdown supplied, counted by
   * ONS code against the hex layout's areas of the report's region, as the
   * hex map draws them (countWithheldUKAreas). Saved levels get none.
   */
  withheld: UKBreakdownWithheldAreas | undefined;
}

/**
 * What a UK local-area view shows: the report's breakdown run
 * (useUKLocalAreaBreakdown), the result with the breakdown's areas merged
 * in level by level, and the breakdown levels' withheld areas. Shared by
 * the app v3 Local areas tab on the API v1 routes, and the app v2 sections and tabs.
 */
export function useUKLocalAreaOutput(
  output: SocietyWideReportOutput,
  request: UKReportLocalAreaRequest | null
): UKLocalAreaOutput {
  const canCompute = !!request && outputServesLocalAreaBreakdowns(output);
  // An older release's result sends no request, even with a cached run.
  const breakdown = useUKLocalAreaBreakdown({ countryId: 'uk', ...(canCompute ? request : null) });
  const { areaOutput, withheld } = useLocalAreaBreakdownAreas(
    output,
    breakdown.breakdown,
    request?.region
  );
  return { canCompute: canCompute && breakdown.canStart, breakdown, areaOutput, withheld };
}

/**
 * The result a UK local-area view draws from a completed breakdown, from
 * either routes' run: the result with the breakdown's areas merged in
 * level by level (localAreaOutput), and the withheld areas of the levels
 * the breakdown supplied, counted against the region's hex layout.
 */
export function useLocalAreaBreakdownAreas(
  output: SocietyWideReportOutput,
  breakdown: LocalAreaBreakdown | null,
  region: string | undefined
): Pick<UKLocalAreaOutput, 'areaOutput' | 'withheld'> {
  const areaOutput = useMemo(() => localAreaOutput(output, breakdown), [output, breakdown]);
  const withheld = useMemo(
    () =>
      breakdown ? breakdownLevelsWithheld(output, withheldUKAreasOf(breakdown, region)) : undefined,
    [output, breakdown, region]
  );
  return { areaOutput, withheld };
}
