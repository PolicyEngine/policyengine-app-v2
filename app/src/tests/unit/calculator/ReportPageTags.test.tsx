import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { V2ReportItem } from '@/api/v2Reports';
import {
  V2_ECONOMY_REPORT_ID,
  V2_OTHER_REPORT_RUN_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2ItemEnvelope,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { householdReportItem } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { ASSOCIATION_IDS, sharedReportItem } from '@/tests/fixtures/api/v2UserMocks';
import ReportPage, {
  generateMetadata,
} from '../../../../../calculator-app/src/app/[countryId]/(workspace)/report/[userReportId]/page';
import { ReportLoader } from '../../../../../calculator-app/src/app/[countryId]/(workspace)/report/[userReportId]/ReportLoader';

const mocks = vi.hoisted(() => ({
  fetchFromServer: vi.fn<(request: ServerRequest) => Promise<Response>>(),
}));

vi.mock('../../../../../calculator-app/src/app/api/calculatorPublicApi', () => ({
  calculatorPublicApi: { fetchFromServer: mocks.fetchFromServer },
}));
// The page's browser-only part, which the server never draws.
vi.mock(
  '../../../../../calculator-app/src/app/[countryId]/(workspace)/report/[userReportId]/ReportLoader',
  () => ({ ReportLoader: () => null })
);

interface ServerRequest {
  path: string;
  query?: URLSearchParams;
}

const LINK = ASSOCIATION_IDS.REPORT;
const REPORT_NAME = 'CTC to $3,600';
const OWN_ORIGIN = 'http://localhost:3062';
const GONE_RUN_ID = '99999999-9999-4999-8999-999999999999';

const SHARED = sharedReportItem({
  name: REPORT_NAME,
  report_id: V2_ECONOMY_REPORT_ID,
  current_run_id: V2_REPORT_RUN_ID,
  legacy_report_id: null,
});

/** API v2 with one saved report, whose base report has these runs, by their IDs. */
function answerWith(
  runs: Record<string, V2ReportItem>,
  shared: ReturnType<typeof sharedReportItem> = SHARED
) {
  mocks.fetchFromServer.mockImplementation(async ({ path, query }) => {
    const item =
      path === `/v2/shared-reports/${LINK}`
        ? shared
        : path === `/v2/reports/${V2_ECONOMY_REPORT_ID}`
          ? runs[(query?.get('run_id') ?? '').toLowerCase()]
          : undefined;
    return item
      ? Response.json(v2ItemEnvelope(item))
      : Response.json(v2ErrorBody('Not found'), { status: 404 });
  });
}

const addressOf = (search: Record<string, string>, link: string = LINK) => ({
  params: Promise.resolve({ countryId: 'us', userReportId: link }),
  searchParams: Promise.resolve(search),
});

const requestsSent = () =>
  mocks.fetchFromServer.mock.calls.map(([{ path, query }]) => `${path}?${query ?? ''}`);

const pictureOf = (runId: string, chart: string) =>
  `${OWN_ORIGIN}/us/chart-picture/${V2_ECONOMY_REPORT_ID}/${runId}/${chart}`;

/** The tags of a chart's link, with its title and picture. */
const tagsOf = (title: string, picture: string) => ({
  title,
  openGraph: { title, images: [{ url: picture, width: 1200, height: 630 }] },
  twitter: { card: 'summary_large_image', title, images: [picture] },
});

describe("the report page's tags", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VERCEL_ENV', undefined);
    vi.stubEnv('PORT', '3062');
    answerWith({
      [V2_REPORT_RUN_ID]: v2EconomyReport(),
      [V2_OTHER_REPORT_RUN_ID]: v2EconomyReport({
        run: v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID }),
      }),
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test('given a link to a chart then the tags have its title and its picture, from one read of the report', async () => {
    const tags = await generateMetadata(
      addressOf({ tab: 'economy', chart: 'poverty_impact.deep.by-gender' })
    );

    expect(tags).toEqual(
      tagsOf(
        `Poverty impact: deep poverty, by gender: ${REPORT_NAME}`,
        pictureOf(V2_REPORT_RUN_ID, 'poverty_impact.deep.by-gender')
      )
    );
    expect(requestsSent()).toEqual([
      `/v2/shared-reports/${LINK}?country_id=us`,
      `/v2/reports/${V2_ECONOMY_REPORT_ID}?country_id=us&run_id=${V2_REPORT_RUN_ID}`,
    ]);
  });

  test('given a run in the link then the tags name that run’s picture', async () => {
    const tags = await generateMetadata(
      addressOf({ chart: 'winners_and_losers', run: V2_OTHER_REPORT_RUN_ID })
    );

    expect(tags).toEqual(
      tagsOf(
        `Winners and losers: ${REPORT_NAME}`,
        pictureOf(V2_OTHER_REPORT_RUN_ID, 'winners_and_losers')
      )
    );
  });

  test("given the link's run in capital letters then the picture has its one address", async () => {
    const tags = await generateMetadata(
      addressOf({ chart: 'winners_and_losers', run: V2_OTHER_REPORT_RUN_ID.toUpperCase() })
    );

    expect(tags.openGraph?.images).toEqual([
      expect.objectContaining({ url: pictureOf(V2_OTHER_REPORT_RUN_ID, 'winners_and_losers') }),
    ]);
  });

  test("given a run the report no longer has then the tags name the current run's picture and title", async () => {
    const tags = await generateMetadata(
      addressOf({ chart: 'winners_and_losers', run: GONE_RUN_ID })
    );

    expect(tags).toEqual(
      tagsOf(
        `Winners and losers: ${REPORT_NAME}`,
        pictureOf(V2_REPORT_RUN_ID, 'winners_and_losers')
      )
    );
  });

  test('given a year of a report over several years then the report is read for that year', async () => {
    answerWith({ [V2_REPORT_RUN_ID]: v2EconomyReport({ year: 2028 }) });

    const tags = await generateMetadata(addressOf({ chart: 'winners_and_losers.2028' }));

    expect(tags).toEqual(
      tagsOf(
        `Winners and losers: ${REPORT_NAME}`,
        pictureOf(V2_REPORT_RUN_ID, 'winners_and_losers.2028')
      )
    );
    expect(requestsSent()[1]).toBe(
      `/v2/reports/${V2_ECONOMY_REPORT_ID}?country_id=us&run_id=${V2_REPORT_RUN_ID}&year=2028`
    );
  });

  test('given a report with no name then the title is the chart’s alone', async () => {
    answerWith({ [V2_REPORT_RUN_ID]: v2EconomyReport() }, { ...SHARED, name: null });

    const tags = await generateMetadata(addressOf({ chart: 'winners_and_losers' }));

    expect(tags.title).toBe('Winners and losers');
  });

  test('given production then the picture’s address is on app.policyengine.org', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');

    const tags = await generateMetadata(addressOf({ chart: 'winners_and_losers' }));

    expect(tags.twitter?.images).toEqual([
      `https://app.policyengine.org/us/chart-picture/${V2_ECONOMY_REPORT_ID}/${V2_REPORT_RUN_ID}/winners_and_losers`,
    ]);
  });

  test('given no chart in the address then there are no tags and nothing is read', async () => {
    expect(await generateMetadata(addressOf({ tab: 'economy' }))).toEqual({});
    expect(requestsSent()).toEqual([]);
  });

  test('given an unknown chart then the page has no picture and opens as usual', async () => {
    const address = addressOf({ chart: 'no_such_chart' });

    expect(await generateMetadata(address)).toEqual({});
    expect(requestsSent()).toEqual([]);
    const page = (await ReportPage(address)) as ReactElement<{ userReportId: string }>;
    expect(page.type).toBe(ReportLoader);
    expect(page.props.userReportId).toBe(LINK);
  });

  test("given a variable the model doesn't have then there are no tags", async () => {
    mocks.fetchFromServer.mockImplementation(async ({ path }) =>
      Response.json(
        path === '/v2/variables'
          ? { status: 'ok', message: null, result: { items: [], has_more: false } }
          : v2ItemEnvelope(path === `/v2/shared-reports/${LINK}` ? SHARED : householdReportItem())
      )
    );
    const tagsFor = (variable: string) =>
      generateMetadata(
        addressOf({ chart: `household_result.earnings-variation.both.${variable}` })
      );

    expect(await tagsFor('no_such_variable')).toEqual({});
    expect(await tagsFor('household_net_income')).toHaveProperty('twitter.images');
  });

  test('given a preview deployment, which draws no pictures, then there are no tags', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');

    expect(await generateMetadata(addressOf({ chart: 'winners_and_losers' }))).toEqual({});
    expect(requestsSent()).toEqual([]);
  });

  test.each([
    ['a chart the report doesn’t have', 'budget_by_year.2026'],
    ['a chart of another country’s reports', 'winners_and_losers_by_wealth_decile'],
  ])('given %s then there are no tags', async (_what, chart) => {
    expect(await generateMetadata(addressOf({ chart }))).toEqual({});
  });

  test.each<[string, () => void]>([
    [
      'a link that opens no saved report',
      () => answerWith({ [V2_REPORT_RUN_ID]: v2EconomyReport() }, null as never),
    ],
    [
      'a saved report with no current run',
      () =>
        answerWith({ [V2_REPORT_RUN_ID]: v2EconomyReport() }, { ...SHARED, current_run_id: null }),
    ],
    [
      'a saved report that names only an API v1 report',
      () =>
        answerWith(
          { [V2_REPORT_RUN_ID]: v2EconomyReport() },
          { ...SHARED, report_id: null, current_run_id: null, legacy_report_id: 615 }
        ),
    ],
    [
      'a current run that hasn’t finished',
      () => answerWith({ [V2_REPORT_RUN_ID]: v2RunningEconomyReport() }),
    ],
    [
      'an answer that isn’t the report',
      () =>
        mocks.fetchFromServer.mockResolvedValue(
          Response.json(v2ErrorBody('Unavailable'), { status: 503 })
        ),
    ],
    [
      'API v2 out of reach',
      () => mocks.fetchFromServer.mockRejectedValue(new Error('unreachable')),
    ],
  ])('given %s then there are no tags and the page opens as usual', async (_what, arrange) => {
    arrange();

    expect(await generateMetadata(addressOf({ chart: 'winners_and_losers' }))).toEqual({});
  });
});
