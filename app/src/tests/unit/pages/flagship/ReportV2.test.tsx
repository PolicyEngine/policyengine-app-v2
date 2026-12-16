import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportData } from '@/hooks/useFlagshipReport';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import {
  catalogVariablesEnvelope,
  VARIABLES_PATH,
} from '@/tests/fixtures/api/publicApi/catalogVariablesMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  STANDARD_DEDUCTION_SINGLE,
  US_SEARCH_FILE,
} from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { REFORM_POLICY } from '@/tests/fixtures/api/publicApi/v2ReportPolicyMocks';
import {
  EXISTING_REPORT,
  EXISTING_REPORT_ID,
  EXISTING_SIMULATIONS,
} from '@/tests/fixtures/hooks/useFlagshipReportMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  namesParameter,
  parameterRequestsNaming,
  SEARCH_FILE_PATH,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

const mockUseFlagshipReport = vi.fn();
const mockRetry = vi.fn();
const mockCalcStatus = vi.fn();
const mockStartCalculationOnLoad = vi.fn();

vi.mock('@/hooks/useFlagshipReport', () => ({
  isApiReportId: () => true,
  useFlagshipReport: () => mockUseFlagshipReport(),
}));

vi.mock('@/hooks/useCalculationStatus', () => ({
  useCalculationStatus: () => mockCalcStatus(),
}));

const mockUseV3VariablesInBackground = vi.fn();

/** The real variables hooks, with the page's background load observed. */
vi.mock('@/hooks/useV3Variables', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useV3Variables')>();
  return {
    ...actual,
    useV3VariablesInBackground: () => {
      mockUseV3VariablesInBackground();
      actual.useV3VariablesInBackground();
    },
  };
});

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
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

/** What the report hook returns before anything has loaded. */
function reportData(overrides: Partial<FlagshipReportData> = {}): FlagshipReportData {
  return {
    report: undefined,
    simulations: [],
    policies: [],
    isLoading: false,
    error: null,
    notFound: false,
    failedPolicyIds: [],
    policiesChecked: true,
    missingParameters: [],
    retry: mockRetry,
    ...overrides,
  };
}

function renderPage(userReportId: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <FlagshipReportPage userReportId={userReportId} />
    </QueryClientProvider>
  );
}

const PARAMETERS_PATH = '/v2/model-catalog/parameters';
const COMPLETE_STATUS = {
  status: 'complete',
  isComplete: true,
  isError: false,
  result: createMockSocietyWideOutput(),
};

function answerParameters(url: URL) {
  return jsonResponse({
    status: 'ok',
    message: null,
    result: catalogParametersResult(url.searchParams.getAll('name')),
  });
}

describe('FlagshipReportPage with v3 on the v2 routes', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    store.dispatch(clearMetadata());
    mockCalcStatus.mockReturnValue(COMPLETE_STATUS);
    mockUseFlagshipReport.mockReturnValue(
      reportData({
        report: EXISTING_REPORT,
        simulations: EXISTING_SIMULATIONS,
        policies: [REFORM_POLICY],
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("given the report's policies then its reform's parameters load in one request", async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [PARAMETERS_PATH]: answerParameters,
      [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE),
    });
    await seedV2ModelCatalog();

    // When
    renderPage(EXISTING_REPORT_ID);

    // Then
    await waitFor(() =>
      expect(parameterRequestsNaming(fetchStub, STANDARD_DEDUCTION_SINGLE)).toHaveLength(1)
    );
    expect(
      parameterRequestsNaming(fetchStub, STANDARD_DEDUCTION_SINGLE)[0].searchParams.getAll('name')
    ).toEqual([STANDARD_DEDUCTION_SINGLE]);
  });

  test('given the parameters failed then the overview says so and try again asks again', async () => {
    // Given
    const user = userEvent.setup();
    // The report's parameters fail once; the panel's own requests are answered.
    let attempts = 0;
    const fetchStub = stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) => {
        if (!namesParameter(url, STANDARD_DEDUCTION_SINGLE)) {
          return answerParameters(url);
        }
        attempts += 1;
        return attempts === 1
          ? jsonResponse({ status: 'error', message: 'Unavailable' }, 503)
          : answerParameters(url);
      },
      [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE),
    });
    await seedV2ModelCatalog();
    renderPage(EXISTING_REPORT_ID);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the parameters');

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    await waitFor(() =>
      expect(parameterRequestsNaming(fetchStub, STANDARD_DEDUCTION_SINGLE)).toHaveLength(2)
    );
    await waitFor(() =>
      expect(screen.queryByText('Could not load the parameters')).not.toBeInTheDocument()
    );
  });

  test('given the variables still loading then the household tab waits for them', async () => {
    // Given
    const user = userEvent.setup();
    let answerVariables: () => void = () => {};
    stubPublicApiFetch({
      [PARAMETERS_PATH]: answerParameters,
      [VARIABLES_PATH]: () =>
        new Promise<Response>((resolve) => {
          answerVariables = () => resolve(jsonResponse(catalogVariablesEnvelope()));
        }),
    });
    await seedV2ModelCatalog();
    renderPage(EXISTING_REPORT_ID);

    // When
    await user.click(await screen.findByRole('tab', { name: 'Household' }));

    // Then
    expect(
      await screen.findByRole('status', { name: 'Loading the household builder' })
    ).toBeInTheDocument();
    // The section draws its own heading once it shows; until then the tab keeps it.
    expect(screen.getByRole('heading', { name: 'Household' })).toBeVisible();
    answerVariables();
    await waitFor(() =>
      expect(
        screen.queryByRole('status', { name: 'Loading the household builder' })
      ).not.toBeInTheDocument()
    );
    expect(store.getState().metadata.variables.employment_income.label).toBe('Employment income');
  });

  test('given the page renders then it starts loading the variables in the background', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [VARIABLES_PATH]: () => jsonResponse(catalogVariablesEnvelope()),
      [PARAMETERS_PATH]: answerParameters,
    });
    await seedV2ModelCatalog();

    // When
    renderPage(EXISTING_REPORT_ID);

    // Then
    expect(mockUseV3VariablesInBackground).toHaveBeenCalled();
    await waitFor(() => expect(requestsTo(fetchStub, VARIABLES_PATH)).toHaveLength(1));
  });
});
