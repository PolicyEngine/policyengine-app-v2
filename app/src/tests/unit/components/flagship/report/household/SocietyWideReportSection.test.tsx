import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import SocietyWideReportSection, {
  type SocietyWideReportSectionProps,
} from '@/components/flagship/report/household/SocietyWideReportSection';
import { reportCardStyle } from '@/components/flagship/report/ReportCard';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { provisionsFromPolicy } from '@/libs/flagship/reportProvenance';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { reportHouseholdLinkItem } from '@/tests/fixtures/api/reportHouseholdRouteMocks';
import { V2_DYNAMIC_ID } from '@/tests/fixtures/api/savedDynamicMocks';
import {
  routeRequests,
  userHouseholdItem,
  type RoutedRequest,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import {
  createTestApiContext,
  errorResponse,
  itemResponse,
  pageResponse,
} from '@/tests/fixtures/api/v2UserMocks';
import { seedMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  COMPARED_REFORM_LABEL,
  FOUND_SAVED_HOUSEHOLD_ID,
  FOUND_SAVED_HOUSEHOLD_NAME,
  HOUSEHOLD_REPORT_BASELINE_REFORM_ID,
  HOUSEHOLD_REPORT_HOUSEHOLD_ID,
  HOUSEHOLD_REPORT_POLICY_IDS,
  HOUSEHOLD_REPORT_REFORM_ID,
  HOUSEHOLD_REPORT_SOURCE_NOTE,
  HOUSEHOLD_REPORT_TITLE,
  HOUSEHOLD_REPORT_YEAR,
  HOUSEHOLD_TAB_VARIABLES,
  householdReportSides,
  NEW_SAVED_HOUSEHOLD_ID,
  NOT_CURRENT_RUN_ID,
  OTHER_DYNAMIC_ID,
  REFORM_PROVISIONS,
  SOCIETY_WIDE_LINKS,
} from '@/tests/fixtures/components/flagship/report/household/societyWideReportSectionMocks';
import {
  COPY_ASSOCIATION_IDS,
  fakeReformStore,
  readerReform,
} from '@/tests/fixtures/libs/flagship/reportCopyMocks';
import {
  INDEXED_PARAMETERS,
  INDEXED_POLICY_METADATA,
} from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';

const mockRun = vi.fn();
/** Whether the mocked run hook says a run is under way. */
const mockRunState = { isRunning: false };

vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: mockRun, isRunning: mockRunState.isRunning, error: null }),
}));

/** The owner's saved reforms, as the section reads them. */
let mockReforms = fakeReformStore();

vi.mock('@/hooks/useFlagshipStores', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipStores')>()),
  useReformStore: () => mockReforms.store,
}));

const RUN_BUTTON = { name: 'Create society-wide report' };
const SECTION_HEADING = 'Society-wide report';

/** Nothing at all is drawn: no heading, no button, and no sentence in their place. */
async function expectNoSection(container: HTMLElement) {
  await waitFor(() => expect(container).toBeEmptyDOMElement());
}
/** The household report's page, where the section is. */
const HOUSEHOLD_REPORT_PATH = '/us/report/abababab-abab-4bab-8bab-abababababab';

/** The links the section asked API v2 to add to a society-wide report's Household tab. */
const householdLinks = (requests: RoutedRequest[], link: string) =>
  requests.filter(
    (request) => request.method === 'POST' && request.path === `/v2/user-reports/${link}/households`
  );

/** The section on a household report, with the owner's account answering `routes`. */
function renderSection(
  overrides: Partial<SocietyWideReportSectionProps> = {},
  routes: Parameters<typeof routeRequests>[1] = {}
) {
  const { fetchMock, context } = createTestApiContext('us');
  const requests = routeRequests(fetchMock, routes);
  const push = vi.fn();
  const props: SocietyWideReportSectionProps = {
    countryId: 'us',
    account: context,
    title: HOUSEHOLD_REPORT_TITLE,
    sourceNote: HOUSEHOLD_REPORT_SOURCE_NOTE,
    year: HOUSEHOLD_REPORT_YEAR,
    report: householdReportSides(),
    provisions: REFORM_PROVISIONS,
    provisionsFailed: false,
    missingParameters: [],
    reformId: HOUSEHOLD_REPORT_REFORM_ID,
    baselineReformId: null,
    baselineLabel: COMPARED_REFORM_LABEL,
    variables: HOUSEHOLD_TAB_VARIABLES,
    ...overrides,
  };
  const queryClient = new QueryClient();
  const refreshLists = vi.spyOn(queryClient, 'invalidateQueries');
  const section = (key: string) => (
    <QueryClientProvider client={queryClient}>
      <NavigationProvider value={{ push, replace: vi.fn(), back: vi.fn() }}>
        <SocietyWideReportSection key={key} {...props} />
      </NavigationProvider>
    </QueryClientProvider>
  );
  const { unmount, rerender, container } = render(section('first'));
  /** Mounts the section again in place, as the page does when its tabs appear. */
  const remount = () => rerender(section('second'));
  return { requests, push, unmount, remount, container, refreshLists };
}

/** A run that answers `link` only once `finish` is called. */
function runAnsweringLater(link: string) {
  let finish: () => void = () => {};
  mockRun.mockReturnValue(
    new Promise<string>((resolve) => {
      finish = () => resolve(link);
    })
  );
  return { finish: () => finish() };
}

/** The owner's saved household naming the household report's household, and the link it gets. */
function foundHouseholdRoutes(link: string, linkStatus = 201) {
  return {
    'GET /v2/user-households': () =>
      pageResponse([
        userHouseholdItem({
          id: FOUND_SAVED_HOUSEHOLD_ID,
          household_id: HOUSEHOLD_REPORT_HOUSEHOLD_ID,
          name: FOUND_SAVED_HOUSEHOLD_NAME,
        }),
      ]),
    [`POST /v2/user-reports/${link}/households`]: () =>
      itemResponse(
        reportHouseholdLinkItem(link, {
          user_household_id: FOUND_SAVED_HOUSEHOLD_ID,
          household_id: HOUSEHOLD_REPORT_HOUSEHOLD_ID,
        }),
        linkStatus
      ),
  };
}

describe('SocietyWideReportSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.dispatch(clearMetadata());
    mockRunState.isRunning = false;
    mockReforms = fakeReformStore();
    mockRun.mockResolvedValue(SOCIETY_WIDE_LINKS.NEW);
    window.history.replaceState({}, '', HOUSEHOLD_REPORT_PATH);
  });

  test('given the button then the society-wide report runs with the household report’s policies, dynamic and year, for the whole country, without opening', async () => {
    // Given
    const user = userEvent.setup();
    renderSection({}, foundHouseholdRoutes(SOCIETY_WIDE_LINKS.NEW));

    // When
    await user.click(await screen.findByRole('button', RUN_BUTTON));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockRun).toHaveBeenCalledWith(
      HOUSEHOLD_REPORT_TITLE,
      HOUSEHOLD_REPORT_SOURCE_NOTE,
      REFORM_PROVISIONS,
      HOUSEHOLD_REPORT_REFORM_ID,
      HOUSEHOLD_REPORT_YEAR,
      expect.objectContaining({
        reformPolicies: { v2PolicyId: HOUSEHOLD_REPORT_POLICY_IDS.REFORM },
        dynamicId: V2_DYNAMIC_ID,
        region: undefined,
        baseline: undefined,
        reuseExistingUserReport: true,
        open: false,
      })
    );
  });

  test('given the report’s saved reform was archived then a new report goes under a new saved reform with the same policy, named after the report', async () => {
    // Given: a run that saves a new report asks where it goes
    vi.mocked(mockReforms.store.isArchived).mockResolvedValue(true);
    const filedUnder: (string | null)[] = [];
    mockRun.mockImplementation(async (...args: unknown[]) => {
      const { reformForNewReport } = args[5] as {
        reformForNewReport: () => Promise<string | null>;
      };
      filedUnder.push(await reformForNewReport());
      return SOCIETY_WIDE_LINKS.NEW;
    });
    const user = userEvent.setup();
    const { refreshLists } = renderSection({}, foundHouseholdRoutes(SOCIETY_WIDE_LINKS.NEW));

    // When
    await user.click(await screen.findByRole('button', RUN_BUTTON));

    // Then
    await waitFor(() => expect(filedUnder).toEqual([COPY_ASSOCIATION_IDS.READER_REFORM]));
    expect(mockReforms.store.isArchived).toHaveBeenCalledWith(HOUSEHOLD_REPORT_REFORM_ID);
    expect(mockReforms.create).toHaveBeenCalledWith(
      expect.objectContaining({
        label: HOUSEHOLD_REPORT_TITLE,
        v2PolicyId: HOUSEHOLD_REPORT_POLICY_IDS.REFORM,
      })
    );
    // The library lists the new saved reform at once.
    expect(refreshLists).toHaveBeenCalledWith({ queryKey: ['reforms'] });
  });

  test('given an archived saved reform, and another whose indexed value is the report’s in each year, then a new report goes under the other', async () => {
    // Given
    seedMetadata({
      countryId: 'us',
      parameters: INDEXED_POLICY_METADATA,
      regions: [],
      firstYear: 2025,
      lastYear: 2029,
    });
    mockReforms = fakeReformStore([
      readerReform({ v2PolicyId: 'another-policy', parameters: INDEXED_PARAMETERS }),
    ]);
    vi.mocked(mockReforms.store.isArchived).mockResolvedValue(true);
    const filedUnder: (string | null)[] = [];
    mockRun.mockImplementation(async (...args: unknown[]) => {
      const { reformForNewReport } = args[5] as {
        reformForNewReport: () => Promise<string | null>;
      };
      filedUnder.push(await reformForNewReport());
      return SOCIETY_WIDE_LINKS.NEW;
    });
    const user = userEvent.setup();
    renderSection(
      {
        provisions: provisionsFromPolicy(
          { parameters: INDEXED_PARAMETERS },
          INDEXED_POLICY_METADATA,
          '2026'
        ),
      },
      foundHouseholdRoutes(SOCIETY_WIDE_LINKS.NEW)
    );

    // When
    await user.click(await screen.findByRole('button', RUN_BUTTON));

    // Then
    await waitFor(() => expect(filedUnder).toEqual([COPY_ASSOCIATION_IDS.READER_REFORM]));
    expect(mockReforms.create).not.toHaveBeenCalled();
  });

  test('given a new report then the owner’s saved household goes on its Household tab, and then it opens', async () => {
    // Given
    const user = userEvent.setup();
    const { requests, push } = renderSection({}, foundHouseholdRoutes(SOCIETY_WIDE_LINKS.NEW));

    // When
    await user.click(await screen.findByRole('button', RUN_BUTTON));

    // Then
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/us/report/${SOCIETY_WIDE_LINKS.NEW}`));
    const lookup = requests.find((request) => request.path === '/v2/user-households');
    expect(lookup?.query.household_id).toBe(HOUSEHOLD_REPORT_HOUSEHOLD_ID);
    const links = householdLinks(requests, SOCIETY_WIDE_LINKS.NEW);
    expect(links).toHaveLength(1);
    expect(links[0].body).toEqual({
      user_household_id: FOUND_SAVED_HOUSEHOLD_ID,
      year: HOUSEHOLD_REPORT_YEAR,
      variables: [...HOUSEHOLD_TAB_VARIABLES],
    });
  });

  test('given a new report then the household pages read their reports again once the household is on its Household tab', async () => {
    // Given: how many lists had been marked stale when the household was added
    const user = userEvent.setup();
    const routes = foundHouseholdRoutes(SOCIETY_WIDE_LINKS.NEW);
    const linkRoute = `POST /v2/user-reports/${SOCIETY_WIDE_LINKS.NEW}/households`;
    const answerLink = routes[linkRoute];
    let staleBeforeLink = -1;
    const section = renderSection(
      {},
      {
        ...routes,
        [linkRoute]: () => {
          staleBeforeLink = section.refreshLists.mock.calls.length;
          return answerLink();
        },
      }
    );

    // When
    await user.click(await screen.findByRole('button', RUN_BUTTON));

    // Then
    await waitFor(() =>
      expect(section.push).toHaveBeenCalledWith(`/us/report/${SOCIETY_WIDE_LINKS.NEW}`)
    );
    expect(staleBeforeLink).toBeGreaterThanOrEqual(0);
    expect(section.refreshLists.mock.calls.slice(staleBeforeLink)).toContainEqual([
      { queryKey: flagshipReportQueryKeys.includingAnyHousehold },
    ]);
  });

  test('given the owner already has the identical report then that report opens, with the household link API v2 already stores', async () => {
    // Given
    mockRun.mockResolvedValue(SOCIETY_WIDE_LINKS.EXISTING);
    const user = userEvent.setup();
    const { requests, push } = renderSection(
      {},
      foundHouseholdRoutes(SOCIETY_WIDE_LINKS.EXISTING, 200)
    );

    // When
    await user.click(await screen.findByRole('button', RUN_BUTTON));

    // Then
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(`/us/report/${SOCIETY_WIDE_LINKS.EXISTING}`)
    );
    expect(householdLinks(requests, SOCIETY_WIDE_LINKS.EXISTING)).toHaveLength(1);
    expect(requests.filter((request) => request.method === 'POST')).toHaveLength(1);
  });

  test('given the owner deleted their saved household then a new one is saved under the report’s title and added', async () => {
    // Given
    const user = userEvent.setup();
    const { requests, push } = renderSection(
      {},
      {
        'GET /v2/user-households': () => pageResponse([]),
        'POST /v2/user-households': () =>
          itemResponse(
            userHouseholdItem({
              id: NEW_SAVED_HOUSEHOLD_ID,
              household_id: HOUSEHOLD_REPORT_HOUSEHOLD_ID,
              name: HOUSEHOLD_REPORT_TITLE,
            }),
            201
          ),
        [`POST /v2/user-reports/${SOCIETY_WIDE_LINKS.NEW}/households`]: () =>
          itemResponse(
            reportHouseholdLinkItem(SOCIETY_WIDE_LINKS.NEW, {
              user_household_id: NEW_SAVED_HOUSEHOLD_ID,
              household_id: HOUSEHOLD_REPORT_HOUSEHOLD_ID,
            }),
            201
          ),
      }
    );

    // When
    await user.click(await screen.findByRole('button', RUN_BUTTON));

    // Then
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/us/report/${SOCIETY_WIDE_LINKS.NEW}`));
    const saved = requests.find(
      (request) => request.method === 'POST' && request.path === '/v2/user-households'
    );
    expect(saved?.body).toEqual({
      country_id: 'us',
      household_id: HOUSEHOLD_REPORT_HOUSEHOLD_ID,
      name: HOUSEHOLD_REPORT_TITLE,
    });
    expect(householdLinks(requests, SOCIETY_WIDE_LINKS.NEW)[0].body.user_household_id).toBe(
      NEW_SAVED_HOUSEHOLD_ID
    );
  });

  test('given the household cannot be added then it says so, links to the new report, and Try again adds it without running the report again', async () => {
    // Given
    let linkAnswers = 0;
    const routes = foundHouseholdRoutes(SOCIETY_WIDE_LINKS.NEW);
    const answerLink = routes[`POST /v2/user-reports/${SOCIETY_WIDE_LINKS.NEW}/households`];
    const user = userEvent.setup();
    const { push } = renderSection(
      {},
      {
        ...routes,
        [`POST /v2/user-reports/${SOCIETY_WIDE_LINKS.NEW}/households`]: () =>
          linkAnswers++ === 0
            ? errorResponse(503, 'Saved reports are temporarily unavailable.')
            : answerLink(),
      }
    );

    // When
    await user.click(await screen.findByRole('button', RUN_BUTTON));

    // Then
    expect(await screen.findByText(/could not be added/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open the report/ })).toHaveAttribute(
      'href',
      `/us/report/${SOCIETY_WIDE_LINKS.NEW}`
    );
    expect(push).not.toHaveBeenCalled();

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/us/report/${SOCIETY_WIDE_LINKS.NEW}`));
    expect(mockRun).toHaveBeenCalledTimes(1);
  });

  test('given the found report stores another run as current then it opens at the run the press started', async () => {
    // Given
    mockRun.mockImplementation(
      async (
        _title: string,
        _sourceNote: string,
        _provisions: unknown,
        _reformId: unknown,
        _year: unknown,
        options: {
          onReportLink?: (reportLink: { userReportId: string; pathRunId: string | null }) => void;
        }
      ) => {
        options.onReportLink?.({
          userReportId: SOCIETY_WIDE_LINKS.EXISTING,
          pathRunId: NOT_CURRENT_RUN_ID,
        });
        return SOCIETY_WIDE_LINKS.EXISTING;
      }
    );
    const user = userEvent.setup();
    const { push } = renderSection({}, foundHouseholdRoutes(SOCIETY_WIDE_LINKS.EXISTING, 200));

    // When
    await user.click(await screen.findByRole('button', RUN_BUTTON));

    // Then
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        `/us/report/${SOCIETY_WIDE_LINKS.EXISTING}?run=${NOT_CURRENT_RUN_ID}`
      )
    );
  });

  test('given the page is left while the report runs then the report does not open', async () => {
    // Given
    const run = runAnsweringLater(SOCIETY_WIDE_LINKS.NEW);
    const user = userEvent.setup();
    const { push, requests, unmount } = renderSection(
      {},
      foundHouseholdRoutes(SOCIETY_WIDE_LINKS.NEW)
    );
    await user.click(await screen.findByRole('button', RUN_BUTTON));
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));

    // When
    unmount();
    window.history.pushState({}, '', '/us/reports');
    run.finish();
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Then
    expect(push).not.toHaveBeenCalled();
    // The report was made, so its household still goes on its Household tab.
    await waitFor(() => expect(householdLinks(requests, SOCIETY_WIDE_LINKS.NEW)).toHaveLength(1));
  });

  test('given the section is mounted again on the same page while the report runs then the report still opens', async () => {
    // Given
    const run = runAnsweringLater(SOCIETY_WIDE_LINKS.NEW);
    const user = userEvent.setup();
    const { push, remount } = renderSection({}, foundHouseholdRoutes(SOCIETY_WIDE_LINKS.NEW));
    await user.click(await screen.findByRole('button', RUN_BUTTON));
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));

    // When
    remount();
    run.finish();

    // Then
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/us/report/${SOCIETY_WIDE_LINKS.NEW}`));
  });

  test('given a compared saved reform then the run compares with its policy, under its name', async () => {
    // Given
    const user = userEvent.setup();
    renderSection(
      {
        report: householdReportSides({ comparedPolicyId: HOUSEHOLD_REPORT_POLICY_IDS.COMPARED }),
        baselineReformId: HOUSEHOLD_REPORT_BASELINE_REFORM_ID,
      },
      foundHouseholdRoutes(SOCIETY_WIDE_LINKS.NEW)
    );

    // When
    await user.click(await screen.findByRole('button', RUN_BUTTON));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockRun.mock.calls[0][5].baseline).toEqual({
      reformId: HOUSEHOLD_REPORT_BASELINE_REFORM_ID,
      label: COMPARED_REFORM_LABEL,
      v2PolicyId: HOUSEHOLD_REPORT_POLICY_IDS.COMPARED,
    });
  });

  test('given two sides with different dynamics then the section is not shown', async () => {
    // When
    const { container } = renderSection({
      report: householdReportSides({ reformDynamicId: OTHER_DYNAMIC_ID }),
    });

    // Then
    await expectNoSection(container);
  });

  test('given a report without a reform then the section is not shown', async () => {
    // When
    const { container } = renderSection({ report: householdReportSides({ reform: false }) });

    // Then
    await expectNoSection(container);
  });

  test('given a reform side that runs current law against a saved reform then the section is not shown', async () => {
    // When
    const { container } = renderSection({
      report: householdReportSides({
        reformPolicyId: null,
        comparedPolicyId: HOUSEHOLD_REPORT_POLICY_IDS.COMPARED,
      }),
      provisions: [],
    });

    // Then
    await expectNoSection(container);
  });

  test('given the reform’s values could not be read then the section is not shown', async () => {
    // When
    const { container } = renderSection({ provisions: null, provisionsFailed: true });

    // Then
    await expectNoSection(container);
  });

  test('given a parameter the model no longer has then the section is not shown', async () => {
    // When
    const { container } = renderSection({ missingParameters: [REFORM_PROVISIONS[0].path] });

    // Then
    await expectNoSection(container);
  });

  test('given the report is being created then the card says so, and the button waits', async () => {
    // Given
    mockRunState.isRunning = true;

    // When
    renderSection();

    // Then
    expect(await screen.findByRole('status')).toHaveTextContent('Creating report…');
    expect(screen.getByRole('button', RUN_BUTTON)).toBeDisabled();
  });

  test('given the reform’s values not read yet then the button waits for them', async () => {
    // When
    renderSection({ provisions: null });

    // Then
    expect(await screen.findByRole('button', RUN_BUTTON)).toBeDisabled();
  });

  test('given a reform that changes no values then the section is not shown', async () => {
    // When
    const { container } = renderSection({ provisions: [] });

    // Then
    await expectNoSection(container);
  });

  test('given a run is offered then the section is a card of the report’s Overview, with no sentence under its heading', async () => {
    // When
    renderSection();

    // Then
    const card = await screen.findByRole('region', { name: SECTION_HEADING });
    expect(within(card).getByRole('heading', { level: 2, name: SECTION_HEADING })).toBeVisible();
    expect(within(card).getByRole('button', RUN_BUTTON)).toBeVisible();
    expect(card).toHaveStyle({
      border: reportCardStyle.border,
      padding: reportCardStyle.padding,
      borderRadius: reportCardStyle.borderRadius,
    });
    expect(screen.queryByText(/across a population/)).not.toBeInTheDocument();
    expect(screen.queryByText(/goes on the new report/)).not.toBeInTheDocument();
  });
});
