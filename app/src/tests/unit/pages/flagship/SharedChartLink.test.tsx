import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { OUTPUT_CARD_TITLES } from '@/libs/flagship/outputCards';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import {
  catalogVariablesEnvelope,
  VARIABLES_PATH,
} from '@/tests/fixtures/api/publicApi/catalogVariablesMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
  type RouteHandler,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
  V2_ECONOMY_REPORT_ID,
  V2_OTHER_REPORT_RUN_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  householdReportItem,
  V2_HOUSEHOLD_REPORT_IDS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { ASSOCIATION_IDS, sharedReportItem } from '@/tests/fixtures/api/v2UserMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import {
  STORED_V2_HOUSEHOLD_ID,
  storedV2Household,
  US_SINGLE_PARENT_V2_BODY,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import {
  budgetWindowPageRoutes,
  reportPath,
  sharedReportPath,
  V2_REPORT_PAGE_ROUTES,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';

/**
 * "Share" on a report's charts, and the report opened from a chart's link:
 * the report's own link, with the chart's tab (`?tab=`) and the chart with
 * its switches and year (`&chart=`).
 */

vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useStartCalculationOnLoad', () => ({
  useStartCalculationOnLoad: () => undefined,
}));

vi.mock('@/components/flagship/CalibrationMatches', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/CalibrationMatches')>()),
  useCalibrationMatches: () => null,
}));

vi.mock('@/components/flagship/ValidationPanel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/ValidationPanel')>()),
  useModelTrackRecord: () => null,
}));

/** The saved report's link: its user-report association's ID. */
const LINK = ASSOCIATION_IDS.REPORT;
const REPORT_NAME = 'CTC to $3,600';
const SHARE = { name: 'Share' };

/** The saved report naming `reportId` at `runId`, and the report's own routes. */
function savedReportRoutes(
  reportId: string,
  runId: string,
  reportRoutes: Record<string, RouteHandler>
): Record<string, RouteHandler> {
  return {
    ...V2_REPORT_PAGE_ROUTES,
    ...reportRoutes,
    [VARIABLES_PATH]: () => jsonResponse(catalogVariablesEnvelope()),
    [sharedReportPath(LINK)]: () =>
      jsonResponse(
        v2ItemEnvelope(
          sharedReportItem({
            name: REPORT_NAME,
            report_id: reportId,
            current_run_id: runId,
            legacy_report_id: null,
          })
        )
      ),
  };
}

/** An economy report for California in 2026, whose other run is not its current one. */
const ECONOMY_ROUTES = savedReportRoutes(V2_ECONOMY_REPORT_ID, V2_REPORT_RUN_ID, {
  [reportPath(V2_ECONOMY_REPORT_ID)]: (url) =>
    jsonResponse(
      v2ItemEnvelope(
        v2EconomyReport({
          run: v2EconomyRun({ id: url.searchParams.get('run_id') ?? V2_REPORT_RUN_ID }),
        })
      )
    ),
});

/** A report over 2026 to 2028. */
const WINDOW_ROUTES = savedReportRoutes(
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
  budgetWindowPageRoutes(v2FinishedBudgetWindowReport)
);

/** A household report, with a reform or without one. */
const householdRoutes = (reform: boolean) =>
  savedReportRoutes(V2_HOUSEHOLD_REPORT_IDS.REPORT, V2_HOUSEHOLD_REPORT_IDS.RUN, {
    [reportPath(V2_HOUSEHOLD_REPORT_IDS.REPORT)]: () =>
      jsonResponse(v2ItemEnvelope(householdReportItem('succeeded', { reform }))),
    [`/v2/households/${STORED_V2_HOUSEHOLD_ID}`]: () =>
      jsonResponse(
        v2ItemEnvelope(storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data))
      ),
  });

function renderReport(
  search: string,
  // Signed out, where people have accounts. Without a session, reports are
  // saved only in this browser.
  { link = LINK, auth = makeAuthValue() }: { link?: string; auth?: AuthContextValue | null } = {}
) {
  const page = (
    <QueryClientProvider client={testQueryClient()}>
      <LocationProvider value={{ pathname: `/us/report/${link}`, search }}>
        <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
          <FlagshipReportPage userReportId={link} />
        </NavigationProvider>
      </LocationProvider>
    </QueryClientProvider>
  );
  render(auth ? <AuthTestProvider value={auth}>{page}</AuthTestProvider> : page);
}

/** The card with this title, once the report shows it. */
async function cardTitled(title: string): Promise<HTMLElement> {
  const card = (await screen.findByText(title)).closest('section');
  if (!card) {
    throw new Error(`"${title}" is in no card`);
  }
  return card;
}

/** The link that the open panel posts, read from its email. */
function postedLink(): string {
  const email = new URL(screen.getByRole<HTMLAnchorElement>('link', { name: 'Email' }).href);
  return email.searchParams.get('body')!;
}

const isSelected = (tab: HTMLElement) => tab.getAttribute('aria-selected') === 'true';

describe('sharing a chart of a report', () => {
  const revealed: Element[] = [];
  let scrollIntoView: MockInstance;

  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    forgetComparisonReports();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
    revealed.length = 0;
    scrollIntoView = vi
      .spyOn(window.HTMLElement.prototype, 'scrollIntoView')
      .mockImplementation(function (this: HTMLElement) {
        revealed.push(this);
      });
  });

  afterEach(() => {
    scrollIntoView.mockRestore();
    vi.unstubAllGlobals();
  });

  test('given a reader who is signed out then every chart of the report has "Share"', async () => {
    // Given
    const fetchStub = stubPublicApiFetch(ECONOMY_ROUTES);

    // When
    renderReport('?tab=economy');

    // Then
    for (const title of [
      OUTPUT_CARD_TITLES.budgetary_impact,
      OUTPUT_CARD_TITLES.income_change_by_decile,
      OUTPUT_CARD_TITLES.winners_and_losers,
      OUTPUT_CARD_TITLES.poverty_impact,
      OUTPUT_CARD_TITLES.inequality_impact,
    ]) {
      expect(within(await cardTitled(title)).getAllByLabelText('Share')).toHaveLength(1);
    }
    // No request says who is reading.
    const credentials = fetchStub.mock.calls.map(
      ([input]) => input instanceof Request && input.headers.get('Authorization')
    );
    expect(credentials.filter(Boolean)).toEqual([]);
    // The first page drawn here also loads its parts, which takes seconds on a busy computer.
  }, 20_000);

  test("given a link to a chart then its tab, switches and year are the link's", async () => {
    // Given
    stubPublicApiFetch(WINDOW_ROUTES);

    // When
    renderReport('?tab=economy&chart=poverty_impact.deep.by-gender.2027');

    // Then
    const card = await cardTitled(OUTPUT_CARD_TITLES.poverty_impact);
    expect(isSelected(screen.getByRole('tab', { name: 'Economic impacts' }))).toBe(true);
    expect(isSelected(screen.getByRole('tab', { name: /^2027/ }))).toBe(true);
    expect(isSelected(within(card).getByRole('tab', { name: 'Deep poverty' }))).toBe(true);
    expect(isSelected(within(card).getByRole('tab', { name: 'By gender' }))).toBe(true);
    await waitFor(() => expect(revealed).toEqual([card]));
  });

  test("given a link to the budget window then it scrolls there once the linked year's charts are above it", async () => {
    // Given
    let answerYear!: () => void;
    const yearAsked = new Promise<void>((resolve) => {
      answerYear = resolve;
    });
    const windowPath = reportPath(V2_BUDGET_WINDOW_REPORT_ID);
    stubPublicApiFetch({
      ...WINDOW_ROUTES,
      [windowPath]: async (url, request) => {
        if (url.searchParams.get('year') === '2028') {
          await yearAsked;
        }
        return WINDOW_ROUTES[windowPath](url, request);
      },
    });
    renderReport('?tab=economy&chart=budget_by_year.2028');
    const card = await screen.findByText(OUTPUT_CARD_TITLES.budget_by_year);
    expect(revealed).toEqual([]);

    // When
    answerYear();

    // Then
    await waitFor(() => expect(revealed).toHaveLength(1));
    expect(revealed[0]).toContainElement(card);
    expect(screen.getByText(OUTPUT_CARD_TITLES.poverty_impact)).toBeInTheDocument();
  });

  test('given a link to the budget window at a year that can’t be read then it still scrolls there', async () => {
    // Given
    const windowPath = reportPath(V2_BUDGET_WINDOW_REPORT_ID);
    stubPublicApiFetch({
      ...WINDOW_ROUTES,
      [windowPath]: (url, request) =>
        url.searchParams.get('year') === '2028'
          ? jsonResponse(v2ErrorBody('No such year'), 404)
          : WINDOW_ROUTES[windowPath](url, request),
    });

    // When
    renderReport('?tab=economy&chart=budget_by_year.2028');

    // Then
    expect(await screen.findByText('Could not load 2028')).toBeInTheDocument();
    await waitFor(() => expect(revealed).toHaveLength(1));
    expect(revealed[0]).toContainElement(screen.getByText(OUTPUT_CARD_TITLES.budget_by_year));
  });

  test('given the reader opens another year than the link’s then the page doesn’t scroll', async () => {
    // Given
    const user = userEvent.setup();
    const windowPath = reportPath(V2_BUDGET_WINDOW_REPORT_ID);
    stubPublicApiFetch({
      ...WINDOW_ROUTES,
      [windowPath]: (url, request) =>
        url.searchParams.get('year') === '2028'
          ? new Promise<Response>(() => {})
          : WINDOW_ROUTES[windowPath](url, request),
    });
    renderReport('?tab=economy&chart=budget_by_year.2028');
    await screen.findByText(OUTPUT_CARD_TITLES.budget_by_year);

    // When
    await user.click(screen.getByRole('tab', { name: /^2027/ }));

    // Then
    expect(await screen.findByText(OUTPUT_CARD_TITLES.poverty_impact)).toBeInTheDocument();
    expect(revealed).toEqual([]);
  });

  test('given the reader comes back to the link’s year from another then the page doesn’t scroll', async () => {
    // Given
    const user = userEvent.setup();
    const windowPath = reportPath(V2_BUDGET_WINDOW_REPORT_ID);
    let answerLinkedYear = () => {};
    const linkedYearAnswered = new Promise<void>((resolve) => {
      answerLinkedYear = resolve;
    });
    stubPublicApiFetch({
      ...WINDOW_ROUTES,
      [windowPath]: async (url, request) => {
        if (url.searchParams.get('year') === '2028') {
          await linkedYearAnswered;
        }
        return WINDOW_ROUTES[windowPath](url, request);
      },
    });
    renderReport('?tab=economy&chart=budget_by_year.2028');
    await screen.findByText(OUTPUT_CARD_TITLES.budget_by_year);
    await user.click(screen.getByRole('tab', { name: /^2027/ }));
    await screen.findByText(OUTPUT_CARD_TITLES.poverty_impact);

    // When
    await user.click(screen.getByRole('tab', { name: /^2028/ }));
    answerLinkedYear();

    // Then
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: /^2028/ })).toHaveAttribute('aria-selected', 'true')
    );
    expect(await screen.findByText(OUTPUT_CARD_TITLES.poverty_impact)).toBeInTheDocument();
    expect(revealed).toEqual([]);
  });

  test('given a chart shared from a year of the report then the link names the year, and no run', async () => {
    // Given
    const user = userEvent.setup();
    stubPublicApiFetch(WINDOW_ROUTES);
    renderReport('?tab=economy&chart=winners_and_losers.2027');

    // When
    const card = await cardTitled(OUTPUT_CARD_TITLES.inequality_impact);
    await user.click(within(card).getByRole('button', SHARE));

    // Then
    expect(postedLink()).toBe(
      `${window.location.origin}/us/report/${LINK}?tab=economy&chart=inequality_impact.2027`
    );
    expect(screen.getByRole('img', { name: OUTPUT_CARD_TITLES.inequality_impact })).toHaveAttribute(
      'src',
      `/us/chart-picture/${V2_BUDGET_WINDOW_REPORT_ID}/${V2_BUDGET_WINDOW_RUN_ID}/inequality_impact.2027`
    );
  });

  test('given the reader moves the switches then the link has them where they are', async () => {
    // Given
    const user = userEvent.setup();
    stubPublicApiFetch(ECONOMY_ROUTES);
    renderReport('?tab=economy');
    const card = await cardTitled(OUTPUT_CARD_TITLES.poverty_impact);

    // When
    await user.click(within(card).getByRole('tab', { name: 'Deep poverty' }));
    await user.click(within(card).getByRole('tab', { name: 'By gender' }));
    await user.click(within(card).getByRole('button', SHARE));

    // Then
    expect(postedLink()).toBe(
      `${window.location.origin}/us/report/${LINK}?tab=economy&chart=poverty_impact.deep.by-gender`
    );
    // Nothing was named by the address, so nothing scrolled.
    expect(revealed).toEqual([]);
  });

  test("given a run other than the report's current one then the link names it", async () => {
    // Given
    const user = userEvent.setup();
    stubPublicApiFetch(ECONOMY_ROUTES);
    renderReport(`?tab=economy&run=${V2_OTHER_REPORT_RUN_ID}`);

    // When
    const card = await cardTitled(OUTPUT_CARD_TITLES.winners_and_losers);
    await user.click(within(card).getByRole('button', SHARE));

    // Then
    expect(postedLink()).toBe(
      `${window.location.origin}/us/report/${LINK}?tab=economy&chart=winners_and_losers&run=${V2_OTHER_REPORT_RUN_ID}`
    );
  });

  test('given a chart’s link to a run from before the owner changed the report then it opens the chart at the current run', async () => {
    // Given
    const user = userEvent.setup();
    stubPublicApiFetch({
      ...ECONOMY_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: (url) =>
        url.searchParams.get('run_id') === V2_REPORT_RUN_ID
          ? jsonResponse(v2ItemEnvelope(v2EconomyReport({ run: v2EconomyRun() })))
          : jsonResponse(v2ErrorBody('No such run'), 404),
    });

    // When
    renderReport(`?tab=economy&chart=poverty_impact.deep.by-gender&run=${V2_OTHER_REPORT_RUN_ID}`);

    // Then
    const card = await cardTitled(OUTPUT_CARD_TITLES.poverty_impact);
    expect(isSelected(within(card).getByRole('tab', { name: 'Deep poverty' }))).toBe(true);
    await waitFor(() => expect(revealed).toEqual([card]));
    await user.click(within(card).getByRole('button', SHARE));
    expect(postedLink()).toBe(
      `${window.location.origin}/us/report/${LINK}?tab=economy&chart=poverty_impact.deep.by-gender`
    );
  });

  test("given a report saved only in this browser then its link is the report's own, with its run", async () => {
    // Given
    const user = userEvent.setup();
    stubPublicApiFetch(ECONOMY_ROUTES);
    renderReport(`?tab=economy&run=${V2_REPORT_RUN_ID}`, {
      link: V2_ECONOMY_REPORT_ID,
      auth: null,
    });

    // When
    const card = await cardTitled(OUTPUT_CARD_TITLES.winners_and_losers);
    await user.click(within(card).getByRole('button', SHARE));

    // Then
    expect(postedLink()).toBe(
      `${window.location.origin}/us/report/${V2_ECONOMY_REPORT_ID}?tab=economy&chart=winners_and_losers&run=${V2_REPORT_RUN_ID}`
    );
  });

  test.each([
    ['a chart the report no longer has', 'winners_and_losers.2028'],
    ['text that names no chart', 'poverty_impact.deep'],
  ])('given %s then the report opens as usual', async (_what, chart) => {
    // Given
    stubPublicApiFetch(ECONOMY_ROUTES);

    // When
    renderReport(`?tab=economy&chart=${chart}`);

    // Then
    const card = await cardTitled(OUTPUT_CARD_TITLES.poverty_impact);
    expect(isSelected(within(card).getByRole('tab', { name: 'Regular poverty' }))).toBe(true);
    expect(isSelected(within(card).getByRole('tab', { name: 'By age' }))).toBe(true);
    expect(revealed).toEqual([]);
  });

  test("given a link to a household's output then the report opens on that output's tab, at its card", async () => {
    // Given
    stubPublicApiFetch(householdRoutes(true));

    // When
    renderReport('?tab=net-income&chart=household_result.net-income');

    // Then
    expect(isSelected(await screen.findByRole('tab', { name: 'Net income' }))).toBe(true);
    const card = within(screen.getByRole('tabpanel', { name: 'Net income' }));
    await waitFor(() => expect(revealed).toHaveLength(1));
    expect(revealed[0]).toContainElement(card.getByText('Net income', { selector: 'p' }));
  });

  test('given a household report then its result on the Overview has "Share", for the summary', async () => {
    // Given
    const user = userEvent.setup();
    stubPublicApiFetch(householdRoutes(true));
    renderReport('');

    // When
    await user.click(await screen.findByRole('button', SHARE));

    // Then
    expect(postedLink()).toBe(
      `${window.location.origin}/us/report/${LINK}?chart=household_result.summary`
    );
  });

  test.each([
    ['with a reform', true],
    ['without a reform', false],
  ])(
    'given a household report %s then "Share" on an output\'s card posts its tab',
    async (_policies, reform) => {
      // Given
      const user = userEvent.setup();
      stubPublicApiFetch(householdRoutes(reform));
      renderReport('?tab=net-income');

      // When
      await user.click(await screen.findByRole('button', SHARE));

      // Then
      expect(postedLink()).toBe(
        `${window.location.origin}/us/report/${LINK}?tab=net-income&chart=household_result.net-income`
      );
    }
  );

  test('given a household report without a reform then its Overview, which compares nothing, has no "Share"', async () => {
    // Given
    stubPublicApiFetch(householdRoutes(false));

    // When
    renderReport('');

    // Then
    expect(await screen.findByRole('button', { name: 'Explore net income' })).toBeInTheDocument();
    expect(screen.queryByRole('button', SHARE)).not.toBeInTheDocument();
  });
});
