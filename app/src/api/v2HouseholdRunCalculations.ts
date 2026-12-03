import type { PublicApiClient } from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import type { CalculateV2HouseholdOptions } from '@/api/v2HouseholdCalculations';

/**
 * Stored extra calculations of a household report's run. Not built yet:
 * each function fails until the change that builds it.
 */

export type V2HouseholdRunCalculationItem = components['schemas']['HouseholdRunCalculationItem'];

export interface V2HouseholdRunCalculationRequest {
  countryId: string;
  reportId: string;
  runId: string;
  variables: readonly string[];
  axes: components['schemas']['HouseholdCalculationAxis'][][] | null;
}

export async function calculateV2HouseholdRunSides(
  _request: V2HouseholdRunCalculationRequest,
  _options: CalculateV2HouseholdOptions & { client?: PublicApiClient } = {}
): Promise<{
  baseline: V2HouseholdRunCalculationItem;
  reform: V2HouseholdRunCalculationItem | null;
}> {
  throw new Error('Stored extra calculations are not built yet.');
}
