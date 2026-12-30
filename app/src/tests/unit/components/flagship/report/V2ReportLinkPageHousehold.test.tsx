import { render, screen, userEvent } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import V2ReportLinkPage from '@/components/flagship/report/V2ReportLinkPage';
import { V2_HOUSEHOLD_REPORT_IDS } from '@/tests/fixtures/api/v2HouseholdReportMocks';

/**
 * Household reports on API v2's report links: a link has the same form as
 * an economy report's, `/{country}/report/{id}`, where the ID is a saved
 * report's (a user-report association's) with accounts, and the report's
 * own ID without them; the household report page shows it.
 */

const SAVED_REPORT_ID = 'abababab-abab-4bab-8bab-abababababab';
const NEWEST_RUN_ID = 'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd';

let mockIsAccount = true;
const mockSharedReport = vi.fn();
const mockNewestRun = vi.fn();
const mockReportRead = vi.fn();
vi.mock('@/hooks/useCurrentCountry', () => ({ useCurrentCountry: () => 'us' }));
vi.mock('@/hooks/useFlagshipStores', () => ({
  useFlagshipReportStore: () => ({ store: {}, isAccount: mockIsAccount, scope: 'test' }),
  useSharedReport: (link: string | undefined) => mockSharedReport(link),
}));
vi.mock('@/hooks/useV2Reports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV2Reports')>()),
  useNewestV2ReportRun: (countryId: string, reportId: string | undefined) =>
    mockNewestRun(countryId, reportId),
  useV2Report: (countryId: string, reportId: string | undefined, options: unknown) =>
    mockReportRead(countryId, reportId, options),
}));
// The two report pages, tested on their own: stand-ins show what each opens.
vi.mock('@/components/flagship/report/V2EconomyReportPage', () => ({
  default: ({ reportId, runId }: { reportId: string; runId: string | null }) => (
    <div aria-label="Economy report page">{`${reportId} · ${runId ?? 'no run'}`}</div>
  ),
}));
vi.mock('@/pages/flagship/SavedHouseholdReport.page', () => ({
  default: ({
    link,
    runId,
    linkRunReplaced,
  }: {
    link: string;
    runId: string | null;
    linkRunReplaced?: boolean;
  }) => (
    <div aria-label="Household report page">
      {`${link} · ${runId ?? 'no run'}${linkRunReplaced ? ' · changed since the link' : ''}`}
    </div>
  ),
}));

/**
 * The saved report as anyone holding its link reads it, naming its report
 * and its current run (none, as for a report API v1's saved-record
 * migration moved and nobody has run since).
 */
function sharedReport(currentRunId: string | null = V2_HOUSEHOLD_REPORT_IDS.RUN) {
  return {
    data: {
      record: {
        id: SAVED_REPORT_ID,
        countryId: 'us',
        apiReportId: null,
        reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
        reportRunId: currentRunId,
        title: 'Our family',
        sourceNote: null,
        createdAt: '2026-12-03T10:00:00Z',
      },
      baselineReform: null,
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  };
}

/** The report read at its run, as the economy report page reads it too: here only its kind matters. */
function readOfKind(kind: 'economy' | 'budget_window' | 'household') {
  return {
    report: undefined,
    state: undefined,
    kind,
    isLoading: false,
    error: null,
    notFound: kind === 'household',
    refetch: vi.fn(),
  };
}

/** No read of the report: with no run to read it at, the page sends none. */
function noRead() {
  return { ...readOfKind('economy'), kind: undefined, notFound: false };
}

/** The read of the report's runs: its kind, and its newest run, if any. */
function newestRunOf(
  kind: 'economy' | 'budget_window' | 'household',
  runId: string | null = NEWEST_RUN_ID
) {
  return { runId, kind, isLoading: false, notFound: false, error: null, refetch: vi.fn() };
}

function renderLink(link: string, runId: string | null = null) {
  render(<V2ReportLinkPage link={link} runId={runId} renderV1Report={() => <div>v1</div>} />);
}

describe('V2ReportLinkPage for household reports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAccount = true;
    mockSharedReport.mockReturnValue(sharedReport());
    mockReportRead.mockReturnValue(readOfKind('household'));
    mockNewestRun.mockReturnValue(newestRunOf('household'));
  });

  test("given a saved report's link naming a household report then the household report page opens the saved report", async () => {
    // When
    renderLink(SAVED_REPORT_ID);

    // Then
    expect(await screen.findByLabelText('Household report page')).toHaveTextContent(
      `${SAVED_REPORT_ID} · no run`
    );
    expect(mockReportRead).toHaveBeenCalledWith('us', V2_HOUSEHOLD_REPORT_IDS.REPORT, {
      runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
    });
    expect(screen.queryByLabelText('Economy report page')).not.toBeInTheDocument();
  });

  test("given a saved report's link naming a household report and another run then the household report page opens that run", async () => {
    // When
    renderLink(SAVED_REPORT_ID, NEWEST_RUN_ID);

    // Then
    expect(await screen.findByLabelText('Household report page')).toHaveTextContent(
      `${SAVED_REPORT_ID} · ${NEWEST_RUN_ID}`
    );
  });

  test('given a link to a run of the household report before the change then its page opens the current run', async () => {
    // Given: the run is no run of the report the saved report names now
    mockReportRead.mockImplementation(
      (_countryId: string, _reportId: string | undefined, { runId }: { runId: string | null }) =>
        runId === NEWEST_RUN_ID
          ? { ...readOfKind('household'), kind: null, notFound: true }
          : readOfKind('household')
    );

    // When
    renderLink(SAVED_REPORT_ID, NEWEST_RUN_ID);

    // Then
    expect(await screen.findByLabelText('Household report page')).toHaveTextContent(
      `${SAVED_REPORT_ID} · no run · changed since the link`
    );
  });

  test("given a saved report's link naming an economy report then the economy report page opens it, as before", async () => {
    // Given
    mockReportRead.mockReturnValue(readOfKind('economy'));

    // When
    renderLink(SAVED_REPORT_ID);

    // Then
    expect(await screen.findByLabelText('Economy report page')).toHaveTextContent(
      `${V2_HOUSEHOLD_REPORT_IDS.REPORT} · ${V2_HOUSEHOLD_REPORT_IDS.RUN}`
    );
  });

  test("given a saved report's link naming a household report with no current run then the household report page opens it, the report's kind read from its runs", async () => {
    // Given: no run to read the report at, so only its runs give its kind
    mockSharedReport.mockReturnValue(sharedReport(null));
    mockReportRead.mockReturnValue(noRead());
    mockNewestRun.mockReturnValue(newestRunOf('household', null));

    // When
    renderLink(SAVED_REPORT_ID);

    // Then: the household report page, whose first run only the owner starts
    expect(await screen.findByLabelText('Household report page')).toHaveTextContent(
      `${SAVED_REPORT_ID} · no run`
    );
    expect(mockNewestRun).toHaveBeenCalledWith('us', V2_HOUSEHOLD_REPORT_IDS.REPORT);
    expect(screen.queryByLabelText('Economy report page')).not.toBeInTheDocument();
  });

  test("given a saved report's link naming an economy report with no current run then the economy report page opens it with no run, the report's kind read from its runs", async () => {
    // Given
    mockSharedReport.mockReturnValue(sharedReport(null));
    mockReportRead.mockReturnValue(noRead());
    mockNewestRun.mockReturnValue(newestRunOf('economy', null));

    // When
    renderLink(SAVED_REPORT_ID);

    // Then
    expect(await screen.findByLabelText('Economy report page')).toHaveTextContent(
      `${V2_HOUSEHOLD_REPORT_IDS.REPORT} · no run`
    );
    expect(mockNewestRun).toHaveBeenCalledWith('us', V2_HOUSEHOLD_REPORT_IDS.REPORT);
  });

  test("given a saved report's link with no current run whose report's runs are still being read then neither report page opens", async () => {
    // Given: the economy report page would start the report's first run
    mockSharedReport.mockReturnValue(sharedReport(null));
    mockReportRead.mockReturnValue(noRead());
    mockNewestRun.mockReturnValue({ ...newestRunOf('economy', null), kind: null, isLoading: true });

    // When
    renderLink(SAVED_REPORT_ID);

    // Then
    expect(await screen.findByRole('status', { name: 'Loading report' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Economy report page')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Household report page')).not.toBeInTheDocument();
  });

  test("given a saved report's link with no current run whose report's runs could not be read then the page says the report could not be loaded, and Try again reads them again", async () => {
    // Given
    const refetch = vi.fn();
    mockSharedReport.mockReturnValue(sharedReport(null));
    mockReportRead.mockReturnValue(noRead());
    mockNewestRun.mockReturnValue({
      ...newestRunOf('economy', null),
      kind: null,
      error: new Error('The service is unavailable.'),
      refetch,
    });
    const user = userEvent.setup();

    // When
    renderLink(SAVED_REPORT_ID);
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    // Then
    expect(screen.getByText('Could not load the report')).toBeInTheDocument();
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('Economy report page')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Household report page')).not.toBeInTheDocument();
  });

  test("given a saved report's link with no current run whose report API v2 doesn't find then the page says the report is not found", async () => {
    // Given
    mockSharedReport.mockReturnValue(sharedReport(null));
    mockReportRead.mockReturnValue(noRead());
    mockNewestRun.mockReturnValue({
      ...newestRunOf('economy', null),
      kind: null,
      notFound: true,
      error: new Error('Report not found'),
    });

    // When
    renderLink(SAVED_REPORT_ID);

    // Then
    expect(await screen.findByText('Report not found')).toBeInTheDocument();
    expect(screen.queryByLabelText('Economy report page')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Household report page')).not.toBeInTheDocument();
  });

  test('given a saved report that is shown and a later read of it that fails then the report stays', async () => {
    // Given: the query keeps the report it read before
    mockSharedReport.mockReturnValue({ ...sharedReport(), isError: true });
    mockReportRead.mockReturnValue(readOfKind('economy'));

    // When
    renderLink(SAVED_REPORT_ID);

    // Then
    expect(await screen.findByLabelText('Economy report page')).toBeInTheDocument();
    expect(screen.queryByText('Could not load the report')).not.toBeInTheDocument();
  });

  test('given a link without accounts to a household report naming no run then the household report page opens its newest run', async () => {
    // Given
    mockIsAccount = false;

    // When
    renderLink(V2_HOUSEHOLD_REPORT_IDS.REPORT);

    // Then
    expect(await screen.findByLabelText('Household report page')).toHaveTextContent(
      `${V2_HOUSEHOLD_REPORT_IDS.REPORT} · ${NEWEST_RUN_ID}`
    );
  });

  test('given a link without accounts to a household report naming a run then the household report page opens that run', async () => {
    // Given
    mockIsAccount = false;

    // When
    renderLink(V2_HOUSEHOLD_REPORT_IDS.REPORT, V2_HOUSEHOLD_REPORT_IDS.RUN);

    // Then
    expect(await screen.findByLabelText('Household report page')).toHaveTextContent(
      `${V2_HOUSEHOLD_REPORT_IDS.REPORT} · ${V2_HOUSEHOLD_REPORT_IDS.RUN}`
    );
    expect(mockReportRead).toHaveBeenCalledWith('us', V2_HOUSEHOLD_REPORT_IDS.REPORT, {
      runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
    });
  });
});
