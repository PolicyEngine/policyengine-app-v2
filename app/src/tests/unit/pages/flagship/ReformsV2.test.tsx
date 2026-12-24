import { QueryClientProvider } from '@tanstack/react-query';
import { renderWithCountry, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { NavigationProvider } from '@/contexts/NavigationContext';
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
  v2ItemEnvelope,
  v2ItemsEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { savedDynamic } from '@/tests/fixtures/api/savedDynamicMocks';
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  REMOVED_US_PARAMETER,
  v1PolicyContent,
} from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import { TRACKED_BILL } from '@/tests/fixtures/libs/flagship/trackedBillMocks';
import { V2_REFORM_POLICY } from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';
import type { Reform } from '@/types/ingredients/Reform';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';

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

/** The saved reform page's run, in its box: "Run 2026 report", or "Run 2026–2028 report" with a window. */
const RUN_REPORT_BUTTON = /^Run \d{4}(–\d{4})? report$/;

/**
 * The saved dynamic store a test sets in place of the account's; the
 * account's own (on the stubbed fetch) when none is set.
 */
const savedDynamicStoreOverride = vi.hoisted(() => ({
  store: null as null | { findMine: () => Promise<SavedDynamic[]>; update: () => Promise<never> },
}));
vi.mock('@/api/savedDynamicStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/savedDynamicStore')>();
  return {
    ...actual,
    getSavedDynamicStore: (...args: Parameters<typeof actual.getSavedDynamicStore>) =>
      savedDynamicStoreOverride.store ?? actual.getSavedDynamicStore(...args),
  };
});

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
  current: {} as Record<string, Record<string, number>>,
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
    screen.getByRole('button', { name: /Run impact report/ }),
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
    expect(screen.getByRole('button', { name: RUN_REPORT_BUTTON })).toBeDisabled();

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    const table = await screen.findByRole('table', { name: 'Parameters' });
    expect(await within(table).findByText('$15,000')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: RUN_REPORT_BUTTON })).toBeEnabled();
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
    expect(screen.queryByRole('button', { name: RUN_REPORT_BUTTON })).not.toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  test("given a saved API v2 report then Re-run runs its reform policy's changes, not the record's copy", async () => {
    // Given: the report's reform policy sets $25,000; the copy its record kept says $20,000
    releaseParameters();
    const reformPolicy = {
      ...V2_REFORM_POLICY,
      parameter_values: [
        {
          ...V2_REFORM_POLICY.parameter_values[0],
          parameter_name: STANDARD_DEDUCTION_SINGLE,
          value: 25000,
        },
      ],
    };
    fetchStub = stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
      '/v2/reports': () =>
        jsonResponse(v2ItemsEnvelope([{ ...v2EconomyReport(), result: undefined }])),
      [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () => jsonResponse(v2ItemEnvelope(reformPolicy)),
    });
    mockFindReports.mockResolvedValue([
      {
        id: 'lfr-local4',
        countryId: 'us',
        apiReportId: null,
        reportId: V2_ECONOMY_REPORT_ID,
        reportRunId: V2_REPORT_RUN_ID,
        title: 'Standard deduction',
        sourceNote: 'Hand-built',
        provisions: [
          {
            path: STANDARD_DEDUCTION_SINGLE,
            breadcrumb: 'Standard deduction',
            unit: 'currency-USD',
            baselineValue: 15000,
            value: 20000,
            intervals: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 20000 }],
          },
        ],
        year: '2026',
        createdAt: '2026-11-20T09:00:00Z',
        reformId: DEDUCTION_REFORM.id,
      },
    ]);
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    await user.click(await screen.findByText('A larger standard deduction'));

    // When
    await user.click(await screen.findByRole('button', { name: /re-run/i }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(runChanges()).toEqual([[STANDARD_DEDUCTION_SINGLE, 25000]]);
  });

  test('given a browser-saved reform setting a dynamic parameter then its run runs its policy and passes the dynamic apart', async () => {
    // Given
    releaseParameters();
    mockFindMine.mockResolvedValue([DEDUCTION_WITH_ELASTICITY_REFORM]);
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    await user.click(await screen.findByText(DEDUCTION_WITH_ELASTICITY_REFORM.label!));
    const viewReport = screen.getByRole('button', { name: RUN_REPORT_BUTTON });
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

  /** The archived reform's row in the opened "Archived" section. */
  async function archivedRow(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Archived' }));
    const archived = screen.getByRole('region', { name: 'Archived' });
    return within(archived).getByRole('listitem', { name: DEDUCTION_REFORM.label! });
  }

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
    savedDynamicStoreOverride.store = null;
  });

  test('given the saved reforms fail to load then Archived still lists the archived saved dynamics, to bring back', async () => {
    // Given
    mockFindMine.mockRejectedValue(new Error('Service unavailable'));
    savedDynamicStoreOverride.store = {
      findMine: async () => [savedDynamic({ archived: true })],
      update: () => new Promise<never>(() => {}),
    };
    const user = userEvent.setup();

    // When
    renderReforms('/us/reforms?filter=yours');

    // Then
    expect(await screen.findByText('Could not load your reforms')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Archived' }));
    const archived = screen.getByRole('region', { name: 'Archived' });
    const entry = within(archived).getByRole('listitem', { name: 'Short-run elasticities' });
    expect(within(entry).getByRole('button', { name: 'Bring back' })).toBeInTheDocument();
  });

  test("given Archive on a reform's page then its card leaves the grid, and Archived lists it with its reports, changing no report", async () => {
    // Given
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    await user.click(await screen.findByText(DEDUCTION_REFORM.label!));

    // When
    mockFindMine.mockResolvedValue([ARCHIVED_DEDUCTION_REFORM]);
    await user.click(screen.getByRole('button', { name: 'Archive this reform' }));

    // Then
    expect(await screen.findByText('All your saved reforms are archived.')).toBeInTheDocument();
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith(DEDUCTION_REFORM.id, { archived: true });
    expect(mockUpdateReport).not.toHaveBeenCalled();
    const row = await archivedRow(user);
    const reports = within(row).getByRole('region', { name: 'Reports that include this reform' });
    expect(within(reports).getByText('2026 report')).toBeInTheDocument();
    expect(within(reports).getByText('2027 report')).toBeInTheDocument();
  });

  test('given Bring back on an archived reform then its card returns to the grid, with its reports', async () => {
    // Given
    mockFindMine.mockResolvedValue([ARCHIVED_DEDUCTION_REFORM]);
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    const row = await archivedRow(user);

    // When
    mockFindMine.mockResolvedValue([DEDUCTION_REFORM]);
    await user.click(within(row).getByRole('button', { name: 'Bring back' }));

    // Then
    expect(mockUpdate).toHaveBeenCalledWith(DEDUCTION_REFORM.id, { archived: false });
    const card = await screen.findByRole('button', { name: /A larger standard deduction/ });
    expect(card).toHaveTextContent('Last run');
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Archived' })).not.toBeInTheDocument()
    );
    expect(mockUpdateReport).not.toHaveBeenCalled();
    await user.click(card);
    const reports = await screen.findByRole('region', {
      name: 'Reports that include this reform',
    });
    expect(within(reports).getByText('2026 report')).toBeInTheDocument();
    expect(within(reports).getByText('2027 report')).toBeInTheDocument();
  });

  test("given an archived reform's page, opened from Archived, then it offers Bring back, which keeps the page open", async () => {
    // Given
    mockFindMine.mockResolvedValue([ARCHIVED_DEDUCTION_REFORM]);
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    await user.click(within(await archivedRow(user)).getByRole('button', { name: 'Open reform' }));
    expect(
      await screen.findByRole('heading', { name: DEDUCTION_REFORM.label! })
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archive this reform' })).not.toBeInTheDocument();

    // When
    mockFindMine.mockResolvedValue([DEDUCTION_REFORM]);
    await user.click(screen.getByRole('button', { name: 'Bring back this reform' }));

    // Then
    expect(mockUpdate).toHaveBeenCalledWith(DEDUCTION_REFORM.id, { archived: false });
    expect(await screen.findByRole('button', { name: 'Archive this reform' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: DEDUCTION_REFORM.label! })).toBeInTheDocument();
  });

  test('given a bring back that fails then the archived reform stays, and its row says so', async () => {
    // Given
    mockFindMine.mockResolvedValue([ARCHIVED_DEDUCTION_REFORM]);
    mockUpdate.mockRejectedValue(new Error('Service unavailable'));
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    const row = await archivedRow(user);

    // When
    await user.click(within(row).getByRole('button', { name: 'Bring back' }));

    // Then
    expect(await within(row).findByRole('alert')).toHaveTextContent(
      'Could not bring the reform back. Try again.'
    );
    expect(
      screen.queryByRole('button', { name: /A larger standard deduction/ })
    ).not.toBeInTheDocument();
  });

  test("given a search then the Archived section's reforms follow it", async () => {
    // Given
    mockFindMine.mockResolvedValue([ARCHIVED_DEDUCTION_REFORM]);
    const user = userEvent.setup();
    renderReforms('/us/reforms?filter=yours');
    const archived = await archivedRow(user).then(() =>
      screen.getByRole('region', { name: 'Archived' })
    );

    // When
    await user.type(screen.getByRole('textbox', { name: 'Search reforms' }), 'housing');

    // Then
    expect(
      within(archived).queryByRole('listitem', { name: DEDUCTION_REFORM.label! })
    ).not.toBeInTheDocument();
    expect(within(archived).getByText('Nothing archived matches.')).toBeInTheDocument();
  });
});
