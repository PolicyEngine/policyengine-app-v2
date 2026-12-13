import { QueryClient } from '@tanstack/react-query';
import { fetchCatalogParameters } from '@/api/publicApi/catalogParameters';
import type { PublicApiClient } from '@/api/publicApi/client';
import { fetchV2ModelCatalogMetadata } from '@/api/publicApi/modelCatalog';
import { fetchLocalAreaBreakdown } from '@/api/societyWideCalculation';
import { submitV2LocalAreaReport } from '@/api/v2LocalAreaReports';
import { fetchV2Report, isV2ReportRunning, type V2ReportItem } from '@/api/v2Reports';
import { CURRENT_YEAR } from '@/constants';
import {
  UK_LOCAL_AREA_BREAKDOWN_POLL_INTERVAL_MS,
  UK_LOCAL_AREA_BREAKDOWN_POLL_OPTIONS,
} from '@/hooks/useUKLocalAreaBreakdown';
import { V2_LOCAL_AREA_POLL_INTERVAL_MS } from '@/hooks/useV2LocalAreaReport';
import { ECONOMY_POLL_MS } from '@/hooks/useV2Reports';
import {
  SOCIETY_WIDE_POLL_INTERVAL_MS,
  SocietyWideCalcStrategy,
} from '@/libs/calculations/economy/SocietyWideCalcStrategy';
import { MAX_FAILED_POLLS, pollRun, type PolledRun } from '@/libs/calculations/polledRun';
import { ResultPersister } from '@/libs/calculations/ResultPersister';
import {
  runFlagshipReport,
  type FlagshipRunRecords,
  type RunFlagshipReportArgs,
  type V2FlagshipRunRecords,
} from '@/libs/flagship/runReport';
import type { CalcMetadata, CalcParams, CalcStatus } from '@/types/calculation';
import type { MetadataRegionEntry, V2CatalogReference } from '@/types/metadata';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import { valueInForceOn, weeklyReformValue, type WeeklyReportDefinition } from './weeklyReportPlan';

/**
 * The weekly scheduled job's report submission (scripts/submit-weekly-report.ts,
 * run by .github/workflows/weekly-scheduled-reports.yml).
 *
 * It sends what the app sends when someone runs a new report, through
 * app.policyengine.org's route and with no credential of its own: the Run
 * button's requests (`runFlagshipReport`), on API v1's routes for an API v1
 * report and on API v2's for an API v2 report, whichever routes app v3
 * uses by default (V3_API_ROUTES). It then follows the report's runs as the
 * report page does.
 *
 * On API v1 it polls the economy run every second and, for a UK-wide
 * report, its local-area breakdown every 2 seconds, and writes the finished
 * result to the report, as the page does.
 *
 * On API v2 it reads the report every 3 seconds and, for a UK-wide report,
 * submits its local-area report (`data_source: local_area_dataset`, API
 * v2's counterpart of the breakdown, which app v3 submits when the report's
 * Local areas tab opens) once it has read the national report, and reads
 * that every 3 seconds too. API v2 keeps each run's result itself, so the
 * job writes nothing back.
 *
 * The job has no user, so it saves no `/v2/user-reports` row.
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
  /** The country's regions as the model catalog lists them, which name an API v2 report's region. */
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
  /** The client for the app's route, which forwards every API v2 request the job sends. */
  routeClient: PublicApiClient;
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
    regions: metadata.result.economy_options.region,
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

/** How a failed run before the job could follow it ends, for the summary. */
function notFollowed(
  api: WeeklyReportApi,
  run: WeeklyRunOutcome['run'],
  ids: Record<string, string>,
  startedAt: number,
  error: string
): WeeklyRunOutcome {
  return { api, run, status: 'failed', ids, seconds: secondsSince(startedAt), error };
}

/**
 * What the Run button passes runFlagshipReport for the report, whichever
 * API it runs on: the reform's one changed parameter, compared with
 * current law in the report's region and year.
 */
function weeklyRunArguments(
  plan: WeeklyReformPlan
): Omit<RunFlagshipReportArgs, 'routes' | 'v2' | 'onRecordsCreated' | 'onV2RecordsCreated'> {
  const { definition } = plan;
  return {
    countryId: definition.countryId,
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
    year: Number(plan.year),
    ...(definition.region ? { region: definition.region } : {}),
    parameters: plan.parameters,
  };
}

/**
 * Submits a report through API v1 as the app does, follows its runs as the
 * report page does, and writes the national result (or its failure) to the
 * report. It runs on API v1's routes whatever routes app v3 uses by
 * default. A run the job stops waiting for is left as it is: it may still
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
      ...weeklyRunArguments(plan),
      routes: 'v1',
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

/** An API v2 report's run the job follows, and how often it reads it. */
interface ApiV2RunToFollow {
  countryId: string;
  reportId: string;
  runId: string;
  run: WeeklyRunOutcome['run'];
  intervalMs: number;
  /** When the report's first request was sent, for the outcome's seconds. */
  startedAt: number;
}

/**
 * Follows an API v2 report's run as app v3's report page does: reads the
 * report at that run through the app's route at once, then every
 * `intervalMs` while it calculates, outlasting MAX_FAILED_POLLS failed
 * reads in a row, as the app's polling does, for up to
 * WEEKLY_RUN_TIME_LIMIT_MS. `onRead` is given each report read.
 */
async function followApiV2Run(
  { countryId, reportId, runId, run: runName, intervalMs, startedAt }: ApiV2RunToFollow,
  { sleep, log, routeClient }: ApiV2WeeklyRunDependencies,
  onRead: (report: V2ReportItem) => void = () => undefined
): Promise<WeeklyRunOutcome> {
  const ids = { report: reportId, run: runId };
  const outcome = (status: WeeklyRunOutcome['status'], error?: string): WeeklyRunOutcome => {
    log(`API v2 ${runName} run: ${status}${error ? ` (${error})` : ''} (report ${reportId})`);
    return {
      api: 'v2',
      run: runName,
      status,
      ids,
      seconds: secondsSince(startedAt),
      ...(error ? { error } : {}),
    };
  };
  const followingSince = Date.now();
  let failedReads = 0;
  for (let firstRead = true; ; firstRead = false) {
    if (!firstRead) {
      await sleep(intervalMs);
    }
    let report: V2ReportItem;
    try {
      report = await fetchV2Report(countryId, reportId, { runId, client: routeClient });
      failedReads = 0;
    } catch (error) {
      failedReads += 1;
      if (failedReads > MAX_FAILED_POLLS) {
        return outcome('failed', errorMessageOf(error));
      }
      continue;
    }
    onRead(report);
    if (report.status === 'succeeded') {
      return outcome('succeeded');
    }
    if (report.status === 'failed') {
      return outcome('failed', report.run?.error_message || 'The API v2 run failed');
    }
    if (!isV2ReportRunning(report)) {
      return outcome('failed', `API v2 answered the run as ${report.status}`);
    }
    if (Date.now() - followingSince > WEEKLY_RUN_TIME_LIMIT_MS) {
      return outcome('timed out', TIME_LIMIT_MESSAGE);
    }
  }
}

/**
 * Submits a UK-wide report's local-area report as app v3 does, from the
 * national report as API v2 answered a read of it (submitV2LocalAreaReport),
 * and follows its run. Without that read there is nothing to submit it
 * from, so it fails.
 */
async function submitAndFollowLocalAreaReport(
  nationalReport: V2ReportItem | null,
  plan: WeeklyReformPlan,
  dependencies: ApiV2WeeklyRunDependencies,
  startedAt: number
): Promise<WeeklyRunOutcome> {
  const notSubmitted = (ids: Record<string, string>, error: string) => {
    dependencies.log(`API v2 local-area run: failed (${error})`);
    return notFollowed('v2', 'local areas', ids, startedAt, error);
  };
  if (!nationalReport) {
    return notSubmitted(
      {},
      'The national report could not be read, so its local-area report was not submitted'
    );
  }
  if (nationalReport.kind !== 'economy') {
    return notSubmitted(
      {},
      `API v2 answered the national report as a ${nationalReport.kind} report, so its local-area report was not submitted`
    );
  }
  let localAreaReport: Awaited<ReturnType<typeof submitV2LocalAreaReport>>;
  try {
    localAreaReport = await submitV2LocalAreaReport(nationalReport, dependencies.routeClient);
  } catch (error) {
    return notSubmitted({}, `The local-area report could not be created: ${errorMessageOf(error)}`);
  }
  const runId = localAreaReport.run?.id;
  if (!runId) {
    return notSubmitted(
      { report: localAreaReport.id },
      'API v2 answered the local-area report without a run'
    );
  }
  dependencies.log(`API v2: local-area report ${localAreaReport.id} created, run ${runId}`);
  return followApiV2Run(
    {
      countryId: plan.definition.countryId,
      reportId: localAreaReport.id,
      runId,
      run: 'local areas',
      intervalMs: V2_LOCAL_AREA_POLL_INTERVAL_MS,
      startedAt,
    },
    dependencies
  );
}

/**
 * Submits the same report through API v2 as app v3 does on API v2's
 * routes (runFlagshipReport with `routes: 'v2'`, through the app's route),
 * whatever routes app v3 uses by default, and follows its run as the
 * report page does. A UK-wide report's local-area report is submitted once
 * the national report has been read, and followed too.
 */
export async function submitApiV2WeeklyReport(
  plan: WeeklyReformPlan,
  dependencies: ApiV2WeeklyRunDependencies
): Promise<WeeklyRunOutcome[]> {
  const { definition } = plan;
  const startedAt = Date.now();
  const created: { records: V2FlagshipRunRecords | null } = { records: null };
  let reportId: string;
  try {
    // Without an account the run answers the report's own ID.
    reportId = await runFlagshipReport({
      ...weeklyRunArguments(plan),
      routes: 'v2',
      v2: {
        catalog: plan.catalog,
        regions: plan.regions,
        resolveParameterIds: async () => ({ [definition.parameterPath]: plan.parameterId }),
        client: dependencies.routeClient,
      },
      onV2RecordsCreated: (records) => {
        created.records = records;
      },
    });
  } catch (error) {
    return [
      notFollowed(
        'v2',
        'national',
        {},
        startedAt,
        `The report could not be created: ${errorMessageOf(error)}`
      ),
    ];
  }
  // A report saved only in this browser names its run in its link.
  const runId = created.records?.pathRunId;
  if (!runId) {
    return [
      notFollowed(
        'v2',
        'national',
        { report: reportId },
        startedAt,
        'API v2 answered the report without a run'
      ),
    ];
  }
  const reformPolicyId = created.records?.policies[0]?.id ?? 'not named';
  dependencies.log(
    `API v2: report ${reportId} created, run ${runId}, reform policy ${reformPolicyId} (rate ${plan.reformValue})`
  );

  // The national report as first read: what the local-area report is submitted from.
  let passNationalRead: (report: V2ReportItem | null) => void = () => undefined;
  const nationalRead = new Promise<V2ReportItem | null>((resolve) => {
    passNationalRead = resolve;
  });
  const national = followApiV2Run(
    {
      countryId: definition.countryId,
      reportId,
      runId,
      run: 'national',
      intervalMs: ECONOMY_POLL_MS,
      startedAt,
    },
    dependencies,
    passNationalRead
  ).finally(() => passNationalRead(null));
  const localAreas = definition.withLocalAreas
    ? nationalRead.then((nationalReport) =>
        submitAndFollowLocalAreaReport(nationalReport, plan, dependencies, startedAt)
      )
    : null;

  return Promise.all(localAreas ? [national, localAreas] : [national]);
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
