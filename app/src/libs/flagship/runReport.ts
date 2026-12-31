import { fetchBudgetWindow } from '@/api/budgetWindow';
import {
  LocalStorageFlagshipReportStore,
  reportLink,
  type FlagshipReportRecord,
  type FlagshipReportStore,
  type FlagshipReportUpdates,
} from '@/api/flagshipReportStore';
import { createPolicy } from '@/api/policy';
import type { PublicApiClient } from '@/api/publicApi/client';
import {
  createV2ReformPolicyItem,
  parametersFromPolicyJson,
  V2CatalogUnavailableError,
  type V2PolicyItem,
} from '@/api/reformStore';
import { createReport } from '@/api/report';
import { createSimulation } from '@/api/simulation';
import { fetchSocietyWideCalculation } from '@/api/societyWideCalculation';
import { isAccountId, isLegacyId } from '@/api/v2Associations';
import { createV2DynamicItem } from '@/api/v2Dynamics';
import { submitV2BudgetWindowReport, submitV2EconomyReport } from '@/api/v2Reports';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import { CountryId } from '@/libs/countries';
import { catalogRegionCode } from '@/libs/flagship/catalogRegions';
import { dynamicValues } from '@/libs/flagship/dynamicMatch';
import type { DynamicParameterCatalog } from '@/libs/flagship/modelAssumptionCatalog';
import { fetchV1Policy } from '@/libs/flagship/policyChecks';
import { baselineProvisions, customBaseline } from '@/libs/flagship/reportBaseline';
import { findReportCopy } from '@/libs/flagship/reportCopy';
import {
  hasReportGrowthSettings,
  reportGrowthSettingsOf,
  type ReportGrowthSettings,
} from '@/libs/flagship/reportGrowthSettings';
import { savedReportSessionKey, sessionPageReruns } from '@/libs/flagship/reportPageSession';
import { readStoredValue, storedValueOf } from '@/libs/flagship/storedPolicyValues';
import { V3_API_ROUTES, type V3ApiRoutes } from '@/libs/flagship/v3ApiRoutes';
import type { MetadataRegionEntry, V2CatalogReference } from '@/types/metadata';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { ReportMetadata } from '@/types/metadata/reportMetadata';
import type { SimulationMetadata } from '@/types/metadata/simulationMetadata';
import type { Parameter } from '@/types/subIngredients/parameter';
import { ValueInterval } from '@/types/subIngredients/valueInterval';
import { coercePolicyParameterValue, resolvePolicyParameterValueSpec } from '@/utils/valueCoercion';
import {
  growthSettingsFromCopy,
  parseReportMeta,
  stampReportMeta,
  type ReportParseResult,
} from './reportSchema';

/**
 * The run bridge: turns a set of provisions (from a draft reform or a
 * tracked bill) into a full society-wide report — policy → baseline +
 * reform simulations → report record — and returns the report's link,
 * whose page auto-starts the calculation and renders the chart
 * dashboard. With accounts the link is the report's user-report ID,
 * which anyone can open with its title; otherwise it is the v1 report's
 * ID. The reform's changes are its policy's: no record keeps a copy.
 */
export interface RunReportProvision {
  path: string;
  breadcrumb: string;
  unit: string | null;
  baselineValue: any;
  value: any;
  /** Dated changes, when the provision varies over time (see DraftProvision). */
  intervals?: ValueInterval[];
  /**
   * The dated values as the policy stores them, where one is indexed: it is
   * one value with its `indexing`, and `intervals` has its value in each
   * year. Only for showing the change; a run and an edit take `intervals`.
   */
  storedIntervals?: ValueInterval[];
  /**
   * The law `baselineValue` comes from, by date, when a tracked bill
   * recorded it: the law before a bill already in law, or the tracker's
   * baseline for a parameter the metadata lacks.
   */
  baselineIntervals?: ValueInterval[];
  /** How a value set from one year on grows, from when, and how it rounds (see DraftProvision). */
  growth?: string;
  growthStart?: number;
  growthBase?: number;
  growthRoundTo?: number;
  growthRound?: 'nearest' | 'down' | 'up';
  /** For a list of names: its dated lists as the report had them (see DraftProvision.listOrigin). */
  listOrigin?: ValueInterval[];
}

/**
 * What a report compared the reform with, when not current law: a saved
 * reform, run as the baseline policy.
 */
export interface FlagshipReportBaseline {
  /** The saved reform, when the run came from one. */
  reformId: string | null;
  /** The baseline policy on the API. */
  policyId: string;
  /** Its name: the report reads "Compared with <label>". */
  label: string;
}

/** Provenance shown in the flagship report header, stashed per report. */
export interface FlagshipReportMeta {
  title: string;
  /** e.g. "Utah · Introduced" for bills, "Hand-built draft" for drafts */
  sourceNote: string;
  createdAt: string;
  /** The budget window asked for with the run, which the report opens running. */
  budgetWindow?: { startYear: number; windowSize: number };
  /** What the reform is compared with; current law when absent, as in older reports. */
  baseline?: FlagshipReportBaseline;
}

export const REPORT_META_KEY = 'pe-flagship-report-meta';

/**
 * Provenance from signed-in runs. It is the account's (its record carries
 * it to every device), so it is kept for this page session only, never in
 * localStorage where the next person on this browser would find it, and
 * is dropped on sign-out.
 */
const accountReportMeta = new Map<string, FlagshipReportMeta>();

function rememberAccountReportMeta(userReportId: string, meta: FlagshipReportMeta): void {
  accountReportMeta.set(userReportId, meta);
}

/** Drops one report's provenance, which its record replaces: a household report keeps none here. */
export function forgetAccountReportMetaOf(userReportId: string): void {
  accountReportMeta.delete(userReportId);
}

/** Drops the signed-in session's report provenance (on sign-out). */
export function forgetAccountReportMeta(): void {
  accountReportMeta.clear();
}

/** Every report's provenance as stored, of any schema version (see reportSchema). */
function readAllMeta(): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem(REPORT_META_KEY) ?? '{}');
  } catch {
    return {};
  }
}

export function saveReportMeta(userReportId: string, unstamped: FlagshipReportMeta): void {
  const meta = stampReportMeta(unstamped);
  try {
    localStorage.setItem(
      REPORT_META_KEY,
      JSON.stringify({ ...readAllMeta(), [userReportId]: meta })
    );
  } catch {
    // Provenance header simply won't show if storage is unavailable.
  }
}

/** The stash, when it holds this report's provenance; a stash that is not a map holds none. */
function stashWith(userReportId: string): Record<string, unknown> | null {
  const all: unknown = readAllMeta();
  if (!all || typeof all !== 'object' || Array.isArray(all) || !Object.hasOwn(all, userReportId)) {
    return null;
  }
  return all as Record<string, unknown>;
}

/**
 * The report's stored provenance, parsed: null when none is stored,
 * otherwise the current shape or why it can't be read.
 */
export function readReportMetaResult(
  userReportId: string
): ReportParseResult<FlagshipReportMeta> | null {
  const all = stashWith(userReportId);
  return all ? parseReportMeta(all[userReportId]) : null;
}

/**
 * The growth settings in the copy of the reform's changes that this
 * browser's details of a report kept before 2026-12 (`provisions`), which
 * readReportMeta drops. A browser record that a build keeping no settings
 * rewrote without its own copy (pinning its validation) still has them
 * here, under the same link. None when nothing is stored or no change in
 * the copy is indexed.
 */
export function readReportMetaCopyGrowthSettings(
  userReportId: string
): ReportGrowthSettings | undefined {
  const storedMeta = stashWith(userReportId)?.[userReportId];
  const copy =
    storedMeta && typeof storedMeta === 'object' && !Array.isArray(storedMeta)
      ? (storedMeta as Record<string, unknown>).provisions
      : undefined;
  return Array.isArray(copy) ? growthSettingsFromCopy(copy) : undefined;
}

/**
 * The growth settings a saved report keeps, for a new run of it (the
 * Reforms page's Re-run, the missing-parameter transfer): its record's,
 * else those in the copy of the changes its details in this browser kept
 * (see readReportMetaCopyGrowthSettings).
 */
export function savedReportGrowthSettings(
  report: FlagshipReportRecord
): ReportGrowthSettings | undefined {
  return report.growthSettings ?? readReportMetaCopyGrowthSettings(reportLink(report));
}

/** The report's provenance in the current shape; null when none is stored or it can't be read. */
export function readReportMeta(userReportId: string): FlagshipReportMeta | null {
  const accountMeta = accountReportMeta.get(userReportId);
  if (accountMeta) {
    return accountMeta;
  }
  const result = readReportMetaResult(userReportId);
  return result?.ok ? result.value : null;
}

/** Drops the report's stored provenance; the other reports' stays as stored. */
export function removeReportMeta(userReportId: string): void {
  const all = stashWith(userReportId);
  if (!all) {
    return;
  }
  const { [userReportId]: _removed, ...rest } = all;
  try {
    localStorage.setItem(REPORT_META_KEY, JSON.stringify(rest));
  } catch {
    // It stays stored; the report still opens without it.
  }
}

/**
 * A report record's provenance, as the run's own details would give it:
 * how a report opened on another device, or after a reload, still shows
 * its title, source, budget window and comparison. Its changes are read
 * from its reform policy, not the record. The record keeps only the link
 * to its baseline reform, so the caller names it.
 */
export function reportMetaFromRecord(
  record: FlagshipReportRecord | null | undefined,
  reportYear: string | undefined,
  baseline?: FlagshipReportBaseline
): FlagshipReportMeta | null {
  if (!record) {
    return null;
  }
  const startYear = Number(reportYear);
  return {
    title: record.title ?? '',
    sourceNote: record.sourceNote ?? '',
    createdAt: record.createdAt,
    ...(record.budgetWindowYears && record.budgetWindowYears > 1 && startYear
      ? { budgetWindow: { startYear, windowSize: record.budgetWindowYears } }
      : {}),
    ...(baseline && { baseline }),
  };
}

/**
 * A saved reform to compare the reform with, in place of current law.
 * From Build it brings its parameters, made into the baseline policy
 * (the API reuses an identical one); a re-run of a report brings the
 * baseline policy that report already has.
 */
export interface RunReportBaseline {
  /** The saved reform, when known. */
  reformId?: string | null;
  /** Its name, for the report's labels. */
  label: string;
  /** Its parameters, as the reform store keeps them. */
  parameters?: Parameter[];
  /** The baseline policy itself, when a report already has one. */
  policyId?: number;
  /** On the v2 routes: the baseline's v2 policy, when a report or saved reform already has one. */
  v2PolicyId?: string;
}

/** An edited copy must create its policy from values on both API versions. */
export function comparisonForRun(
  comparison: RunReportBaseline & { edited?: boolean }
): RunReportBaseline {
  if (!comparison.edited) {
    return comparison;
  }
  return { label: comparison.label, parameters: comparison.parameters, reformId: null };
}

/** What a run on the v2 routes needs from the model catalog app v3 loads on demand. */
export interface V2ReportRunContext {
  /** The loaded catalog version (its .py version and model); null until it loads. */
  catalog: V2CatalogReference | null | undefined;
  /** The country's regions as the catalog lists them (`economy_options.region`). */
  regions: readonly Pick<MetadataRegionEntry, 'name' | 'label' | 'type'>[];
  /** The catalog IDs of the named parameters, loading any not loaded yet. */
  resolveParameterIds: (
    countryId: string,
    names: readonly string[]
  ) => Promise<Record<string, string>>;
  /**
   * The dynamic-parameter category of the catalog version, loaded if it has
   * not been: a run makes its dynamic from it.
   */
  loadDynamicParameters?: () => Promise<DynamicParameterCatalog>;
  /**
   * The client the run's API v2 requests go through: by default the app's
   * route on this page's origin. A script outside the browser, where there
   * is no page to resolve the route's path against, names the route's full
   * address (the weekly scheduled report job).
   */
  client?: PublicApiClient;
}

export interface RunFlagshipReportArgs {
  countryId: CountryId;
  title: string;
  sourceNote: string;
  provisions: RunReportProvision[];
  /** Numeric current-law policy id from metadata (US 2, UK 1). */
  currentLawId: number;
  /** Saved reform this run came from, for the central report record. */
  reformId?: string | null;
  /**
   * The v1 policy the caller's save of that reform just made from these
   * `provisions` (the reform store types values as a run does), so the
   * run uses it rather than asking the Public API to create it again.
   * Given anything else (none, or a v2 policy's UUID), the run creates the
   * reform's policy itself.
   */
  reformPolicyId?: string | number | null;
  /**
   * The API v2 policy the caller's save of that reform made from these
   * `provisions`: a run on API v2 uses it rather than send another
   * `POST /v2/policies` (which would answer the same policy, as API v2
   * finds an identical one). Without it, that run makes the policy.
   */
  reformV2PolicyId?: string | null;
  /** The year to simulate; the current year when unset. */
  year?: number;
  /**
   * The population: a state or congressional district as the API names
   * it ("state/ca", "congressional_district/CA-01"); the whole country
   * when unset.
   */
  region?: string;
  /** Years of budget to score from `year` alongside the report; none when unset or 1. */
  windowYears?: number;
  /** What the reform is compared with; current law when unset. */
  baseline?: RunReportBaseline;
  /**
   * The dynamic parameters set for the run (from the "Model assumptions"
   * control), kept apart from the reform's changes, which never hold them.
   * Both sides of the report run with them as one API v2 dynamic
   * (`/v2/dynamics`), holding only the values that differ from current
   * law; with none that differ, the report names no dynamic. Only API v2
   * has dynamics, so a run on the API v1 routes refuses them.
   */
  dynamics?: RunReportProvision[];
  /**
   * The API v2 dynamic the caller's save of `dynamics` made (or the saved
   * dynamic it chose): a run on API v2 names it rather than send another
   * `POST /v2/dynamics`. Without it, the run makes the dynamic itself.
   */
  dynamicId?: string | null;
  /**
   * With accounts (US/UK): the report store for this session's user, the
   * account or this browser's unauthenticated user. The run then writes
   * exactly one `/v2/user-reports` row — with the title, source note
   * and reform links — instead of the browser record, or, with
   * `savedReportId`, repoints that row instead.
   */
  accountReportStore?: FlagshipReportStore | null;
  /** The model's parameters, to check and type each value as v2 does. */
  parameters?: ParameterMetadataCollection;
  /**
   * Which routes to run on: V3_API_ROUTES unless the caller names them (a
   * test, or the weekly scheduled report job, which runs its reports on
   * API v2's routes).
   */
  routes?: V3ApiRoutes;
  /** On the v2 routes, the loaded catalog the run's policies and region come from. */
  v2?: V2ReportRunContext;
  /**
   * A saved report this run replaces: its record is repointed at the new
   * report, instead of a new record saved.
   * An account record keeps its ID, so its link opens the new results.
   */
  savedReportId?: string;
  /**
   * What else of that saved report changes with the move, in the same
   * write: its title, its source note, and the saved reforms it was run
   * from and is compared with. Only the fields given change, and the
   * report's own title and note stay what its record says. Without it (a
   * transfer) only the run moves.
   */
  savedReportChanges?: SavedReportChanges;
  /**
   * Called once the run has saved its report, just before it answers the
   * link, with what it created: the report page can open on these rather
   * than read them back.
   */
  onRecordsCreated?: (records: FlagshipRunRecords) => void;
  /**
   * A run on API v2's counterpart of onRecordsCreated: called once the run
   * has saved its report, with the saved row and the policies API v2
   * answered, so the report page can open on them rather than read them
   * back.
   */
  onV2RecordsCreated?: (records: V2FlagshipRunRecords) => void;
  /**
   * With accounts, on API v2's routes: once API v2 answers the report,
   * the run answers the person's own user-report association naming it, if
   * they have one (findReportCopy), instead of saving another. It keeps its
   * own title: the run saves nothing for it. API v2 answers the base report
   * it already stores for the same policies, dynamic, place and year, so
   * running the same report twice gives the person one row, not two.
   */
  reuseExistingUserReport?: boolean;
  /**
   * Called when `reuseExistingUserReport` answers the person's association:
   * `pathRunId` is the run API v2 answered when the association stores
   * another run as current, for its page path to name (`?run=`), else null.
   */
  onV2UserReportReused?: (reused: { pathRunId: string | null }) => void;
  /**
   * With `reuseExistingUserReport`: answers the saved reform a new
   * association goes under, in place of `reformId`. Asked only once the
   * person is found to have no association to reuse. A failure fails the run.
   */
  reformForNewReport?: () => Promise<string | null>;
}

/** The fields of a saved report that its owner's change may set along with its new run. */
export type SavedReportChanges = Pick<
  FlagshipReportUpdates,
  'title' | 'sourceNote' | 'reformId' | 'baselineReformId'
>;

/**
 * A saved report could not be moved onto its new run: the write of the
 * record itself failed, whose own error is the `cause`. A run that fails
 * before that write (its policies, its report) throws its own error.
 */
export class SavedReportMoveError extends Error {
  constructor(cause: unknown) {
    super('The saved report could not be moved onto its new run', { cause });
    this.name = 'SavedReportMoveError';
  }
}

/** Repoints a saved report's record, its failure told apart from the run's (SavedReportMoveError). */
export async function moveSavedReport(
  store: FlagshipReportStore,
  savedReportId: string,
  updates: FlagshipReportUpdates
): Promise<FlagshipReportRecord> {
  try {
    return await store.update(savedReportId, updates);
  } catch (error) {
    throw new SavedReportMoveError(error);
  }
}

/** The provenance of a report its owner changed: under its record's own title and source note. */
const movedMeta = (meta: FlagshipReportMeta, record: FlagshipReportRecord): FlagshipReportMeta => ({
  ...meta,
  title: record.title ?? meta.title,
  sourceNote: record.sourceNote ?? meta.sourceNote,
});

/** What a run on API v2 created, as API v2 and, with accounts, the account answered it. */
export interface V2FlagshipRunRecords {
  /** With accounts, the saved report's row as the account answered the run's write; else null. */
  savedReport: FlagshipReportRecord | null;
  /** The policies the run made (`POST /v2/policies`); none it reused. */
  policies: V2PolicyItem[];
  /**
   * The run the report's page path names (`?run=`, see reportLinkPath):
   * the run API v2 started (or joined) for a report saved only in this
   * browser, as nothing outside it stores that run; null with accounts,
   * whose saved row stores it.
   */
  pathRunId: string | null;
}

/** What a run created, as the Public API and, with accounts, the account answered it. */
export interface FlagshipRunRecords extends ReportRecords {
  /** With accounts, the saved report's row as the account answered the run's write; else null. */
  savedReport: FlagshipReportRecord | null;
}

/**
 * The API's per-parameter period map: each dated change keyed
 * "start.end", with its indexing when a policy it was read from has one,
 * or the single value from the current year onward.
 */
export function provisionPeriods(
  provision: Pick<RunReportProvision, 'value' | 'intervals'>
): Record<string, any> {
  if (provision.intervals && provision.intervals.length > 0) {
    return Object.fromEntries(
      provision.intervals.map((interval) => [
        `${interval.startDate}.${interval.endDate}`,
        storedValueOf(interval),
      ])
    );
  }
  return { [`${CURRENT_YEAR}-01-01.${FOREVER}`]: provision.value };
}

/**
 * A provision's values as v2 sends them (convertParametersToPolicyJson):
 * numbers from numeric text, booleans as booleans, infinity as the API
 * spells it, and a value of the wrong kind refused. A parameter the
 * metadata lacks (a bill's contributed switch) is sent as it is.
 */
function coercePeriods(
  path: string,
  periods: Record<string, any>,
  parameters: ParameterMetadataCollection | undefined
): Record<string, any> {
  const metadata = parameters?.[path];
  if (!metadata || metadata.type !== 'parameter') {
    return periods;
  }
  const spec = resolvePolicyParameterValueSpec(path, parameters!);
  return Object.fromEntries(
    Object.entries(periods).map(([period, stored]) => {
      const { value, indexing } = readStoredValue(stored);
      return [
        period,
        storedValueOf({ value: coercePolicyParameterValue(value, spec, path), indexing }),
      ];
    })
  );
}

/**
 * Creates (or, since the API dedupes identical policies, finds) the reform
 * policy for a set of provisions — each with its dated changes, or its
 * single value from the current year onward. The policy carries only the
 * changes, never a label: names and titles belong to the user's records,
 * so identical changes always share one policy.
 */
export async function createReformPolicy(
  countryId: CountryId,
  provisions: Array<Pick<RunReportProvision, 'path' | 'value' | 'intervals'>>,
  /** The model's parameters: each value is checked and typed against them, as v2's policies are. */
  parameters?: ParameterMetadataCollection
): Promise<number> {
  const data = Object.fromEntries(
    provisions.map((p) => [p.path, coercePeriods(p.path, provisionPeriods(p), parameters)])
  );
  const policyResponse = await createPolicy(countryId, { data });
  return Number(policyResponse.result.policy_id);
}

/** What a report's records are for: its population, its two policies and its year. */
export interface ReportRecordsRequest {
  /** A state or congressional district as the API names it; the whole country when unset. */
  region?: string;
  baselinePolicyId: number | string;
  reformPolicyId: number | string;
  year: number | string;
}

/**
 * Sends one of the records' requests, e.g. through a concurrency limit.
 * By default each request is sent at once.
 */
export type ReportRecordsRunner = <Result>(request: () => Promise<Result>) => Promise<Result>;

const sendAtOnce: ReportRecordsRunner = (request) => request();

/**
 * Sends a request now without waiting for its answer. The answer is
 * dropped, and so is a failure, whether the request throws or rejects.
 */
function sendWithoutWaiting(request: () => Promise<unknown>): void {
  // The executor runs at once, so the request goes out before this returns.
  void new Promise((resolve) => resolve(request())).catch(() => undefined);
}

/**
 * A report's records as the Public API answered their creation: each
 * create answers with the record as stored, the same as reading it back.
 */
export interface ReportRecords {
  report: ReportMetadata;
  /** The baseline's simulation, then the reform's. */
  simulations: SimulationMetadata[];
}

/**
 * Creates, or reuses, a report's two simulations (the baseline's and the
 * reform's, on the same population) and the base report that pairs them
 * for the year. The Public API reuses a simulation with the same
 * population and policy, and a base report with the same simulations,
 * year and cache version, so a report that already exists comes back as
 * stored, with its status and output. Each of the three requests goes
 * through `run`.
 */
export async function createReportRecords(
  countryId: CountryId,
  { region, baselinePolicyId, reformPolicyId, year }: ReportRecordsRequest,
  run: ReportRecordsRunner = sendAtOnce
): Promise<ReportRecords> {
  const populationId = region ?? countryId;
  const [baseline, reform] = await Promise.all([
    run(() =>
      createSimulation(countryId, {
        population_id: populationId,
        population_type: 'geography',
        policy_id: Number(baselinePolicyId),
      })
    ),
    run(() =>
      createSimulation(countryId, {
        population_id: populationId,
        population_type: 'geography',
        policy_id: Number(reformPolicyId),
      })
    ),
  ]);

  const report = await run(() =>
    createReport(countryId, {
      simulation_1_id: Number(baseline.result.simulation_id),
      simulation_2_id: Number(reform.result.simulation_id),
      year: String(year),
    })
  );
  return { report, simulations: [baseline.simulation, reform.simulation] };
}

/**
 * Runs a report and records it. Answers the report's link: the account
 * row's ID with accounts, otherwise the report's own (see reportLink): the
 * v1 report's number, or on the v2 routes the v2 report's ID, whose page
 * path also names the run (onV2RecordsCreated's `pathRunId`).
 */
export async function runFlagshipReport({
  countryId,
  title,
  sourceNote,
  provisions,
  currentLawId,
  reformId,
  reformPolicyId: savedReformPolicyId,
  year = Number(CURRENT_YEAR),
  region,
  windowYears,
  baseline: requestedBaseline,
  dynamics,
  dynamicId,
  accountReportStore,
  parameters,
  routes = V3_API_ROUTES,
  v2,
  savedReportId,
  savedReportChanges,
  onRecordsCreated,
  reformV2PolicyId,
  onV2RecordsCreated,
  reuseExistingUserReport,
  onV2UserReportReused,
  reformForNewReport,
}: RunFlagshipReportArgs): Promise<string> {
  if (provisions.length === 0) {
    throw new Error('Cannot run a report with no provisions');
  }
  if (routes === 'v2') {
    return runV2FlagshipReport(
      {
        countryId,
        title,
        sourceNote,
        provisions,
        reformId,
        year,
        region,
        windowYears,
        baseline: requestedBaseline,
        dynamics,
        dynamicId,
        accountReportStore,
        parameters,
        savedReportId,
        savedReportChanges,
        reformV2PolicyId,
        onV2RecordsCreated,
        reuseExistingUserReport,
        onV2UserReportReused,
        reformForNewReport,
      },
      v2
    );
  }
  if (dynamicId || dynamics?.length) {
    throw new Error('API v1 has no dynamics, so this report cannot run with one.');
  }

  // Compared with current law, unless a saved reform is chosen instead.
  // Neither policy carries a name: names live on the user's records.
  const comparison = customBaseline(requestedBaseline, currentLawId);
  const [reformPolicyId, baselineId] = await Promise.all([
    isLegacyId(savedReformPolicyId)
      ? Number(savedReformPolicyId)
      : createReformPolicy(countryId, provisions, parameters),
    comparison?.policyId ??
      (comparison
        ? createReformPolicy(countryId, baselineProvisions(comparison), parameters)
        : currentLawId),
  ]);

  // Start the report's own calculation as soon as its two policies exist,
  // not when its page opens: the economy endpoint reads only the policies,
  // not the simulations or the report created below. The first request
  // queues the job, so a tab closed right after "Run" still gets its
  // result, waiting for the link. The page asks with the same reform,
  // baseline, region and year, so it checks on this job.
  // A failure here never fails the run: the report page asks again.
  const budgetWindow =
    windowYears && windowYears > 1 ? { startYear: year, windowSize: windowYears } : undefined;
  sendWithoutWaiting(() =>
    fetchSocietyWideCalculation(countryId, String(reformPolicyId), String(baselineId), {
      region: region ?? countryId,
      time_period: String(year),
    })
  );

  // The window was asked for with the run: start it now too, rather than
  // when the report page opens. The first request submits the batch; the
  // report's section checks on the same one, and shows any error there.
  if (budgetWindow) {
    sendWithoutWaiting(() =>
      fetchBudgetWindow(countryId, String(reformPolicyId), String(baselineId), {
        region: region ?? countryId,
        ...budgetWindow,
      })
    );
  }

  // The v1 report comes first. Then exactly one record of it, new or (with
  // savedReportId) the saved report repointed at it: through the API with
  // accounts, whose ID is the report's link (anyone can open it), otherwise
  // this browser's flagship record, with the v1 report's ID as the link
  // (v3 never writes the legacy report keys).
  const { report: reportMetadata, simulations } = await createReportRecords(countryId, {
    region,
    baselinePolicyId: baselineId,
    reformPolicyId,
    year,
  });
  const reportId = String(reportMetadata.id);
  const meta: FlagshipReportMeta = {
    title,
    sourceNote,
    createdAt: new Date().toISOString(),
    ...(budgetWindow && { budgetWindow }),
    ...(comparison && {
      baseline: {
        reformId: comparison.reformId ?? null,
        policyId: String(baselineId),
        label: comparison.label,
      },
    }),
  };
  // How Build indexed the run's indexed changes: the policy keeps only their
  // yearly values, so the record keeps these for Edit in Build.
  const growthSettings = reportGrowthSettingsOf(provisions);
  const record = {
    countryId,
    apiReportId: reportId,
    title: title || null,
    sourceNote: sourceNote || null,
    year: String(year),
    reformId: reformId ?? null,
    // Kept on the record so the report shows its window on any device.
    budgetWindowYears: budgetWindow?.windowSize ?? null,
    // The comparison's name is its saved reform's, read from the link.
    baselineReformId: comparison?.reformId ?? null,
    ...(hasReportGrowthSettings(growthSettings) && { growthSettings }),
  };

  // A saved report moved onto this run keeps its record and its links, with
  // this run's growth settings in place of the old run's.
  const repointed: FlagshipReportUpdates = {
    apiReportId: reportId,
    year: String(year),
    growthSettings,
    ...(savedReportChanges && {
      budgetWindowYears: budgetWindow?.windowSize ?? null,
      ...savedReportChanges,
    }),
  };
  let link = reportId;
  let savedReport: FlagshipReportRecord | null = null;
  if (accountReportStore) {
    // A failure fails the run, so a report that opens is one that was saved.
    savedReport = savedReportId
      ? await moveSavedReport(accountReportStore, savedReportId, repointed)
      : await accountReportStore.create(record);
    link = savedReport.id;
    rememberAccountReportMeta(link, savedReportChanges ? movedMeta(meta, savedReport) : meta);
  } else if (savedReportId) {
    // The saved report must move, or it would still point at the old run.
    const moved = await moveSavedReport(
      new LocalStorageFlagshipReportStore(),
      savedReportId,
      repointed
    );
    saveReportMeta(reportId, savedReportChanges ? movedMeta(meta, moved) : meta);
  } else {
    saveReportMeta(reportId, meta);
    // Best-effort: the run already succeeded, and the link opens without it.
    try {
      await new LocalStorageFlagshipReportStore().create(record);
    } catch {
      // The report still opens by its v1 report ID.
    }
  }

  onRecordsCreated?.({ report: reportMetadata, simulations, savedReport });
  return link;
}

/** A run's provisions as the parameters of a policy: each dated change, or its value from this year on. */
export function provisionParameters(
  provisions: Array<Pick<RunReportProvision, 'path' | 'value' | 'intervals'>>
): Parameter[] {
  return provisions.map((provision) => ({
    name: provision.path,
    values:
      provision.intervals && provision.intervals.length > 0
        ? provision.intervals
        : [{ startDate: `${CURRENT_YEAR}-01-01`, endDate: FOREVER, value: provision.value }],
  }));
}

/**
 * The API v2 dynamic a run on the v2 routes makes from its dynamics, for
 * both sides of its report to name: only the values that differ from the
 * dynamic-parameter category's current law, so with none that differ it
 * makes none (API v2 refuses an empty dynamic) and answers null.
 */
async function makeV2RunDynamic(
  countryId: CountryId,
  year: number,
  dynamics: RunReportProvision[],
  catalog: V2CatalogReference,
  context: V2ReportRunContext
): Promise<string | null> {
  if (dynamics.length === 0) {
    return null;
  }
  if (!context.loadDynamicParameters) {
    throw new V2CatalogUnavailableError('dynamic');
  }
  const dynamicParameters = await context.loadDynamicParameters();
  const values = dynamicValues(
    dynamics,
    (path) => dynamicParameters.parameters[path]?.values,
    year
  );
  if (values.length === 0) {
    return null;
  }
  const dynamic = await createV2DynamicItem(
    countryId,
    values,
    catalog,
    dynamicParameters.parameterIds,
    dynamicParameters.parameters,
    context.client
  );
  return dynamic.id;
}

/**
 * What a run on the v2 routes compares with, when not current law: a
 * saved reform's (or a report's) v2 policy, or parameters to make one
 * from. A baseline known only by its v1 policy (a report from before the
 * switch, not yet migrated) is made from that policy's parameters, read
 * through `GET /{country}/policy/{id}`, as a saved reform's parameters
 * are until the one-time migration.
 */
async function v2CustomBaseline(
  countryId: CountryId,
  baseline: RunReportBaseline | undefined,
  parameters: ParameterMetadataCollection | undefined
): Promise<RunReportBaseline | undefined> {
  if (!baseline) {
    return undefined;
  }
  if (baseline.v2PolicyId || (baseline.parameters && baseline.parameters.length > 0)) {
    return baseline;
  }
  if (baseline.policyId === undefined) {
    return undefined;
  }
  const v1Parameters = parametersFromPolicyJson(
    (await fetchV1Policy(countryId, String(baseline.policyId))).policy_json,
    parameters
  );
  if (v1Parameters.length === 0) {
    throw new Error('The report’s comparison could not be read');
  }
  return { reformId: baseline.reformId, label: baseline.label, parameters: v1Parameters };
}

/** What a run on the v2 routes names in its report, before it submits it. */
export interface V2RunRecords {
  /** The reform's API v2 policy: the saved reform's own, or one the run made; null for current law. */
  reformPolicyId: string | null;
  /** The compared reform's API v2 policy; null when the run compares with current law. */
  baselinePolicyId: string | null;
  /** The API v2 dynamic both sides run with; null with none. */
  dynamicId: string | null;
  /** What the run compares with, when not current law, as it was read. */
  comparison: RunReportBaseline | undefined;
  /** The policies the run made (`POST /v2/policies`); none it reused. */
  policies: V2PolicyItem[];
}

/**
 * The API v2 records a run on the v2 routes names in its report, made the
 * same way for an economy report and a household report: the reform's
 * policy (the saved reform's own when the caller has it), the compared
 * reform's (likewise), and the dynamic both sides run with (the saved
 * dynamic's when the caller has one, else one made from `dynamics`, none
 * when they match current law). A household run with no provisions and no
 * policy of a saved reform makes no policy: it is of current law alone. API
 * v2 answers an identical policy or dynamic rather than make another.
 */
export async function prepareV2RunRecords(
  {
    countryId,
    provisions,
    year,
    baseline: requestedBaseline,
    dynamics,
    dynamicId: savedDynamicId,
    parameters,
    reformV2PolicyId,
  }: Pick<
    RunFlagshipReportArgs,
    | 'countryId'
    | 'provisions'
    | 'baseline'
    | 'dynamics'
    | 'dynamicId'
    | 'parameters'
    | 'reformV2PolicyId'
  > & { year: number },
  context: V2ReportRunContext
): Promise<V2RunRecords> {
  const catalog = context.catalog;
  if (!catalog) {
    throw new V2CatalogUnavailableError();
  }
  const comparison = await v2CustomBaseline(countryId, requestedBaseline, parameters);
  const policies: V2PolicyItem[] = [];
  const makePolicy = async (policyParameters: Parameter[]) => {
    const policy = await createV2ReformPolicyItem(
      countryId,
      policyParameters,
      catalog,
      await context.resolveParameterIds(
        countryId,
        policyParameters.map((parameter) => parameter.name)
      ),
      parameters,
      context.client
    );
    policies.push(policy);
    return policy.id;
  };
  // A saved reform's own policy (and a compared reform's) is used as it is,
  // as is the dynamic a save of the run's dynamics made.
  const [reformPolicyId, baselinePolicyId, dynamicId] = await Promise.all([
    reformV2PolicyId && isAccountId(reformV2PolicyId)
      ? reformV2PolicyId
      : provisions.length > 0
        ? makePolicy(provisionParameters(provisions))
        : null,
    comparison ? (comparison.v2PolicyId ?? makePolicy(comparison.parameters ?? [])) : null,
    savedDynamicId || makeV2RunDynamic(countryId, year, dynamics ?? [], catalog, context),
  ]);
  return { reformPolicyId, baselinePolicyId, dynamicId, comparison, policies };
}

/**
 * runFlagshipReport on the v2 routes. The reform (and a saved reform it
 * is compared with) become `/v2/policies` policies of the loaded catalog
 * version; API v2 deduplicates identical ones. The report is a v2
 * economy report for the year, in the region the catalog names by its
 * code; with a budget window it is a budget-window report of the same
 * comparison instead, which calculates every year of the window in full,
 * the first included. Then exactly one record names that report and the
 * run API v2 answered its submission with, as on v1, with the window's
 * size. Answers the report's link.
 */
async function runV2FlagshipReport(
  {
    countryId,
    title,
    sourceNote,
    provisions,
    reformId,
    year,
    region,
    windowYears,
    baseline: requestedBaseline,
    dynamics,
    dynamicId: savedDynamicId,
    accountReportStore,
    parameters,
    savedReportId,
    savedReportChanges,
    reformV2PolicyId,
    onV2RecordsCreated,
    reuseExistingUserReport,
    onV2UserReportReused,
    reformForNewReport,
  }: Omit<RunFlagshipReportArgs, 'currentLawId' | 'routes' | 'v2' | 'year'> & { year: number },
  context: V2ReportRunContext | undefined
): Promise<string> {
  const catalog = context?.catalog;
  if (!context || !catalog) {
    throw new V2CatalogUnavailableError();
  }
  const {
    reformPolicyId,
    baselinePolicyId,
    dynamicId,
    comparison,
    policies: madePolicies,
  } = await prepareV2RunRecords(
    {
      countryId,
      provisions,
      year,
      baseline: requestedBaseline,
      dynamics,
      dynamicId: savedDynamicId,
      parameters,
      reformV2PolicyId,
    },
    context
  );
  // Only a household report can be of current law alone; runFlagshipReport
  // refuses the run that would have no policy here.
  if (reformPolicyId === null) {
    throw new Error('Cannot run a society-wide report with no reform');
  }
  const compared = {
    countryId,
    regionCode: catalogRegionCode(region, countryId, context.regions),
    baselinePolicyId,
    reformPolicyId,
    dynamicId,
  };
  const budgetWindow =
    windowYears && windowYears > 1 ? { startYear: year, windowSize: windowYears } : undefined;
  const report = budgetWindow
    ? await submitV2BudgetWindowReport({ ...compared, ...budgetWindow }, context.client)
    : await submitV2EconomyReport({ ...compared, year }, context.client);
  // API v2 answers a submission with the run it started, or the run of the
  // same report it joined: the run the saved report shows.
  const reportRunId = report.run?.id;
  if (!reportRunId) {
    throw new Error('API v2 answered the report without a run to show.');
  }
  let newReportReformId = reformId ?? null;
  if (reuseExistingUserReport && accountReportStore && !savedReportId) {
    // A failed read fails the run, so no second row is saved while the
    // person's rows can't be read.
    const existing = findReportCopy(await accountReportStore.findMine(countryId), {
      apiReportId: null,
      reportId: report.id,
      reportRunId,
      budgetWindowYears: budgetWindow?.windowSize ?? null,
    });
    if (existing) {
      // The association's page shows the run it stores; another run is
      // named in its path, as the person chooses which run is current.
      onV2UserReportReused?.({
        pathRunId: existing.reportRunId === reportRunId ? null : reportRunId,
      });
      return existing.id;
    }
    if (reformForNewReport) {
      newReportReformId = await reformForNewReport();
    }
  }
  // A saved report moved onto this run shows it: its page drops the re-run
  // it kept of this report, from before or from a time it named it earlier.
  if (savedReportId) {
    sessionPageReruns.forget(savedReportSessionKey({ id: savedReportId, reportId: report.id }));
  }

  const meta: FlagshipReportMeta = {
    title,
    sourceNote,
    createdAt: new Date().toISOString(),
    ...(budgetWindow && { budgetWindow }),
    ...(comparison &&
      baselinePolicyId && {
        baseline: {
          reformId: comparison.reformId ?? null,
          policyId: baselinePolicyId,
          label: comparison.label,
        },
      }),
  };
  // How Build indexed the run's indexed changes (see runFlagshipReport).
  const growthSettings = reportGrowthSettingsOf(provisions);
  const record = {
    countryId,
    apiReportId: null,
    reportId: report.id,
    reportRunId,
    title: title || null,
    sourceNote: sourceNote || null,
    year: String(year),
    reformId: newReportReformId,
    budgetWindowYears: budgetWindow?.windowSize ?? null,
    baselineReformId: comparison?.reformId ?? null,
    ...(hasReportGrowthSettings(growthSettings) && { growthSettings }),
  };

  // A saved report moved onto this run (a transfer, or its owner's change)
  // keeps its record and its account link, now naming the v2 report and its
  // run and no v1 report, with this run's window (shortened to the years
  // the model covers, or none) and this run's growth settings.
  const repointed: FlagshipReportUpdates = {
    apiReportId: null,
    reportId: report.id,
    reportRunId,
    year: String(year),
    budgetWindowYears: budgetWindow?.windowSize ?? null,
    growthSettings,
    ...savedReportChanges,
  };
  let link = report.id;
  let savedReport: FlagshipReportRecord | null = null;
  if (accountReportStore) {
    // A failure fails the run, so a report that opens is one that was saved.
    savedReport = savedReportId
      ? await moveSavedReport(accountReportStore, savedReportId, repointed)
      : await accountReportStore.create(record);
    link = savedReport.id;
    rememberAccountReportMeta(link, savedReportChanges ? movedMeta(meta, savedReport) : meta);
  } else if (savedReportId) {
    // The saved record must move, or it would still point at the old run.
    const moved = await moveSavedReport(
      new LocalStorageFlagshipReportStore(),
      savedReportId,
      repointed
    );
    saveReportMeta(link, savedReportChanges ? movedMeta(meta, moved) : meta);
  } else {
    saveReportMeta(link, meta);
    // Best-effort: the run already succeeded, and the link opens without it.
    try {
      await new LocalStorageFlagshipReportStore().create(record);
    } catch {
      // The report still opens by its v2 report ID and run.
    }
  }
  onV2RecordsCreated?.({
    savedReport,
    policies: madePolicies,
    // A link kept only in this browser names its run; an account row stores it.
    pathRunId: accountReportStore ? null : reportRunId,
  });
  return link;
}

/**
 * Query keys for this session's reports, as Your reforms lists them by
 * reform (scoped to whose saved work they are, see V3SavedWork), and for
 * where each one stands on the API.
 */
export const flagshipReportQueryKeys = {
  all: ['flagship-reports'] as const,
  mine: (scope: string, countryId: string) => ['flagship-reports', scope, countryId] as const,
  /**
   * The reports that include one saved household (`savedHouseholdId`, the
   * user-household association's ID), as its page lists them.
   */
  includingHousehold: (scope: string, countryId: string, savedHouseholdId: string) =>
    ['flagship-reports', 'household', scope, countryId, savedHouseholdId] as const,
  /** Every saved household page's list of the reports that include it. */
  includingAnyHousehold: ['flagship-reports', 'household'] as const,
  statuses: ['flagship-report-status'] as const,
  status: (countryId: string, apiReportId: string) =>
    ['flagship-report-status', countryId, apiReportId] as const,
  /** One of a report's simulations, as the API's metadata (not the adapted Simulation). */
  simulation: (countryId: string, simulationId: string) =>
    ['flagship-report-simulation', countryId, simulationId] as const,
};
