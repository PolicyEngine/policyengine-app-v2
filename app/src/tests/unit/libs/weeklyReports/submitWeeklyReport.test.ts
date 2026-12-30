import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createPublicApiClient } from '@/api/publicApi/client';
import {
  planWeeklyReform,
  submitApiV2WeeklyReport,
  weeklyReportSummary,
  weeklySetupFailureSummary,
  type WeeklyReformPlan,
} from '@/libs/weeklyReports/submitWeeklyReport';
import { findWeeklyReport } from '@/libs/weeklyReports/weeklyReportPlan';
import {
  answerApiV2PolicyRequest,
  answerApiV2ReportCreatedButUnreadable,
  answerApiV2ReportCreationRefused,
  answerApiV2ReportRequests,
  answerCatalogRequests,
  answerCatalogWithoutParameter,
  API_V2_FAILURE_MESSAGE,
  API_V2_POLL_INTERVAL_MS,
  API_V2_REFUSAL_MESSAGE,
  API_V2_UNAVAILABLE_MESSAGE,
  API_V2_UNREADABLE_MESSAGE,
  CATALOG_PY_VERSION,
  CATALOG_REGIONS,
  createFakePolicyEngineServer,
  createRecordingSleep,
  FIRST_WEEK_SCHEDULED_RUN,
  PAST_THE_TIME_LIMIT_MS,
  SIMULATED_YEAR,
  UK_BASIC_RATE,
  UK_BASIC_RATE_PARAMETER_ID,
  UK_BASIC_RATE_VALUE,
  UK_CURRENT_LAW_ID,
  UK_FIRST_WEEK_REFORM_VALUE,
  UK_MODEL_ID,
  US_TOP_RATE,
  V2_LOCAL_AREA_REPORT_ID,
  V2_LOCAL_AREA_RUN_ID,
  V2_NATIONAL_REPORT_ID,
  V2_NATIONAL_RUN_ID,
  V2_POLICY_ID,
  type FakePolicyEngineServer,
} from '@/tests/fixtures/libs/weeklyReports/weeklyReportMocks';

const ROUTE_BASE_URL = 'http://localhost/api/policyengine';
/** API v2's report routes as the app's route forwards them. */
const ROUTE_REPORTS_PREFIX = '/api/policyengine/v2/reports';

let server: FakePolicyEngineServer;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FIRST_WEEK_SCHEDULED_RUN);
  server = createFakePolicyEngineServer();
  vi.stubGlobal('fetch', server.fetch);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function planFor(reportName: string): Promise<WeeklyReformPlan> {
  const definition = findWeeklyReport(reportName);
  answerCatalogRequests(server, definition.countryId);
  return planWeeklyReform(
    definition,
    { date: FIRST_WEEK_SCHEDULED_RUN, extraSteps: null },
    createPublicApiClient({ baseUrl: ROUTE_BASE_URL })
  );
}

function requestsAfterPlanning() {
  // The catalog and the parameter are the plan's two requests.
  return server.requests.slice(2);
}

describe('planWeeklyReform', () => {
  test('given the UK report then it reads current law, the catalog and the parameter through the app route', async () => {
    // When
    const plan = await planFor('uk');

    // Then
    expect({
      requests: server.requestLines(),
      currentLawId: plan.currentLawId,
      catalog: plan.catalog,
      parameterId: plan.parameterId,
      baselineValue: plan.baselineValue,
      reformValue: plan.reformValue,
      year: plan.year,
      regions: plan.regions,
    }).toEqual({
      requests: [
        'GET /api/policyengine/v2/model-catalog',
        'GET /api/policyengine/v2/model-catalog/parameters',
      ],
      currentLawId: UK_CURRENT_LAW_ID,
      catalog: { policyengineVersion: CATALOG_PY_VERSION, taxBenefitModelId: UK_MODEL_ID },
      parameterId: UK_BASIC_RATE_PARAMETER_ID,
      baselineValue: UK_BASIC_RATE_VALUE,
      reformValue: UK_FIRST_WEEK_REFORM_VALUE,
      year: SIMULATED_YEAR,
      regions: CATALOG_REGIONS.uk,
    });
  });

  test('given a catalog version without the parameter then it throws naming it', async () => {
    // Given
    answerCatalogWithoutParameter(server);

    // When
    const planning = planWeeklyReform(
      findWeeklyReport('uk'),
      { date: FIRST_WEEK_SCHEDULED_RUN, extraSteps: null },
      createPublicApiClient({ baseUrl: ROUTE_BASE_URL })
    );

    // Then
    await expect(planning).rejects.toThrow(
      `The catalog version ${CATALOG_PY_VERSION} has no parameter ${UK_BASIC_RATE}`
    );
  });
});

describe('submitApiV2WeeklyReport', () => {
  function apiV2Dependencies(sleep: (milliseconds: number) => Promise<void>) {
    return {
      sleep,
      log: vi.fn(),
      routeClient: createPublicApiClient({ baseUrl: ROUTE_BASE_URL }),
    };
  }

  /** The job's report requests through the app's route, as "METHOD path?query". */
  function reportRequestsThroughRoute(method: string) {
    return server.requests
      .filter(
        (request) =>
          request.method === method && request.url.pathname.startsWith(ROUTE_REPORTS_PREFIX)
      )
      .map((request) => ({
        path: `${request.url.pathname}${request.url.search}`,
        authorization: request.headers.get('Authorization'),
        body: request.body,
      }));
  }

  test('given the UK report then it creates the API v2 policy through the app route', async () => {
    // Given
    const plan = await planFor('uk');
    answerApiV2PolicyRequest(server);
    answerApiV2ReportRequests(server);
    const { sleep } = createRecordingSleep();

    // When
    await submitApiV2WeeklyReport(plan, apiV2Dependencies(sleep));

    // Then
    const policyRequest = requestsAfterPlanning().at(0);
    expect({
      line: policyRequest && `${policyRequest.method} ${policyRequest.url.pathname}`,
      body: policyRequest?.body,
    }).toEqual({
      line: 'POST /api/policyengine/v2/policies',
      body: {
        country_id: 'uk',
        tax_benefit_model_id: UK_MODEL_ID,
        parameter_values: [
          {
            parameter_id: UK_BASIC_RATE_PARAMETER_ID,
            value: UK_FIRST_WEEK_REFORM_VALUE,
            start_date: `${SIMULATED_YEAR}-01-01T00:00:00Z`,
            end_date: '2100-12-31T00:00:00Z',
          },
        ],
      },
    });
  });

  test('given the UK report then it submits the report and its local-area report through the app route as the app does', async () => {
    // Given
    const plan = await planFor('uk');
    answerApiV2PolicyRequest(server);
    answerApiV2ReportRequests(server);
    const { sleep } = createRecordingSleep();

    // When
    await submitApiV2WeeklyReport(plan, apiV2Dependencies(sleep));

    // Then
    const nationalReport = {
      kind: 'economy',
      country_id: 'uk',
      year: Number(SIMULATED_YEAR),
      region_code: 'uk',
      baseline: {},
      reform: { policy_id: V2_POLICY_ID },
      include_cliffs: false,
    };
    expect(reportRequestsThroughRoute('POST')).toEqual([
      { path: `${ROUTE_REPORTS_PREFIX}?country_id=uk`, authorization: null, body: nationalReport },
      {
        path: `${ROUTE_REPORTS_PREFIX}?country_id=uk`,
        authorization: null,
        body: { ...nationalReport, data_source: 'local_area_dataset' },
      },
    ]);
  });

  test('given the UK report then it reads each report through the app route every 3 seconds until it succeeds', async () => {
    // Given
    const plan = await planFor('uk');
    answerApiV2PolicyRequest(server);
    answerApiV2ReportRequests(server);
    const { sleep, waits } = createRecordingSleep();

    // When
    const outcomes = await submitApiV2WeeklyReport(plan, apiV2Dependencies(sleep));

    // Then
    const reads = reportRequestsThroughRoute('GET').map((request) => request.path);
    expect({
      reads: [...new Set(reads)].sort(),
      waits,
      // Each outcome whole but for its timing: the job has one API, so none names it.
      outcomes: outcomes.map(({ seconds, ...outcome }) => outcome),
    }).toEqual({
      reads: [
        `${ROUTE_REPORTS_PREFIX}/${V2_NATIONAL_REPORT_ID}?country_id=uk&run_id=${V2_NATIONAL_RUN_ID}`,
        `${ROUTE_REPORTS_PREFIX}/${V2_LOCAL_AREA_REPORT_ID}?country_id=uk&run_id=${V2_LOCAL_AREA_RUN_ID}`,
      ].sort(),
      waits: [API_V2_POLL_INTERVAL_MS, API_V2_POLL_INTERVAL_MS],
      outcomes: [
        {
          run: 'national',
          status: 'succeeded',
          ids: { report: V2_NATIONAL_REPORT_ID, run: V2_NATIONAL_RUN_ID },
        },
        {
          run: 'local areas',
          status: 'succeeded',
          ids: { report: V2_LOCAL_AREA_REPORT_ID, run: V2_LOCAL_AREA_RUN_ID },
        },
      ],
    });
  });

  test('given the UK report then every request names the route by its full address', async () => {
    // Given
    const plan = await planFor('uk');
    answerApiV2PolicyRequest(server);
    answerApiV2ReportRequests(server);
    const { sleep } = createRecordingSleep();

    // When
    await submitApiV2WeeklyReport(plan, apiV2Dependencies(sleep));

    // Then
    // The job runs outside a browser, with no page to resolve a path against.
    const requestedAddresses = vi
      .mocked(server.fetch)
      .mock.calls.map(([input]) =>
        typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      );
    expect({
      requests: requestedAddresses.length,
      outsideTheRoute: requestedAddresses.filter(
        (address) => !address.startsWith(`${ROUTE_BASE_URL}/`)
      ),
    }).toEqual({ requests: server.requests.length, outsideTheRoute: [] });
  });

  test('given a state report then it submits one report for the state', async () => {
    // Given
    const plan = await planFor('rhode-island');
    answerApiV2PolicyRequest(server);
    answerApiV2ReportRequests(server);
    const { sleep } = createRecordingSleep();

    // When
    const outcomes = await submitApiV2WeeklyReport(plan, apiV2Dependencies(sleep));

    // Then
    expect({
      regions: reportRequestsThroughRoute('POST').map((request) => request.body.region_code),
      runs: outcomes.map((outcome) => outcome.run),
    }).toEqual({ regions: ['state/ri'], runs: ['national'] });
  });

  test('given the run fails then the outcome fails with the API v2 error', async () => {
    // Given
    const plan = await planFor('us');
    answerApiV2PolicyRequest(server);
    answerApiV2ReportRequests(server, 'failed');
    const { sleep } = createRecordingSleep();

    // When
    const outcomes = await submitApiV2WeeklyReport(plan, apiV2Dependencies(sleep));

    // Then
    expect(outcomes.map(({ status, error }) => ({ status, error }))).toEqual([
      { status: 'failed', error: API_V2_FAILURE_MESSAGE },
    ]);
  });

  test('given the run is still running past the time limit then it times out', async () => {
    // Given
    const plan = await planFor('us');
    answerApiV2PolicyRequest(server);
    answerApiV2ReportRequests(server, 'running');
    const { sleep } = createRecordingSleep(PAST_THE_TIME_LIMIT_MS);

    // When
    const outcomes = await submitApiV2WeeklyReport(plan, apiV2Dependencies(sleep));

    // Then
    expect(outcomes.map((outcome) => outcome.status)).toEqual(['timed out']);
  });

  test('given API v2 created the report but could not read it back then the report fails as the app treats it', async () => {
    // Given
    const plan = await planFor('us');
    answerApiV2PolicyRequest(server);
    answerApiV2ReportCreatedButUnreadable(server);
    const { sleep } = createRecordingSleep();

    // When
    const outcomes = await submitApiV2WeeklyReport(plan, apiV2Dependencies(sleep));

    // Then
    expect({
      creations: reportRequestsThroughRoute('POST').length,
      reads: reportRequestsThroughRoute('GET').length,
      outcomes: outcomes.map(({ status, ids, error }) => ({ status, ids, error })),
    }).toEqual({
      creations: 1,
      reads: 0,
      outcomes: [
        {
          status: 'failed',
          ids: {},
          error: `The report could not be created: ${API_V2_UNREADABLE_MESSAGE}`,
        },
      ],
    });
  });

  test('given API v2 refuses the report then the outcome fails with its reason', async () => {
    // Given
    const plan = await planFor('us');
    answerApiV2PolicyRequest(server);
    answerApiV2ReportCreationRefused(server);
    const { sleep } = createRecordingSleep();

    // When
    const outcomes = await submitApiV2WeeklyReport(plan, apiV2Dependencies(sleep));

    // Then
    expect(outcomes.map(({ status, error }) => ({ status, error }))).toEqual([
      { status: 'failed', error: `The report could not be created: ${API_V2_REFUSAL_MESSAGE}` },
    ]);
  });

  test('given four failed reads in a row then the run fails, after waiting between them', async () => {
    // Given
    const plan = await planFor('us');
    answerApiV2PolicyRequest(server);
    answerApiV2ReportRequests(server, 'unreadable');
    const { sleep, waits } = createRecordingSleep();

    // When
    const outcomes = await submitApiV2WeeklyReport(plan, apiV2Dependencies(sleep));

    // Then
    expect({
      reads: reportRequestsThroughRoute('GET').length,
      waits,
      status: outcomes.at(0)?.status,
      error: outcomes.at(0)?.error,
    }).toEqual({
      reads: 4,
      waits: [API_V2_POLL_INTERVAL_MS, API_V2_POLL_INTERVAL_MS, API_V2_POLL_INTERVAL_MS],
      status: 'failed',
      error: API_V2_UNAVAILABLE_MESSAGE,
    });
  });

  test('given the UK report cannot be read then its local-area report is not submitted and fails', async () => {
    // Given
    const plan = await planFor('uk');
    answerApiV2PolicyRequest(server);
    answerApiV2ReportRequests(server, 'unreadable');
    const { sleep } = createRecordingSleep();

    // When
    const outcomes = await submitApiV2WeeklyReport(plan, apiV2Dependencies(sleep));

    // Then
    expect({
      creations: reportRequestsThroughRoute('POST').map((request) => request.body.data_source),
      outcomes: outcomes.map(({ run, status, error }) => ({ run, status, error })),
    }).toEqual({
      creations: [undefined],
      outcomes: [
        { run: 'national', status: 'failed', error: API_V2_UNAVAILABLE_MESSAGE },
        {
          run: 'local areas',
          status: 'failed',
          error:
            'The national report could not be read, so its local-area report was not submitted',
        },
      ],
    });
  });
});

describe('weeklySetupFailureSummary', () => {
  test('given the job stops before submitting then the summary says so with the error, naming no API', () => {
    // When
    const summary = weeklySetupFailureSummary(
      'utah',
      new Error(`The catalog version ${CATALOG_PY_VERSION} has no parameter ${US_TOP_RATE}`)
    );

    // Then
    expect(summary).toBe(
      [
        '### Weekly scheduled report: utah',
        '',
        `The job stopped before submitting the report: The catalog version ${CATALOG_PY_VERSION} has no parameter ${US_TOP_RATE}`,
        '',
      ].join('\n')
    );
  });
});

describe('weeklyReportSummary', () => {
  test('given a failed run then the summary names it with its error', () => {
    // When
    const summary = weeklyReportSummary(findWeeklyReport('utah'), [
      {
        run: 'national',
        status: 'failed',
        ids: { report: V2_NATIONAL_REPORT_ID, run: V2_NATIONAL_RUN_ID },
        seconds: 42,
        error: API_V2_FAILURE_MESSAGE,
      },
    ]);

    // Then
    expect(summary).toContain(
      `| national | failed | 42 | report ${V2_NATIONAL_REPORT_ID}, run ${V2_NATIONAL_RUN_ID} | ${API_V2_FAILURE_MESSAGE} |`
    );
  });

  test('given a report then the summary heading names the report and no API', () => {
    // When
    const summary = weeklyReportSummary(findWeeklyReport('utah'), [
      {
        run: 'national',
        status: 'succeeded',
        ids: { report: V2_NATIONAL_REPORT_ID, run: V2_NATIONAL_RUN_ID },
        seconds: 42,
      },
    ]);

    // Then
    expect(summary.split('\n')[0]).toBe('### Weekly scheduled report: Utah');
  });
});
