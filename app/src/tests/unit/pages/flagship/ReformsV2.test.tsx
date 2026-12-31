import { QueryClientProvider } from '@tanstack/react-query';
import { renderWithCountry, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { NavigationProvider } from '@/contexts/NavigationContext';
import {
  forgetReportPageSessions,
  savedReportSessionKey,
  sessionPageReruns,
} from '@/libs/flagship/reportPageSession';
import ReformsPage from '@/pages/flagship/Reforms.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { US_INCOME_ELASTICITY } from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { STANDARD_DEDUCTION_SINGLE } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_POLICY_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2ItemEnvelope,
  v2ItemsEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { answerArchiveQuestion } from '@/tests/fixtures/components/flagship/archiveQuestion';
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import {
  ARCHIVED_REPORT_RECORD,
  LISTED_REPORT_RECORD,
} from '@/tests/fixtures/hooks/useArchiveReportMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  REMOVED_US_PARAMETER,
  v1PolicyContent,
} from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import {
  CPI_U_PATH,
  INDEXED_CHANGE,
  INDEXED_POLICY_JSON,
} from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';
import { TRACKED_BILL } from '@/tests/fixtures/libs/flagship/trackedBillMocks';
import { V2_REFORM_POLICY } from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';
import type { Reform } from '@/types/ingredients/Reform';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () => loadedUsModelAssumptions(),
}));

const mockFindMine = vi.fn();
const mockUpdate = vi.fn();
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ findMine: mockFindMine, update: mockUpdate }),
}));

/** The button that makes a report of the saved reform, in its box, or of a tracked bill. */
const CREATE_REPORT_BUTTON = 'Create new report';

const mockRun = vi.fn();
vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: mockRun, isRunning: false, error: null }),
}));

const mockFindReports = vi.fn();
const mockUpdateReport = vi.fn();
vi.mock('@/api/flagshipReportStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/flagshipReportStore')>()),
  getFlagshipReportStore: () => ({ findMine: mockFindReports, update: mockUpdateReport }),
}));

/** The changes of the reform policy (89) a saved report's v1 reform simulation ran. */
const mockV1ReformPolicyChanges = vi.hoisted(() => ({
  current: {} as Record<string, Record<string, unknown>>,
}));

// A saved report's v1 records, which Re-run reads: the report, its
// simulations (the baseline's runs policy 88, the reform's 89) and their
// policies (each with nothing missing).
vi.mock('@/api/report', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/report')>()),
  fetchReportById: async (_countryId: string, reportId: string) => ({
    id: reportId,
    status: 'complete',
    year: '2026',
    simulation_1_id: '9',
    simulation_2_id: '10',
  }),
}));
vi.mock('@/api/simulation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/simulation')>()),
  fetchSimulationById: async (_countryId: string, simulationId: string) => ({
    population_type: 'geography',
    population_id: 'us',
    policy_id: simulationId === '10' ? '89' : '88',
  }),
}));
vi.mock('@/api/policy', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/policy')>()),
  fetchPolicyById: async (_countryId: string, policyId: string) =>
    v1PolicyContent(policyId === '89' ? mockV1ReformPolicyChanges.current : {}, []),
}));

const mockFetchTrackerBills = vi.fn();
vi.mock('@/api/billFeed', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/billFeed')>()),
  fetchTrackerBills: () => mockFetchTrackerBills(),
}));

const PARAMETERS_PATH = '/v2/model-catalog/parameters';

const DEDUCTION_REFORM: Reform = {
  id: 'rf-1',
  countryId: 'us',
  label: 'A larger standard deduction',
  parameters: [
    {
      name: STANDARD_DEDUCTION_SINGLE,
      values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 20000 }],
    },
  ],
  baseline: 'current-law',
  provenance: { source: 'manual' },
  updatedAt: '2026-08-01T00:00:00Z',
};

/** A reform saved in this browser before dynamics had their own control: it sets an elasticity. */
const DEDUCTION_WITH_ELASTICITY_REFORM: Reform = {
  ...DEDUCTION_REFORM,
  id: 'rf-elasticity',
  label: 'A larger standard deduction, with an elasticity',
  parameters: [
    ...DEDUCTION_REFORM.parameters,
    {
      name: US_INCOME_ELASTICITY,
      values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: -0.2 }],
    },
  ],
};

/** API v2's reform policy for the economy report: each change from 2026 on. */
const v2ReformPolicy = (changes: Record<string, number>) => ({
  ...V2_REFORM_POLICY,
  parameter_values: Object.entries(changes).map(([parameterName, value]) => ({
    ...V2_REFORM_POLICY.parameter_values[0],
    parameter_name: parameterName,
    value,
  })),
});

/** A saved API v2 report of DEDUCTION_REFORM, kept in this browser, whose run is on older versions. */
const OUT_OF_DATE_REPORT = {
  id: 'lfr-local4',
  countryId: 'us',
  apiReportId: null,
  reportId: V2_ECONOMY_REPORT_ID,
  reportRunId: V2_REPORT_RUN_ID,
  title: 'Standard deduction',
  sourceNote: 'Hand-built',
  year: '2026',
  createdAt: '2026-11-20T09:00:00Z',
  reformId: DEDUCTION_REFORM.id,
};

/** The new run API v2 starts for that report, and the report read by it. */
const RERUN_ID = 'a9a9a9a9-a9a9-4a9a-8a9a-a9a9a9a9a9a9';
const RERUN_REPORT = v2EconomyReport({
  status: 'running',
  run: v2EconomyRun({ id: RERUN_ID, status: 'running', completed_at: null }),
  result: null,
});

/** The run's changes as path and value pairs. */
const runChanges = () =>
  mockRun.mock.calls[0][2].map((provision: { path: string; value: unknown }) => [
    provision.path,
    provision.value,
  ]);

/** A bill the tracker has not scored, so its detail offers a report run. */
const UNSCORED_BILL = {
  ...TRACKED_BILL,
  impactData: undefined,
  provisions: [{ path: STANDARD_DEDUCTION_SINGLE, value: 20000 }],
};

function renderReforms(path: string) {
  renderWithCountry(
    <QueryClientProvider client={testQueryClient()}>
      <ReformsPage />
    </QueryClientProvider>,
    'us',
    path
  );
}

function billActions() {
  return [
    screen.getByRole('button', { name: CREATE_REPORT_BUTTON }),
    screen.getByRole('button', { name: /Open as draft reform/ }),
  ];
}

describe('ReformsPage with v3 on the v2 routes', () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;
  /** Answers the held parameters request. */
  let releaseParameters: () => void;

  beforeEach(async () => {
    const held = new Promise<void>((resolve) => {
      releaseParameters = resolve;
    });
    fetchStub = stubPublicApiFetch({
      [PARAMETERS_PATH]: async (url) => {
        await held;
        return jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        });
      },
    });
    await seedV2ModelCatalog();
    mockFindMine.mockResolvedValue([DEDUCTION_REFORM]);
    mockFindReports.mockResolvedValue([]);
    mockRun.mockReset();
    mockFetchTrackerBills.mockResolvedValue([UNSCORED_BILL]);
    mockV1ReformPolicyChanges.current = {};
  });

  afterEach(() => {
    forgetReportPageSessions();
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given a saved reform opens then its parameters load in one request, rows waiting for them', async () => {
    // Given
    const user = userEvent.setup();
    renderWithCountry(
      <QueryClientProvider client={testQueryClient()}>
        <ReformsPage />
      </QueryClientProvider>,
      'us',
      '/us/reforms?filter=yours'
    );

    // When
    await user.click(await screen.findByText('A larger standard deduction'));

    // Then
    expect(screen.getByRole('status', { name: 'Loading parameter names' })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Parameters' })).not.toBeInTheDocument();
    releaseParameters();
    await waitFor(() =>
      expect(
        screen.queryByRole('status', { name: 'Loading parameter names' })
      ).not.toBeInTheDocument()
    );
    const table = screen.getByRole('table', { name: 'Parameters' });
    const requests = requestsTo(fetchStub, PARAMETERS_PATH);
    expect(requests).toHaveLength(1);
    expect(requests[0].searchParams.getAll('name')).toEqual([STANDARD_DEDUCTION_SINGLE]);
    // Current law, from the catalog: $15,000 since 2025.
    expect(within(table).getByText('$15,000')).toBeInTheDocument();
  });

  test("given a bill opens then its actions wait for its provisions' parameters", async () => {
    // When
    renderReforms(`/us/reforms?bill=${UNSCORED_BILL.id}`);

    // Then
    expect(
      await screen.findByRole('status', { name: 'Loading parameter names' })
    ).toBeInTheDocument();
    for (const action of billActions()) {
      expect(action).toBeDisabled();
    }
    releaseParameters();
    await waitFor(() =>
      expect(
        screen.queryByRole('status', { name: 'Loading parameter names' })
      ).not.toBeInTheDocument()
    );
    for (const action of billActions()) {
      expect(action).toBeEnabled();
    }
    expect(requestsTo(fetchStub, PARAMETERS_PATH)[0].searchParams.getAll('name')).toEqual([
      STANDARD_DEDUCTION_SINGLE,
    ]);
  });

  test("given a bill's parameters fail to load then its detail says so and try again asks again", async () => {
    // Given
    const user = userEvent.setup();
    let attempts = 0;
    fetchStub = stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) => {
        attempts += 1;
        return attempts === 1
          ? jsonResponse({ status: 'error', message: 'Unavailable' }, 503)
          : jsonResponse({
              status: 'ok',
              message: null,
              result: catalogParametersResult(url.searchParams.getAll('name')),
            });
      },
    });
    renderReforms(`/us/reforms?bill=${UNSCORED_BILL.id}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the parameters');
    for (const action of billActions()) {
      expect(action).toBeDisabled();
    }

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    await waitFor(() => expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(2));
    await waitFor(() => {
      for (const action of billActions()) {
        expect(action).toBeEnabled();
      }
    });
    expect(screen.queryByText('Could not load the parameters')).not.toBeInTheDocument();
  });

  test("given a saved reform's parameters fail to load then its detail says so, its run waiting", async () => {
    // Given
    const user = userEvent.setup();
    let attempts = 0;
    fetchStub = stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) => {
        attempts += 1;
        return attempts === 1
          ? jsonResponse({ status: 'error', message: 'Unavailable' }, 503)
          : jsonResponse({
              status: 'ok',
              message: null,
              result: catalogParametersResult(url.searchParams.getAll('name')),
            });
      },
    });
    renderReforms('/us/reforms?filter=yours');
    await user.click(await screen.findByText('A larger standard deduction'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the parameters');
    expect(screen.getByRole('button', { name: CREATE_REPORT_BUTTON })).toBeDisabled();

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    const table = await screen.findByRole('table', { name: 'Parameters' });
    expect(await within(table).findByText('$15,000')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: CREATE_REPORT_BUTTON })).toBeEnabled();
    expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(2);
  });
  test("given a report's changes include a parameter the catalog lacks, which its reform no longer sets, then Re-run names it and runs nothing", async () => {
    // Given: the report's reform policy sets a change its saved reform has
    // since dropped, and the API finds nothing missing in the policies it reads
    releaseParameters();
    mockV1ReformPolicyChanges.current = {
      [STANDARD_DEDUCTION_SINGLE]: { '2026-01-01.2100-12-31': 20000 },
      [REMOVED_US_PARAMETER]: { '2026-01-01.2100-12-31': 0 },
    };
    mockFindReports.mockResolvedValue([
      {
        id: 'lfr-local1',
        countryId: 'us',
        apiReportId: '902',
        title: 'Standard deduction',
        sourceNote: 'Hand-built',
        year: '2026',
        createdAt: '2026-10-14T09:00:00Z',
        reformId: DEDUCTION_REFORM.id,
      },
    ]);
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    await user.click(await screen.findByText('A larger standard deduction'));

    // When
    await user.click(await screen.findByRole('button', { name: /re-run/i }));

    // Then
    const dialog = await screen.findByRole('dialog', {
      name: 'This report uses parameters the model no longer has',
    });
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual([REMOVED_US_PARAMETER]);
    expect(mockRun).not.toHaveBeenCalled();
  });
  test("given a report's change is indexed, which its reform no longer is, then Re-run loads the index too", async () => {
    // Given
    releaseParameters();
    mockV1ReformPolicyChanges.current = INDEXED_POLICY_JSON;
    mockFindReports.mockResolvedValue([
      {
        id: 'lfr-local1',
        countryId: 'us',
        apiReportId: '902',
        title: 'Standard deduction',
        sourceNote: 'Hand-built',
        year: '2026',
        createdAt: '2026-10-14T09:00:00Z',
        reformId: DEDUCTION_REFORM.id,
      },
    ]);
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    await user.click(await screen.findByText('A larger standard deduction'));

    // When
    await user.click(await screen.findByRole('button', { name: /re-run/i }));

    // Then
    await waitFor(() =>
      expect(
        requestsTo(fetchStub, PARAMETERS_PATH).flatMap((url) => url.searchParams.getAll('name'))
      ).toContain(CPI_U_PATH)
    );
  });
  test('given a tracked bill with an indexed value then its index loads with its parameters', async () => {
    mockFetchTrackerBills.mockResolvedValue([
      {
        ...UNSCORED_BILL,
        provisions: [
          { path: STANDARD_DEDUCTION_SINGLE, value: 18000, intervals: [INDEXED_CHANGE] },
        ],
      },
    ]);
    releaseParameters();
    renderReforms(`/us/reforms?bill=${UNSCORED_BILL.id}`);

    await waitFor(() => expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(1));
    expect(requestsTo(fetchStub, PARAMETERS_PATH)[0].searchParams.getAll('name')).toEqual([
      CPI_U_PATH,
      STANDARD_DEDUCTION_SINGLE,
    ]);
  });

  test('given a tracked bill whose changes cannot be read then it says they could not be loaded', async () => {
    mockFetchTrackerBills.mockResolvedValue([
      { ...UNSCORED_BILL, provisions: [], provisionsUnreadable: true },
    ]);
    renderReforms(`/us/reforms?bill=${UNSCORED_BILL.id}`);

    expect(await screen.findByText("This bill's changes could not be loaded.")).toBeInTheDocument();
    expect(screen.queryByText(/hasn't been published yet/)).not.toBeInTheDocument();
  });
  test('given a report of the reform kept only in this browser then no run is offered', async () => {
    // Given: a browser record of an API v2 report of the same values, against current law
    releaseParameters();
    const sameReport = v2EconomyReport({ year: 2026 });
    fetchStub = stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
      '/v2/reports': () => jsonResponse(v2ItemsEnvelope([{ ...sameReport, result: undefined }])),
      [`/v2/reports/${V2_ECONOMY_REPORT_ID}`]: () => jsonResponse(v2ItemEnvelope(sameReport)),
      // Its reform policy sets the reform's value: the report's changes are the policy's.
      [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () =>
        jsonResponse(v2ItemEnvelope(v2ReformPolicy({ [STANDARD_DEDUCTION_SINGLE]: 20000 }))),
    });
    mockFindReports.mockResolvedValue([
      {
        id: 'lfr-local3',
        countryId: 'us',
        apiReportId: null,
        reportId: V2_ECONOMY_REPORT_ID,
        reportRunId: V2_REPORT_RUN_ID,
        title: 'Standard deduction report',
        sourceNote: null,
        year: '2026',
        createdAt: '2026-11-20T09:00:00Z',
        reformId: DEDUCTION_REFORM.id,
      },
    ]);
    const push = vi.fn();
    renderWithCountry(
      <QueryClientProvider client={testQueryClient()}>
        <NavigationProvider value={{ push, replace: vi.fn(), back: vi.fn() }}>
          <ReformsPage />
        </NavigationProvider>
      </QueryClientProvider>,
      'us',
      '/us/reforms?filter=yours'
    );
    const user = userEvent.setup();

    // When
    await user.click(await screen.findByText('A larger standard deduction'));

    // Then: once its reports are in, the list holds one
    const reports = await screen.findByRole('region', { name: 'Reports that include this reform' });
    await waitFor(() => expect(within(reports).queryByText(/^No reports yet/)).toBeNull());
    expect(screen.queryByRole('button', { name: CREATE_REPORT_BUTTON })).not.toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  test('given Re-run on an out-of-date report then the same report is run and its link opens, and no association is made', async () => {
    // Given
    releaseParameters();
    const reruns: unknown[] = [];
    fetchStub = stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
      '/v2/reports': () =>
        jsonResponse(v2ItemsEnvelope([{ ...v2EconomyReport(), result: undefined }])),
      [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () =>
        jsonResponse(v2ItemEnvelope(v2ReformPolicy({ [STANDARD_DEDUCTION_SINGLE]: 25000 }))),
      [`/v2/reports/${V2_ECONOMY_REPORT_ID}/runs`]: async (_url, request) => {
        reruns.push(await request.clone().json());
        return jsonResponse(v2ItemEnvelope(RERUN_REPORT), 202);
      },
    });
    mockFindReports.mockResolvedValue([OUT_OF_DATE_REPORT]);
    const push = vi.fn();
    renderWithCountry(
      <QueryClientProvider client={testQueryClient()}>
        <NavigationProvider value={{ push, replace: vi.fn(), back: vi.fn() }}>
          <ReformsPage />
        </NavigationProvider>
      </QueryClientProvider>,
      'us',
      '/us/reforms?filter=yours'
    );
    const user = userEvent.setup();
    await user.click(await screen.findByText('A larger standard deduction'));

    // When
    await user.click(await screen.findByRole('button', { name: /re-run/i }));

    // Then: its own link opens, and that page follows the new run
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        `/us/report/${V2_ECONOMY_REPORT_ID}?run=${V2_REPORT_RUN_ID}`
      )
    );
    expect(reruns).toEqual([{ force: false, include_cliffs: false }]);
    expect(sessionPageReruns.get(savedReportSessionKey(OUT_OF_DATE_REPORT))).toMatchObject({
      kind: 'followed',
      runs: { [V2_ECONOMY_REPORT_ID]: RERUN_ID },
      fromLink: V2_REPORT_RUN_ID,
    });
    expect(mockRun).not.toHaveBeenCalled();
  });

  test('given Re-run is refused then the library says so and opens nothing', async () => {
    // Given
    releaseParameters();
    stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
      '/v2/reports': () =>
        jsonResponse(v2ItemsEnvelope([{ ...v2EconomyReport(), result: undefined }])),
      [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () =>
        jsonResponse(v2ItemEnvelope(v2ReformPolicy({ [STANDARD_DEDUCTION_SINGLE]: 25000 }))),
      [`/v2/reports/${V2_ECONOMY_REPORT_ID}/runs`]: () =>
        jsonResponse(v2ErrorBody('The simulation service is unavailable.'), 503),
    });
    mockFindReports.mockResolvedValue([OUT_OF_DATE_REPORT]);
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    await user.click(await screen.findByText('A larger standard deduction'));

    // When
    await user.click(await screen.findByRole('button', { name: /re-run/i }));

    // Then
    expect(await screen.findByText('Could not re-run the report. Try again.')).toBeInTheDocument();
    expect(sessionPageReruns.get(savedReportSessionKey(OUT_OF_DATE_REPORT))).toBeUndefined();
    expect(screen.getByRole('button', { name: /re-run/i })).toBeEnabled();
  });

  test('given a browser-saved reform setting a dynamic parameter then its run runs its policy and passes the dynamic apart', async () => {
    // Given
    releaseParameters();
    mockFindMine.mockResolvedValue([DEDUCTION_WITH_ELASTICITY_REFORM]);
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    await user.click(await screen.findByText(DEDUCTION_WITH_ELASTICITY_REFORM.label!));
    const viewReport = screen.getByRole('button', { name: CREATE_REPORT_BUTTON });
    await waitFor(() => expect(viewReport).toBeEnabled());

    // When
    await user.click(viewReport);

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(runChanges()).toEqual([[STANDARD_DEDUCTION_SINGLE, 20000]]);
    expect(mockRun.mock.calls[0][5]).toEqual(
      expect.objectContaining({
        dynamics: [expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.2 })],
      })
    );
  });
});

describe('ReformsPage with app v3 on the v2 routes, an API v2 report that uses removed parameters', () => {
  beforeEach(async () => {
    stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
    });
    await seedV2ModelCatalog();
    mockFindMine.mockResolvedValue([DEDUCTION_REFORM]);
    mockRun.mockReset();
    mockFetchTrackerBills.mockResolvedValue([]);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given a v2 report whose changes include a parameter the catalog lacks then Re-run names it and offers no transfer', async () => {
    // Given: a report run on the v2 routes, which names no v1 report to
    // transfer, whose reform policy sets a parameter the catalog lacks
    stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
      '/v2/reports': () =>
        jsonResponse(v2ItemsEnvelope([{ ...v2EconomyReport(), result: undefined }])),
      [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () =>
        jsonResponse(v2ItemEnvelope(v2ReformPolicy({ [REMOVED_US_PARAMETER]: 0 }))),
    });
    mockFindReports.mockResolvedValue([
      {
        id: 'lfr-local2',
        countryId: 'us',
        apiReportId: null,
        reportId: V2_ECONOMY_REPORT_ID,
        title: 'Standard deduction',
        sourceNote: 'Hand-built',
        year: '2026',
        createdAt: '2026-11-14T09:00:00Z',
        reformId: DEDUCTION_REFORM.id,
      },
    ]);
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    await user.click(await screen.findByText('A larger standard deduction'));

    // When
    await user.click(await screen.findByRole('button', { name: /re-run/i }));

    // Then: the notice names the parameter; no transfer is offered, and nothing runs
    const notice = await screen.findByRole('alert');
    expect(notice).toHaveTextContent('This report cannot be run');
    expect(notice).toHaveTextContent(REMOVED_US_PARAMETER);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockRun).not.toHaveBeenCalled();
  });
});

describe('ReformsPage with app v3 on the v2 routes, archiving a reform', () => {
  /** The reform's two reports, which aren't archived themselves. */
  const DEDUCTION_REPORTS: FlagshipReportRecord[] = [
    {
      id: 'lfr-archive-1',
      countryId: 'us',
      apiReportId: '901',
      title: 'Standard deduction',
      sourceNote: 'Hand-built',
      year: '2026',
      createdAt: '2026-10-13T09:00:00Z',
      reformId: DEDUCTION_REFORM.id,
    },
    {
      id: 'lfr-archive-2',
      countryId: 'us',
      apiReportId: '902',
      title: 'Standard deduction',
      sourceNote: 'Hand-built',
      year: '2027',
      createdAt: '2026-10-14T09:00:00Z',
      reformId: DEDUCTION_REFORM.id,
    },
  ];
  const ARCHIVED_DEDUCTION_REFORM: Reform = { ...DEDUCTION_REFORM, archived: true };

  beforeEach(async () => {
    stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
    });
    await seedV2ModelCatalog();
    mockFindMine.mockResolvedValue([DEDUCTION_REFORM]);
    mockFindReports.mockResolvedValue(DEDUCTION_REPORTS);
    mockUpdate.mockReset();
    mockUpdate.mockImplementation(async (reformId: string, changes: Partial<Reform>) => ({
      ...DEDUCTION_REFORM,
      ...changes,
      id: reformId,
    }));
    mockUpdateReport.mockReset();
    mockRun.mockReset();
    mockFetchTrackerBills.mockResolvedValue([]);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test("given Archive confirmed on a reform's page then the reform is gone from Your library, and no report changes", async () => {
    // Given
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    await user.click(await screen.findByText(DEDUCTION_REFORM.label!));

    // When
    mockFindMine.mockResolvedValue([ARCHIVED_DEDUCTION_REFORM]);
    await user.click(screen.getByRole('button', { name: 'Archive this reform' }));
    await answerArchiveQuestion(user, 'Archive');

    // Then
    expect(await screen.findByText('No saved reforms yet.')).toBeInTheDocument();
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith(DEDUCTION_REFORM.id, { archived: true });
    expect(mockUpdateReport).not.toHaveBeenCalled();
    expect(screen.queryByText(DEDUCTION_REFORM.label!)).not.toBeInTheDocument();
  });

  test('given only archived reforms then Your library has no Archived section, and says nothing of them', async () => {
    // Given
    mockFindMine.mockResolvedValue([ARCHIVED_DEDUCTION_REFORM]);

    // When
    renderReforms('/us/reforms?filter=yours');

    // Then
    expect(await screen.findByText('No saved reforms yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archived' })).not.toBeInTheDocument();
    expect(screen.queryByText(/archived/i)).not.toBeInTheDocument();
    expect(screen.queryByText(DEDUCTION_REFORM.label!)).not.toBeInTheDocument();
  });
});

describe('ReformsPage with app v3 on the v2 routes, archived reports', () => {
  /** A report of the deduction reform that isn't archived, and one that is. */
  const listedReport = { ...LISTED_REPORT_RECORD, reformId: DEDUCTION_REFORM.id };
  const archivedReport = { ...ARCHIVED_REPORT_RECORD, reformId: DEDUCTION_REFORM.id };

  beforeEach(async () => {
    stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
      [`/v2/reports/${V2_ECONOMY_REPORT_ID}`]: () =>
        jsonResponse(v2ItemEnvelope({ ...v2EconomyReport({ year: 2026 }), result: undefined })),
    });
    await seedV2ModelCatalog();
    mockFindMine.mockResolvedValue([DEDUCTION_REFORM]);
    mockFindReports.mockReset();
    mockUpdateReport.mockReset();
    mockRun.mockReset();
    mockFetchTrackerBills.mockResolvedValue([]);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test("given a reform's only report is archived then its card and its list say it has no reports", async () => {
    // Given
    mockFindReports.mockResolvedValue([archivedReport]);
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');

    // Then: the card's "Last run" doesn't count it
    expect(await screen.findByText('No reports yet')).toBeInTheDocument();

    // When
    await user.click(screen.getByText(DEDUCTION_REFORM.label!));

    // Then: nor does the reform's list
    const reports = await screen.findByRole('region', {
      name: 'Reports that include this reform',
    });
    expect(within(reports).getByText(/^No reports yet/)).toBeInTheDocument();
  });

  test('given an archived report then Your library has no Archived section, and no list shows the report', async () => {
    // Given
    mockFindReports.mockResolvedValue([listedReport, archivedReport]);
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');

    // Then: once the reports have loaded (the card dates its last run), the library has no section for them
    expect(await screen.findByText(/^Last run/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archived' })).not.toBeInTheDocument();

    // When
    await user.click(screen.getByText(DEDUCTION_REFORM.label!));

    // Then: the reform's list holds only the report that isn't archived
    const reports = await screen.findByRole('region', {
      name: 'Reports that include this reform',
    });
    await waitFor(() => expect(reports.querySelectorAll('[data-report-row]')).toHaveLength(1));
    expect(screen.queryByRole('button', { name: 'Bring back' })).not.toBeInTheDocument();
  });

  test("given Archive on a report's row in its reform's list, and the question answered, then the store archives it", async () => {
    // Given
    mockFindReports.mockResolvedValue([listedReport]);
    mockUpdateReport.mockResolvedValue({ ...listedReport, archived: true });
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    await user.click(await screen.findByText(DEDUCTION_REFORM.label!));
    const reports = await screen.findByRole('region', {
      name: 'Reports that include this reform',
    });

    // When
    await user.click(await within(reports).findByRole('button', { name: 'Archive' }));
    await answerArchiveQuestion(user, 'Archive');

    // Then
    await waitFor(() =>
      expect(mockUpdateReport).toHaveBeenCalledWith(listedReport.id, { archived: true })
    );
  });
});
