import {
  createPublicApiClient,
  publicApiCountryId,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import type { V2BudgetWindowReportItem, V2EconomyReportItem } from '@/api/v2Reports';

/**
 * A report's runs on API v1's detailed-save routes
 * (`/v2/reports/{id}/runs`). Each run of a report is one calculation of
 * it on one country package and PolicyEngine.py version, and API v1 keeps
 * every run's results, so a report opened after a new model release still
 * shows the run it was read by until its reader runs it again.
 */

type Schemas = components['schemas'];

/** A country package version and the PolicyEngine.py version beside it. */
export type V2PackageVersions = Schemas['PackageVersionsItem'];
/** A report's runs, newest first, beside the versions API v1 runs now. */
export type V2ReportRunList = Schemas['ReportRunListResult'] | Schemas['BudgetWindowRunListResult'];
/** One run of a report's list: a report run, or a budget window's run. */
export type V2ListedRun = V2ReportRunList['items'][number];

export interface RerunOptions {
  /**
   * Calculate both simulations again even when runs on the current
   * versions exist. API v1 takes it only from admin users (401 without a
   * user credential, 403 below admin).
   */
  force?: boolean;
}

/**
 * Runs an economy or budget-window report again on the versions API v1
 * runs now, and answers the report with the run the request ended on: a
 * new run, or the one already pending, running or succeeded on those
 * versions, which the request joins. Sent with a user's credential, API
 * v1 records the run as that user's.
 */
export async function rerunV2Report(
  countryId: string,
  reportId: string,
  { force = false }: RerunOptions = {},
  client: PublicApiClient = createPublicApiClient()
): Promise<V2EconomyReportItem | V2BudgetWindowReportItem> {
  const result = await requireResult(
    client.POST('/v2/reports/{report_id}/runs', {
      params: {
        path: { report_id: reportId },
        query: { country_id: publicApiCountryId(countryId) },
      },
      // API v1's own defaults, written out: v3 never asks for cliffs.
      body: { force, include_cliffs: false },
    })
  );
  if (result.item.kind === 'household') {
    throw new Error('API v1 answered a household report for an economy or budget-window re-run.');
  }
  return result.item;
}

/** Every run of a report, newest first, with the versions API v1 runs now. Starts no run. */
export async function listV2ReportRuns(
  countryId: string,
  reportId: string,
  client: PublicApiClient = createPublicApiClient()
): Promise<V2ReportRunList> {
  return requireResult(
    client.GET('/v2/reports/{report_id}/runs', {
      params: {
        path: { report_id: reportId },
        query: { country_id: publicApiCountryId(countryId) },
      },
    })
  );
}
