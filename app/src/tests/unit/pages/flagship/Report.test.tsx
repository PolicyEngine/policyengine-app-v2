import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import type { FlagshipReportMeta } from '@/libs/flagship/runReport';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { seedMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { saveComparedReform } from '@/tests/fixtures/hooks/comparedReformMocks';
import { scorecardClaim } from '@/tests/fixtures/libs/flagship/scorecardComparisonMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const mockCalcStatus = vi.fn();
// The report's policies; a baseline policy with parameters is a custom baseline.
const mockPolicies = vi.hoisted(() => ({ current: [] as unknown[] }));
// The policies that failed to load, by id.
const mockFailedPolicyIds = vi.hoisted(() => ({ current: [] as string[] }));
const mockRetry = vi.fn();

const META: FlagshipReportMeta = {
  title: 'Test Reform',
  sourceNote: 'Hand-built',
  createdAt: '2026-10-13T00:00:00Z',
};
let mockMeta: FlagshipReportMeta = META;
const mockStartCalculationOnLoad = vi.fn();

vi.mock('@/hooks/useFlagshipReport', () => ({
  isApiReportId: () => true,
  useFlagshipReport: () => ({
    report: { id: 'r1', countryId: 'us', year: '2026', label: 'Test Reform' },
    simulations: [
      { id: 's1', populationId: 'us', policyId: '2' },
      { id: 's2', populationId: 'us', policyId: '9' },
    ],
    policies: mockPolicies.current,
    isLoading: false,
    failedPolicyIds: mockFailedPolicyIds.current,
    policiesChecked: true,
    missingParameters: [],
    retry: mockRetry,
  }),
}));

vi.mock('@/hooks/useCalculationStatus', () => ({
  useCalculationStatus: () => mockCalcStatus(),
}));

vi.mock('@/hooks/useStartCalculationOnLoad', () => ({
  useStartCalculationOnLoad: (args: unknown) => mockStartCalculationOnLoad(args),
}));

vi.mock('@/hooks/useReportValidationSnapshot', () => ({
  useReportValidationSnapshot: () => undefined,
}));

vi.mock('@/components/flagship/CalibrationMatches', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/CalibrationMatches')>()),
  useCalibrationMatches: () => null,
}));

vi.mock('@/components/flagship/ValidationPanel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/ValidationPanel')>()),
  useModelTrackRecord: () => null,
}));

vi.mock('@/utils/reportSimulations', () => ({
  allSimulationsLoaded: () => true,
}));

vi.mock('@/libs/flagship/runReport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/runReport')>()),
  readReportMeta: () => mockMeta,
}));

vi.mock('@/api/budgetWindow', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/budgetWindow')>()),
  fetchBudgetWindow: async () => ({ status: 'computing', result: null, progress: 10 }),
}));

const CTC_PATH = 'gov.irs.credits.ctc.amount.base[0].amount';
/** The report's reform policy (simulation s2's): one Child Tax Credit change. */
const CTC_REFORM_POLICY = {
  id: '9',
  label: 'CTC to $2,500',
  parameters: [
    {
      name: CTC_PATH,
      values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 2500 }],
    },
  ],
};

/**
 * The report's changes come from its reform policy: load it, with the
 * parameter's name and current law ($2,200) the change is read against.
 */
function loadCtcReform() {
  seedMetadata({
    countryId: 'us',
    parameters: {
      [CTC_PATH]: {
        parameter: CTC_PATH,
        label: 'Base amount',
        type: 'parameter',
        unit: 'currency-USD',
        values: { '2025-01-01': 2200 },
      },
    },
    regions: [],
    firstYear: 2025,
    lastYear: 2035,
  });
  mockPolicies.current = [CTC_REFORM_POLICY];
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <FlagshipReportPage userReportId="r1" />
    </QueryClientProvider>
  );
}

describe('FlagshipReportPage', () => {
  beforeEach(() => {
    mockCalcStatus.mockReset();
    mockMeta = META;
    mockPolicies.current = [];
    mockFailedPolicyIds.current = [];
    mockRetry.mockReset();
    mockStartCalculationOnLoad.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    store.dispatch(clearMetadata());
  });

  test('given the report runs then it asks for the region estimate', () => {
    mockCalcStatus.mockReturnValue({
      status: 'pending',
      isComplete: false,
      isError: false,
      progress: 0,
      result: null,
    });

    renderPage();

    expect(mockStartCalculationOnLoad).toHaveBeenCalledWith(
      expect.objectContaining({
        configs: [expect.objectContaining({ calcId: 'r1', estimateByRegion: true })],
      })
    );
  });

  test('given the run is still calculating then the page is the wait, without the adjust panel', () => {
    mockCalcStatus.mockReturnValue({
      status: 'pending',
      isComplete: false,
      isError: false,
      progress: 20,
      result: null,
    });

    renderPage();

    expect(screen.getByText('Calculating the nationwide results')).toBeInTheDocument();
    expect(screen.queryByText('Modify reform')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Create new report|Update existing report/ })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  test('given the run failed then the error shows, without the adjust panel', () => {
    mockCalcStatus.mockReturnValue({
      status: 'error',
      isComplete: false,
      isError: true,
      error: { message: 'Simulation failed' },
      result: null,
    });

    renderPage();

    expect(screen.queryByText('Modify reform')).not.toBeInTheDocument();
  });
  describe('given what the report is compared with', () => {
    const PLAN_B_META: FlagshipReportMeta = {
      ...META,
      baseline: { reformId: 'rf-plan-b', policyId: '2', label: 'Plan B' },
    };

    test('given a saved reform then the results say they are compared with it', () => {
      mockMeta = PLAN_B_META;
      mockCalcStatus.mockReturnValue({
        status: 'complete',
        isComplete: true,
        isError: false,
        result: createMockSocietyWideOutput(),
      });

      renderPage();

      expect(screen.getByText('Compared with Plan B')).toBeInTheDocument();
    });

    test('given a saved reform its reader has since archived then the results say it was archived', async () => {
      mockMeta = {
        ...META,
        baseline: {
          reformId: saveComparedReform({ archived: true }),
          policyId: '2',
          label: 'Plan B',
        },
      };
      mockCalcStatus.mockReturnValue({
        status: 'complete',
        isComplete: true,
        isError: false,
        result: createMockSocietyWideOutput(),
      });

      renderPage();

      expect(await screen.findByText('Compared with Plan B (archived)')).toBeInTheDocument();
    });

    test('given a report from before baselines then it reads as current law', () => {
      mockCalcStatus.mockReturnValue({
        status: 'complete',
        isComplete: true,
        isError: false,
        result: createMockSocietyWideOutput(),
      });

      renderPage();

      expect(screen.queryByText(/Compared with/)).not.toBeInTheDocument();
    });

    describe('given a single Child Tax Credit change', () => {
      beforeEach(() => {
        loadCtcReform();
      });
      const complete = () =>
        mockCalcStatus.mockReturnValue({
          status: 'complete',
          isComplete: true,
          isError: false,
          result: createMockSocietyWideOutput(),
        });

      test("given a saved reform then the changes card shows that reform's values between current law and the reform's", () => {
        mockMeta = PLAN_B_META;
        mockPolicies.current = [
          CTC_REFORM_POLICY,
          {
            id: '2',
            label: 'Plan B',
            parameters: [
              {
                name: CTC_PATH,
                values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 2300 }],
              },
            ],
          },
        ];
        complete();

        renderPage();

        const card = screen.getByRole('region', { name: 'Policy changes' });
        expect(
          within(card)
            .getAllByRole('columnheader')
            .map((heading) => heading.textContent)
        ).toEqual(['Change', 'Current law', 'Plan B', 'After', 'Start', 'End']);
        expect(
          within(card)
            .getAllByRole('cell')
            .map((cell) => cell.textContent)
        ).toEqual(['$2,200', '$2,300', '$2,500', 'Jan 1, 2026', 'No end date']);
      });

      test("given current law then the cover is headed by the report's name, not by the change to the credit", () => {
        mockMeta = META;
        complete();

        renderPage();

        // The reform's change has loaded: its row is in the overview's table
        expect(screen.getAllByText('Maximum credit per child').length).toBeGreaterThan(0);
        expect(screen.getByRole('heading', { level: 1, name: 'Test Reform' })).toBeInTheDocument();
        expect(screen.queryByText(/Increasing the Child Tax Credit/)).not.toBeInTheDocument();
      });

      test("given a saved reform then the cover is headed by the report's name", () => {
        mockMeta = PLAN_B_META;
        complete();

        renderPage();

        // The reform's change has loaded: its row is in the overview's table
        expect(screen.getAllByText('Maximum credit per child').length).toBeGreaterThan(0);
        expect(screen.getByRole('heading', { level: 1, name: 'Test Reform' })).toBeInTheDocument();
        expect(screen.queryByText(/Changing the Child Tax Credit/)).not.toBeInTheDocument();
      });
    });

    test('given the baseline policy failed to load then the report does not read as current law', async () => {
      const user = userEvent.setup();
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json({ built: null, rows: [], unmappedCount: 0 }))
      );
      mockFailedPolicyIds.current = ['2'];
      mockCalcStatus.mockReturnValue({
        status: 'complete',
        isComplete: true,
        isError: false,
        result: createMockSocietyWideOutput(),
      });

      renderPage();

      expect(
        screen.getByText('Compared with a baseline policy that could not be loaded')
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(mockRetry).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('tab', { name: 'Validation' }));
      expect(within(screen.getByRole('tabpanel')).getAllByText('Not comparable')).toHaveLength(2);
    });

    test('given a failed run then Build gets the reform back with the same comparison', async () => {
      clearDraftReform();
      mockMeta = PLAN_B_META;
      loadCtcReform();
      mockCalcStatus.mockReturnValue({
        status: 'error',
        isComplete: false,
        isError: true,
        error: { message: 'Simulation failed' },
        result: null,
      });
      const user = userEvent.setup();

      renderPage();
      await user.click(screen.getByRole('button', { name: 'Edit in Build' }));

      expect(getDraftReform()?.baselineReformId).toBe('rf-plan-b');
      clearDraftReform();
    });
  });

  test('given a finished custom report then validation shows both checks and says no external estimate exists', async () => {
    const user = userEvent.setup();
    // The scorecard links no published score to this reform.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ built: null, rows: [], unmappedCount: 0 }))
    );
    mockCalcStatus.mockReturnValue({
      status: 'complete',
      isComplete: true,
      isError: false,
      result: createMockSocietyWideOutput(),
    });

    renderPage();
    await user.click(screen.getByRole('tab', { name: 'Validation' }));

    const panel = screen.getByRole('tabpanel');
    expect(
      await within(panel).findByText('No external estimate is available for this reform.')
    ).toBeInTheDocument();
    expect(
      within(panel)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent)
    ).toEqual(['External estimates', 'Data calibration', 'Baseline comparisons']);
  });

  const COMPLETE = {
    status: 'complete',
    isComplete: true,
    isError: false,
    result: createMockSocietyWideOutput(),
  };

  test('given a finished custom report with a related published score then validation shows it', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          built: '2026-08-29',
          rows: [{ ...scorecardClaim(), matchBasis: 'parameter' }],
          unmappedCount: 0,
        })
      )
    );
    loadCtcReform();
    mockCalcStatus.mockReturnValue(COMPLETE);

    renderPage();
    await user.click(screen.getByRole('tab', { name: 'Validation' }));

    const panel = screen.getByRole('tabpanel');
    await user.click(
      await within(panel).findByRole('button', { name: 'Show 1 related reform score' })
    );
    expect(within(panel).getByRole('table', { name: 'Related reforms' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'CTC extension' })).toBeInTheDocument();
    expect(
      within(panel).queryByText('No external estimate is available for this reform.')
    ).not.toBeInTheDocument();
  });

  test('given a finished report against a saved reform then the scorecard is not comparable', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ built: null, rows: [], unmappedCount: 0 }))
    );
    mockPolicies.current = [
      {
        id: '2',
        label: 'Smaller CTC',
        parameters: [{ name: 'gov.irs.credits.ctc.refundable.individual_max', values: [] }],
      },
    ];
    mockCalcStatus.mockReturnValue(COMPLETE);

    renderPage();
    await user.click(screen.getByRole('tab', { name: 'Validation' }));

    const panel = screen.getByRole('tabpanel');
    expect(
      within(panel).getByText(
        'External estimates assume current law. This report compares with Smaller CTC.'
      )
    ).toBeInTheDocument();
    expect(within(panel).getAllByText('Not comparable')).toHaveLength(2);
  });
});
