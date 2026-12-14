import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { PolicyAdapter } from '@/adapters/PolicyAdapter';
import { SimulationAdapter } from '@/adapters/SimulationAdapter';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { useCalculationStatus } from '@/hooks/useCalculationStatus';
import { useStartCalculationOnLoad } from '@/hooks/useStartCalculationOnLoad';
import { useUserReportById } from '@/hooks/useUserReports';
import { createReportRecords } from '@/libs/flagship/runReport';
import { useHouseholdCalculations } from '@/pages/report-output/useHouseholdCalculations';
import ReportOutputPage from '@/pages/ReportOutput.page';
import metadataReducer from '@/reducers/metadataReducer';
import {
  checkedNonGovPolicy,
  mockParameterMetadata,
} from '@/tests/fixtures/adapters/PolicyAdapterMocks';
import { createMockReportMetadata } from '@/tests/fixtures/api/reportMocks';
import { COMPUTE_DISTRICTS_LABEL } from '@/tests/fixtures/components/flagship/report/stateDistrictComputePanelMocks';
import {
  NATIONWIDE_OUTPUT_WITH_DISTRICTS,
  US_STATE_REGIONS,
} from '@/tests/fixtures/hooks/useStateDistrictRunsMocks';
import { REMOVED_US_PARAMETER } from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import { MOCK_CALC_STATUS_INITIALIZING } from '@/tests/fixtures/pages/report-output/SocietyWideReportOutput';
import {
  failedReportMetadata,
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
  pendingHouseholdReportWithRemovedParameter,
  reportWithRemovedParameter,
  storedHouseholdReport,
} from '@/tests/fixtures/pages/ReportOutputPageMocks';
import {
  CORRECTIVE_SPM_ERRORS,
  FAILED_SPM_REPORT,
  failedSimulationMetadata,
  SPM_YEAR_ERROR,
} from '@/tests/fixtures/spm/reportErrorMocks';
import { RESOLVED_LEGACY_METADATA } from '@/tests/fixtures/spm/spmMocks';
import { reviewMetadata } from '@/tests/fixtures/spm/spmReviewMocks';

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
  useUserReportById: vi.fn(() => ({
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
  })),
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
vi.mock('@/hooks/useRegions', () => ({
  useRegions: () => ({ data: US_STATE_REGIONS }),
}));
vi.mock('@/libs/flagship/runReport', () => ({
  createReportRecords: vi.fn(async () => ({ report: createMockReportMetadata() })),
}));
vi.mock('@/components/visualization/USDistrictChoroplethMap', () => ({
  USDistrictChoroplethMap: () => null,
}));
vi.mock('react-plotly.js', () => ({ default: () => null }));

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
    vi.mocked(useUserReportById).mockReturnValue({
      userReport: MOCK_USER_REPORT,
      report: MOCK_REPORT_WITH_YEAR,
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
  });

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

  test('given a removed parameter and an empty calculation cache then shows the saved impact and names the parameter without starting a run', () => {
    vi.mocked(useUserReportById).mockReturnValue(reportWithRemovedParameter);
    vi.mocked(useCalculationStatus, { partial: true }).mockReturnValueOnce({
      ...MOCK_CALC_STATUS_INITIALIZING,
      error: undefined,
    });

    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="comparative-analysis" />);

    expect(screen.getByRole('alert')).toHaveTextContent(REMOVED_US_PARAMETER);
    expect(screen.getByText(/This reform would raise \$5\.0bn/i)).toBeInTheDocument();
    expect(useStartCalculationOnLoad).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: false, configs: [] })
    );
  });

  test('given a non-gov change checked by the API then a pending report can start', () => {
    const { simulations, policies, report } = reportWithRemovedParameter;
    const reform = PolicyAdapter.fromMetadata(
      { ...checkedNonGovPolicy, id: simulations[1].policyId! },
      mockParameterMetadata()
    );
    vi.mocked(useUserReportById).mockReturnValue({
      ...reportWithRemovedParameter,
      report: { ...report, status: 'pending', output: null },
      policies: [policies[0], reform],
    });
    vi.mocked(useCalculationStatus, { partial: true }).mockReturnValueOnce({
      ...MOCK_CALC_STATUS_INITIALIZING,
      error: undefined,
    });

    render(<ReportOutputPage reportId={MOCK_USER_REPORT_ID} />);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(useStartCalculationOnLoad).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true })
    );
  });

  test('given a blocked nationwide report then the default tab shows saved districts without starting or offering state runs', () => {
    vi.mocked(useUserReportById).mockReturnValue({
      ...reportWithRemovedParameter,
      report: { ...reportWithRemovedParameter.report, output: NATIONWIDE_OUTPUT_WITH_DISTRICTS },
    });

    render(
      <QueryClientProvider client={new QueryClient()}>
        <ReportOutputPage reportId={MOCK_USER_REPORT_ID} />
      </QueryClientProvider>
    );

    expect(createReportRecords).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: COMPUTE_DISTRICTS_LABEL })).not.toBeInTheDocument();
    expect(screen.getAllByText('AL-01').length).toBeGreaterThan(0);
  });

  test.each(['complete', 'pending'] as const)(
    'given a %s report when metadata fails then shows any saved impact and cannot start or resume a run',
    (status) => {
      const { report } = reportWithRemovedParameter;
      vi.mocked(useUserReportById).mockReturnValue({
        ...reportWithRemovedParameter,
        report: { ...report, status, output: status === 'complete' ? report.output : null },
        policies: [],
      });
      vi.mocked(useCalculationStatus, { partial: true }).mockReturnValueOnce({
        ...MOCK_CALC_STATUS_INITIALIZING,
        error: undefined,
      });
      const store = configureStore({ reducer: { metadata: () => failedReportMetadata } });

      render(
        <Provider store={store}>
          <ReportOutputPage reportId={MOCK_USER_REPORT_ID} subpage="comparative-analysis" />
        </Provider>
      );

      expect(screen.getByRole('alert')).toHaveTextContent(/parameters could not be loaded/i);
      expect(useStartCalculationOnLoad).toHaveBeenCalledWith(
        expect.objectContaining({ enabled: false, configs: [] })
      );
      if (status === 'complete') {
        expect(screen.getByText(/This reform would raise \$5\.0bn/i)).toBeInTheDocument();
      } else {
        expect(screen.getByText(/No saved results/)).toBeInTheDocument();
      }
    }
  );

  test('given unavailable metadata then the household report still shows both saved net incomes', () => {
    vi.mocked(useUserReportById).mockReturnValue({ ...storedHouseholdReport, policies: [] });
    const store = configureStore({ reducer: { metadata: () => failedReportMetadata } });

    render(
      <Provider store={store}>
        <ReportOutputPage reportId={MOCK_USER_REPORT_ID} />
      </Provider>
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/parameters could not be loaded/i);
    expect(screen.getByText(/\$72,000/)).toBeInTheDocument();
    expect(screen.getByText(/\$73,000/)).toBeInTheDocument();
    expect(useHouseholdCalculations).toHaveBeenCalledWith(expect.anything(), false);
  });

  test('given a removed parameter then both household analyses explain why they cannot run', async () => {
    const user = userEvent.setup();
    vi.mocked(useUserReportById).mockReturnValue(storedHouseholdReport);
    const store = configureStore({ reducer: { metadata: () => reviewMetadata } });

    render(
      <Provider store={store}>
        <ReportOutputPage reportId={MOCK_USER_REPORT_ID} />
      </Provider>
    );

    await user.click(screen.getByRole('button', { name: /Varying your earnings/i }));
    await user.click(screen.getByRole('button', { name: /Marginal tax rates/i }));
    expect(screen.getAllByText(/policy sets a parameter the model no longer has/i)).toHaveLength(2);
    expect(screen.queryByText(/inputs are incomplete/i)).not.toBeInTheDocument();
  });

  test('given a pending household report with a removed parameter then explains the block without starting simulations', () => {
    vi.mocked(useUserReportById).mockReturnValue(pendingHouseholdReportWithRemovedParameter);
    const store = configureStore({
      reducer: { metadata: metadataReducer },
      preloadedState: { metadata: RESOLVED_LEGACY_METADATA },
    });

    render(
      <Provider store={store}>
        <ReportOutputPage reportId={MOCK_USER_REPORT_ID} />
      </Provider>
    );

    expect(screen.getByRole('alert')).toHaveTextContent(REMOVED_US_PARAMETER);
    expect(useHouseholdCalculations).toHaveBeenCalledWith(expect.anything(), false);
    expect(screen.queryByText(/Computing household simulations/)).not.toBeInTheDocument();
  });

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
