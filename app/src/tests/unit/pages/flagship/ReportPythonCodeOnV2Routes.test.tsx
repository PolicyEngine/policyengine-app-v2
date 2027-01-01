import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import type { FlagshipReportData } from '@/hooks/useFlagshipReport';
import { clearDraftReform } from '@/libs/draftReform';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
  V2_COUNTRY_PACKAGE_VERSION,
  V2_ECONOMY_REPORT_ID,
  V2_OTHER_REPORT_RUN_ID,
  V2_POLICYENGINE_VERSION,
  V2_REFORM_POLICY_ID,
  V2_REPORT_RUN_ID,
  v2BudgetWindowRun,
  v2EconomyReport,
  v2EconomyRun,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  seedDeductionMetadata,
  US_REGIONS,
} from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  countryPackageVersionRow,
  formulatedWithRow,
} from '@/tests/fixtures/components/flagship/report/pythonCodeBlockMocks';
import { TEST_COUNTRIES } from '@/tests/fixtures/constants';
import {
  EXISTING_REPORT_ID,
  EXISTING_SIMULATIONS,
} from '@/tests/fixtures/hooks/useFlagshipReportMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  budgetWindowPageRoutes,
  reportPath,
  V2_REFORM_POLICY,
  V2_REPORT_PAGE_ROUTES,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';
import {
  EXEMPTION_SCHEDULE_POLICY,
  SCHEDULE_REPORT_2028,
} from '@/tests/fixtures/pages/flagship/sharedReportMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';
import { ECONOMY_DATASETS } from '@/tests/fixtures/utils/reproducibilityCodeMocks';
import { ECONOMY_REPRODUCTION_REASONS } from '@/utils/reproducibilityCode';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** The v1 report view starts its calculation through the orchestrator, which these tests leave out. */
vi.mock('@/hooks/useStartCalculationOnLoad', () => ({
  useStartCalculationOnLoad: () => undefined,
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

/** An API v1 report, as the v1 report page reads it; only that page reads these. */
const mockUseFlagshipReport = vi.fn();
vi.mock('@/hooks/useFlagshipReport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipReport')>()),
  useFlagshipReport: () => mockUseFlagshipReport(),
}));

vi.mock('@/hooks/useCalculationStatus', () => ({
  useCalculationStatus: () => ({
    status: 'complete',
    isComplete: true,
    isError: false,
    result: createMockSocietyWideOutput(),
  }),
}));

/** Utah's flat income tax rate: a change only to Utah's state income tax. */
const UTAH_INCOME_TAX_RATE = 'gov.states.ut.tax.income.rate';

/** A reform that sets Utah's income tax rate to 4.4% from 2026. */
const UTAH_RATE_POLICY = {
  ...V2_REFORM_POLICY,
  parameter_values: [
    {
      ...V2_REFORM_POLICY.parameter_values[0],
      parameter_name: UTAH_INCOME_TAX_RATE,
      value: 0.044,
    },
  ],
};

/** The versions a report's older run ran on. */
const OLDER_RUN_VERSIONS = {
  policyengine_version: '4.17.2',
  country_package_version: '1.401.0',
};

/** The report, read at the run a request names: its older run, or the run the link names. */
function economyReportAtRun(url: URL, overrides: Parameters<typeof v2EconomyReport>[0] = {}) {
  const olderRun = url.searchParams.get('run_id') === V2_OTHER_REPORT_RUN_ID;
  return v2EconomyReport({
    dataset_name: ECONOMY_DATASETS.US,
    run: olderRun
      ? v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID, ...OLDER_RUN_VERSIONS })
      : v2EconomyRun(),
    ...overrides,
  });
}

function stubEconomyReport({
  report = {},
  policy = V2_REFORM_POLICY,
}: {
  report?: Parameters<typeof v2EconomyReport>[0];
  policy?: typeof V2_REFORM_POLICY;
} = {}) {
  return stubPublicApiFetch({
    ...V2_REPORT_PAGE_ROUTES,
    [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () => jsonResponse(v2ItemEnvelope(policy)),
    [reportPath(V2_ECONOMY_REPORT_ID)]: (url: URL) =>
      jsonResponse(v2ItemEnvelope(economyReportAtRun(url, report))),
  });
}

function renderPage(link: string, search: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <LocationProvider value={{ pathname: `/us/report/${link}`, search }}>
        <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
          <FlagshipReportPage userReportId={link} />
        </NavigationProvider>
      </LocationProvider>
    </QueryClientProvider>
  );
}

/** The link's query string naming its run, with the Python tab open. */
const atRunInPythonTab = (runId: string) => `?run=${runId}&tab=python`;

/** The open Python tab's code block, once it shows. */
async function pythonCodeSection() {
  expect(await screen.findByRole('tab', { name: 'Python', selected: true })).toBeInTheDocument();
  return screen.findByRole('region', { name: 'Baseline and reform simulations' });
}

const codeOf = async (section: HTMLElement) =>
  (await within(section).findByText(/import policyengine as pe/)).textContent ?? '';

describe("FlagshipReportPage on the v2 report routes, the report's Python code", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    clearDraftReform();
    forgetComparisonReports();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test("given an economy report then its Python tab shows code pinned to the shown run's versions", async () => {
    // Given
    stubEconomyReport();

    // When
    renderPage(V2_ECONOMY_REPORT_ID, atRunInPythonTab(V2_REPORT_RUN_ID));

    // Then
    const section = await pythonCodeSection();
    const code = await codeOf(section);
    expect(code).toContain(
      `%pip install "policyengine[us]==${V2_POLICYENGINE_VERSION}" "policyengine-us==${V2_COUNTRY_PACKAGE_VERSION}"`
    );
    expect(code).toContain(`datasets=["${ECONOMY_DATASETS.US}"]`);
    expect(code).toContain('"2026-01-01.2200-12-31": 2500');
    expect(code).toContain('for year in [2026]:');
    expect(
      within(section).getByText(formulatedWithRow(V2_POLICYENGINE_VERSION))
    ).toBeInTheDocument();
    expect(
      within(section).queryByText(countryPackageVersionRow(TEST_COUNTRIES.US))
    ).not.toBeInTheDocument();
  });

  test.each([
    ['no release bundle', undefined],
    ['a release bundle without the data release', { bundle_id: 'b3' }],
  ])(
    'given a result that names its data release and %s then the card and the code name it',
    async (_, policyengine_bundle) => {
      // Given
      const result = {
        ...createMockSocietyWideOutput(),
        data_version: '2024.1.0',
        ...(policyengine_bundle && { policyengine_bundle }),
      };
      stubEconomyReport({
        report: { result } as unknown as Parameters<typeof v2EconomyReport>[0],
      });

      // When
      renderPage(V2_ECONOMY_REPORT_ID, atRunInPythonTab(V2_REPORT_RUN_ID));

      // Then
      const section = await pythonCodeSection();
      expect(await codeOf(section)).toMatch(/# Recorded release: .*Data 2024\.1\.0/);
      expect(within(section).getByText(/, Data 2024\.1\.0, Dataset /)).toBeInTheDocument();
      expect(within(section).queryByText(/Data release not recorded/)).not.toBeInTheDocument();
    }
  );

  test("given a link naming the report's older run then the code pins that run's versions", async () => {
    // Given
    stubEconomyReport();

    // When
    renderPage(V2_ECONOMY_REPORT_ID, atRunInPythonTab(V2_OTHER_REPORT_RUN_ID));

    // Then
    const section = await pythonCodeSection();
    const code = await codeOf(section);
    expect(code).toContain(
      `%pip install "policyengine[us]==${OLDER_RUN_VERSIONS.policyengine_version}" "policyengine-us==${OLDER_RUN_VERSIONS.country_package_version}"`
    );
    expect(code).not.toContain(V2_POLICYENGINE_VERSION);
  });

  test("given a budget window's report then one loop calculates every year of the window", async () => {
    // Given
    stubPublicApiFetch(
      budgetWindowPageRoutes(() => ({
        ...v2FinishedBudgetWindowReport(),
        dataset_name: ECONOMY_DATASETS.US,
      }))
    );

    // When
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, atRunInPythonTab(V2_BUDGET_WINDOW_RUN_ID));

    // Then
    const section = await pythonCodeSection();
    const code = await codeOf(section);
    expect(code).toContain('for year in [2026, 2027, 2028]:');
    expect(code).toContain('print("Total budgetary impact:", round(total_budgetary_impact))');
  });

  test('given a window run that records no versions then the Python tab gives the reason, with no code', async () => {
    // Given
    stubPublicApiFetch(
      budgetWindowPageRoutes(() => {
        const finished = v2FinishedBudgetWindowReport();
        return {
          ...finished,
          dataset_name: ECONOMY_DATASETS.US,
          run: v2BudgetWindowRun({
            ...finished.run,
            policyengine_version: null,
            country_package_version: null,
          }),
        };
      })
    );

    // When
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, atRunInPythonTab(V2_BUDGET_WINDOW_RUN_ID));

    // Then
    const section = await pythonCodeSection();
    expect(
      await within(section).findByText(ECONOMY_REPRODUCTION_REASONS.NO_VERSIONS)
    ).toBeInTheDocument();
    expect(within(section).queryByText(/import policyengine as pe/)).not.toBeInTheDocument();
  });

  test("given a Utah report changing only Utah's income tax rate then the code prints the state revenue change", async () => {
    // Given
    stubEconomyReport({ report: { region_code: 'state/ut' }, policy: UTAH_RATE_POLICY });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, atRunInPythonTab(V2_REPORT_RUN_ID));

    // Then
    const section = await pythonCodeSection();
    const code = await codeOf(section);
    expect(code).toContain('print(year, "state revenue change:", round(state_revenue_change))');
    expect(code).toContain('region = pe.us.model.get_region("state/ut")');
  });

  test('given the same reform for the whole US then the code prints no state revenue change', async () => {
    // Given
    stubEconomyReport({ report: { region_code: 'us' }, policy: UTAH_RATE_POLICY });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, atRunInPythonTab(V2_REPORT_RUN_ID));

    // Then
    const section = await pythonCodeSection();
    const code = await codeOf(section);
    expect(code).toContain('print(year, "budgetary impact:"');
    expect(code).not.toContain('state revenue change');
  });
});

describe('FlagshipReportPage on the v2 report routes, an API v1 report', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clearDraftReform();
    store.dispatch(clearMetadata());
    seedDeductionMetadata({ regions: US_REGIONS });
    stubPublicApiFetch();
    const report: FlagshipReportData = {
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
    };
    mockUseFlagshipReport.mockReturnValue(report);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test("given an API v1 report's link naming the Python tab then its page has no Python tab, and opens the Overview", async () => {
    // When
    renderPage(EXISTING_REPORT_ID, '?tab=python');

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Python' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Overview', selected: true })).toBeInTheDocument();
  });
});

describe('Economy report simulation choices', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    clearDraftReform();
    forgetComparisonReports();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('both sides running current law show one simulation and no comparison tabs', async () => {
    stubEconomyReport({ report: { reform_simulation: v2Simulation() } });
    renderPage(V2_ECONOMY_REPORT_ID, atRunInPythonTab(V2_REPORT_RUN_ID));

    const section = await screen.findByRole('region', { name: 'Current law simulation' });
    expect((await codeOf(section)).match(/pe\.Simulation\(/g)).toHaveLength(1);
    expect(screen.queryByRole('tab', { name: /Economic impacts|Districts|Breakdowns/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
  });

  test.each([
    v2Simulation({ policy_id: V2_REFORM_POLICY_ID }),
    v2Simulation({ dynamic_id: V2_OTHER_REPORT_RUN_ID }),
  ])('keeps comparison tabs for a different baseline %j', async (baseline) => {
    stubEconomyReport({
      report: { baseline_simulation: baseline, reform_simulation: v2Simulation() },
    });
    renderPage(V2_ECONOMY_REPORT_ID, `?run=${V2_REPORT_RUN_ID}`);
    expect(await screen.findByRole('tab', { name: 'Economic impacts' })).toBeInTheDocument();
  });

  test.each(['national', 'window', 'state'])('toggles a DataFrame for %s', async (scope) => {
    if (scope === 'window') {
      stubPublicApiFetch(
        budgetWindowPageRoutes(() => ({
          ...v2FinishedBudgetWindowReport(),
          dataset_name: ECONOMY_DATASETS.US,
        }))
      );
      renderPage(V2_BUDGET_WINDOW_REPORT_ID, atRunInPythonTab(V2_BUDGET_WINDOW_RUN_ID));
    } else {
      stubEconomyReport({
        report: { region_code: scope === 'state' ? 'state/ut' : 'us' },
        policy: UTAH_RATE_POLICY,
      });
      renderPage(V2_ECONOMY_REPORT_ID, atRunInPythonTab(V2_REPORT_RUN_ID));
    }

    const section = await pythonCodeSection();
    const original = await codeOf(section);
    expect(original).not.toContain('pandas');
    const toggle = screen.getByRole('switch', { name: 'Include a pandas DataFrame' });
    const user = userEvent.setup();
    await user.click(toggle);
    const code = await codeOf(section);
    expect(code).toContain('df = pd.DataFrame(rows)');
    expect(code).toContain(scope === 'window' ? '[2026, 2027, 2028]' : '[2026]');
    expect(code.includes('"state_revenue_change":')).toBe(scope === 'state');
    await user.click(toggle);
    expect(await codeOf(section)).toEqual(original);
  });
});
