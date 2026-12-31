import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fetchRespondingTo, render, screen, userEvent, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { BillEconomy } from '@/hooks/useBillEconomy';
import BillReportPage from '@/pages/flagship/BillReport.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { seedMetadataError } from '@/tests/fixtures/hooks/useFlagshipMetadataStatusMocks';
import { CALCULATOR_ROUTES_NOT_SERVED } from '@/tests/fixtures/libs/flagship/calculatorRouteMocks';
import { mockCalibrationMatches } from '@/tests/fixtures/libs/flagship/calibrationMatchingMocks';
import {
  APPROVED_REPORT_CALCULATOR_URL,
  APPROVED_TRACKED_BILL,
  HOUSEHOLD_EXAMPLES_TRACKED_BILL,
  INTAKE_TRACKED_BILL,
  TRACKED_BILL,
  UNLISTED_BILL,
} from '@/tests/fixtures/libs/flagship/trackedBillMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

/** Whether the tracker's pages load (BILL_TRACKER_LIVE); each test starts with them up. */
const tracker = vi.hoisted(() => ({ live: true }));

vi.mock('@/libs/flagship/billTracker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/billTracker')>()),
  get BILL_TRACKER_LIVE() {
    return tracker.live;
  },
}));

const mockCalibrationMatchesForPaths = vi.fn();

vi.mock('@/libs/flagship/calibrationMatching', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/libs/flagship/calibrationMatching')>();
  return {
    ...actual,
    calibrationMatchesForPaths: (...args: unknown[]) => mockCalibrationMatchesForPaths(...args),
  };
});

const mockFetchTrackerBills = vi.fn();
const mockFetchTrackerBillDistricts = vi.fn();

vi.mock('@/api/billFeed', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/billFeed')>();
  return {
    ...actual,
    fetchTrackerBills: () => mockFetchTrackerBills(),
    fetchTrackerBillDistricts: (id: string) => mockFetchTrackerBillDistricts(id),
  };
});

vi.mock('@/components/flagship/report/DistrictImpactCard', () => ({
  default: ({ districts, modes }: { districts?: unknown[]; modes?: string[] }) => (
    <div>
      District map: {districts?.length ?? 'full results'} · {modes?.join(', ') ?? 'all views'}
    </div>
  ),
}));

const mockIsAlreadyCurrentLaw = vi.fn();

vi.mock('@/libs/flagship/billMetrics', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/libs/flagship/billMetrics')>();
  return {
    ...actual,
    isAlreadyCurrentLaw: (...args: Parameters<typeof actual.isAlreadyCurrentLaw>) =>
      mockIsAlreadyCurrentLaw(...args) ?? actual.isAlreadyCurrentLaw(...args),
  };
});

const mockUseBillEconomy = vi.fn();
const mockFetchMetadata = vi.fn();

vi.mock('@/api/metadata', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/metadata')>()),
  fetchMetadata: (...args: unknown[]) => mockFetchMetadata(...args),
}));

vi.mock('@/hooks/useBillEconomy', () => ({
  useBillEconomy: (...args: unknown[]) => mockUseBillEconomy(...args),
}));

vi.mock('@/components/flagship/report/EconomicImpactCharts', () => ({
  default: () => <div>Economic impact charts</div>,
}));

const mockRetry = vi.fn();

function economy(overrides: Partial<BillEconomy> = {}): BillEconomy {
  return {
    output: null,
    status: 'pending',
    reformPolicyId: '98557',
    baselinePolicyId: '2',
    year: '2026',
    region: 'us',
    retry: mockRetry,
    ...overrides,
  };
}

function renderReport(billId = 'us-hr1425') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <BillReportPage billId={billId} />
    </QueryClientProvider>
  );
}

describe('BillReportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchTrackerBills.mockResolvedValue([TRACKED_BILL]);
    mockFetchTrackerBillDistricts.mockResolvedValue(null);
    mockUseBillEconomy.mockReturnValue(economy());
    mockIsAlreadyCurrentLaw.mockReturnValue(undefined);
    mockCalibrationMatchesForPaths.mockResolvedValue(mockCalibrationMatches);
    // The calculator's own routes are not served here, so its checks read as unavailable.
    vi.stubGlobal('fetch', fetchRespondingTo(CALCULATOR_ROUTES_NOT_SERVED));
    // Tests that seed metadata must not leave it loaded for the next one.
    store.dispatch(clearMetadata());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    tracker.live = true;
  });

  test('given a bill then it uses the saved report sections', async () => {
    renderReport();

    await screen.findByRole('heading', { level: 1, name: TRACKED_BILL.title });
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Overview',
      'Economic impacts',
      'Districts',
      'Household',
      'Validation',
    ]);
    // The title names the bill; no place-and-status line runs under it.
    expect(screen.queryByText('US · In committee')).not.toBeInTheDocument();
  });

  test('given the page opens then the overview leads with stored estimates', async () => {
    renderReport();

    expect(await screen.findByText('$225.5bn')).toBeInTheDocument();
    expect(screen.getByText('Annual revenue loss')).toBeInTheDocument();
    expect(screen.getByText('39.9% decrease')).toBeInTheDocument();
    expect(screen.getByText('Stored estimates from the legislative tracker')).toBeInTheDocument();
  });

  test('given a federal bill then its stored budget reads as the overview does, not as state revenue', async () => {
    // Given
    const user = userEvent.setup();
    renderReport();

    // When
    await user.click(await screen.findByRole('tab', { name: 'Economic impacts' }));

    // Then
    const budget = screen.getByRole('region', { name: 'Budgetary impact' });
    expect(budget).toHaveTextContent('$225.5bnAnnual revenue loss');
    expect(budget).not.toHaveTextContent(/state revenue|−/);
  });

  test('given the page and its tabs open then no full run starts until asked', async () => {
    const user = userEvent.setup();
    seedDeductionMetadata();
    renderReport();

    await user.click(await screen.findByRole('tab', { name: 'Economic impacts' }));
    await user.click(screen.getByRole('tab', { name: 'Districts' }));
    expect(
      within(screen.getByRole('tabpanel')).getByText('The full results are not loaded.')
    ).toBeInTheDocument();
    expect(mockUseBillEconomy).not.toHaveBeenCalledWith(expect.anything(), { enabled: true });

    await user.click(screen.getByRole('button', { name: 'Calculate full results' }));
    expect(mockUseBillEconomy).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: TRACKED_BILL.id }),
      { enabled: true }
    );
    expect(
      within(screen.getByRole('tabpanel')).getByText('Calculating the full results')
    ).toBeInTheDocument();
  });

  test('given a federal bill then economic impacts word its stored budget as the overview does', async () => {
    const user = userEvent.setup();
    renderReport();

    await user.click(await screen.findByRole('tab', { name: 'Economic impacts' }));

    const budget = within(screen.getByRole('tabpanel')).getByRole('region', {
      name: 'Budgetary impact',
    });
    expect(budget).toHaveTextContent('Annual revenue loss');
    expect(budget).not.toHaveTextContent(/state revenue/i);
  });

  test('given a state bill then economic impacts word its stored budget as state revenue', async () => {
    const user = userEvent.setup();
    mockFetchTrackerBills.mockResolvedValue([
      { ...TRACKED_BILL, id: 'ut-hb106', jurisdiction: 'Utah', state: 'UT' },
    ]);
    renderReport('ut-hb106');

    await user.click(await screen.findByRole('tab', { name: 'Economic impacts' }));

    const budget = within(screen.getByRole('tabpanel')).getByRole('region', {
      name: 'Budgetary impact',
    });
    expect(budget).toHaveTextContent('Annual state revenue loss');
  });

  test('given the overview then summary, date and bill text show; the verdict is in Validation', async () => {
    const user = userEvent.setup();
    renderReport();

    expect(await screen.findByText(/Raises the CTC to \$5,000/)).toBeInTheDocument();
    // The tracker's author field is a post's author as often as a sponsor; it isn't shown.
    expect(screen.queryByText(/Sponsored by/)).not.toBeInTheDocument();
    expect(screen.getByText(/Analyzed July 6, 2026/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /bill text/i })).toHaveAttribute(
      'href',
      TRACKED_BILL.sourceUrl
    );
    expect(
      within(screen.getByRole('tabpanel')).queryByText(/fiscal-note range/)
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Validation' }));
    expect(
      within(screen.getByRole('tabpanel')).getAllByText(/Within fiscal-note range/).length
    ).toBeGreaterThanOrEqual(1);
  });

  test('given a 2027 bill then the overview says who introduced it and links its text', async () => {
    mockFetchTrackerBills.mockResolvedValue([INTAKE_TRACKED_BILL]);
    renderReport();

    expect(
      await screen.findByText(
        'Introduced January 12, 2027 by Primary Name (R-7) and 1 other · 2027 session'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /bill text/i })).toHaveAttribute(
      'href',
      INTAKE_TRACKED_BILL.billTextUrl
    );
  });

  test('given an approved bill then the overview links to the saved report its review approved', async () => {
    mockFetchTrackerBills.mockResolvedValue([APPROVED_TRACKED_BILL]);
    renderReport();

    const link = await screen.findByRole('link', { name: /approved report/i });
    expect(link).toHaveAttribute('href', APPROVED_REPORT_CALCULATOR_URL);
  });

  test('given a bill with no saved report, or one stored off policyengine.org, then the overview links none', async () => {
    mockFetchTrackerBills.mockResolvedValue([
      { ...APPROVED_TRACKED_BILL, appReportUrl: 'https://example.com/us/report/x' },
    ]);
    renderReport();

    expect(await screen.findByRole('link', { name: /bill text/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /approved report/i })).not.toBeInTheDocument();
  });

  test('given a tracked bill then the overview links to its tracker page', async () => {
    renderReport();

    const link = await screen.findByRole('link', { name: /bill tracker/i });
    expect(link).toHaveAttribute('href', TRACKED_BILL.trackerUrl);
    expect(link).toHaveAttribute('target', '_blank');
  });

  test('given the tracker is down then the overview links to no tracker page', async () => {
    tracker.live = false;
    renderReport();

    expect(await screen.findByRole('link', { name: /bill text/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /bill tracker/i })).not.toBeInTheDocument();
  });

  test('given the tracker id in upper case then the same report opens', async () => {
    renderReport('US-HR1425');

    expect(
      await screen.findByRole('heading', { level: 1, name: TRACKED_BILL.title })
    ).toBeInTheDocument();
  });

  test('given a bill not in the feed then it links to that bill in the tracker', async () => {
    mockFetchTrackerBills.mockResolvedValue([]);
    renderReport(UNLISTED_BILL.id);

    expect(await screen.findByText('This bill is not in the feed.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /bill tracker/i })).toHaveAttribute(
      'href',
      UNLISTED_BILL.trackerUrl
    );
  });

  test('given the tracker is down and a bill not in the feed then it offers only the bill list', async () => {
    tracker.live = false;
    mockFetchTrackerBills.mockResolvedValue([]);
    renderReport(UNLISTED_BILL.id);

    expect(await screen.findByText('This bill is not in the feed.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All bills' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /bill tracker/i })).not.toBeInTheDocument();
  });

  test('given the full run is calculating then economic impacts show its progress', async () => {
    const user = userEvent.setup();
    mockUseBillEconomy.mockReturnValue(
      economy({
        message: 'In queue (position 2)...',
        runStage: { stage: 'queued', floor: 0, max: 1, submittedAt: Date.now() },
      })
    );
    renderReport();

    await user.click(await screen.findByRole('tab', { name: 'Economic impacts' }));
    await user.click(screen.getByRole('button', { name: 'Calculate full results' }));

    expect(screen.getByText('Calculating the full results')).toBeInTheDocument();
    // A bar, with the queue position under it.
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByText('In queue (position 2)')).toBeInTheDocument();
    expect(screen.getByText('Later visits load from the cache.')).toBeInTheDocument();
    expect(screen.queryByText(/Estimated from typical run times/)).not.toBeInTheDocument();
    expect(screen.queryByText('Economic impact charts')).not.toBeInTheDocument();
    // The tracker's stored detail fills the wait.
    expect(screen.getByText('Income change by decile')).toBeInTheDocument();
    expect(screen.getByText('Winners and losers')).toBeInTheDocument();
    expect(screen.getByText('Poverty rate change')).toBeInTheDocument();
    // The change only: the rates before and after (16.9% → 14.5%) stay out.
    // (The overview, mounted but hidden, keeps its table's "Current law" heading.)
    const impacts = screen.getByRole('tabpanel');
    expect(within(impacts).queryByText('16.9%')).not.toBeInTheDocument();
    expect(within(impacts).queryByText('Current law')).not.toBeInTheDocument();
  });

  test('given the full run is calculating then its bar follows the clock from the job’s submission', async () => {
    // Given - the server received the job half of a typical US nationwide run (6 minutes) ago
    const user = userEvent.setup();
    mockUseBillEconomy.mockReturnValue(
      economy({
        progress: 1,
        runStage: { submittedAt: Date.now() - 3 * 60_000 },
        startedAt: Date.now(),
      })
    );
    renderReport();

    // When
    await user.click(await screen.findByRole('tab', { name: 'Economic impacts' }));
    await user.click(screen.getByRole('button', { name: 'Calculate full results' }));

    // Then - 85% at the typical time, so about 43% at half of it
    expect(
      screen.getByRole('progressbar', { name: 'Calculating the full results, about 43%' })
    ).toBeInTheDocument();
  });

  test('given the full run waiting for the server’s time then its card shows no bar yet', async () => {
    // Given - the bar appears before the reform policy is created and the run requested
    const user = userEvent.setup();
    mockUseBillEconomy.mockReturnValue(economy({ progress: 0 }));
    renderReport();

    // When
    await user.click(await screen.findByRole('tab', { name: 'Economic impacts' }));
    await user.click(screen.getByRole('button', { name: 'Calculate full results' }));

    // Then
    expect(screen.getByText('Calculating the full results')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  test('given the full results then the overview and charts use them', async () => {
    const user = userEvent.setup();
    mockUseBillEconomy.mockReturnValue(
      economy({ status: 'complete', output: createMockSocietyWideOutput() })
    );
    renderReport();

    await user.click(await screen.findByRole('tab', { name: 'Economic impacts' }));
    await user.click(screen.getByRole('button', { name: 'Calculate full results' }));
    expect(screen.getByText('Economic impact charts')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(screen.getByText('Annual government savings')).toBeInTheDocument();
    expect(screen.getByText('13.3% decrease')).toBeInTheDocument();
    expect(
      screen.queryByText(/Stored estimates from the legislative tracker/)
    ).not.toBeInTheDocument();
  });

  test('given the full run fails then it says so and can retry', async () => {
    const user = userEvent.setup();
    mockUseBillEconomy.mockReturnValue(economy({ status: 'error', message: 'Worker lost' }));
    renderReport();

    await user.click(await screen.findByRole('tab', { name: 'Economic impacts' }));
    await user.click(screen.getByRole('button', { name: 'Calculate full results' }));
    expect(screen.getByText('The full results could not be calculated')).toBeInTheDocument();
    expect(screen.getByText('Worker lost')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(mockRetry).toHaveBeenCalled();

    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(
      screen.getByText('Stored estimates from the legislative tracker · full results unavailable')
    ).toBeInTheDocument();
  });

  test('given the validation tab then external checks and the tracker provenance render', async () => {
    const user = userEvent.setup();
    renderReport();

    await user.click(await screen.findByRole('tab', { name: 'Validation' }));

    expect(
      screen.getByRole('heading', { level: 3, name: 'External estimates' })
    ).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Estimates for this bill' })).toBeInTheDocument();
    expect(screen.getByText('-$225.5B')).toBeInTheDocument();
    expect(screen.getByText('CRFB')).toBeInTheDocument();
    expect(screen.getByText(/later effective date/)).toBeInTheDocument();
    expect(
      screen.getByText(
        'Tracker estimate: policyengine-us 1.729.3 · populace-us 1.17.0 · computed July 9, 2026'
      )
    ).toBeInTheDocument();
  });

  test('given a bill without external checks then validation says no estimate is available', async () => {
    const user = userEvent.setup();
    // Each request gets its own body: the scorecard feeds answer with no rows.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ built: null, rows: [], unmappedCount: 0 }))
    );
    mockFetchTrackerBills.mockResolvedValue([{ ...TRACKED_BILL, validation: undefined }]);
    renderReport();

    await user.click(await screen.findByRole('tab', { name: 'Validation' }));

    const panel = screen.getByRole('tabpanel');
    expect(
      await within(panel).findByText('No external estimate is available for this reform.')
    ).toBeInTheDocument();
    expect(within(panel).queryByText(/fiscal-note range/)).not.toBeInTheDocument();
    // The tracker's provenance still says where the stored estimate came from.
    expect(
      within(panel).getByText(/^Tracker estimate: policyengine-us 1\.729\.3/)
    ).toBeInTheDocument();
  });

  test('given a state bill then its data check runs against that state and says so', async () => {
    const user = userEvent.setup();
    const SNAP_STANDARD_DEDUCTION_PATH = 'gov.usda.snap.income.deductions.standard';
    mockFetchTrackerBills.mockResolvedValue([
      {
        ...TRACKED_BILL,
        id: 'ut-sb60',
        jurisdiction: 'Utah',
        state: 'UT',
        provisions: [{ path: SNAP_STANDARD_DEDUCTION_PATH, value: 250 }],
      },
    ]);
    mockCalibrationMatchesForPaths.mockResolvedValue({
      ...mockCalibrationMatches,
      geography: 'UT',
    });
    renderReport('ut-sb60');

    await user.click(await screen.findByRole('tab', { name: 'Validation' }));

    expect(mockCalibrationMatchesForPaths).toHaveBeenCalledWith(
      [SNAP_STANDARD_DEDUCTION_PATH],
      'UT'
    );
    expect(await screen.findAllByText('IRS Statistics of Income · UT')).toHaveLength(2);
  });

  test('given metadata is still loading then the full run waits for it', async () => {
    const user = userEvent.setup();
    renderReport();

    await user.click(await screen.findByRole('tab', { name: 'Economic impacts' }));
    await user.click(screen.getByRole('button', { name: 'Calculate full results' }));
    expect(mockUseBillEconomy).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: TRACKED_BILL.id }),
      { enabled: false }
    );
  });

  test('given a bill already in current law then no run starts and the tracker estimate stays', async () => {
    const user = userEvent.setup();
    mockIsAlreadyCurrentLaw.mockReturnValue(true);
    renderReport();

    expect(
      await screen.findByText(
        'Estimates from the legislative tracker, against the law before this bill'
      )
    ).toBeInTheDocument();
    expect(mockUseBillEconomy).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: TRACKED_BILL.id }),
      { enabled: false }
    );
    await user.click(screen.getByRole('tab', { name: 'Economic impacts' }));
    expect(screen.getByText('This bill is already current law.')).toBeInTheDocument();
    expect(screen.getByText('Winners and losers')).toBeInTheDocument();
  });

  test('given a bill with example households then the overview shows them, each opening in the builder', async () => {
    mockFetchTrackerBills.mockResolvedValue([HOUSEHOLD_EXAMPLES_TRACKED_BILL]);
    renderReport(HOUSEHOLD_EXAMPLES_TRACKED_BILL.id);

    expect(
      await screen.findByRole('heading', { name: 'How the bill affects three households' })
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Open in the household builder' })).toHaveLength(
      3
    );
  });

  test('given a bill already in current law then its example households show without the builder', async () => {
    mockIsAlreadyCurrentLaw.mockReturnValue(true);
    mockFetchTrackerBills.mockResolvedValue([HOUSEHOLD_EXAMPLES_TRACKED_BILL]);
    renderReport(HOUSEHOLD_EXAMPLES_TRACKED_BILL.id);

    expect(
      await screen.findByRole('heading', { name: 'How the bill affects three households' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Open in the household builder' })
    ).not.toBeInTheDocument();
  });

  test('given the stored parameters disagree with the write-up then no run is offered and the tracker estimate stays', async () => {
    const user = userEvent.setup();
    // UT SB60 as the tracker stores it: a write-up of 4.5% → 4.45%, but
    // reform params of 0.045, the law before the bill.
    mockFetchTrackerBills.mockResolvedValue([
      {
        ...TRACKED_BILL,
        id: 'ut-sb60-bill',
        state: 'UT',
        title: 'Utah SB60: Income tax rate reduction (enacted)',
        provisions: [
          {
            path: 'gov.states.ut.tax.income.rate',
            value: 0.045,
            intervals: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 0.045 }],
            baselineIntervals: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 0.0445 }],
          },
        ],
        changes: [{ label: 'Income tax rate', before: '4.5%', after: '4.45%' }],
      },
    ]);
    renderReport('ut-sb60-bill');

    expect(
      await screen.findByText(
        'Stored estimates from the legislative tracker · full results unavailable'
      )
    ).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Economic impacts' }));
    const panel = screen.getByRole('tabpanel');
    expect(
      within(panel).getByText('The full results are not available for this bill.')
    ).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Calculate full results' })).toBeNull();
    // The tracker's own estimate still shows.
    expect(within(panel).getByRole('region', { name: 'Budgetary impact' })).toBeInTheDocument();
    expect(mockUseBillEconomy).not.toHaveBeenCalledWith(expect.anything(), { enabled: true });
  });

  test('given the tracker wrote up the changes then the overview lists them as scored', async () => {
    mockFetchTrackerBills.mockResolvedValue([
      {
        ...TRACKED_BILL,
        changes: [
          {
            label: 'Maximum credit per child',
            before: '$2,200',
            after: '$5,000',
            explanation: 'Raises the credit for each qualifying child.',
            section: 'Section 2',
          },
        ],
      },
    ]);
    renderReport();

    const list = await screen.findByRole('region', { name: 'Policy changes' });
    expect(within(list).getByText('Maximum credit per child')).toBeInTheDocument();
    expect(
      within(list).getByText('Raises the credit for each qualifying child.')
    ).toBeInTheDocument();
    expect(within(list).getByText('Section 2')).toBeInTheDocument();
    const row = within(list).getByRole('row', { name: /Maximum credit per child/ });
    expect(
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    ).toEqual(['$2,200', '$5,000', 'Jan 1, 2026', 'No end date']);
    expect(
      within(list)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent)
    ).toEqual(['Change', 'Current law', 'After', 'Start', 'End']);
    // The top box keeps the title only.
    const cover = screen.getByRole('heading', { level: 1 }).closest('header')!;
    expect(cover).not.toHaveTextContent('→');
  });

  test('given the metadata is still loading then provisions show placeholders, not paths', async () => {
    renderReport();

    const list = await screen.findByRole('region', { name: 'Policy changes' });
    expect(
      within(list).getByRole('status', { name: 'Loading parameter names' })
    ).toBeInTheDocument();
    // No raw path such as "gov.irs.credits.ctc.amount.base[0].amount" while it loads.
    expect(list).not.toHaveTextContent(/gov\./);
  });

  test('given an enacted bill without a write-up then its values read alone, not as current law', async () => {
    seedDeductionMetadata();
    mockIsAlreadyCurrentLaw.mockReturnValue(true);
    // Today's law already has the bill's $2,200.
    mockFetchTrackerBills.mockResolvedValue([
      { ...TRACKED_BILL, provisions: [{ path: 'gov.irs.credits.ctc.amount.base', value: 2200 }] },
    ]);
    renderReport();

    const list = await screen.findByRole('region', { name: 'Policy changes' });
    expect(within(list).getByText('Maximum credit per child')).toBeInTheDocument();
    // The parameter's own description is the detail.
    expect(within(list).getByText('Maximum credit per qualifying child.')).toBeInTheDocument();
    // Its results compare with the law before it, so today's law is not its "before".
    const row = within(list).getByRole('row', { name: /Maximum credit per child/ });
    // No "before" is known: the cell says so rather than inventing one.
    expect(
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    ).toEqual(['—', '$2,200', 'Jan 1, 2026', 'No end date']);
    expect(list).not.toHaveTextContent(/current law|now law/);
    expect(list).toHaveTextContent(/compare them with the law before the bill/);
    store.dispatch(clearMetadata());
  });

  test('given an enacted bill with the tracker’s baseline then the overview shows what it changed from', async () => {
    seedDeductionMetadata();
    mockIsAlreadyCurrentLaw.mockReturnValue(true);
    mockFetchTrackerBills.mockResolvedValue([
      {
        ...TRACKED_BILL,
        provisions: [
          {
            path: 'gov.irs.credits.ctc.amount.base',
            value: 2200,
            baselineIntervals: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 2000 }],
          },
        ],
      },
    ]);
    renderReport();

    const list = await screen.findByRole('region', { name: 'Policy changes' });
    const row = within(list).getByRole('row', { name: /Maximum credit per child/ });
    expect(
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    ).toEqual(['$2,000', '$2,200', 'Jan 1, 2026', 'No end date']);
    expect(list).not.toHaveTextContent(/compare them with the law before the bill/);
    store.dispatch(clearMetadata());
  });

  test('given dated provisions then each tracker row takes the dates of the parameter it names', async () => {
    const dated = (path: string, startDate: string, endDate: string, value: number) => ({
      path,
      value,
      intervals: [{ startDate, endDate, value }],
    });
    mockFetchTrackerBills.mockResolvedValue([
      {
        ...TRACKED_BILL,
        provisions: [
          dated('gov.states.ny.tax.income.main.single[7].rate', '2026-01-01', '2026-12-31', 0.108),
          dated('gov.states.ny.tax.income.main.joint[7].rate', '2026-01-01', '2026-12-31', 0.108),
          dated('gov.states.ny.tax.income.credits.eitc.match', '2027-01-01', '2100-12-31', 0.35),
        ],
        changes: [
          {
            label: 'Top rate',
            before: '10.30%',
            after: '10.80%',
            parameter: 'gov.states.ny.tax.income.main.{filing_status}[7].rate',
          },
          { label: 'EITC match', before: '30%', after: '35%' },
        ],
      },
    ]);
    renderReport();

    const list = await screen.findByRole('region', { name: 'Policy changes' });
    const cells = (name: RegExp) =>
      within(within(list).getByRole('row', { name }))
        .getAllByRole('cell')
        .map((cell) => cell.textContent);
    // "{filing_status}" matches every filing status the bill sets.
    expect(cells(/Top rate/)).toEqual(['10.30%', '10.80%', 'Jan 1, 2026', 'Dec 31, 2026']);
    // No parameter named, and the provisions' dates differ: none are claimed.
    expect(cells(/EITC match/)).toEqual(['30%', '35%', '—', '—']);
  });

  test('given stored districts then the districts tab maps them until the full results load', async () => {
    const user = userEvent.setup();
    mockFetchTrackerBillDistricts.mockResolvedValue([
      { district: 'KS-01', average_household_income_change: 5, winner_percentage: 0.04 },
      { district: 'KS-02', average_household_income_change: 3, winner_percentage: 0.02 },
    ]);
    renderReport();

    // The overview says districts are there, though no full run has started.
    expect(
      await screen.findByText('Compare income changes across districts on a map.')
    ).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Districts' }));

    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByText('The full results are not loaded.')).toBeInTheDocument();
    // No relative change is stored, so that view is not offered.
    expect(
      await within(panel).findByText('District map: 2 · absolute, winner-pct, loser-pct')
    ).toBeInTheDocument();
    expect(mockFetchTrackerBillDistricts).toHaveBeenCalledWith(TRACKED_BILL.id);
  });

  test('given a federal bill’s full results then the districts tab offers the state runs, not the nationwide districts', async () => {
    // Given
    const user = userEvent.setup();
    mockUseBillEconomy.mockReturnValue(
      economy({ status: 'complete', output: createMockSocietyWideOutput() })
    );
    renderReport();
    await user.click(await screen.findByRole('tab', { name: 'Districts' }));

    // When
    await user.click(screen.getByRole('button', { name: 'Calculate full results' }));

    // Then
    const panel = screen.getByRole('tabpanel');
    expect(
      await within(panel).findByRole('button', { name: 'Calculate district impacts' })
    ).toBeInTheDocument();
    expect(within(panel).queryByText(/District map: full results/)).not.toBeInTheDocument();
  });

  test('given a bill with no mapped provisions then it says the results cannot be calculated', async () => {
    const user = userEvent.setup();
    mockFetchTrackerBills.mockResolvedValue([{ ...TRACKED_BILL, provisions: [] }]);
    renderReport();

    expect(
      await screen.findByText(
        'Stored estimates from the legislative tracker · full results unavailable'
      )
    ).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Economic impacts' }));
    expect(screen.getByText(/provisions are mapped to model parameters yet/)).toBeInTheDocument();
    expect(screen.queryByText('Calculating the full results')).not.toBeInTheDocument();
  });

  test('given an unknown bill then says it is not in the feed', async () => {
    renderReport('missing-bill');

    expect(await screen.findByText('This bill is not in the feed.')).toBeInTheDocument();
  });

  test('given the feed is loading then the report placeholder holds its place', () => {
    mockFetchTrackerBills.mockReturnValue(new Promise(() => {}));

    renderReport();

    expect(screen.getByRole('status', { name: 'Loading the bill' })).toBeInTheDocument();
  });

  test('given the feed failed then try again asks for it again', async () => {
    // Given
    const user = userEvent.setup();
    mockFetchTrackerBills.mockRejectedValue(new Error('tracker down'));
    renderReport();
    // The feed retries once before failing, so give it past the retry delay.
    await screen.findByText('Could not load the bill feed', {}, { timeout: 5000 });
    mockFetchTrackerBills.mockResolvedValue([TRACKED_BILL]);

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    expect(
      await screen.findByRole('heading', { level: 1, name: TRACKED_BILL.title })
    ).toBeInTheDocument();
  });

  test('given the model metadata failed then the full results say so and ask for it again', async () => {
    // Given
    const user = userEvent.setup();
    mockFetchMetadata.mockReturnValue(new Promise(() => {}));
    seedMetadataError();
    renderReport();
    await user.click(await screen.findByRole('tab', { name: 'Economic impacts' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the parameters');

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    expect(mockFetchMetadata).toHaveBeenCalledWith('us');
    expect(screen.queryByText('Could not load the parameters')).not.toBeInTheDocument();
  });
});
