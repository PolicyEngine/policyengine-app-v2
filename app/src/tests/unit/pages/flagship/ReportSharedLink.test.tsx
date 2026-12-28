import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { LocalStorageFlagshipReportStore } from '@/api/flagshipReportStore';
import type { FlagshipReportData } from '@/hooks/useFlagshipReport';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import { provisionPeriods, REPORT_META_KEY, saveReportMeta } from '@/libs/flagship/runReport';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  EXEMPTION_PATH,
  seedDeductionMetadata,
  US_REGIONS,
} from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  EXISTING_REPORT_ID,
  EXISTING_SIMULATIONS,
} from '@/tests/fixtures/hooks/useFlagshipReportMocks';
import { CPI_U_GROWTH } from '@/tests/fixtures/libs/flagship/reportGrowthSettingsMocks';
import {
  EXEMPTION_CURRENT_LAW_2028,
  EXEMPTION_SCHEDULE,
  EXEMPTION_SCHEDULE_PERIODS,
  EXEMPTION_SCHEDULE_POLICY,
  REPORT_YEAR_2028,
  SCHEDULE_REPORT_2028,
} from '@/tests/fixtures/pages/flagship/sharedReportMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const mockUseFlagshipReport = vi.fn();
const mockCalcStatus = vi.fn();
const mockRun = vi.fn();
const mockFindMine = vi.fn();
const mockCreate = vi.fn();

vi.mock('@/hooks/useFlagshipReport', () => ({
  isApiReportId: () => true,
  useFlagshipReport: () => mockUseFlagshipReport(),
}));

vi.mock('@/hooks/useCalculationStatus', () => ({
  useCalculationStatus: () => mockCalcStatus(),
}));

vi.mock('@/hooks/useStartCalculationOnLoad', () => ({
  useStartCalculationOnLoad: () => undefined,
}));

vi.mock('@/hooks/useReportValidationSnapshot', () => ({
  useReportValidationSnapshot: () => undefined,
}));

vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: mockRun, isRunning: false, error: null }),
}));

vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ findMine: mockFindMine, create: mockCreate }),
}));

vi.mock('@/components/flagship/CalibrationMatches', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/CalibrationMatches')>()),
  useCalibrationMatches: () => null,
}));

vi.mock('@/components/flagship/ValidationPanel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/ValidationPanel')>()),
  useModelTrackRecord: () => null,
}));

const COMPLETE_STATUS = {
  status: 'complete',
  isComplete: true,
  isError: false,
  result: createMockSocietyWideOutput(),
};

const ERROR_STATUS = {
  status: 'error',
  isComplete: false,
  isError: true,
  error: { message: 'Simulation failed' },
  result: null,
};

/** The 2028 report of the phased reform, as a shared link loads it. */
function sharedReport(overrides: Partial<FlagshipReportData> = {}): FlagshipReportData {
  return {
    report: SCHEDULE_REPORT_2028,
    simulations: EXISTING_SIMULATIONS,
    policies: [EXEMPTION_SCHEDULE_POLICY],
    isLoading: false,
    error: null,
    notFound: false,
    failedPolicyIds: [],
    policiesChecked: true,
    missingParameters: [],
    retry: vi.fn(),
    ...overrides,
  };
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = () => (
    <QueryClientProvider client={queryClient}>
      <FlagshipReportPage userReportId={EXISTING_REPORT_ID} />
    </QueryClientProvider>
  );
  const result = render(page());
  return { ...result, rerenderPage: () => result.rerender(page()) };
}

const openPanel = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: /open modify reform/i }));

describe('FlagshipReportPage from a shared link', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // No provenance stashed: this browser did not run the report.
    localStorage.clear();
    clearDraftReform();
    store.dispatch(clearMetadata());
    seedDeductionMetadata({ regions: US_REGIONS });
    mockFindMine.mockResolvedValue([]);
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'Phased exemption (adjusted)' });
    mockCalcStatus.mockReturnValue(COMPLETE_STATUS);
    mockUseFlagshipReport.mockReturnValue(sharedReport());
  });

  test('given a later report year then the panel shows the value that year ran, against that year’s law', async () => {
    // Given
    const user = userEvent.setup();
    renderPage();

    // When
    await openPanel(user);

    // Then
    const box = screen.getByLabelText(/personal exemption amount, 2028 onward/i);
    expect(box).toHaveValue(8000);
    const row = box.closest('[role="row"]') as HTMLElement;
    expect(
      within(row).getByText(`$${EXEMPTION_CURRENT_LAW_2028.toLocaleString('en-US')}`)
    ).toBeInTheDocument();
  });

  test('given only the population changes then recompute runs the same dated reform', async () => {
    // Given
    const user = userEvent.setup();
    renderPage();
    await openPanel(user);

    // When
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
    await user.click(await screen.findByRole('option', { name: /California/ }));
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    const [, , provisions, , year] = mockRun.mock.calls[0];
    expect(year).toBe(Number(REPORT_YEAR_2028));
    expect(provisionPeriods(provisions[0])).toEqual(EXEMPTION_SCHEDULE_PERIODS);
    // Saved to Your reforms as it ran.
    expect(mockCreate.mock.calls[0][0].parameters[0].values).toEqual(EXEMPTION_SCHEDULE);
  });

  test('given a failed run then Edit in Build puts the dated reform back in the draft', async () => {
    // Given
    const user = userEvent.setup();
    mockCalcStatus.mockReturnValue(ERROR_STATUS);
    renderPage();

    // When
    await user.click(screen.getByRole('button', { name: 'Edit in Build' }));

    // Then
    const draft = getDraftReform();
    expect(draft?.year).toBe(Number(REPORT_YEAR_2028));
    expect(draft?.provisions[0].intervals).toEqual(EXEMPTION_SCHEDULE);
    clearDraftReform();
  });

  test('given a failed run of three years then Edit in Build keeps them', async () => {
    // Given
    saveReportMeta(EXISTING_REPORT_ID, {
      title: 'Phased exemption',
      sourceNote: 'Hand-built draft',
      createdAt: '2026-11-20T09:00:00.000Z',
      budgetWindow: { startYear: Number(REPORT_YEAR_2028), windowSize: 3 },
    });
    const user = userEvent.setup();
    mockCalcStatus.mockReturnValue(ERROR_STATUS);
    renderPage();

    // When
    await user.click(screen.getByRole('button', { name: 'Edit in Build' }));

    // Then
    expect(getDraftReform()?.windowYears).toBe(3);
    clearDraftReform();
  });

  test('given the reform policy is still loading then the results show and only its changes wait for it', async () => {
    // Given: the results are in; the reform policy is not.
    const user = userEvent.setup();
    mockUseFlagshipReport.mockReturnValue(sharedReport({ policies: [] }));

    // When
    renderPage();
    await openPanel(user);

    // Then
    expect(screen.queryByRole('status', { name: 'Loading report' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading parameter names' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/personal exemption amount/i)).not.toBeInTheDocument();
  });

  test('given the reform policy arrives then the panel shows it, with nothing to recompute', async () => {
    // Given
    const user = userEvent.setup();
    mockUseFlagshipReport.mockReturnValue(sharedReport({ policies: [] }));
    const { rerenderPage } = renderPage();

    // When
    mockUseFlagshipReport.mockReturnValue(sharedReport());
    rerenderPage();
    await openPanel(user);

    // Then
    expect(screen.getByLabelText(/personal exemption amount, 2028 onward/i)).toHaveValue(8000);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('given the reform policy failed to load then the report shows without it', () => {
    // Given
    mockUseFlagshipReport.mockReturnValue(
      sharedReport({ policies: [], failedPolicyIds: [EXEMPTION_SCHEDULE_POLICY.id!] })
    );

    // When
    renderPage();

    // Then
    expect(screen.queryByRole('status', { name: 'Loading report' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Validation' })).toBeInTheDocument();
  });
});

describe('FlagshipReportPage and the growth settings of an indexed change', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    clearDraftReform();
    store.dispatch(clearMetadata());
    seedDeductionMetadata({ regions: US_REGIONS });
    mockFindMine.mockResolvedValue([]);
    mockCalcStatus.mockReturnValue(COMPLETE_STATUS);
    mockUseFlagshipReport.mockReturnValue(sharedReport());
    // This browser's record of the report keeps how Build indexed the exemption.
    await new LocalStorageFlagshipReportStore().create({
      countryId: 'us',
      apiReportId: EXISTING_REPORT_ID,
      title: 'Phased exemption',
      sourceNote: 'Hand-built draft',
      year: REPORT_YEAR_2028,
      reformId: null,
      growthSettings: { [EXEMPTION_PATH]: CPI_U_GROWTH },
    });
  });

  test('given the report saved its growth settings then Edit in Build reopens the change as indexed, with its yearly values', async () => {
    // Given
    const user = userEvent.setup();
    renderPage();
    await openPanel(user);

    // When
    await user.click(screen.getByRole('button', { name: /edit in build/i }));

    // Then
    const reopened = getDraftReform()?.provisions.find(
      (provision) => provision.path === EXEMPTION_PATH
    );
    expect(reopened).toMatchObject({ ...CPI_U_GROWTH, intervals: EXEMPTION_SCHEDULE });
    clearDraftReform();
  });

  test('given a record rewritten without its settings and report details that kept a copy of the changes then Edit in Build reopens the change as indexed', async () => {
    // Given: a build that kept no settings rewrote this browser's record
    // without its copy of the changes; the report's details, under the
    // same link, still hold the copy, with how Build indexed the exemption.
    localStorage.clear();
    await new LocalStorageFlagshipReportStore().create({
      countryId: 'us',
      apiReportId: EXISTING_REPORT_ID,
      title: 'Phased exemption',
      sourceNote: 'Hand-built draft',
      year: REPORT_YEAR_2028,
      reformId: null,
    });
    localStorage.setItem(
      REPORT_META_KEY,
      JSON.stringify({
        [EXISTING_REPORT_ID]: {
          schemaVersion: 2,
          title: 'Phased exemption',
          sourceNote: 'Hand-built draft',
          createdAt: '2026-11-20T09:00:00.000Z',
          provisions: [
            {
              path: EXEMPTION_PATH,
              breadcrumb: 'IRS → Income → Exemption → Amount',
              unit: 'currency-USD',
              baselineValue: 5000,
              value: 6000,
              intervals: EXEMPTION_SCHEDULE,
              ...CPI_U_GROWTH,
            },
          ],
        },
      })
    );
    const user = userEvent.setup();
    renderPage();
    await openPanel(user);

    // When
    await user.click(screen.getByRole('button', { name: /edit in build/i }));

    // Then
    const reopened = getDraftReform()?.provisions.find(
      (provision) => provision.path === EXEMPTION_PATH
    );
    expect(reopened).toMatchObject({ ...CPI_U_GROWTH, intervals: EXEMPTION_SCHEDULE });
    clearDraftReform();
  });

  test('given the report saved its growth settings then Edit in Build after a failed run reopens the change as indexed', async () => {
    // Given
    const user = userEvent.setup();
    mockCalcStatus.mockReturnValue(ERROR_STATUS);
    renderPage();

    // When
    await user.click(await screen.findByRole('button', { name: 'Edit in Build' }));

    // Then
    await waitFor(() =>
      expect(getDraftReform()?.provisions[0]).toMatchObject({
        path: EXEMPTION_PATH,
        ...CPI_U_GROWTH,
        intervals: EXEMPTION_SCHEDULE,
      })
    );
    clearDraftReform();
  });
});
