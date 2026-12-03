import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderWithCountry, screen, userEvent, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useAppLocation } from '@/contexts/LocationContext';
import TrackedBillsPage from '@/pages/flagship/TrackedBills.page';
import {
  GA_2027_BILL,
  SECTION_BILLS,
  UT_ARCHIVE_BILL,
} from '@/tests/fixtures/pages/flagship/trackedBillsPageMocks';

const mockFetchTrackerBills = vi.fn();

vi.mock('@/api/billFeed', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/billFeed')>()),
  fetchTrackerBills: () => mockFetchTrackerBills(),
}));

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

const sessionTab = (name: RegExp) => screen.getByRole('tab', { name });

describe('TrackedBillsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchTrackerBills.mockResolvedValue(SECTION_BILLS);
  });

  test('given no session in the link then the 2027 sessions open, by state, with each session counted', async () => {
    // When
    renderSection();

    // Then
    expect(await screen.findByRole('region', { name: 'Georgia' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'New York' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Utah' })).not.toBeInTheDocument();
    expect(sessionTab(/2027 sessions/)).toHaveAttribute('aria-selected', 'true');
    expect(sessionTab(/2027 sessions/)).toHaveTextContent('2027 sessions · 3');
    expect(sessionTab(/2026 and earlier/)).toHaveTextContent('2026 and earlier · 2');
    expect(screen.getByRole('heading', { name: /Georgia · 2 reports/ })).toBeInTheDocument();
  });

  test('given a 2027 bill then its card says who introduced it and when', async () => {
    // When
    renderSection();

    // Then
    const georgia = await screen.findByRole('region', { name: 'Georgia' });
    expect(
      within(georgia).getAllByText(
        'Introduced January 12, 2027 by Jane Doe (R-7) · 2027-2028 Regular Session'
      )
    ).toHaveLength(2);
  });

  test('given the archive tab is clicked then the earlier analyses show and the link names the archive', async () => {
    // Given
    const user = userEvent.setup();
    renderSection();
    await screen.findByRole('region', { name: 'Georgia' });

    // When
    await user.click(sessionTab(/2026 and earlier/));

    // Then
    expect(await screen.findByRole('region', { name: 'Utah' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Federal' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Georgia' })).not.toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Location' })).toHaveTextContent(
      '/us/bills?session=archive'
    );
  });

  test('given a link to one state then only its bills show, without the state headings', async () => {
    // When
    renderSection('/us/bills?session=archive&state=ut');

    // Then
    expect(await screen.findByText(UT_ARCHIVE_BILL.title)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Utah ·/ })).not.toBeInTheDocument();
    expect(screen.queryByText(GA_2027_BILL.title)).not.toBeInTheDocument();
  });

  test('given a link to a state the session lacks then every state in the session shows', async () => {
    // When
    renderSection('/us/bills?session=2027&state=ut');

    // Then
    expect(await screen.findByRole('region', { name: 'Georgia' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'New York' })).toBeInTheDocument();
  });

  test('given a card is clicked then it opens the bill’s report', async () => {
    // Given
    const user = userEvent.setup();
    renderSection();

    // When
    await user.click(await screen.findByText(GA_2027_BILL.title));

    // Then
    expect(screen.getByRole('status', { name: 'Location' })).toHaveTextContent(
      `/us/report/bill/${GA_2027_BILL.id}`
    );
  });

  test('given no 2027 report yet then the section says so and offers the archive', async () => {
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
    expect(await screen.findByText(UT_ARCHIVE_BILL.title)).toBeInTheDocument();
  });

  test('given the feed has no credentials here then the section says it is not configured', async () => {
    // Given
    mockFetchTrackerBills.mockResolvedValue(null);

    // When
    renderSection();

    // Then
    expect(await screen.findByText('The bill feed is not configured here.')).toBeInTheDocument();
  });

  test('given the UK then the section says the tracker covers US bills only and asks for none', () => {
    // When
    renderSection('/uk/bills', 'uk');

    // Then
    expect(screen.getByText('PolicyEngine tracks US bills only for now.')).toBeInTheDocument();
    expect(mockFetchTrackerBills).not.toHaveBeenCalled();
  });
});
