import { Suspense } from 'react';
import { getRouteMatcher } from 'next/dist/shared/lib/router/utils/route-matcher';
import { getRouteRegex } from 'next/dist/shared/lib/router/utils/route-regex';
import { act, render, screen, userEvent } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { SimulationAdapter } from '@/adapters/SimulationAdapter';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { useSharedReportData } from '@/hooks/useSharedReportData';
import { useUserReportById } from '@/hooks/useUserReports';
import { useReportBuilderState } from '@/pages/reportBuilder/hooks/useReportBuilderState';
import ReportOutputPage from '@/pages/ReportOutput.page';
import {
  MOCK_DATA_VERSION,
  MOCK_GEOGRAPHY_UK_CONSTITUENCY,
  MOCK_GEOGRAPHY_UK_COUNTRY,
  MOCK_GEOGRAPHY_UK_LOCAL_AUTHORITY,
  MOCK_GEOGRAPHY_UK_NATIONAL,
  MOCK_MODEL_VERSION,
  MOCK_REPORT_UK_NATIONAL,
  MOCK_REPORT_UK_SUBNATIONAL,
  MOCK_REPORT_WITH_YEAR,
  MOCK_SIMULATION_GEOGRAPHY,
  MOCK_SIMULATION_GEOGRAPHY_UK,
  MOCK_SOCIETY_WIDE_OUTPUT,
  MOCK_USER_REPORT,
  MOCK_USER_REPORT_ID,
  MOCK_USER_REPORT_UK,
} from '@/tests/fixtures/pages/ReportOutputPageMocks';
import {
  CORRECTIVE_SPM_ERRORS,
  FAILED_SPM_REPORT,
  failedSimulationMetadata,
  SPM_YEAR_ERROR,
} from '@/tests/fixtures/spm/reportErrorMocks';
import { VALID_SHARE_DATA } from '@/tests/fixtures/utils/shareUtilsMocks';
import { getReportOutputPath } from '@/utils/reportRouting';
import { buildSharePath } from '@/utils/shareUtils';
import ReportOutputRoute from '../../../../../calculator-app/src/app/[countryId]/(calculator)/report-output/[reportId]/[[...rest]]/page';
import ReportConfigRoute from '../../../../../calculator-app/src/app/[countryId]/(calculator)/report-output/[reportId]/config/page';

const matchOutput = getRouteMatcher(
  getRouteRegex('/[countryId]/report-output/[reportId]/[[...rest]]')
);
const matchConfig = getRouteMatcher(getRouteRegex('/[countryId]/report-output/[reportId]/config'));

const loadedReport = {
  userReport: MOCK_USER_REPORT,
  report: MOCK_REPORT_WITH_YEAR,
  simulations: [MOCK_SIMULATION_GEOGRAPHY],
  userSimulations: [],
  userPolicies: [],
  policies: [],
  households: [],
  userHouseholds: [],
  geographies: [],
  userGeographies: [],
  isLoading: false,
  error: null,
};

vi.mock('@/pages/reportBuilder/components/SimulationCanvas', () => ({
  SimulationCanvas: () => null,
}));

vi.mock('@/pages/reportBuilder/hooks/useReportBuilderState', () => ({
  useReportBuilderState: vi.fn(),
}));

vi.mock('@/pages/reportBuilder/hooks/useModifyReportSubmission', () => ({
  useModifyReportSubmission: () => ({
    handleSaveAsNew: vi.fn(),
    handleReplace: vi.fn(),
    isSavingNew: false,
    isReplacing: false,
    isReportSubmissionBlocked: false,
    submissionError: null,
  }),
}));

vi.mock('@/pages/report-output/useHouseholdCalculations', () => ({
  useHouseholdCalculations: vi.fn(),
}));
vi.mock('@/hooks/household', () => ({
  useSimulationProgressDisplay: () => ({
    displayProgress: 0,
    hasCalcStatus: false,
    message: null,
  }),
}));

// Mock dependencies
vi.mock('@/hooks/useCurrentCountry', () => ({
  useCurrentCountry: () => 'us',
}));

vi.mock('@/hooks/useUserReports', () => ({
  useUserReportById: vi.fn(),
}));

vi.mock('@/hooks/useUserReportAssociations', () => ({
  useUpdateReportAssociation: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
  })),
  useCreateReportAssociation: vi.fn(() => ({
    mutateAsync: vi.fn(),
    isPending: false,
  })),
}));

vi.mock('@/hooks/useSharedReportData', () => ({
  useSharedReportData: vi.fn(() => ({
    report: undefined,
    simulations: [],
    policies: [],
    households: [],
    geographies: [],
    isLoading: false,
    error: null,
  })),
}));

// Mock calculation hooks
vi.mock('@/hooks/useCalculationStatus', () => ({
  useCalculationStatus: vi.fn(() => ({
    status: 'complete',
    isInitializing: false,
    isPending: false,
    isComplete: true,
    isError: false,
    result: MOCK_SOCIETY_WIDE_OUTPUT,
    error: null,
  })),
}));

vi.mock('@/hooks/useReportProgressDisplay', () => ({
  useReportProgressDisplay: vi.fn(() => ({
    displayProgress: 100,
    hasCalcStatus: true,
    message: 'Complete',
  })),
}));

vi.mock('@/hooks/useStartCalculationOnLoad', () => ({
  useStartCalculationOnLoad: vi.fn(),
}));

vi.mock('@/hooks/useSaveSharedReport', () => ({
  useSaveSharedReport: vi.fn(() => ({
    saveSharedReport: vi.fn(),
    saveResult: null,
    setSaveResult: vi.fn(),
    isPending: false,
  })),
}));

describe('ReportOutputPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useSharedReportData).mockReset();
    vi.mocked(useUserReportById).mockReturnValue(loadedReport);
  });

  test.each([
    { id: '.', shared: false },
    { id: '..', shared: false },
    { id: 'shared', shared: false },
    { id: 'report/with?#delimiters', shared: false },
    { id: '\ud800', shared: false },
    { id: '.', shared: true },
    { id: '', shared: true },
  ])(
    'preserves report ID $id through output, setup, and reproduce (shared: $shared)',
    async ({ id, shared }) => {
      const reportState = { id, label: MOCK_USER_REPORT.label!, year: '2024', simulations: [] };
      vi.mocked(useReportBuilderState).mockReturnValue({
        reportState,
        originalState: reportState,
        setReportState: vi.fn(),
        isLoading: false,
        error: null,
      });
      const shareData = shared
        ? { ...VALID_SHARE_DATA, userReport: { ...VALID_SHARE_DATA.userReport, id } }
        : null;
      if (shareData) {
        vi.mocked(useSharedReportData).mockReturnValue({
          ...loadedReport,
          userReport: { ...MOCK_USER_REPORT, id },
        });
      }

      const push = vi.fn<(path: string) => void>();
      const user = userEvent.setup();
      const route = (path: string) => {
        const { pathname, search } = new URL(path, 'https://example.com');
        const config = matchConfig(pathname);
        const params = config || matchOutput(pathname);
        if (!params || typeof params.reportId !== 'string') {
          throw new Error(`No report route for ${pathname}`);
        }
        const reportId = params.reportId;
        return (
          <LocationProvider value={{ pathname, search }}>
            <NavigationProvider value={{ push, back: vi.fn(), replace: vi.fn() }}>
              <Suspense fallback={null}>
                {config ? (
                  <ReportConfigRoute params={Promise.resolve({ reportId })} />
                ) : (
                  <ReportOutputRoute
                    params={Promise.resolve({
                      reportId,
                      rest: Array.isArray(params.rest) ? params.rest : undefined,
                    })}
                  />
                )}
              </Suspense>
            </NavigationProvider>
          </LocationProvider>
        );
      };

      const path = shareData ? buildSharePath(shareData) : getReportOutputPath('us', id);
      const { rerender } = await act(async () => render(route(path)));
      const setup = await screen.findByRole('button', { name: 'View/edit report' });
      expect(useUserReportById).toHaveBeenLastCalledWith(id, { enabled: !shared });
      expect(useSharedReportData).toHaveBeenLastCalledWith(shareData, { enabled: shared });

      await user.click(setup);
      await act(async () => rerender(route(push.mock.lastCall![0])));
      await screen.findByRole('heading', { name: 'View report setup' });
      expect(useReportBuilderState).toHaveBeenLastCalledWith(id, shareData);

      await user.click(screen.getByText(`Back to ${reportState.label}`));
      await act(async () => rerender(route(push.mock.lastCall![0])));
      await user.click(await screen.findByRole('button', { name: 'Reproduce in Python' }));
      await act(async () => rerender(route(push.mock.lastCall![0])));
      await screen.findByText(`Back to ${reportState.label}`);
      expect(useUserReportById).toHaveBeenLastCalledWith(id, { enabled: !shared });
      expect(useSharedReportData).toHaveBeenLastCalledWith(shareData, { enabled: shared });
    }
  );

  test.each([CORRECTIVE_SPM_ERRORS[0], SPM_YEAR_ERROR])(
    'given a saved $code failure then corrective recovery opens the owned report setup',
    async (apiError) => {
      vi.mocked(useUserReportById).mockReturnValue({
        userReport: MOCK_USER_REPORT,
        report: FAILED_SPM_REPORT,
        simulations: [
          SimulationAdapter.fromMetadata(
            failedSimulationMetadata(
              SimulationAdapter.toErrorPayload(101, apiError.message, apiError.code)
            )
          ),
        ],
        userSimulations: [],
        userPolicies: [],
        policies: [],
        households: [],
        userHouseholds: [],
        geographies: [],
        isLoading: false,
        error: null,
      });
      const push = vi.fn();
      render(
        <NavigationProvider value={{ push, replace: vi.fn(), back: vi.fn() }}>
          <ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="overview" />
        </NavigationProvider>
      );

      expect(screen.getByRole('alert')).toHaveTextContent(apiError.message);
      await userEvent.setup().click(
        screen.getByRole('button', {
          name:
            apiError.code === 'SPM_YEAR_UNAVAILABLE' ? 'Edit report year' : 'Edit household inputs',
        })
      );

      expect(push).toHaveBeenCalledWith(`/us/report-output/${MOCK_USER_REPORT_ID}/config`);
    }
  );

  test('given report with year then year is passed to layout', () => {
    // Given - MOCK_REPORT has year '2024'
    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="overview" />);

    // Then - Year should be displayed in the layout
    expect(screen.getByText(/Year: 2024/)).toBeInTheDocument();
  });

  test('given report label then label is displayed', () => {
    // Given
    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="overview" />);

    // Then
    expect(screen.getByRole('heading', { name: 'Test Report' })).toBeInTheDocument();
  });

  test('given reproduce subpage then breadcrumb returns to the current report', () => {
    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="reproduce" />);

    expect(screen.getByText('Back to Test Report')).toBeInTheDocument();
  });

  test('given society-wide report output versions then version metadata is displayed in the header', () => {
    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="overview" />);

    expect(
      screen.getByText(`Model version: ${MOCK_MODEL_VERSION} • Data version: ${MOCK_DATA_VERSION}`)
    ).toBeInTheDocument();
  });

  test('given report execution timestamp then it is displayed instead of association creation time', () => {
    vi.mocked(useUserReportById).mockReturnValue({
      userReport: MOCK_USER_REPORT,
      report: {
        ...MOCK_REPORT_WITH_YEAR,
        finishedAt: '2026-02-03T15:02:00Z',
      },
      simulations: [MOCK_SIMULATION_GEOGRAPHY],
      userSimulations: [],
      userPolicies: [],
      policies: [],
      households: [],
      userHouseholds: [],
      geographies: [],
      isLoading: false,
      error: null,
    });

    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="overview" />);

    expect(screen.getByText(/Ran Feb 3, 2026 at/)).toBeInTheDocument();
  });

  test('given report has only started timestamp then it is displayed', () => {
    vi.mocked(useUserReportById).mockReturnValue({
      userReport: MOCK_USER_REPORT,
      report: {
        ...MOCK_REPORT_WITH_YEAR,
        startedAt: '2026-02-02T15:01:00Z',
      },
      simulations: [MOCK_SIMULATION_GEOGRAPHY],
      userSimulations: [],
      userPolicies: [],
      policies: [],
      households: [],
      userHouseholds: [],
      geographies: [],
      isLoading: false,
      error: null,
    });

    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="overview" />);

    expect(screen.getByText(/Ran Feb 2, 2026 at/)).toBeInTheDocument();
  });

  test('given report has only requested timestamp then it is displayed', () => {
    vi.mocked(useUserReportById).mockReturnValue({
      userReport: MOCK_USER_REPORT,
      report: {
        ...MOCK_REPORT_WITH_YEAR,
        requestedAt: '2026-02-01T15:00:00Z',
      },
      simulations: [MOCK_SIMULATION_GEOGRAPHY],
      userSimulations: [],
      userPolicies: [],
      policies: [],
      households: [],
      userHouseholds: [],
      geographies: [],
      isLoading: false,
      error: null,
    });

    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="overview" />);

    expect(screen.getByText(/Ran Feb 1, 2026 at/)).toBeInTheDocument();
  });

  test('given report has no execution timestamp then association creation time remains fallback', () => {
    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="overview" />);

    expect(screen.getByText(/Ran Jan 1, 2024 at/)).toBeInTheDocument();
  });

  test('given society-wide report with complete calculation then renders without error', () => {
    // Given
    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="overview" />);

    // Then - page renders layout and delegates to society-wide output
    expect(screen.queryByText('Loading report...')).not.toBeInTheDocument();
    expect(screen.queryByText(/Error loading report/)).not.toBeInTheDocument();
  });

  test('given UK national report then renders without error', () => {
    // Given
    vi.mocked(useUserReportById).mockReturnValue({
      userReport: MOCK_USER_REPORT_UK,
      report: MOCK_REPORT_UK_NATIONAL,
      simulations: [MOCK_SIMULATION_GEOGRAPHY_UK],
      userSimulations: [],
      userPolicies: [],
      policies: [],
      households: [],
      userHouseholds: [],
      geographies: [MOCK_GEOGRAPHY_UK_NATIONAL],
      isLoading: false,
      error: null,
    });

    // When
    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="overview" />);

    // Then - page renders layout and delegates to society-wide output
    expect(screen.queryByText('Loading report...')).not.toBeInTheDocument();
    expect(screen.queryByText(/Error loading report/)).not.toBeInTheDocument();
  });

  test('given UK country-level report (e.g., England) then renders without error', () => {
    // Given
    vi.mocked(useUserReportById).mockReturnValue({
      userReport: MOCK_USER_REPORT_UK,
      report: MOCK_REPORT_UK_SUBNATIONAL,
      simulations: [MOCK_SIMULATION_GEOGRAPHY_UK],
      userSimulations: [],
      userPolicies: [],
      policies: [],
      households: [],
      userHouseholds: [],
      geographies: [MOCK_GEOGRAPHY_UK_COUNTRY],
      isLoading: false,
      error: null,
    });

    // When
    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="overview" />);

    // Then - page renders layout and delegates to society-wide output
    expect(screen.queryByText('Loading report...')).not.toBeInTheDocument();
    expect(screen.queryByText(/Error loading report/)).not.toBeInTheDocument();
  });

  test('given UK subnational constituency report then constituency and local authority content is not shown', () => {
    // Given
    vi.mocked(useUserReportById).mockReturnValue({
      userReport: MOCK_USER_REPORT_UK,
      report: MOCK_REPORT_UK_SUBNATIONAL,
      simulations: [MOCK_SIMULATION_GEOGRAPHY_UK],
      userSimulations: [],
      userPolicies: [],
      policies: [],
      households: [],
      userHouseholds: [],
      geographies: [MOCK_GEOGRAPHY_UK_CONSTITUENCY],
      isLoading: false,
      error: null,
    });

    // When
    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="overview" />);

    // Then - constituency and local authority content should not be shown
    expect(screen.queryByText('Constituencies')).not.toBeInTheDocument();
    expect(screen.queryByText('Local authorities')).not.toBeInTheDocument();
  });

  test('given UK subnational local authority report then constituency and local authority tabs are hidden', () => {
    // Given
    vi.mocked(useUserReportById).mockReturnValue({
      userReport: MOCK_USER_REPORT_UK,
      report: MOCK_REPORT_UK_SUBNATIONAL,
      simulations: [MOCK_SIMULATION_GEOGRAPHY_UK],
      userSimulations: [],
      userPolicies: [],
      policies: [],
      households: [],
      userHouseholds: [],
      geographies: [MOCK_GEOGRAPHY_UK_LOCAL_AUTHORITY],
      isLoading: false,
      error: null,
    });

    // When
    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="overview" />);

    // Then - Constituency and local authority tabs should not be shown
    expect(screen.queryByText('Constituencies')).not.toBeInTheDocument();
    expect(screen.queryByText('Local authorities')).not.toBeInTheDocument();
  });
});
