import { normalizeSocietyWideOutput } from '@/adapters/societyWideOutputNormalizer';
import {
  createPublicApiClient,
  publicApiCountryId,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import { isV2ApiError } from '@/api/v2UserClient';
import type { LocalAreaBreakdown } from '@/types/metadata/LocalAreaBreakdown';

/**
 * A UK report's local-area report on API v1's `/v2/reports`. A UK-wide or
 * nation report created with `data_source: "local_area_dataset"`
 * calculates on the dataset the catalog version gives local areas, and its
 * result also has each constituency's and local authority's impact and the
 * codes of those disclosure control withheld. It is a report of its own,
 * which shares the national report's `dataset_independent_key` (the report's
 * definition without its dataset), so the national report's Local areas tab
 * finds it with a search by that key, and creates it when there is none.
 */

type Schemas = components['schemas'];
type EconomyReportItem = Schemas['ReportItem'];
type EconomyReportSummary = Schemas['ReportSummaryItem'];
type ReportRun = Schemas['ReportRunItem'];
type ReportSimulation = Schemas['ReportSimulationItem'];
type PolicyChoice = Schemas['PolicyChoice'];
/** A report as the list route answers it: any kind, without its result. */
type ListedReport = Schemas['ReportListResult']['items'][number];

/** The `data_source` that asks for a local-area report: the only value. */
export const LOCAL_AREA_DATA_SOURCE = 'local_area_dataset' as const;

/**
 * The simulation service's code when the release routes local areas to no
 * dataset of their own, so its national results hold both area levels.
 * API v1 answers it with 422, naming the code in its message.
 */
const NO_LOCAL_AREA_DATASET_CODE = 'no_local_area_dataset';

/**
 * The country's reports whose `dataset_independent_key` is `key`, newest
 * created first, without their results (at most the 25 created last): a
 * national report, its local-area report, and the same reports on other
 * data releases. Searching starts no run.
 */
export async function findV2ReportsByDatasetIndependentKey(
  countryId: string,
  key: string,
  client: PublicApiClient = createPublicApiClient()
): Promise<ListedReport[]> {
  const result = await requireResult(
    client.GET('/v2/reports', {
      params: {
        query: { country_id: publicApiCountryId(countryId), dataset_independent_key: key },
      },
    })
  );
  return result.items;
}

/** Whether a listed report is a local-area report: an economy report on the local-area dataset. */
export function isLocalAreaReport(report: ListedReport): report is EconomyReportSummary {
  return report.kind === 'economy' && report.data_source === LOCAL_AREA_DATA_SOURCE;
}

/** The local-area reports among those a search found, in the order found. */
export function localAreaReportsOf(reports: readonly ListedReport[]): EconomyReportSummary[] {
  return reports.filter(isLocalAreaReport);
}

/**
 * Every run of an economy report, newest first, whatever its status and
 * versions. Listing starts no run.
 */
export async function listV2ReportRuns(
  countryId: string,
  reportId: string,
  client: PublicApiClient = createPublicApiClient()
): Promise<ReportRun[]> {
  const result = await requireResult(
    client.GET('/v2/reports/{report_id}/runs', {
      params: {
        path: { report_id: reportId },
        query: { country_id: publicApiCountryId(countryId) },
      },
    })
  );
  if (result.kind === 'budget_window') {
    throw new Error('API v1 listed a budget window’s runs for an economy report.');
  }
  return result.items;
}

/** A side of a report as a create request names it: its policy and dynamic, either left out for none. */
function choiceOf(simulation: ReportSimulation | null): PolicyChoice {
  return {
    ...(simulation?.policy_id ? { policy_id: simulation.policy_id } : {}),
    ...(simulation?.dynamic_id ? { dynamic_id: simulation.dynamic_id } : {}),
  };
}

/** What a local-area report copies from its national report. */
export type NationalReportDefinition = Pick<
  EconomyReportItem,
  'country_id' | 'year' | 'region_code' | 'baseline_simulation' | 'reform_simulation'
>;

/**
 * Creates the local-area report of a national report: the same policies,
 * dynamics, region and year, with `data_source: "local_area_dataset"`, and
 * no options (API v1 stores none for an economy report the app creates).
 * The simulation service finds or creates it by its definition, and its
 * run on the current versions, so asking twice joins one report and run.
 * API v1 answers 422 on a release that gives local areas no dataset of
 * their own (isNoLocalAreaDatasetRefusal).
 */
export async function submitV2LocalAreaReport(
  national: NationalReportDefinition,
  client: PublicApiClient = createPublicApiClient()
): Promise<EconomyReportItem> {
  const { year, region_code: regionCode } = national;
  if (year === null || regionCode === null) {
    throw new Error('The national report names no year or region to calculate local areas for.');
  }
  const country = publicApiCountryId(national.country_id);
  const result = await requireResult(
    client.POST('/v2/reports', {
      params: { query: { country_id: country } },
      body: {
        kind: 'economy',
        country_id: country,
        year,
        region_code: regionCode,
        baseline: choiceOf(national.baseline_simulation),
        reform: choiceOf(national.reform_simulation),
        include_cliffs: false,
        data_source: LOCAL_AREA_DATA_SOURCE,
      },
    })
  );
  if (result.item.kind !== 'economy') {
    throw new Error('API v1 answered a local-area report that is not an economy report.');
  }
  return result.item;
}

/**
 * Whether a local-area report's creation was refused because the release
 * routes local areas to no dataset of their own: its national results then
 * hold both area levels.
 */
export function isNoLocalAreaDatasetRefusal(error: unknown): boolean {
  return isV2ApiError(error, 422) && error.message.includes(`(${NO_LOCAL_AREA_DATASET_CODE})`);
}

/**
 * A succeeded local-area report's constituency and local authority
 * impacts, keyed by area name, with each level's withheld codes, in the
 * shape the maps read. Null while its run has not succeeded, or for a
 * result without both area lists.
 */
export function localAreaBreakdownOfReport(
  report: Pick<EconomyReportItem, 'status' | 'result' | 'run' | 'dataset_name'>
): LocalAreaBreakdown | null {
  const { result } = report;
  if (
    report.status !== 'succeeded' ||
    !result ||
    !Array.isArray(result.constituency_impact) ||
    !Array.isArray(result.local_authority_impact)
  ) {
    return null;
  }
  const keyed = normalizeSocietyWideOutput(result) as unknown as Pick<
    LocalAreaBreakdown,
    'constituency_impact' | 'local_authority_impact'
  >;
  return {
    kind: 'local_areas',
    model_version: result.model_version,
    policyengine_version: report.run?.policyengine_version ?? null,
    dataset: report.dataset_name,
    data_version: result.data_version,
    constituency_impact: keyed.constituency_impact,
    local_authority_impact: keyed.local_authority_impact,
    constituency_withheld_codes: result.constituency_withheld_codes ?? null,
    local_authority_withheld_codes: result.local_authority_withheld_codes ?? null,
  };
}
