import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord, NewFlagshipReport } from '@/api/flagshipReportStore';
import SaveHouseholdReportForm from '@/components/flagship/household/SaveHouseholdReportForm';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';
import { V2_HOUSEHOLD_REPORT_IDS } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { V2_CODEC_YEAR } from '@/tests/fixtures/models/household/v2DocumentCodecMocks';

/** The saved report's ID, its link with an account. */
const SAVED_REPORT_ID = 'abababab-abab-4bab-8bab-abababababab';
/** A browser record's ID, which links nothing: its link names the report and its run. */
const BROWSER_RECORD_ID = 'lfr-household-report';
const REPORT_NAME = 'Our family under the EITC bill';
/** The saved reforms (`/v2/user-policies` rows) the report ran and was compared with. */
const SAVED_REFORM_ID = 'efefefef-efef-4fef-8fef-efefefefefef';
const SAVED_BASELINE_REFORM_ID = '12121212-1212-4212-8212-121212121212';

const mockCreateRecord = vi.fn();
const mockSubmitReport = vi.fn();
let mockIsAccount = true;
vi.mock('@/hooks/useFlagshipStores', () => ({
  useFlagshipReportStore: () => ({
    store: { create: (...args: unknown[]) => mockCreateRecord(...args) },
    isAccount: mockIsAccount,
    scope: 'test',
  }),
}));
// Saving must not calculate the report again: nothing may create one.
vi.mock('@/api/v2HouseholdReports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2HouseholdReports')>()),
  submitV2HouseholdReport: (...args: unknown[]) => mockSubmitReport(...args),
}));

/** The record a store answers a creation with, under the ID it gives it. */
function createdRecord(id: string) {
  return async (report: NewFlagshipReport): Promise<FlagshipReportRecord> =>
    ({ ...report, id, createdAt: '2026-12-03T10:00:00Z' }) as FlagshipReportRecord;
}

function renderForm(
  savedReforms: { reformId?: string | null; baselineReformId?: string | null } = {},
  queryClient: QueryClient = testQueryClient()
) {
  render(
    <QueryClientProvider client={queryClient}>
      <SaveHouseholdReportForm
        countryId="us"
        year={V2_CODEC_YEAR}
        report={{ reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT, runId: V2_HOUSEHOLD_REPORT_IDS.RUN }}
        {...savedReforms}
      />
    </QueryClientProvider>
  );
}

describe('SaveHouseholdReportForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAccount = true;
    mockCreateRecord.mockImplementation(createdRecord(SAVED_REPORT_ID));
  });

  test('given a calculated household report and a name then Save keeps it in the account with its run as current, without calculating it again', async () => {
    // Given
    const user = userEvent.setup();
    renderForm();

    // When
    await user.type(screen.getByLabelText('Report name'), REPORT_NAME);
    await user.click(screen.getByRole('button', { name: 'Save report' }));

    // Then
    expect(await screen.findByRole('link', { name: /Open the saved report/ })).toHaveAttribute(
      'href',
      `/us/report/${SAVED_REPORT_ID}`
    );
    expect(mockCreateRecord).toHaveBeenCalledOnce();
    expect(mockCreateRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        countryId: 'us',
        apiReportId: null,
        reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
        reportRunId: V2_HOUSEHOLD_REPORT_IDS.RUN,
        title: REPORT_NAME,
        year: V2_CODEC_YEAR,
      })
    );
    expect(mockSubmitReport).not.toHaveBeenCalled();
  });

  test("given a save then the saved report holds no parameter values, as its page reads the report's policies", async () => {
    // Given
    const user = userEvent.setup();
    renderForm();

    // When
    await user.click(screen.getByRole('button', { name: 'Save report' }));

    // Then
    await screen.findByRole('link', { name: /Open the saved report/ });
    expect(mockCreateRecord.mock.calls[0][0]).not.toHaveProperty('provisions');
  });

  test('given no account then Save keeps the report in this browser, linked by its report and run', async () => {
    // Given
    mockIsAccount = false;
    mockCreateRecord.mockImplementation(createdRecord(BROWSER_RECORD_ID));
    const user = userEvent.setup();
    renderForm();

    // When
    await user.click(screen.getByRole('button', { name: 'Save report' }));

    // Then
    expect(await screen.findByRole('link', { name: /Open the saved report/ })).toHaveAttribute(
      'href',
      `/us/report/${V2_HOUSEHOLD_REPORT_IDS.REPORT}?run=${V2_HOUSEHOLD_REPORT_IDS.RUN}`
    );
  });

  test('given no name then the report is saved without one', async () => {
    // Given
    const user = userEvent.setup();
    renderForm();

    // When
    await user.click(screen.getByRole('button', { name: 'Save report' }));

    // Then
    await screen.findByRole('link', { name: /Open the saved report/ });
    expect(mockCreateRecord).toHaveBeenCalledWith(expect.objectContaining({ title: null }));
  });

  test('given the save fails then it says why, and Save tries again', async () => {
    // Given
    mockCreateRecord
      .mockRejectedValueOnce(new Error('The account could not be reached.'))
      .mockImplementation(createdRecord(SAVED_REPORT_ID));
    const user = userEvent.setup();
    renderForm();

    // When
    await user.click(screen.getByRole('button', { name: 'Save report' }));

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent('The account could not be reached.');
    await user.click(screen.getByRole('button', { name: 'Save report' }));
    expect(await screen.findByRole('link', { name: /Open the saved report/ })).toBeInTheDocument();
    expect(mockCreateRecord).toHaveBeenCalledTimes(2);
  });

  test('given the saved reforms the report ran then the saved report records them, so the report list shows it under its reform', async () => {
    // Given
    const user = userEvent.setup();
    renderForm({ reformId: SAVED_REFORM_ID, baselineReformId: SAVED_BASELINE_REFORM_ID });

    // When
    await user.click(screen.getByRole('button', { name: 'Save report' }));

    // Then
    await screen.findByRole('link', { name: /Open the saved report/ });
    expect(mockCreateRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        reformId: SAVED_REFORM_ID,
        baselineReformId: SAVED_BASELINE_REFORM_ID,
      })
    );
  });

  test("given a save then the session's report lists are read again, so its reform lists it at once", async () => {
    // Given
    const queryClient = testQueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const user = userEvent.setup();
    renderForm({}, queryClient);

    // When
    await user.click(screen.getByRole('button', { name: 'Save report' }));

    // Then
    await screen.findByRole('link', { name: /Open the saved report/ });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: flagshipReportQueryKeys.all });
  });
});
