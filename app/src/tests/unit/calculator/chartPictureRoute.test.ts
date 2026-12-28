import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { V2ReportItem } from '@/api/v2Reports';
import {
  V2_BUDGET_WINDOW_RUN_ID,
  V2_ECONOMY_REPORT_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2ErrorBody,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_CALCULATION_POLICYENGINE_VERSION } from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import {
  householdReportItem,
  V2_HOUSEHOLD_REPORT_IDS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  dynamic,
  generateStaticParams,
  GET,
  maxDuration,
} from '../../../../../calculator-app/src/app/[countryId]/(picture)/chart-picture/[reportId]/[runId]/[chart]/route';
import { ownOrigin } from '../../../../../calculator-app/src/app/ownOrigin';

const mocks = vi.hoisted(() => ({
  fetchFromServer: vi.fn<(request: ServerRequest) => Promise<Response>>(),
  launch: vi.fn(),
}));

vi.mock('../../../../../calculator-app/src/app/api/calculatorPublicApi', () => ({
  calculatorPublicApi: { fetchFromServer: mocks.fetchFromServer },
}));
vi.mock('playwright-core', () => ({ chromium: { launch: mocks.launch } }));

interface ServerRequest {
  path: string;
  query?: URLSearchParams;
}

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const WINDOW_REPORT = v2FinishedBudgetWindowReport();

/** A browser whose one page draws a card, with the error `alert` when it shows one. */
function browserDrawing({ alert = null }: { alert?: string | null } = {}) {
  const page = {
    route: vi.fn().mockResolvedValue(undefined),
    goto: vi.fn().mockResolvedValue({ ok: () => true, status: () => 200 }),
    waitForFunction: vi.fn().mockResolvedValue(undefined),
    evaluate: vi.fn().mockResolvedValue(alert),
    screenshot: vi.fn().mockResolvedValue(PNG),
    setDefaultTimeout: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
  };
  const browser = {
    newPage: vi.fn().mockResolvedValue(page),
    close: vi.fn().mockResolvedValue(undefined),
  };
  mocks.launch.mockResolvedValue(browser);
  return { browser, page };
}

const answerWith = (report: V2ReportItem | null, status = 404) =>
  mocks.fetchFromServer.mockImplementation(async () =>
    report
      ? Response.json(v2ItemEnvelope(report))
      : Response.json(v2ErrorBody('No such report'), { status })
  );

const read = (
  chart: string,
  { countryId = 'us', reportId = V2_ECONOMY_REPORT_ID, runId = V2_REPORT_RUN_ID } = {}
) =>
  GET(new Request('http://localhost:3062/'), {
    params: Promise.resolve({ countryId, reportId, runId, chart }),
  });

const requestsSent = () =>
  mocks.fetchFromServer.mock.calls.map(([{ path, query }]) => `${path}?${query ?? ''}`);

describe('GET /{country}/chart-picture/{base report ID}/{run ID}/{chart}', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VERCEL_ENV', undefined);
    vi.stubEnv('PORT', '3062');
    answerWith(v2EconomyReport());
    browserDrawing();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test('given a chart of a finished run then its picture is a PNG', async () => {
    const { browser, page } = browserDrawing();

    const response = await read('poverty_impact.deep.by-gender');

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG);
    expect(page.goto.mock.calls[0][0]).toBe(
      `http://localhost:3062/us/chart-picture-page/${V2_ECONOMY_REPORT_ID}/${V2_REPORT_RUN_ID}/poverty_impact.deep.by-gender`
    );
    expect(browser.newPage).toHaveBeenCalledWith(
      expect.objectContaining({ viewport: { width: 800, height: 420 }, deviceScaleFactor: 1.5 })
    );
    expect(browser.close).toHaveBeenCalledTimes(1);
    expect(requestsSent()).toEqual([
      `/v2/reports/${V2_ECONOMY_REPORT_ID}?country_id=us&run_id=${V2_REPORT_RUN_ID}`,
    ]);
  });

  test('given the address then Next.js stores each picture, and draws none while the app is built', () => {
    expect(dynamic).toBe('force-static');
    expect(maxDuration).toBe(60);
    expect(generateStaticParams()).toEqual([]);
  });

  test('given an unknown chart then 404 and nothing is read', async () => {
    expect((await read('no_such_chart')).status).toBe(404);
    expect(requestsSent()).toEqual([]);
    expect(mocks.launch).not.toHaveBeenCalled();
  });

  test("given a chart the report doesn't have then 404 and no browser starts", async () => {
    expect((await read('winners_and_losers_by_wealth_decile')).status).toBe(404);
    expect((await read('budget_by_year.2026')).status).toBe(404);
    expect(mocks.launch).not.toHaveBeenCalled();
  });

  test.each([
    ['a report or a run that doesn’t exist', 404],
    ['a year of a report that has only one', 422],
  ])('given %s then 404 and no browser starts', async (_what, status) => {
    answerWith(null, status);

    expect((await read('winners_and_losers.2027')).status).toBe(404);
    expect(mocks.launch).not.toHaveBeenCalled();
  });

  test.each([
    ['a report', { reportId: 'not-an-id' }],
    ['a run', { runId: '../../reports' }],
    ['a country', { countryId: 'ca' }],
    ['a report, in capital letters', { reportId: V2_ECONOMY_REPORT_ID.toUpperCase() }],
    ['a run, in capital letters', { runId: V2_REPORT_RUN_ID.toUpperCase() }],
  ])("given an address that can't name %s then 404 and nothing is read", async (_what, wrong) => {
    expect((await read('winners_and_losers', wrong)).status).toBe(404);
    expect(requestsSent()).toEqual([]);
    expect(mocks.launch).not.toHaveBeenCalled();
  });

  test("given a run that hasn't finished then the picture's address throws", async () => {
    answerWith(v2RunningEconomyReport());

    await expect(read('winners_and_losers')).rejects.toThrow();
    expect(mocks.launch).not.toHaveBeenCalled();
  });

  test('given API v2 fails then the address throws, so its answer isn’t stored', async () => {
    answerWith(null, 503);

    await expect(read('winners_and_losers')).rejects.toThrow();
    expect(mocks.launch).not.toHaveBeenCalled();
  });

  test('given a card that shows an error then the address throws and the browser closes', async () => {
    const { browser, page } = browserDrawing({ alert: 'Could not load the household' });

    await expect(read('winners_and_losers')).rejects.toThrow('Could not load the household');
    expect(page.screenshot).not.toHaveBeenCalled();
    expect(browser.close).toHaveBeenCalledTimes(1);
  });

  test('given two pictures at once then the second waits for the first', async () => {
    const { page } = browserDrawing();
    let finishFirst!: (picture: Uint8Array) => void;
    page.screenshot.mockReturnValueOnce(
      new Promise((resolve) => {
        finishFirst = resolve;
      })
    );

    const first = read('winners_and_losers');
    await vi.waitFor(() => expect(page.screenshot).toHaveBeenCalledTimes(1));
    const second = read('inequality_impact');
    await vi.waitFor(() => expect(requestsSent()).toHaveLength(2));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mocks.launch).toHaveBeenCalledTimes(1);

    finishFirst(PNG);
    expect((await first).status).toBe(200);
    expect((await second).status).toBe(200);
    expect(mocks.launch).toHaveBeenCalledTimes(2);
  });

  test('given a picture that waited for another until its own time was over then it throws and no browser starts', async () => {
    const { page } = browserDrawing();
    let finishFirst!: (picture: Uint8Array) => void;
    page.screenshot.mockReturnValueOnce(
      new Promise((resolve) => {
        finishFirst = resolve;
      })
    );
    const first = read('winners_and_losers');
    await vi.waitFor(() => expect(page.screenshot).toHaveBeenCalledTimes(1));
    const second = read('inequality_impact');
    await vi.waitFor(() => expect(requestsSent()).toHaveLength(2));

    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + maxDuration * 1000);
    finishFirst(PNG);

    expect((await first).status).toBe(200);
    await expect(second).rejects.toThrow('in time');
    expect(mocks.launch).toHaveBeenCalledTimes(1);
    clock.mockRestore();
  });

  test('given a browser that hangs then its address throws in time, and the next picture is taken', async () => {
    const { browser, page } = browserDrawing();
    page.evaluate.mockReturnValueOnce(new Promise(() => {}));
    browser.close.mockReturnValueOnce(new Promise(() => {}));
    vi.useFakeTimers();
    const failure = vi.fn();
    void read('winners_and_losers').catch(failure);

    await vi.advanceTimersByTimeAsync(maxDuration * 1000 - 1);
    vi.useRealTimers();

    expect(failure).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('in time') })
    );
    expect((await read('inequality_impact')).status).toBe(200);
  });

  test('given a browser to start then it has less time than the address has to answer', async () => {
    await read('winners_and_losers');

    const { timeout } = mocks.launch.mock.calls[0][0];
    expect(timeout).toBeGreaterThan(0);
    expect(timeout).toBeLessThan(maxDuration * 1000);
  });

  test("given a household's variable across earnings then it is drawn only when the model has it", async () => {
    const household = {
      reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
      runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
    };
    const pages: Record<string, string[]> = {
      '0': ['income_tax_before_credits', 'state_income_tax'],
      '500': ['income_tax'],
    };
    mocks.fetchFromServer.mockImplementation(async ({ path, query }) => {
      const offset = query?.get('offset') ?? '0';
      return path === '/v2/variables'
        ? Response.json({
            status: 'ok',
            message: null,
            result: { items: pages[offset].map((name) => ({ name })), has_more: offset === '0' },
          })
        : Response.json(v2ItemEnvelope(householdReportItem()));
    });

    expect((await read('household_result.earnings-variation.both.income', household)).status).toBe(
      404
    );
    expect(mocks.launch).not.toHaveBeenCalled();
    expect(
      (await read('household_result.earnings-variation.both.income_tax', household)).status
    ).toBe(200);
    expect(requestsSent().at(-1)).toBe(
      `/v2/variables?country_id=us&search=income_tax&limit=500&offset=500&policyengine_version=${V2_CALCULATION_POLICYENGINE_VERSION}`
    );

    // Every report's chart of net income is drawn without asking.
    mocks.fetchFromServer.mockClear();
    await read('household_result.earnings-variation.both.household_net_income', household);
    expect(requestsSent()).toHaveLength(1);
  });

  test("given a year of a report over several years then that year is read, and the budget's own card reads them all", async () => {
    answerWith(v2EconomyReport({ id: WINDOW_REPORT.id, year: 2027 }));
    const window = { reportId: WINDOW_REPORT.id, runId: V2_BUDGET_WINDOW_RUN_ID };
    expect((await read('winners_and_losers.2027', window)).status).toBe(200);

    answerWith(WINDOW_REPORT);
    expect((await read('budget_by_year.2027', window)).status).toBe(200);

    const path = `/v2/reports/${WINDOW_REPORT.id}?country_id=us&run_id=${V2_BUDGET_WINDOW_RUN_ID}`;
    expect(requestsSent()).toEqual([`${path}&year=2027`, path]);
  });

  test('given a preview deployment then 404 and no browser starts', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');

    expect((await read('winners_and_losers')).status).toBe(404);
    expect(mocks.launch).not.toHaveBeenCalled();
  });

  test.each([
    ['production', '3000', 'https://app.policyengine.org'],
    ['development', '3001', 'http://localhost:3001'],
    [undefined, '3062', 'http://localhost:3062'],
    [undefined, undefined, 'http://localhost:3000'],
    ['preview', '3000', null],
  ])(
    'given VERCEL_ENV %s and PORT %s then the app’s own address is %s',
    (environment, port, origin) => {
      vi.stubEnv('VERCEL_ENV', environment);
      vi.stubEnv('PORT', port);

      expect(ownOrigin()).toBe(origin);
    }
  );
});
