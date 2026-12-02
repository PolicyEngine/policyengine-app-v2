import type { PublicApiClient } from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import type { CalculateV2HouseholdOptions } from '@/api/v2HouseholdCalculations';
import type { FlagshipHouseholdRun } from '@/libs/flagship/householdRun';
import type { V2HouseholdItem } from '@/types/v2Households';

/**
 * Household reports on API v2 (`/v2/reports`, kind household). Not built
 * yet: each function below fails until the change that builds it.
 */

export type V2HouseholdReportItem = components['schemas']['HouseholdReportItem'];

export interface V2HouseholdReportRequest {
  countryId: string;
  householdId: string;
  baselinePolicyId: string | null;
  reformPolicyId: string | null;
}

const NOT_BUILT = 'Household reports on API v2 are not built yet.';

export class V2NotHouseholdReportError extends Error {}
export class V2HouseholdReportFailedError extends Error {}
export class V2HouseholdReportNotRunError extends Error {}

export async function submitV2HouseholdReport(
  _request: V2HouseholdReportRequest,
  _client?: PublicApiClient
): Promise<V2HouseholdReportItem> {
  throw new Error(NOT_BUILT);
}

export async function fetchV2HouseholdReport(
  _countryId: string,
  _reportId: string,
  _options: { runId?: string | null; client?: PublicApiClient; signal?: AbortSignal } = {}
): Promise<V2HouseholdReportItem> {
  throw new Error(NOT_BUILT);
}

export async function waitForV2HouseholdReport(
  _countryId: string,
  _reportId: string,
  _runId: string | null,
  _options: CalculateV2HouseholdOptions = {}
): Promise<V2HouseholdReportItem> {
  throw new Error(NOT_BUILT);
}

export function householdRunFromV2Report(
  _item: V2HouseholdReportItem,
  _stored: V2HouseholdItem
): FlagshipHouseholdRun {
  throw new Error(NOT_BUILT);
}
