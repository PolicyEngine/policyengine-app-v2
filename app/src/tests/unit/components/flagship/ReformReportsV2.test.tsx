import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import ReformReports, { LatestReportBadge } from '@/components/flagship/ReformReports';
import type { ArchiveReport } from '@/hooks/useArchiveReport';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_COUNTRY_PACKAGE_VERSION,
  V2_ECONOMY_REPORT_ID,
  V2_REPORT_RUN_ID,
  V2_SAVED_BASELINE_POLICY_ID,
  v2EconomyReport,
  v2EconomyRun,
  v2ItemEnvelope,
  v2ItemsEnvelope,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { householdReportItem } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { answerArchiveQuestion } from '@/tests/fixtures/components/flagship/archiveQuestion';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { ARCHIVE_TEXT, archiveReportMock } from '@/tests/fixtures/hooks/useArchiveReportMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const mockPush = vi.fn();

vi.mock('@/contexts/NavigationContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/contexts/NavigationContext')>();
  return { ...actual, useAppNavigate: () => ({ push: mockPush, replace: vi.fn(), back: vi.fn() }) };
});

/**
 * A record of a report run on the v2 routes, as Your reforms lists it (an
 * account row keeps no year), showing its run.
 */
const v2Record = (overrides: Partial<FlagshipReportRecord> = {}): FlagshipReportRecord => ({
  id: '44444444-4444-4444-8444-444444444444',
  countryId: 'us',
  apiReportId: null,
  reportId: V2_ECONOMY_REPORT_ID,
  reportRunId: V2_REPORT_RUN_ID,
  title: 'Bigger CTC',
  sourceNote: null,
  createdAt: '2026-10-01T00:00:00Z',
  reformId: 'rf-bigger-ctc',
  ...overrides,
});

/** The read of the report by its ID, which names a run (`run_id`). */
const REPORT_READ_PATH = `/v2/reports/${V2_ECONOMY_REPORT_ID}`;

/**
 * Answers both reads of the report with the given one: the list route,
 * as its summary, and the read by its ID at a run.
 */
function stubSummary(summary: object) {
  return stubPublicApiFetch({
    '/v2/reports': () => jsonResponse(v2ItemsEnvelope([summary])),
    [REPORT_READ_PATH]: () => jsonResponse(v2ItemEnvelope(summary)),
  });
}

function renderReports(
  reports: FlagshipReportRecord[],
  onRerun = vi.fn(),
  archive?: ArchiveReport
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ReformReports countryId="us" reports={reports} onRerun={onRerun} archive={archive} />
    </QueryClientProvider>
  );
}

describe('ReformReports with reports on the v2 routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seedDeductionMetadata();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("given a succeeded v2 report then its row reads its year and status from the report at the record's current run", async () => {
    // Given
    const fetchStub = stubSummary({ ...v2EconomyReport({ year: 2028 }), result: undefined });

    // When
    renderReports([v2Record()]);

    // Then: the run is read by the report's ID, as the list route names no run
    expect(await screen.findByText('2028 report')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
    expect(
      requestsTo(fetchStub, REPORT_READ_PATH).map((url) => url.searchParams.get('run_id'))
    ).toEqual([V2_REPORT_RUN_ID]);
    expect(requestsTo(fetchStub, '/v2/reports')).toHaveLength(0);
  });

  test("given a saved report with no current run whose report another reader has run then its row shows none of that run's standing", async () => {
    // Given: a row migrated from API v1, not run since; another reader's run succeeded on the loaded model
    const fetchStub = stubSummary({
      ...v2EconomyReport({ year: 2028, run: v2EconomyRun({ policyengine_version: 'test' }) }),
      result: undefined,
    });

    // When
    renderReports([v2Record({ reportRunId: null })]);

    // Then: the report's year shows, and no run's status, date or results
    expect(await screen.findByText('2028 report')).toBeInTheDocument();
    expect(screen.queryByText('Done')).not.toBeInTheDocument();
    expect(screen.queryByText('Up to date')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Results from/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /view results/i })).not.toBeInTheDocument();
    expect(requestsTo(fetchStub, REPORT_READ_PATH)).toHaveLength(0);
  });

  test('given a v2 report then View results opens its link', async () => {
    // Given
    const user = userEvent.setup();
    stubSummary({ ...v2EconomyReport(), result: undefined });
    renderReports([v2Record()]);

    // When
    await user.click(await screen.findByRole('button', { name: /view results/i }));

    // Then
    expect(mockPush).toHaveBeenCalledWith('/us/report/44444444-4444-4444-8444-444444444444');
  });

  test('given a v2 report kept only in this browser then View results opens the report at its run', async () => {
    // Given: a browser record, which names the report and the run it calculated
    const user = userEvent.setup();
    stubSummary({ ...v2EconomyReport(), result: undefined });
    renderReports([v2Record({ id: 'lfr-browser-record', reportRunId: V2_REPORT_RUN_ID })]);

    // When
    await user.click(await screen.findByRole('button', { name: /view results/i }));

    // Then
    expect(mockPush).toHaveBeenCalledWith(
      `/us/report/${V2_ECONOMY_REPORT_ID}?run=${V2_REPORT_RUN_ID}`
    );
  });

  test('given a failed v2 report then its row says it failed', async () => {
    // Given
    stubSummary({
      ...v2EconomyReport({ status: 'failed', run: v2EconomyRun({ status: 'failed' }) }),
      result: undefined,
    });

    // When
    renderReports([v2Record()]);

    // Then
    expect(await screen.findByText('Failed')).toBeInTheDocument();
  });

  test('given a v2 report compared with a policy its record does not name then it reads as compared with a saved reform', async () => {
    // Given
    stubSummary({
      ...v2EconomyReport({
        baseline_simulation: v2Simulation({ policy_id: V2_SAVED_BASELINE_POLICY_ID }),
      }),
      result: undefined,
    });

    // When
    renderReports([v2Record()]);

    // Then
    expect(await screen.findByText('Compared with a saved reform')).toBeInTheDocument();
  });

  test('given a saved household report on an older .py version then its row offers no re-run of an economy report', async () => {
    // Given: a household report whose run used .py 9.4.0, not the loaded "test"
    const household = householdReportItem();
    stubPublicApiFetch({
      [`/v2/reports/${household.id}`]: () =>
        jsonResponse(v2ItemEnvelope({ ...household, result: null })),
    });

    // When
    renderReports([
      v2Record({ reportId: household.id, reportRunId: household.run?.id, title: 'Our family' }),
    ]);

    // Then
    expect(await screen.findByText('Done')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Re-run/ })).not.toBeInTheDocument();
  });

  test('given a saved household report then its row says it is a household report, with its year', async () => {
    // Given
    const household = householdReportItem();
    stubPublicApiFetch({
      [`/v2/reports/${household.id}`]: () =>
        jsonResponse(v2ItemEnvelope({ ...household, result: null })),
    });

    // When
    renderReports([
      v2Record({ reportId: household.id, reportRunId: household.run?.id, title: 'Our family' }),
    ]);

    // Then
    expect(await screen.findByText(`${household.year} household report`)).toBeInTheDocument();
  });

  test('given a v2 report run on the loaded .py version then it is up to date', async () => {
    // Given: the seeded metadata's version is "test".
    stubSummary({
      ...v2EconomyReport({ run: v2EconomyRun({ policyengine_version: 'test' }) }),
      result: undefined,
    });

    // When
    renderReports([v2Record()]);

    // Then
    expect(await screen.findByText('Up to date')).toBeInTheDocument();
  });

  test('given the archive action then each row offers Archive, which asks first and then archives that report', async () => {
    // Given
    const user = userEvent.setup();
    const archive = archiveReportMock();
    stubSummary({ ...v2EconomyReport({ year: 2028 }), result: undefined });
    renderReports([v2Record()], vi.fn(), archive);
    await screen.findByText('2028 report');

    // When
    await user.click(screen.getByRole('button', { name: 'Archive' }));

    // Then
    expect(screen.getByRole('alertdialog', { name: ARCHIVE_TEXT.QUESTION })).toBeInTheDocument();
    expect(archive.archiveReport).not.toHaveBeenCalled();

    // When
    await answerArchiveQuestion(user, 'Archive');

    // Then
    expect(archive.archiveReport).toHaveBeenCalledWith(v2Record());
  });

  test('given the archive action then a row saved before the switch, naming only an API v1 report, offers Archive too', async () => {
    // Given: a row naming API v1 report 902, which opens on the older report page
    stubPublicApiFetch();

    // When
    renderReports(
      [v2Record({ reportId: null, reportRunId: null, apiReportId: '902' })],
      vi.fn(),
      archiveReportMock()
    );

    // Then
    expect(screen.getByRole('button', { name: 'Archive' })).toBeInTheDocument();
  });

  test('given the archive action then an archived report’s row offers neither Archive nor Bring back', async () => {
    // Given
    stubSummary({ ...v2EconomyReport({ year: 2028 }), result: undefined });

    // When
    renderReports([v2Record({ archived: true })], vi.fn(), archiveReportMock());

    // Then
    expect(await screen.findByText('2028 report')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bring back' })).not.toBeInTheDocument();
  });

  test('given an archive still saving then its row waits', async () => {
    // Given
    stubSummary({ ...v2EconomyReport(), result: undefined });

    // When
    renderReports([v2Record()], vi.fn(), archiveReportMock({ pendingRecordIds: [v2Record().id] }));

    // Then
    expect(screen.getByRole('button', { name: 'Archive' })).toBeDisabled();
  });

  test('given an archive that failed then the list says so', async () => {
    // Given
    stubSummary({ ...v2EconomyReport(), result: undefined });

    // When
    renderReports([v2Record()], vi.fn(), archiveReportMock({ failedRecordId: v2Record().id }));

    // Then
    expect(screen.getByRole('alert')).toHaveTextContent(ARCHIVE_TEXT.ARCHIVE_FAILED);
  });

  test("given no archive action, as in the admin's view, then no row offers Archive, and an archived report is marked Archived", async () => {
    // Given
    stubSummary({ ...v2EconomyReport({ year: 2028 }), result: undefined });

    // When
    renderReports([
      v2Record({ archived: true }),
      v2Record({ id: '45454545-4545-4545-8545-454545454545', createdAt: '2026-09-01T00:00:00Z' }),
    ]);

    // Then
    expect(await screen.findAllByText('2028 report')).toHaveLength(2);
    expect(screen.getAllByText('Archived')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bring back' })).not.toBeInTheDocument();
  });
});

describe("ReformReports with an API v1 report, with API v2's catalog loaded", () => {
  /** The .py release before the loaded catalog's. */
  const EARLIER_POLICYENGINE_VERSION = '4.0.0';
  const API_V1_REPORT_ID = '9001';
  const apiV1Record = () =>
    v2Record({ apiReportId: API_V1_REPORT_ID, reportId: null, reportRunId: null, year: '2026' });
  /**
   * Answers API v1's read of the report, finished, with these fields in its
   * stored result beside the country package's version.
   */
  const stubApiV1Report = (resultFields: object) =>
    stubPublicApiFetch({
      [`/us/report/${API_V1_REPORT_ID}`]: () =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: {
            id: Number(API_V1_REPORT_ID),
            year: '2026',
            simulation_1_id: '101',
            simulation_2_id: '102',
            status: 'complete',
            finished_at: '2026-12-01T15:12:00Z',
            output: JSON.stringify({ model_version: V2_COUNTRY_PACKAGE_VERSION, ...resultFields }),
          },
        }),
    });

  beforeEach(async () => {
    vi.clearAllMocks();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    store.dispatch(clearMetadata());
  });

  test('given its result ran on the loaded .py version then it is up to date, with no re-run', async () => {
    // Given
    stubApiV1Report({ policyengine_bundle: { policyengine_version: TEST_POLICYENGINE_VERSION } });

    // When
    renderReports([apiV1Record()]);

    // Then
    expect(await screen.findByText('Up to date')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /re-run/i })).not.toBeInTheDocument();
  });

  test('given its result ran on an earlier .py version then it offers a re-run', async () => {
    // Given
    stubApiV1Report({
      policyengine_bundle: { policyengine_version: EARLIER_POLICYENGINE_VERSION },
    });

    // When
    renderReports([apiV1Record()]);

    // Then
    expect(await screen.findByText('Done')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /re-run/i })).toBeInTheDocument();
    expect(screen.queryByText('Up to date')).not.toBeInTheDocument();
  });

  test('given its result names no .py version then it counts as out of date and offers a re-run', async () => {
    // Given
    stubApiV1Report({ policyengine_bundle: { model_version: V2_COUNTRY_PACKAGE_VERSION } });

    // When
    renderReports([apiV1Record()]);

    // Then
    expect(await screen.findByText('Done')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /re-run/i })).toBeInTheDocument();
    expect(screen.queryByText('Up to date')).not.toBeInTheDocument();
  });
});

describe('LatestReportBadge with a report on the v2 routes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a v2 report no one has opened since it was migrated then the card shows no badge', async () => {
    // Given
    const fetchStub = stubSummary({
      ...v2EconomyReport({ status: 'not_run', run: null }),
      result: undefined,
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    // When
    render(
      <QueryClientProvider client={queryClient}>
        <LatestReportBadge countryId="us" report={v2Record({ reportRunId: null })} />
      </QueryClientProvider>
    );

    // Then
    await vi.waitFor(() => expect(requestsTo(fetchStub, '/v2/reports')).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText('In progress')).not.toBeInTheDocument();
  });

  test('given a v2 report running then the card says it is in progress', async () => {
    // Given
    stubSummary({ ...v2EconomyReport({ status: 'running' }), result: undefined });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    // When
    render(
      <QueryClientProvider client={queryClient}>
        <LatestReportBadge countryId="us" report={v2Record()} />
      </QueryClientProvider>
    );

    // Then
    expect(await screen.findByText('In progress')).toBeInTheDocument();
  });

  test('given a saved report with no current run whose report another reader is running then the card shows no badge', async () => {
    // Given
    const fetchStub = stubSummary({ ...v2EconomyReport({ status: 'running' }), result: undefined });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    // When
    render(
      <QueryClientProvider client={queryClient}>
        <LatestReportBadge countryId="us" report={v2Record({ reportRunId: null })} />
      </QueryClientProvider>
    );

    // Then
    await vi.waitFor(() => expect(requestsTo(fetchStub, '/v2/reports')).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('In progress')).not.toBeInTheDocument();
    expect(requestsTo(fetchStub, REPORT_READ_PATH)).toHaveLength(0);
  });
});
