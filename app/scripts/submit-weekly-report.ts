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
 * - WEEKLY_REPORT_MANUAL_RUN_NUMBER: the workflow's run number for a run
 *   started by hand, which gives the reform a value no scheduled run uses;
 *   empty for a scheduled run.
 * - POLICYENGINE_API_AUTH0_DOMAIN, _AUDIENCE, _CLIENT_ID and _CLIENT_SECRET:
 *   the job's own Auth0 server client, for API v2 only.
 *
 * Every run writes new policies, simulations and reports to production and
 * starts production runs, so it is never a way to try something out. It
 * exits 1 when any run did not succeed, and appends its summary to
 * GITHUB_STEP_SUMMARY when that is set.
 *
 * Runs with vite-node, which resolves the app's `@/` imports and
 * `import.meta.env` as the app's own build does.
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
import { findWeeklyReport } from '../src/libs/weeklyReports/weeklyReportPlan';

/**
 * The production calculator, whose route the app's requests go through.
 * Named here rather than read from the build's settings, so a local `.env`
 * can never send the job somewhere else.
 */
const APP_ORIGIN = 'https://app.policyengine.org';

function log(message: string): void {
  console.info(`[${new Date().toISOString()}] ${message}`);
}

function manualRunNumberOf(text: string | undefined): number | null {
  const trimmed = text?.trim();
  if (!trimmed) {
    return null;
  }
  const runNumber = Number(trimmed);
  if (!Number.isInteger(runNumber) || runNumber < 1) {
    throw new Error('WEEKLY_REPORT_MANUAL_RUN_NUMBER must be a positive whole number');
  }
  return runNumber;
}

async function main(): Promise<number> {
  const definition = findWeeklyReport(process.env.WEEKLY_REPORT_ID ?? '');
  const api = process.env.WEEKLY_REPORT_API;
  if (api !== 'v1' && api !== 'v2') {
    throw new Error('WEEKLY_REPORT_API must be v1 or v2');
  }
  const manualRunNumber = manualRunNumberOf(process.env.WEEKLY_REPORT_MANUAL_RUN_NUMBER);
  // Read before any request, so a missing secret sends nothing.
  const serverCredential = api === 'v2' ? readServerCredential(process.env) : null;

  // The app's requests name its route by path, as a page on its origin does.
  const networkFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = fetchResolvingAgainst(APP_ORIGIN, networkFetch);
  const routeClient = createPublicApiClient({ baseUrl: new URL(BASE_URL, APP_ORIGIN).href });

  const plan = await planWeeklyReform(
    definition,
    { date: new Date(), manualRunNumber },
    routeClient
  );
  const manualRunNote = manualRunNumber === null ? '' : ` (manual run ${manualRunNumber})`;
  log(
    `${definition.title} through API ${api}: ${definition.parameterPath} ${plan.baselineValue} → ${plan.reformValue} in ${plan.year}${manualRunNote}`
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
