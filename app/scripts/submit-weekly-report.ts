/**
 * Submits one weekly scheduled report and follows its runs to the end
 * (src/libs/weeklyReports). .github/workflows/weekly-scheduled-reports.yml
 * runs it once for each report and API:
 *
 *   WEEKLY_REPORT_ID=uk WEEKLY_REPORT_API=v1 bun run weekly-report
 *
 * - WEEKLY_REPORT_ID: uk, us, california, utah or rhode-island.
 * - WEEKLY_REPORT_API: v1 (as the app sends it, through app.policyengine.org's
 *   route) or v2 (API v2's report routes on the Public API).
 * - POLICYENGINE_API_AUTH0_DOMAIN, _AUDIENCE, _CLIENT_ID and _CLIENT_SECRET:
 *   the job's own Auth0 server client, for API v2 only.
 * - GITHUB_EVENT_NAME, GITHUB_RUN_NUMBER and GITHUB_RUN_ATTEMPT, which
 *   GitHub Actions sets: any run but a scheduled run's first attempt (a
 *   run started by hand, or a re-run) gets a reform value of its own
 *   (unscheduledRunSeed). Without them the script refuses to run.
 *
 * Every run writes new policies, simulations and reports to production and
 * starts production runs, so it is never a way to try something out. It
 * exits 1 when any run did not succeed, and appends its summary to
 * GITHUB_STEP_SUMMARY when that is set.
 *
 * Runs with vite-node, which resolves the app's `@/` imports and gives
 * `import.meta.env` the values a development build has: Vite's own, and
 * any `VITE_*` in an `.env` file in app/ (none is checked in). The script
 * names the app's origin and the Public API itself, so no such value
 * changes where it sends requests.
 */
import { appendFile } from 'node:fs/promises';
import {
  createAccessTokenProvider,
  PRODUCTION_PUBLIC_API_URL,
} from '@policyengine/public-api-forwarding';
import { createPublicApiClient } from '../src/api/publicApi/client';
import { BASE_URL } from '../src/constants';
import {
  fetchResolvingAgainst,
  planWeeklyReform,
  readServerCredential,
  submitApiV1WeeklyReport,
  submitApiV2WeeklyReport,
  weeklyReportSummary,
  type WeeklyRunDependencies,
  type WeeklyRunOutcome,
} from '../src/libs/weeklyReports/submitWeeklyReport';
import { findWeeklyReport, unscheduledRunSeed } from '../src/libs/weeklyReports/weeklyReportPlan';

/**
 * The production calculator, whose route the app's requests go through.
 * Named here rather than read from the build's settings, so a local `.env`
 * can never send the job somewhere else.
 */
const APP_ORIGIN = 'https://app.policyengine.org';

function log(message: string): void {
  console.info(`[${new Date().toISOString()}] ${message}`);
}

/** A positive whole number GitHub Actions sets, or a refusal to run without it. */
function workflowRunNumber(variableName: string): number {
  const value = Number(process.env[variableName]);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(
      `${variableName} is not set: the weekly report job runs in GitHub Actions only`
    );
  }
  return value;
}

async function main(): Promise<number> {
  const definition = findWeeklyReport(process.env.WEEKLY_REPORT_ID ?? '');
  const api = process.env.WEEKLY_REPORT_API;
  if (api !== 'v1' && api !== 'v2') {
    throw new Error('WEEKLY_REPORT_API must be v1 or v2');
  }
  const eventName = process.env.GITHUB_EVENT_NAME;
  if (!eventName) {
    throw new Error(
      'GITHUB_EVENT_NAME is not set: the weekly report job runs in GitHub Actions only'
    );
  }
  const unscheduledSeed = unscheduledRunSeed({
    eventName,
    runNumber: workflowRunNumber('GITHUB_RUN_NUMBER'),
    runAttempt: workflowRunNumber('GITHUB_RUN_ATTEMPT'),
  });
  // Read before any request, so a missing secret sends nothing.
  const serverCredential = api === 'v2' ? readServerCredential(process.env) : null;

  // The app's requests name its route by path, as a page on its origin does.
  const networkFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = fetchResolvingAgainst(APP_ORIGIN, networkFetch);
  const routeClient = createPublicApiClient({ baseUrl: new URL(BASE_URL, APP_ORIGIN).href });

  const plan = await planWeeklyReform(
    definition,
    { date: new Date(), unscheduledSeed },
    routeClient
  );
  const runNote = unscheduledSeed === null ? '' : ` (${eventName} run, seed ${unscheduledSeed})`;
  log(
    `${definition.title} through API ${api}: ${definition.parameterPath} ${plan.baselineValue} → ${plan.reformValue} in ${plan.year}${runNote}`
  );

  const dependencies: WeeklyRunDependencies = {
    sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    log,
  };
  let outcomes: WeeklyRunOutcome[];
  if (api === 'v1') {
    outcomes = await submitApiV1WeeklyReport(plan, dependencies);
  } else {
    const credential = serverCredential!;
    const accessTokenFor = createAccessTokenProvider({
      sharedStore: null,
      fetchImplementation: networkFetch,
      now: Date.now,
      logger: console,
    });
    outcomes = await submitApiV2WeeklyReport(plan, {
      ...dependencies,
      routeClient,
      publicApiBaseUrl: PRODUCTION_PUBLIC_API_URL,
      getServerToken: () => accessTokenFor(credential),
    });
  }

  const summary = weeklyReportSummary(definition, api, outcomes);
  console.info(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  }
  return outcomes.length > 0 && outcomes.every((outcome) => outcome.status === 'succeeded') ? 0 : 1;
}

main().then(
  (exitCode) => process.exit(exitCode),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
);
