import { vi } from 'vitest';
import { requestUrlOf } from '@/tests/fixtures/api/publicApiRouteMocks';

/** The Sunday run of the first report week (Wednesday 2 to Tuesday 8 December 2026). */
export const FIRST_WEEK_SCHEDULED_RUN = new Date('2026-12-06T18:17:00Z');
/** The Wednesday the first report week starts, at midnight UTC. */
export const FIRST_WEEK_START = new Date('2026-12-02T00:00:00Z');
/** The Monday after the first week's Sunday run, when a failed run might be run again. */
export const MONDAY_AFTER_FIRST_SCHEDULED_RUN = new Date('2026-12-07T09:00:00Z');
/** The last second of the first report week. */
export const FIRST_WEEK_LAST_MOMENT = new Date('2026-12-08T23:59:59Z');
/** The Wednesday the second report week starts. */
export const SECOND_WEEK_START = new Date('2026-12-09T00:00:00Z');
/** The Sunday run of the third report week. */
export const THIRD_WEEK_SCHEDULED_RUN = new Date('2026-12-20T18:17:00Z');
/** The last second before the first report week. */
export const BEFORE_FIRST_WEEK = new Date('2026-12-01T23:59:59Z');

export const UK_BASIC_RATE = 'gov.hmrc.income_tax.rates.uk[0].rate';
export const US_TOP_RATE = 'gov.irs.income.bracket.rates.7';
export const UK_BASIC_RATE_VALUE = 0.2;
export const US_TOP_RATE_VALUE = 0.37;

/** The UK basic rate one week's step and the scheduled run's extra step above current law. */
export const UK_FIRST_WEEK_REFORM_VALUE = 0.20010001;
/** The US top rate three weeks' steps and the scheduled run's extra step above current law. */
export const US_THIRD_WEEK_REFORM_VALUE = 0.37030001;
/** A Sunday in report week 50, when 50 weeks' steps alone would give round rates. */
export const FIFTIETH_WEEK_SCHEDULED_RUN = new Date('2027-11-14T18:17:00Z');
/** Round rates people also run, which week 50's steps alone would reach. */
export const ROUND_RATES = [0.205, 0.375];
/** A first-week run with one extra step: one week's step plus a hundred-millionth. */
export const UK_FIRST_WEEK_ONE_EXTRA_STEP_VALUE = 0.20010001;
/** The most extra steps an unscheduled run takes. */
export const MOST_UNSCHEDULED_RUN_STEPS = 9990;
/** A first-week run with the most extra steps: still below the second week's value. */
export const UK_FIRST_WEEK_MOST_EXTRA_STEPS_VALUE = 0.2001999;

export const SIMULATED_YEAR = '2026';
export const UK_CURRENT_LAW_ID = 1;
export const US_CURRENT_LAW_ID = 2;
export const CATALOG_PY_VERSION = '6.20.4';
export const UK_MODEL_ID = '4b89347d-d06c-5d25-99fc-c5b4cbba44cc';
export const US_MODEL_ID = 'a5401fe1-f8a7-5845-8dcd-a20fde001f12';
export const UK_BASIC_RATE_PARAMETER_ID = '2417a051-91a5-56bc-9012-8fdc5dea2ee1';
export const US_TOP_RATE_PARAMETER_ID = 'eedb53b7-31c9-5143-8c64-f8665279f582';

export const V1_REFORM_POLICY_ID = 9001;
export const V1_REPORT_ID = 77;
export const V1_SIMULATION_ID_BY_POLICY: Record<string, number> = {
  [String(UK_CURRENT_LAW_ID)]: 501,
  [String(US_CURRENT_LAW_ID)]: 601,
  [String(V1_REFORM_POLICY_ID)]: 502,
};

export const V2_POLICY_ID = '0b7c1f4e-8e2a-4d55-9d6b-2c1f3a4b5c6d';
export const V2_NATIONAL_REPORT_ID = '11111111-1111-4111-8111-111111111111';
export const V2_NATIONAL_RUN_ID = '22222222-2222-4222-8222-222222222222';
export const V2_LOCAL_AREA_REPORT_ID = '33333333-3333-4333-8333-333333333333';
export const V2_LOCAL_AREA_RUN_ID = '44444444-4444-4444-8444-444444444444';

export const PUBLIC_API_TEST_URL = 'https://public-api.test';
export const SERVER_TOKEN = 'server-token-for-tests';

export const NATIONAL_POLL_INTERVAL_MS = 1000;
export const LOCAL_AREA_POLL_INTERVAL_MS = 2000;
/** How far each wait moves the clock, so a run passes the job's 30-minute limit after a few polls. */
export const PAST_THE_TIME_LIMIT_MS = 10 * 60 * 1000;

export const NATIONAL_RESULT = { budget: { budgetary_impact: -1_000_000 } };
export const LOCAL_AREA_RESULT = {
  kind: 'local_areas',
  constituency_impact: { by_constituency: {} },
  local_authority_impact: { by_local_authority: {} },
};
export const API_V1_FAILURE_MESSAGE = 'The worker ran out of memory';
export const API_V2_FAILURE_MESSAGE = 'The simulation worker ran out of memory';
export const API_V2_UNAVAILABLE_MESSAGE = 'The simulation service is unavailable';

/**
 * API v2's 502 answer when it created the report but could not read it back:
 * it names the report and its run, to read rather than submit again.
 */
export function answerApiV2ReportCreatedButUnreadable(server: FakePolicyEngineServer): void {
  server.on(
    (request) =>
      request.url.origin === PUBLIC_API_TEST_URL && requestTo('POST', /^\/v2\/reports$/)(request),
    () =>
      jsonResponse(
        {
          status: 'error',
          message: 'The report was created but could not be read back',
          report_id: V2_NATIONAL_REPORT_ID,
          run_id: V2_NATIONAL_RUN_ID,
        },
        502
      )
  );
}

/** The load balancer's answer to a request without a credential it accepts. */
export function answerApiV2ReportCreationRefused(server: FakePolicyEngineServer): void {
  server.on(
    (request) =>
      request.url.origin === PUBLIC_API_TEST_URL && requestTo('POST', /^\/v2\/reports$/)(request),
    () => new Response('<!doctype html><title>403</title>403 Forbidden', { status: 403 })
  );
}

/** One request the fake server received. */
export interface RecordedRequest {
  method: string;
  url: URL;
  headers: Headers;
  body: any;
}

type Answer = (request: RecordedRequest) => Response;

interface FakeRoute {
  matches: (request: RecordedRequest) => boolean;
  answers: Answer[];
  answered: number;
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Whether a request is `method` on a path matching `pathPattern`. */
export function requestTo(method: string, pathPattern: RegExp) {
  return (request: RecordedRequest) =>
    request.method === method && pathPattern.test(request.url.pathname);
}

/**
 * A stand-in for app.policyengine.org's route and the Public API: each route
 * answers its requests in turn, repeating its last answer, and every request
 * is recorded in the order it arrived.
 */
export function createFakePolicyEngineServer() {
  const requests: RecordedRequest[] = [];
  const routes: FakeRoute[] = [];

  const fetchImplementation = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const asRequest = input instanceof Request ? input : null;
      const method = (init?.method ?? asRequest?.method ?? 'GET').toUpperCase();
      const headers = new Headers(init?.headers ?? asRequest?.headers);
      const bodyText =
        typeof init?.body === 'string'
          ? init.body
          : asRequest && method !== 'GET'
            ? await asRequest.clone().text()
            : '';
      const recorded: RecordedRequest = {
        method,
        url: requestUrlOf(input),
        headers,
        body: bodyText ? JSON.parse(bodyText) : undefined,
      };
      requests.push(recorded);
      const route = routes.find((candidate) => candidate.matches(recorded));
      if (!route) {
        return jsonResponse({ status: 'error', message: 'No such route in the test' }, 404);
      }
      const answer = route.answers[Math.min(route.answered, route.answers.length - 1)];
      route.answered += 1;
      return answer(recorded);
    }
  );

  return {
    fetch: fetchImplementation as unknown as typeof fetch,
    requests,
    /** Answers requests the predicate matches, in turn; the last answer repeats. */
    on(matches: (request: RecordedRequest) => boolean, ...answers: Answer[]) {
      routes.push({ matches, answers, answered: 0 });
    },
    /** The recorded requests as "METHOD path", for checking their order. */
    requestLines() {
      return requests.map((request) => `${request.method} ${request.url.pathname}`);
    },
  };
}

export type FakePolicyEngineServer = ReturnType<typeof createFakePolicyEngineServer>;

function ok(result: unknown): Answer {
  return () => jsonResponse({ status: 'ok', message: null, result });
}

/** The model catalog and the reform's parameter, as the app's route answers them. */
export function answerCatalogRequests(
  server: FakePolicyEngineServer,
  countryId: 'uk' | 'us'
): void {
  const uk = countryId === 'uk';
  server.on(
    requestTo('GET', /\/api\/policyengine\/v2\/model-catalog$/),
    ok({
      policyengine_version: CATALOG_PY_VERSION,
      model: { id: uk ? UK_MODEL_ID : US_MODEL_ID },
      model_version: { current_law_id: uk ? UK_CURRENT_LAW_ID : US_CURRENT_LAW_ID },
      entities: [],
      basic_inputs: [],
      regions: [],
      economy_options: { region: [], time_period: [], datasets: [] },
    })
  );
  server.on(
    requestTo('GET', /\/api\/policyengine\/v2\/model-catalog\/parameters$/),
    ok({
      parameters: [
        {
          id: uk ? UK_BASIC_RATE_PARAMETER_ID : US_TOP_RATE_PARAMETER_ID,
          name: uk ? UK_BASIC_RATE : US_TOP_RATE,
          label: uk ? 'Basic rate' : 'Top rate',
          description: null,
          unit: '/1',
          values: [
            {
              start_date: '2015-04-01T00:00:00Z',
              end_date: null,
              value: uk ? UK_BASIC_RATE_VALUE : US_TOP_RATE_VALUE,
            },
          ],
          economy: true,
          household: true,
        },
      ],
      node_labels: {},
      missing_names: [],
    })
  );
}

/** The catalog answering that the version does not have the reform's parameter. */
export function answerCatalogWithoutParameter(server: FakePolicyEngineServer): void {
  server.on(
    requestTo('GET', /\/api\/policyengine\/v2\/model-catalog$/),
    ok({
      policyengine_version: CATALOG_PY_VERSION,
      model: { id: UK_MODEL_ID },
      model_version: { current_law_id: UK_CURRENT_LAW_ID },
      entities: [],
      basic_inputs: [],
      regions: [],
      economy_options: { region: [], time_period: [], datasets: [] },
    })
  );
  server.on(
    requestTo('GET', /\/api\/policyengine\/v2\/model-catalog\/parameters$/),
    ok({ parameters: [], node_labels: {}, missing_names: [UK_BASIC_RATE] })
  );
}

const COMPUTING: Answer = () => jsonResponse({ status: 'computing', result: null });

function isBreakdown(request: RecordedRequest): boolean {
  return request.url.searchParams.get('breakdown') === 'local_areas';
}

/**
 * API v1's policy, simulation and report creation through the route, and the
 * report's write. Simulations echo the policy they were asked for.
 */
export function answerApiV1RecordRequests(
  server: FakePolicyEngineServer,
  countryId: 'uk' | 'us',
  /** Answers to the report's writes before the ones that succeed. */
  failedReportWrites: Answer[] = []
): void {
  if (failedReportWrites.length > 0) {
    let writesAnswered = 0;
    server.on(
      (request) =>
        requestTo('PATCH', new RegExp(`/api/policyengine/${countryId}/report$`))(request) &&
        writesAnswered < failedReportWrites.length,
      (request) => {
        const answer = failedReportWrites[writesAnswered];
        writesAnswered += 1;
        return answer(request);
      }
    );
  }
  server.on(requestTo('POST', new RegExp(`/api/policyengine/${countryId}/policy$`)), () =>
    jsonResponse({ status: 'ok', message: null, result: { policy_id: V1_REFORM_POLICY_ID } })
  );
  server.on(
    requestTo('POST', new RegExp(`/api/policyengine/${countryId}/simulation$`)),
    (request) =>
      jsonResponse({
        status: 'ok',
        message: null,
        result: {
          id: V1_SIMULATION_ID_BY_POLICY[String(request.body.policy_id)],
          country_id: countryId,
          api_version: '1.0.0',
          population_id: request.body.population_id,
          population_type: 'geography',
          policy_id: String(request.body.policy_id),
          status: 'pending',
          output: null,
        },
      })
  );
  server.on(requestTo('POST', new RegExp(`/api/policyengine/${countryId}/report$`)), (request) =>
    jsonResponse({
      status: 'ok',
      message: null,
      result: {
        id: V1_REPORT_ID,
        country_id: countryId,
        simulation_1_id: String(request.body.simulation_1_id),
        simulation_2_id: String(request.body.simulation_2_id),
        year: request.body.year,
        api_version: '1.0.0',
        status: 'pending',
        output: null,
      },
    })
  );
  server.on(requestTo('PATCH', new RegExp(`/api/policyengine/${countryId}/report$`)), (request) =>
    jsonResponse({
      status: 'ok',
      message: null,
      result: {
        id: V1_REPORT_ID,
        country_id: countryId,
        simulation_1_id: '1',
        simulation_2_id: '2',
        year: SIMULATED_YEAR,
        api_version: '1.0.0',
        status: request.body.status,
        output: null,
      },
    })
  );
}

/** API v1's economy runs: computing once, then finished as given. */
export function answerApiV1EconomyRuns(
  server: FakePolicyEngineServer,
  countryId: 'uk' | 'us',
  national: Answer,
  localAreas: Answer = () => jsonResponse({ status: 'ok', result: LOCAL_AREA_RESULT })
): void {
  const economyPath = new RegExp(`/api/policyengine/${countryId}/economy/\\d+/over/\\d+$`);
  server.on(
    (request) => requestTo('GET', economyPath)(request) && isBreakdown(request),
    COMPUTING,
    localAreas
  );
  // The run's first request (sent without waiting) and the first poll compute.
  server.on(
    (request) => requestTo('GET', economyPath)(request) && !isBreakdown(request),
    COMPUTING,
    COMPUTING,
    national
  );
}

export const NATIONAL_RUN_SUCCEEDS: Answer = () =>
  jsonResponse({ status: 'ok', result: NATIONAL_RESULT });
export const NATIONAL_RUN_FAILS: Answer = () =>
  jsonResponse({ status: 'error', result: null, error: API_V1_FAILURE_MESSAGE });
/** API v1's 502 answer naming a failed calculation it keeps for a while (failedCalculationOf). */
export const NATIONAL_RUN_STORED_FAILURE: Answer = () =>
  jsonResponse(
    { status: 'error', message: API_V1_FAILURE_MESSAGE, result: null, retry_after_seconds: 120 },
    502
  );
export const REPORT_WRITE_FAILS: Answer = () =>
  jsonResponse({ status: 'error', message: 'The database is busy' }, 500);
export const NATIONAL_RUN_KEEPS_COMPUTING: Answer = COMPUTING;

/** API v2's policy creation through the app's route. */
export function answerApiV2PolicyRequest(server: FakePolicyEngineServer): void {
  server.on(
    requestTo('POST', /\/api\/policyengine\/v2\/policies$/),
    ok({ item: { id: V2_POLICY_ID } })
  );
}

function v2ReportItem(reportId: string, runId: string, runStatus: string) {
  return {
    item: {
      id: reportId,
      kind: 'economy',
      status: runStatus,
      run: { id: runId, status: runStatus, error_message: null },
    },
  };
}

/** API v2's report creation and reads on the Public API: pending, running, then as given. */
export function answerApiV2ReportRequests(
  server: FakePolicyEngineServer,
  finalStatus: 'succeeded' | 'failed' | 'running' | 'unreadable' = 'succeeded'
): void {
  server.on(
    (request) =>
      request.url.origin === PUBLIC_API_TEST_URL && requestTo('POST', /^\/v2\/reports$/)(request),
    (request) =>
      jsonResponse(
        {
          status: 'ok',
          message: null,
          result:
            request.body.data_source === 'local_area_dataset'
              ? v2ReportItem(V2_LOCAL_AREA_REPORT_ID, V2_LOCAL_AREA_RUN_ID, 'pending')
              : v2ReportItem(V2_NATIONAL_REPORT_ID, V2_NATIONAL_RUN_ID, 'pending'),
        },
        201
      )
  );
  for (const [reportId, runId] of [
    [V2_NATIONAL_REPORT_ID, V2_NATIONAL_RUN_ID],
    [V2_LOCAL_AREA_REPORT_ID, V2_LOCAL_AREA_RUN_ID],
  ]) {
    server.on(
      (request) =>
        request.url.origin === PUBLIC_API_TEST_URL &&
        requestTo('GET', new RegExp(`^/v2/reports/${reportId}$`))(request),
      ...(finalStatus === 'unreadable' ? [] : [ok(v2ReportItem(reportId, runId, 'running'))]),
      finalStatus === 'succeeded'
        ? ok(v2ReportItem(reportId, runId, 'succeeded'))
        : finalStatus === 'running'
          ? ok(v2ReportItem(reportId, runId, 'running'))
          : finalStatus === 'unreadable'
            ? () => jsonResponse({ status: 'error', message: API_V2_UNAVAILABLE_MESSAGE }, 503)
            : ok({
                item: {
                  ...v2ReportItem(reportId, runId, 'failed').item,
                  run: { id: runId, status: 'failed', error_message: API_V2_FAILURE_MESSAGE },
                },
              })
    );
  }
}

/** A sleep that records each wait and moves the clock on by it (or by `advanceByMs`). */
export function createRecordingSleep(advanceByMs?: number) {
  const waits: number[] = [];
  const sleep = vi.fn(async (milliseconds: number) => {
    waits.push(milliseconds);
    vi.setSystemTime(Date.now() + (advanceByMs ?? milliseconds));
  });
  return { sleep, waits };
}

export const SERVER_CREDENTIAL_ENVIRONMENT = {
  POLICYENGINE_API_AUTH0_DOMAIN: 'policyengine-api.example.auth0.com',
  POLICYENGINE_API_AUTH0_AUDIENCE: 'https://api.example.org',
  POLICYENGINE_API_AUTH0_CLIENT_ID: 'weekly-report-client',
  POLICYENGINE_API_AUTH0_CLIENT_SECRET: 'weekly-report-secret',
};
