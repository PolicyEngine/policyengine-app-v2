import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createPublicApiClient } from '@/api/publicApi/client';
import {
  fetchResolvingAgainst,
  planWeeklyReform,
  readServerCredential,
  submitApiV1WeeklyReport,
  submitApiV2WeeklyReport,
  weeklyReportSummary,
  weeklySetupFailureSummary,
  type WeeklyReformPlan,
} from '@/libs/weeklyReports/submitWeeklyReport';
import { findWeeklyReport } from '@/libs/weeklyReports/weeklyReportPlan';
import {
  answerApiV1EconomyRuns,
  answerApiV1RecordRequests,
  answerApiV2PolicyRequest,
  answerApiV2ReportCreatedButUnreadable,
  answerApiV2ReportCreationRefused,
  answerApiV2ReportRequests,
  answerCatalogRequests,
  answerCatalogWithoutParameter,
  API_V1_FAILURE_MESSAGE,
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
  LOCAL_AREA_POLL_INTERVAL_MS,
  NATIONAL_POLL_INTERVAL_MS,
  NATIONAL_RESULT,
  NATIONAL_RUN_FAILS,
  NATIONAL_RUN_KEEPS_COMPUTING,
  NATIONAL_RUN_STORED_FAILURE,
  NATIONAL_RUN_SUCCEEDS,
  PAST_THE_TIME_LIMIT_MS,
  PUBLIC_API_TEST_URL,
  REPORT_WRITE_FAILS,
  SERVER_CREDENTIAL_ENVIRONMENT,
  SERVER_TOKEN,
  SIMULATED_YEAR,
  UK_BASIC_RATE,
  UK_BASIC_RATE_PARAMETER_ID,
  UK_BASIC_RATE_VALUE,
  UK_CURRENT_LAW_ID,
  UK_FIRST_WEEK_REFORM_VALUE,
  UK_MODEL_ID,
  US_CURRENT_LAW_ID,
  V1_REFORM_POLICY_ID,
  V1_REPORT_ID,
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

describe('submitApiV1WeeklyReport', () => {
  test('given the UK report then it sends the app run requests in the app order', async () => {
    // Given
    const plan = await planFor('uk');
    answerApiV1RecordRequests(server, 'uk');
    answerApiV1EconomyRuns(server, 'uk', NATIONAL_RUN_SUCCEEDS);
    const { sleep } = createRecordingSleep();

    // When
    await submitApiV1WeeklyReport(plan, { sleep, log: vi.fn() });

    // Then
    expect(
      requestsAfterPlanning()
        .slice(0, 5)
        .map((request) => `${request.method} ${request.url.pathname}`)
    ).toEqual([
      'POST /api/policyengine/uk/policy',
      `GET /api/policyengine/uk/economy/${V1_REFORM_POLICY_ID}/over/${UK_CURRENT_LAW_ID}`,
      'POST /api/policyengine/uk/simulation',
      'POST /api/policyengine/uk/simulation',
      'POST /api/policyengine/uk/report',
    ]);
  });

  test('given the UK report then the reform policy sets the week value from the simulated year on', async () => {
    // Given
    const plan = await planFor('uk');
    answerApiV1RecordRequests(server, 'uk');
    answerApiV1EconomyRuns(server, 'uk', NATIONAL_RUN_SUCCEEDS);
    const { sleep } = createRecordingSleep();

    // When
    await submitApiV1WeeklyReport(plan, { sleep, log: vi.fn() });

    // Then
    expect(requestsAfterPlanning().at(0)?.body).toEqual({
      data: {
        [UK_BASIC_RATE]: { [`${SIMULATED_YEAR}-01-01.2100-12-31`]: UK_FIRST_WEEK_REFORM_VALUE },
      },
    });
  });

  test('given the UK report then it polls the national run every second and the local-area run every 2 seconds', async () => {
    // Given
    const plan = await planFor('uk');
    answerApiV1RecordRequests(server, 'uk');
    answerApiV1EconomyRuns(server, 'uk', NATIONAL_RUN_SUCCEEDS);
    const { sleep, waits } = createRecordingSleep();

    // When
    await submitApiV1WeeklyReport(plan, { sleep, log: vi.fn() });

    // Then
    const breakdownQueries = requestsAfterPlanning()
      .filter((request) => request.url.searchParams.get('breakdown') === 'local_areas')
      .map((request) => Object.fromEntries(request.url.searchParams));
    expect({ waits: [...waits].sort(), breakdownQuery: breakdownQueries[0] }).toEqual({
      waits: [NATIONAL_POLL_INTERVAL_MS, LOCAL_AREA_POLL_INTERVAL_MS],
      breakdownQuery: { region: 'uk', time_period: SIMULATED_YEAR, breakdown: 'local_areas' },
    });
  });

  test('given the national run finishes then it writes the result to the report as the page does', async () => {
    // Given
    const plan = await planFor('uk');
    answerApiV1RecordRequests(server, 'uk');
    answerApiV1EconomyRuns(server, 'uk', NATIONAL_RUN_SUCCEEDS);
    const { sleep } = createRecordingSleep();

    // When
    const outcomes = await submitApiV1WeeklyReport(plan, { sleep, log: vi.fn() });

    // Then
    const reportWrites = server.requests.filter((request) => request.method === 'PATCH');
    expect({
      writes: reportWrites.map((request) => ({
        id: request.body.id,
        status: request.body.status,
        // The app sends the output as JSON text (convertReportOutputToJson).
        output: request.body.output && JSON.parse(request.body.output),
      })),
      outcomes: outcomes.map(({ api, run, status }) => ({ api, run, status })),
    }).toEqual({
      writes: [{ id: V1_REPORT_ID, status: 'complete', output: NATIONAL_RESULT }],
      outcomes: [
        { api: 'v1', run: 'national', status: 'succeeded' },
        { api: 'v1', run: 'local areas', status: 'succeeded' },
      ],
    });
  });

  test('given a state report then it runs the state with no local-area run', async () => {
    // Given
    const plan = await planFor('california');
    answerApiV1RecordRequests(server, 'us');
    answerApiV1EconomyRuns(server, 'us', NATIONAL_RUN_SUCCEEDS);
    const { sleep } = createRecordingSleep();

    // When
    const outcomes = await submitApiV1WeeklyReport(plan, { sleep, log: vi.fn() });

    // Then
    const economyRequests = requestsAfterPlanning().filter((request) =>
      request.url.pathname.includes('/economy/')
    );
    const simulationPopulations = requestsAfterPlanning()
      .filter((request) => request.url.pathname.endsWith('/simulation'))
      .map((request) => request.body.population_id);
    expect({
      economyPath: economyRequests.at(0)?.url.pathname,
      regions: [
        ...new Set(economyRequests.map((request) => request.url.searchParams.get('region'))),
      ],
      breakdowns: economyRequests.filter((request) => request.url.searchParams.has('breakdown'))
        .length,
      simulationPopulations,
      runs: outcomes.map((outcome) => outcome.run),
    }).toEqual({
      economyPath: `/api/policyengine/us/economy/${V1_REFORM_POLICY_ID}/over/${US_CURRENT_LAW_ID}`,
      regions: ['state/ca'],
      breakdowns: 0,
      simulationPopulations: ['state/ca', 'state/ca'],
      runs: ['national'],
    });
  });

  test('given the national run fails then the outcome fails and the report is marked failed as the page does', async () => {
    // Given
    const plan = await planFor('us');
    answerApiV1RecordRequests(server, 'us');
    answerApiV1EconomyRuns(server, 'us', NATIONAL_RUN_FAILS);
    const { sleep } = createRecordingSleep();

    // When
    const outcomes = await submitApiV1WeeklyReport(plan, { sleep, log: vi.fn() });

    // Then
    const reportWrite = server.requests.find((request) => request.method === 'PATCH');
    expect({
      outcome: { status: outcomes.at(0)?.status, error: outcomes.at(0)?.error },
      write: reportWrite?.body,
    }).toEqual({
      outcome: { status: 'failed', error: API_V1_FAILURE_MESSAGE },
      write: {
        id: V1_REPORT_ID,
        status: 'error',
        output: null,
        error_message: `[SOCIETY_WIDE_CALC_ERROR] ${API_V1_FAILURE_MESSAGE}`,
      },
    });
  });

  test('given API v1 answers with a failure it keeps then the run fails at once as the page does', async () => {
    // Given
    const plan = await planFor('us');
    answerApiV1RecordRequests(server, 'us');
    answerApiV1EconomyRuns(server, 'us', NATIONAL_RUN_STORED_FAILURE);
    const { sleep } = createRecordingSleep();

    // When
    const outcomes = await submitApiV1WeeklyReport(plan, { sleep, log: vi.fn() });

    // Then
    const nationalRequests = server.requests.filter(
      (request) => request.method === 'GET' && request.url.pathname.includes('/economy/')
    );
    const reportWrite = server.requests.find((request) => request.method === 'PATCH');
    expect({
      // The request sent without waiting, the poll that computes, and the failure.
      nationalRequests: nationalRequests.length,
      status: outcomes.at(0)?.status,
      errorCode: String(reportWrite?.body.error_message).split(' ')[0],
    }).toEqual({ nationalRequests: 3, status: 'failed', errorCode: '[SOCIETY_WIDE_CALC_FAILED]' });
  });

  test('given the report write fails once then it writes again as the page does', async () => {
    // Given
    const plan = await planFor('us');
    answerApiV1RecordRequests(server, 'us', [REPORT_WRITE_FAILS]);
    answerApiV1EconomyRuns(server, 'us', NATIONAL_RUN_SUCCEEDS);
    const { sleep } = createRecordingSleep();

    // When
    const outcomes = await submitApiV1WeeklyReport(plan, { sleep, log: vi.fn() });

    // Then
    expect({
      writes: server.requests.filter((request) => request.method === 'PATCH').length,
      status: outcomes.at(0)?.status,
    }).toEqual({ writes: 2, status: 'succeeded' });
  });

  test('given the national run computes past the time limit then it times out and writes nothing', async () => {
    // Given
    const plan = await planFor('us');
    answerApiV1RecordRequests(server, 'us');
    answerApiV1EconomyRuns(server, 'us', NATIONAL_RUN_KEEPS_COMPUTING);
    const { sleep } = createRecordingSleep(PAST_THE_TIME_LIMIT_MS);

    // When
    const outcomes = await submitApiV1WeeklyReport(plan, { sleep, log: vi.fn() });

    // Then
    expect({
      status: outcomes.at(0)?.status,
      writes: server.requests.filter((request) => request.method === 'PATCH').length,
    }).toEqual({ status: 'timed out', writes: 0 });
  });
});

describe('submitApiV2WeeklyReport', () => {
  function apiV2Dependencies(sleep: (milliseconds: number) => Promise<void>) {
    return {
      sleep,
      log: vi.fn(),
      routeClient: createPublicApiClient({ baseUrl: ROUTE_BASE_URL }),
      publicApiBaseUrl: PUBLIC_API_TEST_URL,
      getServerToken: async () => SERVER_TOKEN,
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
      outcomes: outcomes.map(({ api, run, status, ids }) => ({ api, run, status, ids })),
    }).toEqual({
      reads: [
        `${ROUTE_REPORTS_PREFIX}/${V2_NATIONAL_REPORT_ID}?country_id=uk&run_id=${V2_NATIONAL_RUN_ID}`,
        `${ROUTE_REPORTS_PREFIX}/${V2_LOCAL_AREA_REPORT_ID}?country_id=uk&run_id=${V2_LOCAL_AREA_RUN_ID}`,
      ].sort(),
      waits: [API_V2_POLL_INTERVAL_MS, API_V2_POLL_INTERVAL_MS],
      outcomes: [
        {
          api: 'v2',
          run: 'national',
          status: 'succeeded',
          ids: { report: V2_NATIONAL_REPORT_ID, run: V2_NATIONAL_RUN_ID },
        },
        {
          api: 'v2',
          run: 'local areas',
          status: 'succeeded',
          ids: { report: V2_LOCAL_AREA_REPORT_ID, run: V2_LOCAL_AREA_RUN_ID },
        },
      ],
    });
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
          error: 'The national report could not be read, so its local-area report was not submitted',
        },
      ],
    });
  });
});

describe('readServerCredential', () => {
  test('given the four variables then it answers the server credential', () => {
    // Then
    expect(readServerCredential(SERVER_CREDENTIAL_ENVIRONMENT)).toEqual({
      tokenEndpointHost: SERVER_CREDENTIAL_ENVIRONMENT.POLICYENGINE_API_AUTH0_DOMAIN,
      audience: SERVER_CREDENTIAL_ENVIRONMENT.POLICYENGINE_API_AUTH0_AUDIENCE,
      clientId: SERVER_CREDENTIAL_ENVIRONMENT.POLICYENGINE_API_AUTH0_CLIENT_ID,
      clientSecret: SERVER_CREDENTIAL_ENVIRONMENT.POLICYENGINE_API_AUTH0_CLIENT_SECRET,
    });
  });

  test('given the domain as an https address then it answers its host name', () => {
    // Then
    expect(
      readServerCredential({
        ...SERVER_CREDENTIAL_ENVIRONMENT,
        POLICYENGINE_API_AUTH0_DOMAIN: 'https://policyengine-api.example.auth0.com/',
      }).tokenEndpointHost
    ).toBe('policyengine-api.example.auth0.com');
  });

  test('given a missing variable then it throws naming it', () => {
    // Then
    expect(() =>
      readServerCredential({
        ...SERVER_CREDENTIAL_ENVIRONMENT,
        POLICYENGINE_API_AUTH0_CLIENT_SECRET: '',
      })
    ).toThrow('API v2 reports need POLICYENGINE_API_AUTH0_CLIENT_SECRET');
  });
});

describe('fetchResolvingAgainst', () => {
  test('given a path then it requests it on the app origin, and an absolute address as it is', async () => {
    // Given
    const fetchImplementation = vi.fn(async () => new Response('{}'));
    const resolvingFetch = fetchResolvingAgainst(
      'https://app.example.org',
      fetchImplementation as unknown as typeof fetch
    );

    // When
    await resolvingFetch('/api/policyengine/uk/policy', { method: 'POST' });
    await resolvingFetch('https://other.example.org/v2/reports');

    // Then
    expect(fetchImplementation.mock.calls.map((call) => String((call as unknown[])[0]))).toEqual([
      'https://app.example.org/api/policyengine/uk/policy',
      'https://other.example.org/v2/reports',
    ]);
  });
});

describe('weeklySetupFailureSummary', () => {
  test('given the job stops before submitting then the summary says so with the error', () => {
    // When
    const summary = weeklySetupFailureSummary(
      'utah',
      'v2',
      new Error('API v2 reports need POLICYENGINE_API_AUTH0_CLIENT_SECRET')
    );

    // Then
    expect(summary).toBe(
      [
        '### Weekly scheduled report: utah (API v2)',
        '',
        'The job stopped before submitting the report: API v2 reports need POLICYENGINE_API_AUTH0_CLIENT_SECRET',
        '',
      ].join('\n')
    );
  });
});

describe('weeklyReportSummary', () => {
  test('given a failed run then the summary names it with its error', () => {
    // When
    const summary = weeklyReportSummary(findWeeklyReport('utah'), 'v2', [
      {
        api: 'v2',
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
});
