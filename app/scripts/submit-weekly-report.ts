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
 *   (unscheduledRunSteps). Without them the script refuses to run.
 *
 * Every run writes new policies, simulations and reports to production and
 * starts production runs, so it is never a way to try something out. It
 * exits 1 when any run did not succeed, and appends its summary to
 * GITHUB_STEP_SUMMARY when that is set.
 *
 * Runs with vite-node, which resolves the app's `@/` imports and runs in
 * Vite's development mode: it loads an `.env` file in app/, if there is
 * one (none is checked in), into the environment. The script names the
 * app's origin and the Public API itself, so no such file changes where it
 * sends requests; its check for GitHub Actions' variables guards against
 * running it by accident, and is no protection against such a file.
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
  weeklySetupFailureSummary,
  type WeeklyRunDependencies,
  type WeeklyRunOutcome,
} from '../src/libs/weeklyReports/submitWeeklyReport';
import { findWeeklyReport, unscheduledRunSteps } from '../src/libs/weeklyReports/weeklyReportPlan';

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

/** Prints the job's summary and adds it to the workflow run's page. */
async function writeSummary(summary: string): Promise<void> {
  console.info(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  }
}

async function main(): Promise<number> {
  let outcomes: WeeklyRunOutcome[];
  let summary: string;
  try {
    ({ outcomes, summary } = await submitWeeklyReport());
  } catch (error) {
    // Stopped before submitting: settings, the catalog or the parameter.
    await writeSummary(
      weeklySetupFailureSummary(
        process.env.WEEKLY_REPORT_ID ?? '',
        process.env.WEEKLY_REPORT_API ?? '',
        error
      )
    );
    return 1;
  }
  await writeSummary(summary);
  return outcomes.length > 0 && outcomes.every((outcome) => outcome.status === 'succeeded') ? 0 : 1;
}

/** Plans the report, submits it and follows its runs, and answers how each ended. */
async function submitWeeklyReport(): Promise<{ outcomes: WeeklyRunOutcome[]; summary: string }> {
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
  const extraSteps = unscheduledRunSteps({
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

  const plan = await planWeeklyReform(definition, { date: new Date(), extraSteps }, routeClient);
  const runNote = extraSteps === null ? '' : ` (${eventName} run, ${extraSteps} extra steps)`;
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

  return { outcomes, summary: weeklyReportSummary(definition, api, outcomes) };
}

main().then(
  (exitCode) => process.exit(exitCode),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
);
