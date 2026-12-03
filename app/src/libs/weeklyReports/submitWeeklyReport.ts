import {
  CREDENTIAL_VARIABLES,
  type EnvironmentVariables,
  type ServerCredentialSettings,
} from '@policyengine/public-api-forwarding';
import { QueryClient } from '@tanstack/react-query';
import { fetchCatalogParameters } from '@/api/publicApi/catalogParameters';
import type { PublicApiClient } from '@/api/publicApi/client';
import { fetchV2ModelCatalogMetadata } from '@/api/publicApi/modelCatalog';
import { createV2ReformPolicy } from '@/api/reformStore';
import { fetchLocalAreaBreakdown } from '@/api/societyWideCalculation';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import {
  UK_LOCAL_AREA_BREAKDOWN_POLL_INTERVAL_MS,
  UK_LOCAL_AREA_BREAKDOWN_POLL_OPTIONS,
} from '@/hooks/useUKLocalAreaBreakdown';
import {
  SOCIETY_WIDE_POLL_INTERVAL_MS,
  SocietyWideCalcStrategy,
} from '@/libs/calculations/economy/SocietyWideCalcStrategy';
import { MAX_FAILED_POLLS, pollRun, type PolledRun } from '@/libs/calculations/polledRun';
import { ResultPersister } from '@/libs/calculations/ResultPersister';
import { runFlagshipReport, type FlagshipRunRecords } from '@/libs/flagship/runReport';
import type { CalcMetadata, CalcParams, CalcStatus } from '@/types/calculation';
import type { MetadataRegionEntry, V2CatalogReference } from '@/types/metadata';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import { valueInForceOn, weeklyReformValue, type WeeklyReportDefinition } from './weeklyReportPlan';

/**
 * The weekly scheduled job's report submission (scripts/submit-weekly-report.ts,
 * run by .github/workflows/weekly-scheduled-reports.yml).
 *
 * On API v1 it sends what the app sends when someone runs a new report: the
 * Run button's requests (`runFlagshipReport`, through app.policyengine.org's
 * route), then the report page's polling of the economy run every second
 * and, for a UK-wide report, of its local-area breakdown every 2 seconds,
 * and the page's write of the finished result to the report.
 *
 * The app sends no report through API v2 yet, so on API v2 the job makes
 * the reform's `/v2/policies` policy as the app's reform store does (through
 * the route), then creates the report with `POST /v2/reports` and follows
 * its run on the Public API itself, with its own server credential: the
 * route forwards neither request, and the Public API refuses requests
 * without a credential. A UK-wide report also gets its local-area report
 * (`data_source: local_area_dataset`), API v2's counterpart of the
 * breakdown.
 */

/** A report's reform for this run, and what the app reads before running it. */
export interface WeeklyReformPlan {
  definition: WeeklyReportDefinition;
  /** The year simulated: the app's default year. */
  year: string;
  /** API v1's current-law policy, the baseline. */
  currentLawId: number;
  /** The model catalog version an API v2 policy is made for. */
  catalog: V2CatalogReference;
  /** The changed parameter's catalog ID, which `/v2/policies` takes. */
  parameterId: string;
  /** The changed parameter's metadata, which types its value as the app does. */
  parameters: ParameterMetadataCollection;
  /** The parameter's current-law value in the simulated year. */
  baselineValue: number;
  /** The value this run's reform sets. */
  reformValue: number;
  /** The country's regions as the model catalog lists them. */
  regions: MetadataRegionEntry[];
}

export type WeeklyReportApi = 'v1' | 'v2';

/** How one run of a weekly report ended. */
export interface WeeklyRunOutcome {
  api: WeeklyReportApi;
  run: 'national' | 'local areas';
  /** `succeeded` and `failed` are the API's answer; `timed out` is the job's own limit. */
  status: 'succeeded' | 'failed' | 'timed out';
  /** The records the run belongs to, by name, for the summary. */
  ids: Record<string, string>;
  /** Seconds from the report's first request until the job saw the run end. */
  seconds: number;
  error?: string;
}

export interface WeeklyRunDependencies {
  sleep: (milliseconds: number) => Promise<void>;
  log: (message: string) => void;
}

export interface ApiV2WeeklyRunDependencies extends WeeklyRunDependencies {
  /** The client for the app's route, which creates the API v2 policy. */
  routeClient: PublicApiClient;
  /** The Public API's address, which serves API v2's report routes. */
  publicApiBaseUrl: string;
  /** A server access token the Public API accepts. */
  getServerToken: () => Promise<string>;
}

/**
 * How long the job follows one run before it stops waiting: as long as the
 * app follows a UK local-area breakdown, about five times the slowest
 * nationwide run measured.
 */
export const WEEKLY_RUN_TIME_LIMIT_MS = 30 * 60 * 1000;

const TIME_LIMIT_MESSAGE = `The run did not finish within ${WEEKLY_RUN_TIME_LIMIT_MS / 60_000} minutes`;

/**
 * Reads what the app reads before a run, through the app's route: the
 * model catalog (current law, and the catalog version an API v2 policy is
 * made for) and the changed parameter, whose current-law value the reform
 * moves by this run's step.
 */
export async function planWeeklyReform(
  definition: WeeklyReportDefinition,
  when: { date: Date; extraSteps: number | null },
  routeClient: PublicApiClient
): Promise<WeeklyReformPlan> {
  const metadata = await fetchV2ModelCatalogMetadata(definition.countryId, routeClient);
  const catalog = metadata.result.v2Catalog;
  if (!catalog) {
    throw new Error(`The ${definition.countryId} model catalog named no catalog version`);
  }
  const loaded = await fetchCatalogParameters(
    definition.countryId,
    catalog.policyengineVersion,
    [definition.parameterPath],
    routeClient
  );
  const parameterId = loaded.parameterIds[definition.parameterPath];
  const parameter = loaded.parameters[definition.parameterPath];
  if (!parameterId || !parameter) {
    throw new Error(
      `The catalog version ${catalog.policyengineVersion} has no parameter ${definition.parameterPath}`
    );
  }
  const baselineValue = valueInForceOn(parameter.values ?? {}, `${CURRENT_YEAR}-01-01`);
  return {
    definition,
    year: CURRENT_YEAR,
    currentLawId: Number(metadata.result.current_law_id),
    catalog,
    parameterId,
    parameters: loaded.parameters,
    baselineValue,
    reformValue: weeklyReformValue(baselineValue, when.date, when.extraSteps),
    regions: [],
  };
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function secondsSince(startedAt: number): number {
  return Math.round((Date.now() - startedAt) / 1000);
}

/** Polls a run at once, then every `intervalMs` while it computes, and answers how it ended. */
async function followPolledRun<Kept>(
  poll: (previous: PolledRun<Kept> | undefined) => Promise<PolledRun<Kept>>,
  intervalMs: number,
  sleep: (milliseconds: number) => Promise<void>
): Promise<PolledRun<Kept>> {
  let run = await poll(undefined);
  while (run.status === 'computing') {
    await sleep(intervalMs);
    run = await poll(run);
  }
  return run;
}

/**
 * Follows a report's national run as the report page does: the app's own
 * strategy (SocietyWideCalcStrategy) polls it at once, then every second
 * while it computes, with the page's handling of failed requests and failed
 * calculations. Answers its last status, or null once it has computed for
 * longer than WEEKLY_RUN_TIME_LIMIT_MS.
 */
async function followNationalRun(
  plan: WeeklyReformPlan,
  reportId: string,
  policyIds: { baseline: string; reform: string },
  sleep: (milliseconds: number) => Promise<void>
): Promise<CalcStatus | null> {
  const { countryId, region } = plan.definition;
  const population = region ?? countryId;
  const params: CalcParams = {
    countryId,
    calcType: 'societyWide',
    policyIds,
    populationId: population,
    region: population,
    year: plan.year,
    calcId: reportId,
    // As app v3's report page asks.
    estimateByRegion: true,
  };
  const followingSince = Date.now();
  const metadata: CalcMetadata = {
    calcId: reportId,
    calcType: 'societyWide',
    targetType: 'report',
    startedAt: followingSince,
  };
  const strategy = new SocietyWideCalcStrategy();
  let status = await strategy.execute(params, metadata);
  while (status.status === 'pending') {
    if (Date.now() - followingSince > WEEKLY_RUN_TIME_LIMIT_MS) {
      return null;
    }
    await sleep(SOCIETY_WIDE_POLL_INTERVAL_MS);
    status = await strategy.execute(params, metadata, status);
  }
  return status;
}

/** A finished polled run as an outcome; the app's own time limit counts as timing out. */
function polledRunOutcome(
  run: PolledRun<unknown>,
  details: Pick<WeeklyRunOutcome, 'api' | 'run' | 'ids'> & { startedAt: number },
  timeLimitMessage: string
): WeeklyRunOutcome {
  const outcome = {
    api: details.api,
    run: details.run,
    ids: details.ids,
    seconds: secondsSince(details.startedAt),
  };
  if (run.status === 'complete') {
    return { ...outcome, status: 'succeeded' };
  }
  return {
    ...outcome,
    status: run.error === timeLimitMessage ? 'timed out' : 'failed',
    error: run.error ?? 'The run failed',
  };
}

/**
 * Submits a report through API v1 as the app does, follows its runs as the
 * report page does, and writes the national result (or its failure) to the
 * report. A run the job stops waiting for is left as it is: it may still
 * finish, and the page would write it then.
 */
export async function submitApiV1WeeklyReport(
  plan: WeeklyReformPlan,
  { sleep, log }: WeeklyRunDependencies
): Promise<WeeklyRunOutcome[]> {
  const { definition, year } = plan;
  const { countryId } = definition;
  const startedAt = Date.now();
  const created: { records: FlagshipRunRecords | null } = { records: null };
  let reportId: string;
  try {
    reportId = await runFlagshipReport({
      countryId,
      title: definition.title,
      sourceNote: 'Weekly scheduled report',
      provisions: [
        {
          path: definition.parameterPath,
          breadcrumb: definition.parameterPath,
          unit: '/1',
          baselineValue: plan.baselineValue,
          value: plan.reformValue,
        },
      ],
      currentLawId: plan.currentLawId,
      year: Number(year),
      ...(definition.region ? { region: definition.region } : {}),
      parameters: plan.parameters,
      onRecordsCreated: (records) => {
        created.records = records;
      },
    });
  } catch (error) {
    return [
      {
        api: 'v1',
        run: 'national',
        status: 'failed',
        ids: {},
        seconds: secondsSince(startedAt),
        error: `The report could not be created: ${errorMessageOf(error)}`,
      },
    ];
  }
  const [baselineSimulation, reformSimulation] = created.records?.simulations ?? [];
  if (!baselineSimulation || !reformSimulation) {
    return [
      {
        api: 'v1',
        run: 'national',
        status: 'failed',
        ids: { report: reportId },
        seconds: secondsSince(startedAt),
        error: 'The report was created without its two simulations',
      },
    ];
  }
  const baselinePolicyId = String(baselineSimulation.policy_id);
  const reformPolicyId = String(reformSimulation.policy_id);
  const ids = { report: reportId, 'reform policy': reformPolicyId };
  log(
    `API v1: report ${reportId} created, reform policy ${reformPolicyId} (rate ${plan.reformValue})`
  );
  const economyParams = { region: definition.region ?? countryId, time_period: year };

  const national = followNationalRun(
    plan,
    reportId,
    { baseline: baselinePolicyId, reform: reformPolicyId },
    sleep
  ).then(async (status) => {
    const outcome = await writeApiV1Result(plan, status, {
      api: 'v1',
      run: 'national',
      ids,
      seconds: 0,
      status: 'succeeded',
    });
    const finished = { ...outcome, seconds: secondsSince(startedAt) };
    log(`API v1 national run: ${finished.status}${finished.error ? ` (${finished.error})` : ''}`);
    return finished;
  });

  const localAreas = definition.withLocalAreas
    ? followPolledRun(
        (previous) =>
          pollRun(
            () =>
              fetchLocalAreaBreakdown(countryId, reformPolicyId, baselinePolicyId, economyParams),
            previous,
            UK_LOCAL_AREA_BREAKDOWN_POLL_OPTIONS
          ),
        UK_LOCAL_AREA_BREAKDOWN_POLL_INTERVAL_MS,
        sleep
      ).then((run) => {
        const outcome = polledRunOutcome(
          run,
          { api: 'v1', run: 'local areas', ids, startedAt },
          UK_LOCAL_AREA_BREAKDOWN_POLL_OPTIONS.timeLimitMessage
        );
        log(
          `API v1 local-area run: ${outcome.status}${outcome.error ? ` (${outcome.error})` : ''}`
        );
        return outcome;
      })
    : null;

  return Promise.all(localAreas ? [national, localAreas] : [national]);
}

/**
 * Writes a finished national run to its report with the report page's own
 * ResultPersister: the result once it is complete (written again once if
 * the write fails), or the failure, as app v3 records it. A run the job
 * stopped waiting for (null) is left as it is: it may still finish, and the
 * page would write it then. A write that fails fails the outcome.
 */
async function writeApiV1Result(
  plan: WeeklyReformPlan,
  status: CalcStatus | null,
  outcome: WeeklyRunOutcome
): Promise<WeeklyRunOutcome> {
  if (status === null) {
    return { ...outcome, status: 'timed out', error: TIME_LIMIT_MESSAGE };
  }
  const { countryId } = plan.definition;
  // Nothing is cached: the persister writes and reads no other state.
  const persister = new ResultPersister(
    new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })
  );
  const succeeded = status.status === 'complete';
  const runOutcome: WeeklyRunOutcome = succeeded
    ? outcome
    : {
        ...outcome,
        status: 'failed',
        error: status.error?.message ?? 'Society-wide calculation failed',
      };
  try {
    if (succeeded) {
      await persister.persist(status, countryId, plan.year);
    } else {
      await persister.persistReportError(status, countryId, plan.year);
    }
  } catch (error) {
    return {
      ...runOutcome,
      status: 'failed',
      error: [runOutcome.error, `The report's result could not be saved: ${errorMessageOf(error)}`]
        .filter(Boolean)
        .join('; '),
    };
  }
  return runOutcome;
}

/** An API v2 run, as `GET /v2/reports/{report_id}` answers it. */
interface ApiV2Run {
  id: string;
  status: 'pending' | 'running' | 'succeeded' | 'failed';
  error_message?: string | null;
}

/** The fields of an API v2 report the job reads. */
interface ApiV2Report {
  id: string;
  run: ApiV2Run | null;
}

/** The fields of an API v2 economy report the job sends (`EconomyReportCreateRequest`). */
interface ApiV2EconomyReportRequest {
  kind: 'economy';
  label: string;
  year: number;
  region_code: string;
  baseline: Record<string, never>;
  reform: { policy_id: string };
  country_id: 'uk' | 'us';
  data_source?: 'local_area_dataset';
}

function isApiV2Report(value: unknown): value is ApiV2Report {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const report = value as Record<string, unknown>;
  const run = report.run as Record<string, unknown> | null | undefined;
  return (
    typeof report.id === 'string' &&
    (run === null || (typeof run?.id === 'string' && typeof run?.status === 'string'))
  );
}

/**
 * Sends one request to API v2's report routes on the Public API, with the
 * server token, and answers the report it names. The app's checked-in
 * schema predates `data_source`, so these requests are typed here.
 */
async function apiV2ReportRequest(
  dependencies: ApiV2WeeklyRunDependencies,
  method: 'GET' | 'POST',
  path: string,
  query: Record<string, string>,
  body?: ApiV2EconomyReportRequest
): Promise<ApiV2Report> {
  const url = new URL(`${dependencies.publicApiBaseUrl}${path}`);
  url.search = new URLSearchParams(query).toString();
  const token = await dependencies.getServerToken();
  const response = await fetch(url, {
    method,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    // Never carry the token to wherever a redirect points.
    redirect: 'error',
  });
  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Not JSON, such as a load balancer's HTML page; the message says so below.
  }
  const envelope = (parsed ?? {}) as {
    message?: unknown;
    result?: { item?: unknown };
    report_id?: unknown;
    run_id?: unknown;
  };
  // API v2 created the report but could not read it back
  // (CreatedReportUnreadableResponse): follow the run it names rather than
  // submit the report again.
  if (
    method === 'POST' &&
    response.status === 502 &&
    typeof envelope.report_id === 'string' &&
    typeof envelope.run_id === 'string'
  ) {
    return { id: envelope.report_id, run: { id: envelope.run_id, status: 'pending' } };
  }
  if (!response.ok) {
    const message =
      typeof envelope.message === 'string' ? envelope.message : text.slice(0, 200) || '';
    throw new Error(`API v2 ${method} ${path} answered ${response.status}: ${message}`);
  }
  const item = envelope.result?.item;
  if (!isApiV2Report(item)) {
    throw new Error(`API v2 ${method} ${path} answered a report the job cannot read`);
  }
  return item;
}

/**
 * Follows an API v2 report's run: reads it at once, then every
 * `intervalMs` until it succeeds or fails, outlasting MAX_FAILED_POLLS
 * failed reads in a row, as the app's polling does, for up to
 * WEEKLY_RUN_TIME_LIMIT_MS.
 */
async function followApiV2Run(
  dependencies: ApiV2WeeklyRunDependencies,
  countryId: 'uk' | 'us',
  created: ApiV2Report,
  runName: WeeklyRunOutcome['run'],
  intervalMs: number,
  startedAt: number
): Promise<WeeklyRunOutcome> {
  const runId = created.run?.id;
  const ids: Record<string, string> = { report: created.id, ...(runId ? { run: runId } : {}) };
  const outcome = (status: WeeklyRunOutcome['status'], error?: string): WeeklyRunOutcome => {
    dependencies.log(
      `API v2 ${runName} run: ${status}${error ? ` (${error})` : ''} (report ${created.id})`
    );
    return {
      api: 'v2',
      run: runName,
      status,
      ids,
      seconds: secondsSince(startedAt),
      ...(error ? { error } : {}),
    };
  };
  if (!runId) {
    return outcome('failed', 'API v2 created the report without a run');
  }
  const followingSince = Date.now();
  let failedReads = 0;
  for (let firstRead = true; ; firstRead = false) {
    if (!firstRead) {
      await dependencies.sleep(intervalMs);
    }
    let report: ApiV2Report;
    try {
      report = await apiV2ReportRequest(dependencies, 'GET', `/v2/reports/${created.id}`, {
        country_id: countryId,
        run_id: runId,
      });
      failedReads = 0;
    } catch (error) {
      failedReads += 1;
      if (failedReads > MAX_FAILED_POLLS) {
        return outcome('failed', errorMessageOf(error));
      }
      continue;
    }
    const run = report.run;
    if (run?.status === 'succeeded') {
      return outcome('succeeded');
    }
    if (run?.status === 'failed') {
      return outcome('failed', run.error_message || 'The API v2 run failed');
    }
    if (Date.now() - followingSince > WEEKLY_RUN_TIME_LIMIT_MS) {
      return outcome('timed out', TIME_LIMIT_MESSAGE);
    }
  }
}

/**
 * Submits the same report through API v2: the reform's policy through the
 * app's route, then the report (and, for a UK-wide report, its local-area
 * report) on the Public API, each followed until its run ends.
 */
export async function submitApiV2WeeklyReport(
  plan: WeeklyReformPlan,
  dependencies: ApiV2WeeklyRunDependencies
): Promise<WeeklyRunOutcome[]> {
  const { definition, year } = plan;
  const { countryId } = definition;
  const startedAt = Date.now();
  const failed = (run: WeeklyRunOutcome['run'], error: string): WeeklyRunOutcome => ({
    api: 'v2',
    run,
    status: 'failed',
    ids: {},
    seconds: secondsSince(startedAt),
    error,
  });

  let policyId: string;
  try {
    policyId = await createV2ReformPolicy(
      countryId,
      [
        {
          name: definition.parameterPath,
          values: [{ startDate: `${year}-01-01`, endDate: FOREVER, value: plan.reformValue }],
        },
      ],
      plan.catalog,
      { [definition.parameterPath]: plan.parameterId },
      plan.parameters,
      dependencies.routeClient
    );
  } catch (error) {
    return [failed('national', `The API v2 policy could not be created: ${errorMessageOf(error)}`)];
  }
  dependencies.log(`API v2: policy ${policyId} created (rate ${plan.reformValue})`);

  const reportRequest: ApiV2EconomyReportRequest = {
    kind: 'economy',
    label: definition.title,
    year: Number(year),
    region_code: definition.region ?? countryId,
    baseline: {},
    reform: { policy_id: policyId },
    country_id: countryId,
  };
  const runs: Array<{
    name: WeeklyRunOutcome['run'];
    request: ApiV2EconomyReportRequest;
    intervalMs: number;
  }> = [{ name: 'national', request: reportRequest, intervalMs: SOCIETY_WIDE_POLL_INTERVAL_MS }];
  if (definition.withLocalAreas) {
    runs.push({
      name: 'local areas',
      request: { ...reportRequest, data_source: 'local_area_dataset' },
      intervalMs: UK_LOCAL_AREA_BREAKDOWN_POLL_INTERVAL_MS,
    });
  }

  return Promise.all(
    runs.map(async ({ name, request, intervalMs }) => {
      let created: ApiV2Report;
      try {
        created = await apiV2ReportRequest(
          dependencies,
          'POST',
          '/v2/reports',
          { country_id: countryId },
          request
        );
      } catch (error) {
        return failed(name, `The API v2 report could not be created: ${errorMessageOf(error)}`);
      }
      dependencies.log(`API v2: ${name} report ${created.id} created, run ${created.run?.id}`);
      return followApiV2Run(dependencies, countryId, created, name, intervalMs, startedAt);
    })
  );
}

/**
 * The job's server credential, from the same variables the calculator's
 * route reads (`POLICYENGINE_API_AUTH0_*`). The domain may be given as a
 * host name or an https address. A missing variable throws, naming it.
 */
export function readServerCredential(environment: EnvironmentVariables): ServerCredentialSettings {
  const values = Object.fromEntries(
    Object.entries(CREDENTIAL_VARIABLES).map(([field, variableName]) => [
      field,
      environment[variableName]?.trim() ?? '',
    ])
  ) as Record<keyof typeof CREDENTIAL_VARIABLES, string>;
  const missing = Object.entries(CREDENTIAL_VARIABLES)
    .filter(([field]) => !values[field as keyof typeof CREDENTIAL_VARIABLES])
    .map(([, variableName]) => variableName);
  if (missing.length > 0) {
    throw new Error(`API v2 reports need ${missing.join(', ')}`);
  }
  const tokenEndpointHost = values.tokenEndpointHost.replace(/^https:\/\//, '').replace(/\/+$/, '');
  if (!/^[a-z0-9.-]+$/i.test(tokenEndpointHost)) {
    throw new Error(`${CREDENTIAL_VARIABLES.tokenEndpointHost} must be a host name`);
  }
  return {
    tokenEndpointHost,
    audience: values.audience,
    clientId: values.clientId,
    clientSecret: values.clientSecret,
  };
}

/**
 * A fetch that sends a path (`/api/policyengine/…`, as the app's requests
 * name its route) to `origin`, as a page on that origin would, and any
 * other address as it is.
 */
export function fetchResolvingAgainst(origin: string, fetchImplementation: typeof fetch) {
  return (input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
    fetchImplementation(
      typeof input === 'string' && input.startsWith('/') ? new URL(input, origin) : input,
      init
    );
}

function tableCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
}

/** The job's summary of a report's runs, as a Markdown table for the workflow run's page. */
export function weeklyReportSummary(
  definition: WeeklyReportDefinition,
  api: WeeklyReportApi,
  outcomes: WeeklyRunOutcome[]
): string {
  const rows = outcomes.map((outcome) => {
    const records = Object.entries(outcome.ids)
      .map(([name, id]) => `${name} ${id}`)
      .join(', ');
    return `| ${outcome.run} | ${outcome.status} | ${outcome.seconds} | ${tableCell(records)} | ${tableCell(outcome.error ?? '')} |`;
  });
  return [
    `### ${definition.title} (API ${api})`,
    '',
    '| Run | Status | Seconds | Records | Error |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
}

/** The job's summary when it stops before submitting the report, with why. */
export function weeklySetupFailureSummary(reportName: string, api: string, error: unknown): string {
  return [
    `### Weekly scheduled report: ${reportName || '(no report named)'} (API ${api || '(none named)'})`,
    '',
    `The job stopped before submitting the report: ${errorMessageOf(error)}`,
    '',
  ].join('\n');
}
