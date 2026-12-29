import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import ReformReports from '@/components/flagship/ReformReports';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  v2EconomyReport,
  v2ItemEnvelope,
  v2ItemsEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_HOUSEHOLD_REPORT_IDS } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  CURRENT_LAW_HOUSEHOLD_RECORD,
  CURRENT_LAW_RECORD,
  CURRENT_LAW_TEXT,
  currentLawReportRoutes,
  DELETED_REFORM_RECORD,
  onePolicyHouseholdReport,
} from '@/tests/fixtures/components/flagship/currentLawReportsMocks';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** App v3 on API v2: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** A saved reform the one-policy household report below ran. */
const SAVED_REFORM = { id: '71717171-7171-4717-8717-717171717171', label: 'A saved CTC' };

const HOUSEHOLD_REPORT_PATH = `/v2/reports/${V2_HOUSEHOLD_REPORT_IDS.REPORT}`;

function renderList(reports: FlagshipReportRecord[], { currentLawList = true } = {}) {
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <ReformReports
        countryId="us"
        reports={reports}
        reformName={(reformId) => (reformId === SAVED_REFORM.id ? SAVED_REFORM.label : undefined)}
        currentLawList={currentLawList}
      />
    </QueryClientProvider>
  );
}

/** The report row an element is in. */
const rowOf = (element: HTMLElement) => element.closest<HTMLElement>('[data-report-row]');

const currentLawList = () => screen.getByRole('region', { name: CURRENT_LAW_TEXT.LIST });

describe('ReformReports as the list of reports that name no saved reform', () => {
  beforeEach(() => {
    seedDeductionMetadata();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given reports of current law alone, society-wide and household, then no row says a reform is not saved', async () => {
    // Given
    stubPublicApiFetch(currentLawReportRoutes());

    // When
    renderList([CURRENT_LAW_RECORD, CURRENT_LAW_HOUSEHOLD_RECORD]);

    // Then
    await waitFor(() => expect(within(currentLawList()).getAllByText('Done')).toHaveLength(2));
    expect(screen.queryByText(CURRENT_LAW_TEXT.REFORM_NOT_SAVED)).not.toBeInTheDocument();
  });

  test('given a report with a reform then its row says its reform isn’t saved, and in a reform’s list it does not', async () => {
    // Given
    stubPublicApiFetch(currentLawReportRoutes());

    // When
    const { unmount } = renderList([DELETED_REFORM_RECORD]);

    // Then
    expect(await screen.findByText(CURRENT_LAW_TEXT.REFORM_NOT_SAVED)).toBeInTheDocument();

    // When
    unmount();
    renderList([DELETED_REFORM_RECORD], { currentLawList: false });

    // Then
    expect(await screen.findByText('2027 report')).toBeInTheDocument();
    expect(screen.queryByText(CURRENT_LAW_TEXT.REFORM_NOT_SAVED)).not.toBeInTheDocument();
  });

  test('given a report whose reform isn’t saved then its row is headed by the report’s name, over its year', async () => {
    // Given
    stubPublicApiFetch(currentLawReportRoutes());

    // When: the second has no name
    renderList([DELETED_REFORM_RECORD, { ...DELETED_REFORM_RECORD, id: 'unnamed', title: null }]);

    // Then
    const [named, unnamed] = await screen.findAllByText(CURRENT_LAW_TEXT.REFORM_NOT_SAVED);
    expect(rowOf(named)).toHaveTextContent(
      `Bigger CTC2027 report · ${CURRENT_LAW_TEXT.REFORM_NOT_SAVED}`
    );
    expect(rowOf(unnamed)).toHaveTextContent(`2027 report${CURRENT_LAW_TEXT.REFORM_NOT_SAVED}`);
  });

  test('given reports that couldn’t be read, or that only API v1 holds, then each row is headed by its name', async () => {
    // Given: nothing answers for the first report
    stubPublicApiFetch({
      '/us/report/9001': () =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: { id: 9001, year: '2026', status: 'complete', output: null },
        }),
    });

    // When
    renderList([
      { ...DELETED_REFORM_RECORD, title: 'Utah HB 1' },
      {
        ...DELETED_REFORM_RECORD,
        id: 'api-v1-report',
        title: 'Ohio SB 2',
        apiReportId: '9001',
        reportId: null,
        reportRunId: null,
      },
    ]);

    // Then
    expect(await screen.findByText('2026 report')).toBeInTheDocument();
    expect(rowOf(screen.getByText('Utah HB 1'))).toHaveTextContent('Utah HB 1ReportRun Dec 25');
    expect(rowOf(screen.getByText('Ohio SB 2'))).toHaveTextContent('Ohio SB 22026 report');
    expect(screen.queryByText(CURRENT_LAW_TEXT.REFORM_NOT_SAVED)).not.toBeInTheDocument();
  });

  test('given other rows then the year heads them, whatever the report’s name', async () => {
    // Given
    stubPublicApiFetch(currentLawReportRoutes());

    // When: a household report of current law alone, then a report in a reform's list
    const { unmount } = renderList([CURRENT_LAW_HOUSEHOLD_RECORD]);

    // Then
    expect(await screen.findByText('2026 household report')).toBeInTheDocument();
    expect(screen.queryByText(CURRENT_LAW_HOUSEHOLD_RECORD.title!)).not.toBeInTheDocument();

    // When
    unmount();
    renderList([DELETED_REFORM_RECORD], { currentLawList: false });

    // Then
    expect(await screen.findByText('2027 report')).toBeInTheDocument();
    expect(screen.queryByText(DELETED_REFORM_RECORD.title!)).not.toBeInTheDocument();
  });

  test('given a report with a reform that has no current run then its row reads its summary, and says its reform isn’t saved', async () => {
    // Given: a row migrated from API v1, not run since
    const fetchStub = stubPublicApiFetch({
      '/v2/reports': () =>
        jsonResponse(v2ItemsEnvelope([{ ...v2EconomyReport(), result: undefined }])),
    });

    // When
    renderList([{ ...CURRENT_LAW_RECORD, reportRunId: null }]);

    // Then
    expect(await screen.findByText(CURRENT_LAW_TEXT.REFORM_NOT_SAVED)).toBeInTheDocument();
    expect(requestsTo(fetchStub, `/v2/reports/${V2_ECONOMY_REPORT_ID}`)).toHaveLength(0);
  });

  test('given a report only API v1 holds then its row says nothing of a reform', async () => {
    // Given
    stubPublicApiFetch({
      '/us/report/9001': () =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: { id: 9001, year: '2026', status: 'complete', output: null },
        }),
    });

    // When
    renderList([{ ...CURRENT_LAW_RECORD, apiReportId: '9001', reportId: null, reportRunId: null }]);

    // Then
    expect(await within(currentLawList()).findByText('Done')).toBeInTheDocument();
    expect(screen.queryByText(CURRENT_LAW_TEXT.REFORM_NOT_SAVED)).not.toBeInTheDocument();
  });

  test('given a household report on one saved reform, kept as its baseline, then its row names that reform and compares it with nothing', async () => {
    // Given
    stubPublicApiFetch({
      [HOUSEHOLD_REPORT_PATH]: () => jsonResponse(v2ItemEnvelope(onePolicyHouseholdReport())),
    });

    // When
    renderList([{ ...CURRENT_LAW_HOUSEHOLD_RECORD, baselineReformId: SAVED_REFORM.id }]);

    // Then
    expect(await screen.findByText('Done')).toBeInTheDocument();
    expect(screen.getByText(SAVED_REFORM.label)).toBeInTheDocument();
    expect(screen.queryByText(/Compared with/)).not.toBeInTheDocument();
    expect(screen.queryByText(CURRENT_LAW_TEXT.REFORM_NOT_SAVED)).not.toBeInTheDocument();
  });

  test('given a reform’s list then a household report on one reform alone is compared as before', async () => {
    // Given
    stubPublicApiFetch({
      [HOUSEHOLD_REPORT_PATH]: () => jsonResponse(v2ItemEnvelope(onePolicyHouseholdReport())),
    });

    // When
    renderList(
      [
        { ...CURRENT_LAW_HOUSEHOLD_RECORD, baselineReformId: SAVED_REFORM.id },
        { ...CURRENT_LAW_HOUSEHOLD_RECORD, id: 'second-saved-report' },
      ],
      { currentLawList: false }
    );

    // Then
    expect(await screen.findByText('Compared with a saved reform')).toBeInTheDocument();
    expect(screen.getByText(`Compared with ${SAVED_REFORM.label}`)).toBeInTheDocument();
  });

  test('given a household report on one reform its association no longer names then its row says so, and compares it with nothing', async () => {
    // Given
    stubPublicApiFetch({
      [HOUSEHOLD_REPORT_PATH]: () => jsonResponse(v2ItemEnvelope(onePolicyHouseholdReport())),
    });

    // When
    renderList([CURRENT_LAW_HOUSEHOLD_RECORD]);

    // Then
    expect(await screen.findByText(CURRENT_LAW_TEXT.REFORM_NOT_SAVED)).toBeInTheDocument();
    expect(screen.queryByText(/Compared with/)).not.toBeInTheDocument();
  });
});
