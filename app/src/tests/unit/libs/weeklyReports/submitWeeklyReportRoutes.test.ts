import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createPublicApiClient } from '@/api/publicApi/client';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { planWeeklyReform, submitApiV1WeeklyReport } from '@/libs/weeklyReports/submitWeeklyReport';
import { findWeeklyReport } from '@/libs/weeklyReports/weeklyReportPlan';
import {
  answerApiV1EconomyRuns,
  answerApiV1RecordRequests,
  answerCatalogRequests,
  createFakePolicyEngineServer,
  createRecordingSleep,
  FIRST_WEEK_SCHEDULED_RUN,
  NATIONAL_RUN_SUCCEEDS,
  UK_CURRENT_LAW_ID,
  V1_REFORM_POLICY_ID,
  type FakePolicyEngineServer,
} from '@/tests/fixtures/libs/weeklyReports/weeklyReportMocks';

// App v3 after the switch: its runs go through API v2's routes by default.
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const ROUTE_BASE_URL = 'http://localhost/api/policyengine';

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

describe('submitApiV1WeeklyReport once app v3 uses the v2 routes', () => {
  test('given V3_API_ROUTES is v2 then the API v1 report still goes through API v1 routes', async () => {
    // Given
    const definition = findWeeklyReport('uk');
    answerCatalogRequests(server, 'uk');
    const plan = await planWeeklyReform(
      definition,
      { date: FIRST_WEEK_SCHEDULED_RUN, extraSteps: null },
      createPublicApiClient({ baseUrl: ROUTE_BASE_URL })
    );
    answerApiV1RecordRequests(server, 'uk');
    answerApiV1EconomyRuns(server, 'uk', NATIONAL_RUN_SUCCEEDS);
    const { sleep } = createRecordingSleep();

    // When
    const outcomes = await submitApiV1WeeklyReport(plan, { sleep, log: vi.fn() });

    // Then
    expect({
      routes: V3_API_ROUTES,
      // After the plan's two catalog reads: the app's run requests on API v1.
      runRequests: server.requestLines().slice(2, 7),
      outcomes: outcomes.map(({ api, run, status }) => ({ api, run, status })),
    }).toEqual({
      routes: 'v2',
      runRequests: [
        'POST /api/policyengine/uk/policy',
        `GET /api/policyengine/uk/economy/${V1_REFORM_POLICY_ID}/over/${UK_CURRENT_LAW_ID}`,
        'POST /api/policyengine/uk/simulation',
        'POST /api/policyengine/uk/simulation',
        'POST /api/policyengine/uk/report',
      ],
      outcomes: [
        { api: 'v1', run: 'national', status: 'succeeded' },
        { api: 'v1', run: 'local areas', status: 'succeeded' },
      ],
    });
  });
});
