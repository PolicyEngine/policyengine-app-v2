import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fetchRespondingTo,
  renderWithCountry,
  screen,
  userEvent,
  waitFor,
  within,
} from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { US_STATES_TOPOJSON_PATH } from '@/components/flagship/trackedBills/SessionMap';
import { useAppLocation } from '@/contexts/LocationContext';
import TrackedBillsPage from '@/pages/flagship/TrackedBills.page';
import { MOCK_STATES_GEOMETRY } from '@/tests/fixtures/components/flagship/trackedBills/sessionMapMocks';
import { ARCHIVE_YEAR_SESSION } from '@/tests/fixtures/libs/flagship/stateSessionsMocks';
import {
  FEDERAL_ARCHIVE_BILL,
  GA_2027_BILL,
  GA_2027_EARLIER_BILL,
  LONG_SESSION_BILL_COUNT,
  LONG_SESSION_BILLS,
  NY_2027_BILL,
  SECTION_2027_NEWEST_FIRST,
  SECTION_BILLS,
  UT_ARCHIVE_BILL,
} from '@/tests/fixtures/pages/flagship/trackedBillsPageMocks';

const mockFetchTrackerBills = vi.fn();

/**
 * App v3 on API v1's routes: V3_API_ROUTES is 'v1', so the workspace shows
 * the page without waiting for API v2's model catalog.
 */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

vi.mock('@/api/billFeed', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/billFeed')>()),
  fetchTrackerBills: () => mockFetchTrackerBills(),
}));

// The page reads fixed session records, not the calendar the app ships.
vi.mock('@/data/stateSessions', async () => ({
  STATE_SESSIONS: (await import('@/tests/fixtures/libs/flagship/stateSessionsMocks')).MOCK_SESSIONS,
}));

/** Day 23 of the fixture's 88-day Georgia session (January 11 to April 8, 2027). */
const TODAY = new Date(2027, 1, 2, 12, 0);

/** The lazy map module's first load can take a moment in a cold test run. */
const MAP_TIMEOUT = { timeout: 5000 };

/** Where the page has navigated, read from the app's location. */
function LocationProbe() {
  const location = useAppLocation();
  return <output aria-label="Location">{`${location.pathname}${location.search}`}</output>;
}

function renderSection(path = '/us/bills', countryId = 'us') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  return renderWithCountry(
    <QueryClientProvider client={queryClient}>
      <TrackedBillsPage />
      <LocationProbe />
    </QueryClientProvider>,
    countryId,
    path
  );
}

const location = () => screen.getByRole('status', { name: 'Location' });
const sectionHeader = (name: RegExp) => screen.findByRole('button', { name });
/** A state's button on the map, named by the state alone. */
const mapState = (name: string) => screen.findByRole('button', { name }, MAP_TIMEOUT);
const listedTitles = () =>
  within(screen.getByRole('list', { name: 'Bills analyzed' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent ?? '');

describe('TrackedBillsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TODAY);
    mockFetchTrackerBills.mockResolvedValue(SECTION_BILLS);
    vi.stubGlobal(
      'fetch',
      fetchRespondingTo({ [US_STATES_TOPOJSON_PATH]: () => Response.json(MOCK_STATES_GEOMETRY) })
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('sections', () => {
    test('given no session in the link then the 2027 section is open on its map and the archive is closed, each with its bill count', async () => {
      // When
      renderSection();

      // Then
      const current = await sectionHeader(/2027 legislative sessions/);
      const archive = screen.getByRole('button', { name: /2026 and earlier/ });
      expect(current).toHaveAttribute('aria-expanded', 'true');
      expect(current).toHaveTextContent('3 bills');
      expect(archive).toHaveAttribute('aria-expanded', 'false');
      expect(archive).toHaveTextContent('2 bills');
      expect(screen.getByRole('tab', { name: 'Map' })).toHaveAttribute('aria-selected', 'true');
      expect(await mapState('Georgia')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Puerto Rico/ })).not.toBeInTheDocument();
    });

    test('given the archive header is clicked then it opens alone and the link names it', async () => {
      // Given
      const user = userEvent.setup();
      renderSection();

      // When
      await user.click(await sectionHeader(/2026 and earlier/));

      // Then
      expect(screen.getByRole('button', { name: /2026 and earlier/ })).toHaveAttribute(
        'aria-expanded',
        'true'
      );
      expect(screen.getByRole('button', { name: /2027 legislative sessions/ })).toHaveAttribute(
        'aria-expanded',
        'false'
      );
      expect(location()).toHaveTextContent('/us/bills?session=archive&view=map');
    });

    test('given the open section’s header is clicked then every section closes and the link says so', async () => {
      // Given
      const user = userEvent.setup();
      renderSection();

      // When
      await user.click(await sectionHeader(/2027 legislative sessions/));

      // Then
      expect(screen.getByRole('button', { name: /2027 legislative sessions/ })).toHaveAttribute(
        'aria-expanded',
        'false'
      );
      expect(screen.queryByRole('tab', { name: 'Map' })).not.toBeInTheDocument();
      expect(location()).toHaveTextContent('/us/bills?session=none');
    });

    test('given the List toggle is clicked then the list shows and the link names the view', async () => {
      // Given
      const user = userEvent.setup();
      renderSection();

      // When
      await user.click(await screen.findByRole('tab', { name: 'List' }));

      // Then
      expect(location()).toHaveTextContent('/us/bills?session=2027&view=list');
      expect(await screen.findByRole('list', { name: 'Bills analyzed' })).toBeInTheDocument();
    });
  });

  describe('map view', () => {
    test('given a state is clicked on the map then its panel shows the session and its analyzed bills, newest first, each linking to its report', async () => {
      // Given
      const user = userEvent.setup();
      renderSection();

      // When
      await user.click(await mapState('Georgia'));

      // Then
      expect(location()).toHaveTextContent('/us/bills?session=2027&view=map&state=ga');
      const panel = screen.getByRole('region', { name: 'Georgia' });
      expect(within(panel).getByText('2027 Regular Session')).toBeInTheDocument();
      expect(within(panel).getByText('Jan 11 – Apr 8, 2027')).toBeInTheDocument();
      expect(within(panel).getByText('88 days')).toBeInTheDocument();
      expect(within(panel).getByText('In session · Day 23 of 88')).toBeInTheDocument();
      expect(within(panel).getByText('Carryover')).toBeInTheDocument();
      const links = within(panel).getAllByRole('link', { name: /^GA / });
      expect(links.map((link) => link.getAttribute('href'))).toEqual([
        `/us/report/bill/${GA_2027_BILL.id}`,
        `/us/report/bill/${GA_2027_EARLIER_BILL.id}`,
      ]);
      expect(within(panel).getAllByText('Proposed')).toHaveLength(2);
      expect(within(panel).getAllByText(/In committee · Approved/)[0]).toHaveTextContent(
        'In committee · Approved January 20, 2027'
      );
    });

    test('given a state on the map is focused then a tooltip says its status in words, and Enter selects it', async () => {
      // Given
      const user = userEvent.setup();
      renderSection();
      const georgia = await mapState('Georgia');

      // When
      act(() => georgia.focus());

      // Then
      const tooltip = await screen.findByRole('tooltip');
      expect(tooltip).toHaveTextContent('In session · Day 23 of 88');
      expect(georgia).toHaveAttribute('aria-describedby', tooltip.id);
      expect(await mapState('New York')).not.toHaveAttribute('aria-describedby');

      // When
      await user.keyboard('{Enter}');

      // Then
      expect(location()).toHaveTextContent('state=ga');
      expect(georgia).toHaveAttribute('aria-pressed', 'true');
    });

    test('given a state on the map is focused then its name is the state alone and the tooltip describes the rest once', async () => {
      // Given
      renderSection();
      const georgia = await mapState('Georgia');

      // When
      act(() => georgia.focus());

      // Then
      await screen.findByRole('tooltip');
      expect(georgia).toHaveAccessibleName('Georgia');
      expect(georgia).toHaveAccessibleDescription('In session · Day 23 of 88 2 analyses');
      expect(georgia).toHaveAttribute('aria-pressed', 'false');
    });

    test('given a state with no analyses in the archive is focused then its tooltip says it has no earlier analyses', async () => {
      // Given
      renderSection('/us/bills?session=archive&view=map');
      const georgia = await mapState('Georgia');

      // When
      act(() => georgia.focus());

      // Then
      expect(await screen.findByRole('tooltip')).toHaveTextContent('No earlier analyses');
    });

    test("given a state's session then its source link says it opens in a new tab", async () => {
      // When
      renderSection('/us/bills?session=2027&view=map&state=ga');

      // Then
      const panel = await screen.findByRole('region', { name: 'Georgia' });
      const source = within(panel).getByRole('link', {
        name: 'Session dates: source (opens in a new tab)',
      });
      expect(source).toHaveAttribute('href', 'https://www.legis.ga.gov/');
      expect(source).toHaveAttribute('target', '_blank');
    });

    test('given a state with no analyses is selected then the panel says so and offers to request one', async () => {
      // When
      renderSection('/us/bills?session=2027&view=map&state=ca');

      // Then
      const panel = await screen.findByRole('region', { name: 'California' });
      expect(
        within(panel).getByText('No PolicyEngine analyses of California’s 2027 bills yet.')
      ).toBeInTheDocument();
      const request = within(panel).getByRole('link', { name: 'Request an analysis' });
      expect(request.getAttribute('href')).toBe(
        `mailto:hello@policyengine.org?subject=${encodeURIComponent(
          'Bill analysis request: California, 2027–28 Regular Session'
        )}`
      );
      expect(within(panel).getByText('Dec 7, 2026 – Sep 10, 2027')).toBeInTheDocument();
    });

    test('given an old link with a state and no view then the map opens on that state', async () => {
      // When
      renderSection('/us/bills?session=2027&state=ny');

      // Then
      const panel = await screen.findByRole('region', { name: 'New York' });
      expect(within(panel).getByText('Meets year-round')).toBeInTheDocument();
      expect(within(panel).getByRole('link', { name: NY_2027_BILL.title })).toBeInTheDocument();
    });

    test('given the states with analyses then each is a button under the map, and DC has its own button', async () => {
      // Given
      const user = userEvent.setup();
      renderSection();
      const chips = await screen.findByRole('group', { name: 'States with analyses:' });

      // Then
      expect(
        within(chips)
          .getAllByRole('button')
          .map((chip) => chip.textContent)
      ).toEqual(['GA (Georgia) 2 analyses', 'NY (New York) 1 analysis']);
      const dc = await mapState('District of Columbia');
      act(() => dc.focus());
      expect(await screen.findByRole('tooltip')).toBeInTheDocument();
      expect(dc).toHaveAccessibleDescription('Meets year-round · Convened Jan 2 No analyses yet');

      // When
      await user.click(within(chips).getByRole('button', { name: /^NY \(New York\)/ }));

      // Then
      expect(location()).toHaveTextContent('state=ny');
    });

    test('given the Federal button in the archive then the panel lists the federal bills without session dates', async () => {
      // Given
      const user = userEvent.setup();
      renderSection('/us/bills?session=archive');
      const chips = await screen.findByRole('group', { name: 'States with analyses:' });

      // When
      await user.click(within(chips).getByRole('button', { name: /^Federal/ }));

      // Then
      expect(location()).toHaveTextContent('/us/bills?session=archive&view=map&state=federal');
      const panel = screen.getByRole('region', { name: 'Federal' });
      expect(
        within(panel).getByText('Bills in Congress follow no state session calendar.')
      ).toBeInTheDocument();
      expect(within(panel).queryByText('Dates')).not.toBeInTheDocument();
      expect(within(panel).getByRole('link', { name: FEDERAL_ARCHIVE_BILL.title })).toHaveAttribute(
        'href',
        `/us/report/bill/${FEDERAL_ARCHIVE_BILL.id}`
      );
    });

    test('given a state in the archive then its panel lists the earlier analyses with no session of their own', async () => {
      // When
      renderSection('/us/bills?session=archive&view=map&state=ut');

      // Then
      const panel = await screen.findByRole('region', { name: 'Utah' });
      expect(within(panel).getByText('Earlier analyses')).toBeInTheDocument();
      expect(within(panel).queryByText(ARCHIVE_YEAR_SESSION.name)).not.toBeInTheDocument();
      expect(within(panel).queryByText('Dates')).not.toBeInTheDocument();
      expect(within(panel).queryByText('No carryover')).not.toBeInTheDocument();
      expect(within(panel).getByRole('link', { name: UT_ARCHIVE_BILL.title })).toHaveAttribute(
        'href',
        `/us/report/bill/${UT_ARCHIVE_BILL.id}`
      );
    });

    test('given a state with no earlier analyses in the archive then the panel says so and asks for no request', async () => {
      // When
      renderSection('/us/bills?session=archive&view=map&state=ga');

      // Then
      const panel = await screen.findByRole('region', { name: 'Georgia' });
      expect(
        within(panel).getByText('No earlier PolicyEngine analyses of Georgia’s bills.')
      ).toBeInTheDocument();
      expect(
        within(panel).queryByRole('link', { name: 'Request an analysis' })
      ).not.toBeInTheDocument();
    });

    test('given the state picker then picking a state selects it on the map', async () => {
      // Given
      const user = userEvent.setup();
      renderSection();

      // When
      await user.click(await screen.findByRole('button', { name: 'State: All states' }));
      await user.click(await screen.findByRole('option', { name: /Texas/ }));

      // Then
      expect(location()).toHaveTextContent('/us/bills?session=2027&view=map&state=tx');
      expect(await screen.findByRole('region', { name: 'Texas' })).toBeInTheDocument();
    });

    test('given no 2027 report yet then the map says so and offers the archive', async () => {
      // Given
      const user = userEvent.setup();
      mockFetchTrackerBills.mockResolvedValue([UT_ARCHIVE_BILL]);
      renderSection();
      expect(
        await screen.findByText('No bill reports from the 2027 sessions yet.')
      ).toBeInTheDocument();

      // When
      await user.click(screen.getByRole('button', { name: 'See 2026 and earlier' }));

      // Then
      expect(location()).toHaveTextContent('/us/bills?session=archive&view=map');
      expect(
        await screen.findByRole('button', { name: /^UT \(Utah\)/ }, MAP_TIMEOUT)
      ).toBeInTheDocument();
    });
  });

  describe('list view', () => {
    test('given the list then every bill in the session shows, the latest approval first across states', async () => {
      // When
      renderSection('/us/bills?session=2027&view=list');

      // Then
      await screen.findByRole('list', { name: 'Bills analyzed' });
      const titles = listedTitles();
      expect(titles).toHaveLength(SECTION_2027_NEWEST_FIRST.length);
      SECTION_2027_NEWEST_FIRST.forEach((bill, index) => {
        expect(titles[index]).toContain(bill.title);
      });
      expect(screen.queryByText(UT_ARCHIVE_BILL.title)).not.toBeInTheDocument();
    });

    test('given more bills than one page then 20 show until Show more adds the rest', async () => {
      // Given
      const user = userEvent.setup();
      mockFetchTrackerBills.mockResolvedValue(LONG_SESSION_BILLS);
      renderSection('/us/bills?session=2027&view=list');
      await screen.findByRole('list', { name: 'Bills analyzed' });
      expect(listedTitles()).toHaveLength(20);
      expect(listedTitles()[0]).toContain(LONG_SESSION_BILLS[LONG_SESSION_BILL_COUNT - 1].title);
      expect(screen.getByText(`Showing 20 of ${LONG_SESSION_BILL_COUNT}`)).toBeInTheDocument();

      // When
      await user.click(screen.getByRole('button', { name: 'Show more' }));

      // Then
      expect(listedTitles()).toHaveLength(LONG_SESSION_BILL_COUNT);
      expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
    });

    test('given the state picker then the list filters to that state', async () => {
      // Given
      const user = userEvent.setup();
      renderSection('/us/bills?session=2027&view=list');

      // When
      await user.click(await screen.findByRole('button', { name: 'State: All states' }));
      await user.click(await screen.findByRole('option', { name: /New York/ }));

      // Then
      expect(location()).toHaveTextContent('/us/bills?session=2027&view=list&state=ny');
      await waitFor(() => expect(listedTitles()).toHaveLength(1));
      expect(listedTitles()[0]).toContain(NY_2027_BILL.title);
    });

    test('given a link to a state the session lacks then the list shows every state', async () => {
      // When
      renderSection('/us/bills?session=2027&view=list&state=ut');

      // Then
      await screen.findByRole('list', { name: 'Bills analyzed' });
      expect(listedTitles()).toHaveLength(SECTION_2027_NEWEST_FIRST.length);
    });

    test('given a card is clicked then it opens the bill’s report', async () => {
      // Given
      const user = userEvent.setup();
      renderSection('/us/bills?session=2027&view=list');

      // When
      await user.click(await screen.findByText(GA_2027_BILL.title));

      // Then
      expect(location()).toHaveTextContent(`/us/report/bill/${GA_2027_BILL.id}`);
    });

    test('given a 2027 bill then its card says when it was approved and who introduced it', async () => {
      // When
      renderSection('/us/bills?session=2027&view=list&state=ga');

      // Then
      await screen.findByRole('list', { name: 'Bills analyzed' });
      expect(
        screen.getByText(
          'Approved January 20, 2027 · Introduced January 12, 2027 by Jane Doe (R-7) · 2027 session'
        )
      ).toBeInTheDocument();
    });
  });

  test('given the feed has no credentials here then the page says it is not configured', async () => {
    // Given
    mockFetchTrackerBills.mockResolvedValue(null);

    // When
    renderSection();

    // Then
    expect(await screen.findByText('The bill feed is not configured here.')).toBeInTheDocument();
  });

  test('given the UK then the page says the tracker covers US bills only and asks for none', () => {
    // When
    renderSection('/uk/bills', 'uk');

    // Then
    expect(screen.getByText('PolicyEngine tracks US bills only for now.')).toBeInTheDocument();
    expect(mockFetchTrackerBills).not.toHaveBeenCalled();
  });
});
