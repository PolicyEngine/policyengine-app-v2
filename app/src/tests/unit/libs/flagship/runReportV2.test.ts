import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  ApiV2FlagshipReportStore,
  LocalStorageFlagshipReportStore,
  type FlagshipReportRecord,
  type FlagshipReportStore,
} from '@/api/flagshipReportStore';
import { createPublicApiClient } from '@/api/publicApi/client';
import { V2CatalogUnavailableError } from '@/api/reformStore';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { savedReportSessionKey, sessionPageReruns } from '@/libs/flagship/reportPageSession';
import {
  forgetAccountReportMeta,
  prepareV2RunRecords,
  readReportMeta,
  runFlagshipReport,
  type V2ReportRunContext,
} from '@/libs/flagship/runReport';
import {
  US_INCOME_ELASTICITY_ID,
  US_SUBSTITUTION_ELASTICITY,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_POLICY_ID,
  V2_REPORT_RUN_ID,
  V2_SAVED_BASELINE_POLICY_ID,
  v2BudgetWindowReport,
  v2ErrorBody,
  v2ItemEnvelope,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { V2_DYNAMIC_ID, v2DynamicItem } from '@/tests/fixtures/api/savedDynamicMocks';
import {
  createTestApiContext,
  fetchCall,
  itemResponse,
  reportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  loadedUsModelAssumptions,
  US_INCOME_ELASTICITY_SET,
} from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { CPI_U_GROWTH } from '@/tests/fixtures/libs/flagship/reportGrowthSettingsMocks';
import { SAVED_REFORM_V2_POLICY_ID } from '@/tests/fixtures/libs/flagship/runReportMocks';
import type { MetadataRegionEntry } from '@/types/metadata';

const CTC_AMOUNT = 'gov.irs.credits.ctc.amount.base[0].amount';
const CTC_PARAMETER_ID = 'c0000000-0000-4000-8000-000000000001';
const STANDARD_DEDUCTION = 'gov.irs.deductions.standard.amount.SINGLE';
const STANDARD_DEDUCTION_PARAMETER_ID = 'c0000000-0000-4000-8000-000000000002';
const MODEL_ID = 'd0000000-0000-4000-8000-000000000001';
const REPORT_ROW_ID = '44444444-4444-4444-8444-444444444444';
const SAVED_BASELINE_REFORM_ID = '55555555-5555-4555-8555-555555555555';
/** The app's origin as a script outside the browser names it, so its requests reach the route. */
const SCRIPT_APP_ORIGIN = 'https://app.example.org';

const PROVISION = {
  path: CTC_AMOUNT,
  breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
  unit: 'currency-USD',
  baselineValue: 2000,
  value: 2500,
};

const US_REGIONS: MetadataRegionEntry[] = [
  { name: 'us', label: 'the US', type: 'national' },
  { name: 'state/ca', label: 'California', type: 'state' },
];

const UK_REGIONS: MetadataRegionEntry[] = [
  { name: 'uk', label: 'the UK', type: 'national' },
  { name: 'constituency/E14001063', label: 'Sheffield Central', type: 'constituency' },
];

/** What a run on the v2 routes needs: the loaded catalog version, its regions and parameter IDs. */
function v2Context(overrides: Partial<V2ReportRunContext> = {}): V2ReportRunContext {
  return {
    catalog: { policyengineVersion: '4.18.11', taxBenefitModelId: MODEL_ID },
    regions: US_REGIONS,
    resolveParameterIds: async (_countryId, names) =>
      Object.fromEntries(
        names.map((name) => [
          name,
          name === CTC_AMOUNT ? CTC_PARAMETER_ID : STANDARD_DEDUCTION_PARAMETER_ID,
        ])
      ),
    ...overrides,
  };
}

/** An account store that answers each create with a row of the given ID. */
function accountStore(): FlagshipReportStore & { create: ReturnType<typeof vi.fn> } {
  return {
    create: vi.fn(
      async (report): Promise<FlagshipReportRecord> => ({
        ...report,
        id: REPORT_ROW_ID,
        createdAt: '2026-10-29T12:00:00Z',
      })
    ),
    findMine: vi.fn(),
    findById: vi.fn(),
    findByApiReportId: vi.fn(),
    findByReportId: vi.fn(),
    saveValidation: vi.fn(),
    update: vi.fn(),
  };
}

/** Answers POST /v2/policies with a policy per body, POST /v2/reports with each kind. */
function stubRunRoutes({
  economy = () => jsonResponse(v2ItemEnvelope(v2RunningEconomyReport()), 201),
  budgetWindow = () => jsonResponse(v2ItemEnvelope(v2BudgetWindowReport()), 201),
  otherRoutes = {},
}: {
  economy?: () => Response;
  budgetWindow?: () => Response;
  otherRoutes?: Record<string, () => Response>;
} = {}) {
  return stubPublicApiFetch({
    ...otherRoutes,
    '/v2/policies': async (_url, request) => {
      const body = await request.clone().json();
      const parameterId = body.parameter_values[0].parameter_id;
      return jsonResponse(
        v2ItemEnvelope({
          id: parameterId === CTC_PARAMETER_ID ? V2_REFORM_POLICY_ID : V2_SAVED_BASELINE_POLICY_ID,
        }),
        201
      );
    },
    '/v2/reports': async (_url, request) => {
      const body = await request.clone().json();
      return body.kind === 'budget_window' ? budgetWindow() : economy();
    },
  });
}

/** The JSON bodies of the requests the stub received for a path. */
async function bodiesTo(fetchStub: ReturnType<typeof stubPublicApiFetch>, path: string) {
  const requests = fetchStub.mock.calls
    .map(([input]) => input)
    .filter((input): input is Request => input instanceof Request)
    .filter((request) => publicApiPathOf(new URL(request.url)) === path);
  return Promise.all(requests.map((request) => request.clone().json()));
}

const baseArgs = {
  countryId: 'us' as const,
  title: 'CTC to $2,500',
  sourceNote: 'Hand-built draft',
  provisions: [PROVISION],
  currentLawId: 2,
  year: 2026,
  routes: 'v2' as const,
};

describe('runFlagshipReport on the v2 routes', () => {
  beforeEach(() => {
    localStorage.clear();
    forgetAccountReportMeta();
    forgetComparisonReports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a draft with accounts then a v2 policy and economy report are made and the row names the report', async () => {
    // Given
    const fetchStub = stubRunRoutes();
    const store = accountStore();

    // When
    const link = await runFlagshipReport({
      ...baseArgs,
      region: 'state/ca',
      accountReportStore: store,
      v2: v2Context(),
    });

    // Then
    expect(link).toBe(REPORT_ROW_ID);
    expect(await bodiesTo(fetchStub, '/v2/reports')).toEqual([
      {
        kind: 'economy',
        country_id: 'us',
        year: 2026,
        region_code: 'state/ca',
        baseline: {},
        reform: { policy_id: V2_REFORM_POLICY_ID },
        include_cliffs: false,
      },
    ]);
    expect(store.create).toHaveBeenCalledWith(
      expect.objectContaining({ apiReportId: null, reportId: V2_ECONOMY_REPORT_ID })
    );
    expect(readReportMeta(REPORT_ROW_ID)?.title).toBe('CTC to $2,500');
  });

  test('given a draft whose change is indexed then the row keeps its growth settings', async () => {
    // Given
    stubRunRoutes();
    const store = accountStore();

    // When
    await runFlagshipReport({
      ...baseArgs,
      provisions: [{ ...PROVISION, ...CPI_U_GROWTH }],
      accountReportStore: store,
      v2: v2Context(),
    });

    // Then
    expect(store.create).toHaveBeenCalledWith(
      expect.objectContaining({ growthSettings: { [PROVISION.path]: CPI_U_GROWTH } })
    );
  });

  test('given a dynamic then both sides of the report name it', async () => {
    // Given
    const fetchStub = stubRunRoutes();

    // When
    await runFlagshipReport({
      ...baseArgs,
      baseline: {
        reformId: SAVED_BASELINE_REFORM_ID,
        label: 'My baseline',
        v2PolicyId: V2_SAVED_BASELINE_POLICY_ID,
      },
      dynamicId: V2_DYNAMIC_ID,
      v2: v2Context(),
    });

    // Then
    const [body] = await bodiesTo(fetchStub, '/v2/reports');
    expect(body.baseline).toEqual({
      policy_id: V2_SAVED_BASELINE_POLICY_ID,
      dynamic_id: V2_DYNAMIC_ID,
    });
    expect(body.reform).toEqual({ policy_id: V2_REFORM_POLICY_ID, dynamic_id: V2_DYNAMIC_ID });
  });

  test('given a dynamic and a budget window then both sides of the window name it', async () => {
    // Given
    const fetchStub = stubRunRoutes();

    // When
    await runFlagshipReport({
      ...baseArgs,
      windowYears: 10,
      dynamicId: V2_DYNAMIC_ID,
      v2: v2Context(),
    });

    // Then
    const [body] = await bodiesTo(fetchStub, '/v2/reports');
    expect(body.kind).toBe('budget_window');
    expect(body.baseline).toEqual({ dynamic_id: V2_DYNAMIC_ID });
    expect(body.reform).toEqual({ policy_id: V2_REFORM_POLICY_ID, dynamic_id: V2_DYNAMIC_ID });
  });

  test('given a dynamic on the API v1 routes then the run fails before anything is sent', async () => {
    // Given
    const fetchStub = stubRunRoutes();

    // When
    const run = runFlagshipReport({ ...baseArgs, routes: 'v1', dynamicId: V2_DYNAMIC_ID });

    // Then
    await expect(run).rejects.toThrow('API v1 has no dynamics');
    expect(fetchStub).not.toHaveBeenCalled();
  });

  test('given dynamics on the API v1 routes then the run fails before anything is sent', async () => {
    // Given
    const fetchStub = stubRunRoutes();

    // When
    const run = runFlagshipReport({
      ...baseArgs,
      routes: 'v1',
      dynamics: [US_INCOME_ELASTICITY_SET],
    });

    // Then
    await expect(run).rejects.toThrow('API v1 has no dynamics');
    expect(fetchStub).not.toHaveBeenCalled();
  });

  test('given the whole country then the report is sent with the catalog national region', async () => {
    // Given
    const fetchStub = stubRunRoutes();

    // When
    await runFlagshipReport({ ...baseArgs, v2: v2Context() });

    // Then
    const [body] = await bodiesTo(fetchStub, '/v2/reports');
    expect(body.region_code).toBe('us');
  });

  test('given a client in the run context then its policy and report go through that client', async () => {
    // Given
    const fetchStub = stubRunRoutes();
    const client = createPublicApiClient({ baseUrl: `${SCRIPT_APP_ORIGIN}/api/policyengine` });

    // When
    await runFlagshipReport({ ...baseArgs, v2: v2Context({ client }) });

    // Then
    expect(
      fetchStub.mock.calls.map(([input]) => {
        const request = input as Request;
        return `${request.method} ${new URL(request.url).origin}${publicApiPathOf(request)}`;
      })
    ).toEqual([`POST ${SCRIPT_APP_ORIGIN}/v2/policies`, `POST ${SCRIPT_APP_ORIGIN}/v2/reports`]);
  });

  test('given a UK constituency named the v1 way then it is sent by its ONS code', async () => {
    // Given
    const fetchStub = stubRunRoutes();

    // When
    await runFlagshipReport({
      ...baseArgs,
      countryId: 'uk',
      region: 'constituency/Sheffield Central',
      v2: v2Context({ regions: UK_REGIONS }),
    });

    // Then
    const [body] = await bodiesTo(fetchStub, '/v2/reports');
    expect(body.region_code).toBe('constituency/E14001063');
  });

  test('given no account then the browser record names the v2 report, which is the link', async () => {
    // Given
    stubRunRoutes();

    // When
    const link = await runFlagshipReport({ ...baseArgs, v2: v2Context() });

    // Then
    expect(link).toBe(V2_ECONOMY_REPORT_ID);
    const record = await new LocalStorageFlagshipReportStore().findByReportId(V2_ECONOMY_REPORT_ID);
    expect(record).toMatchObject({ apiReportId: null, year: '2026' });
    expect(record).not.toHaveProperty('provisions');
    expect(readReportMeta(V2_ECONOMY_REPORT_ID)).not.toHaveProperty('provisions');
  });

  test('given a budget window then only its budget-window report is submitted, and the record names it', async () => {
    // Given
    const fetchStub = stubRunRoutes();

    // When
    const link = await runFlagshipReport({
      ...baseArgs,
      region: 'state/ca',
      windowYears: 10,
      v2: v2Context(),
    });

    // Then
    expect(await bodiesTo(fetchStub, '/v2/reports')).toEqual([
      {
        kind: 'budget_window',
        country_id: 'us',
        year: 2026,
        budget_window_size: 10,
        region_code: 'state/ca',
        baseline: {},
        reform: { policy_id: V2_REFORM_POLICY_ID },
      },
    ]);
    expect(link).toBe(V2_BUDGET_WINDOW_REPORT_ID);
    const record = await new LocalStorageFlagshipReportStore().findByReportId(
      V2_BUDGET_WINDOW_REPORT_ID
    );
    expect(record).toMatchObject({
      apiReportId: null,
      reportId: V2_BUDGET_WINDOW_REPORT_ID,
      year: '2026',
      budgetWindowYears: 10,
    });
  });

  test('given a budget window with accounts then the row names the budget-window report with its window size', async () => {
    // Given
    stubRunRoutes();
    const store = accountStore();

    // When
    await runFlagshipReport({
      ...baseArgs,
      windowYears: 10,
      accountReportStore: store,
      v2: v2Context(),
    });

    // Then
    expect(store.create).toHaveBeenCalledWith(
      expect.objectContaining({
        apiReportId: null,
        reportId: V2_BUDGET_WINDOW_REPORT_ID,
        budgetWindowYears: 10,
      })
    );
  });

  test('given the budget-window report is refused then the run fails and saves nothing', async () => {
    // Given
    stubRunRoutes({ budgetWindow: () => jsonResponse(v2ErrorBody('No such region'), 422) });
    const store = accountStore();

    // When
    const run = runFlagshipReport({
      ...baseArgs,
      windowYears: 10,
      accountReportStore: store,
      v2: v2Context(),
    });

    // Then
    await expect(run).rejects.toMatchObject({ status: 422 });
    expect(store.create).not.toHaveBeenCalled();
  });

  test('given the economy report is refused then the run fails and saves nothing', async () => {
    // Given
    stubRunRoutes({ economy: () => jsonResponse(v2ErrorBody('No such region'), 422) });
    const store = accountStore();

    // When
    const run = runFlagshipReport({ ...baseArgs, accountReportStore: store, v2: v2Context() });

    // Then
    await expect(run).rejects.toMatchObject({ status: 422 });
    expect(store.create).not.toHaveBeenCalled();
  });

  test("given a saved reform's v2 policy as the baseline then the report compares with it", async () => {
    // Given
    const fetchStub = stubRunRoutes();

    // When
    await runFlagshipReport({
      ...baseArgs,
      baseline: {
        reformId: SAVED_BASELINE_REFORM_ID,
        label: 'My baseline',
        v2PolicyId: V2_SAVED_BASELINE_POLICY_ID,
      },
      v2: v2Context(),
    });

    // Then
    const [body] = await bodiesTo(fetchStub, '/v2/reports');
    expect(body.baseline).toEqual({ policy_id: V2_SAVED_BASELINE_POLICY_ID });
    expect(requestsTo(fetchStub, '/v2/policies')).toHaveLength(1);
    expect(readReportMeta(V2_ECONOMY_REPORT_ID)?.baseline).toEqual({
      reformId: SAVED_BASELINE_REFORM_ID,
      policyId: V2_SAVED_BASELINE_POLICY_ID,
      label: 'My baseline',
    });
  });

  test("given a saved reform's parameters as the baseline then its v2 policy is made from them", async () => {
    // Given
    const fetchStub = stubRunRoutes();

    // When
    await runFlagshipReport({
      ...baseArgs,
      baseline: {
        reformId: SAVED_BASELINE_REFORM_ID,
        label: 'My baseline',
        parameters: [
          {
            name: STANDARD_DEDUCTION,
            values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 20000 }],
          },
        ],
      },
      v2: v2Context(),
    });

    // Then
    const [body] = await bodiesTo(fetchStub, '/v2/reports');
    expect(body.baseline).toEqual({ policy_id: V2_SAVED_BASELINE_POLICY_ID });
  });

  test("given the saved reform's API v2 policy then the run reuses it and creates no policy", async () => {
    // Given
    const fetchStub = stubRunRoutes();
    const resolveParameterIds = vi.fn(v2Context().resolveParameterIds);

    // When
    await runFlagshipReport({
      ...baseArgs,
      reformV2PolicyId: SAVED_REFORM_V2_POLICY_ID,
      v2: v2Context({ resolveParameterIds }),
    });

    // Then
    expect(await bodiesTo(fetchStub, '/v2/policies')).toEqual([]);
    expect(resolveParameterIds).not.toHaveBeenCalled();
    const [report] = await bodiesTo(fetchStub, '/v2/reports');
    expect(report.reform).toEqual({ policy_id: SAVED_REFORM_V2_POLICY_ID });
  });

  test("given a saved reform's policy ID that is not an API v2 policy's then the run makes the policy", async () => {
    // Given
    const fetchStub = stubRunRoutes();

    // When
    await runFlagshipReport({ ...baseArgs, reformV2PolicyId: '615', v2: v2Context() });

    // Then
    expect(await bodiesTo(fetchStub, '/v2/policies')).toHaveLength(1);
    const [report] = await bodiesTo(fetchStub, '/v2/reports');
    expect(report.reform).toEqual({ policy_id: V2_REFORM_POLICY_ID });
  });

  test('given a run with accounts then it hands back the saved row and the policies API v2 answered', async () => {
    // Given
    stubRunRoutes();
    const store = accountStore();
    const onV2RecordsCreated = vi.fn();

    // When
    await runFlagshipReport({
      ...baseArgs,
      accountReportStore: store,
      v2: v2Context(),
      onV2RecordsCreated,
    });

    // Then
    expect(onV2RecordsCreated).toHaveBeenCalledWith({
      savedReport: expect.objectContaining({ id: REPORT_ROW_ID, reportId: V2_ECONOMY_REPORT_ID }),
      policies: [expect.objectContaining({ id: V2_REFORM_POLICY_ID })],
      // The row stores its run, so its link names none.
      pathRunId: null,
    });
  });

  test('given a run without accounts then it hands back the policies and no saved row', async () => {
    // Given
    stubRunRoutes();
    const onV2RecordsCreated = vi.fn();

    // When
    await runFlagshipReport({ ...baseArgs, v2: v2Context(), onV2RecordsCreated });

    // Then
    expect(onV2RecordsCreated).toHaveBeenCalledWith({
      savedReport: null,
      policies: [expect.objectContaining({ id: V2_REFORM_POLICY_ID })],
      // Nothing outside this browser stores the run, so the link names it.
      pathRunId: V2_REPORT_RUN_ID,
    });
  });

  test('given an account then the new row is saved with the run API v2 started', async () => {
    // Given
    stubRunRoutes();
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(
        reportItem({
          id: REPORT_ROW_ID,
          report_id: V2_ECONOMY_REPORT_ID,
          current_run_id: V2_REPORT_RUN_ID,
          legacy_report_id: null,
        }),
        201
      )
    );

    // When
    const link = await runFlagshipReport({
      ...baseArgs,
      accountReportStore: new ApiV2FlagshipReportStore(context),
      v2: v2Context(),
    });

    // Then: POST /v2/user-reports names the report and its run
    expect(link).toBe(REPORT_ROW_ID);
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('POST');
    expect(call.path).toBe('/v2/user-reports');
    expect(call.body).toMatchObject({
      report_id: V2_ECONOMY_REPORT_ID,
      current_run_id: V2_REPORT_RUN_ID,
    });
  });

  test('given no account then the browser record keeps the run API v2 started', async () => {
    // Given
    stubRunRoutes();

    // When
    const link = await runFlagshipReport({ ...baseArgs, v2: v2Context() });

    // Then: the link stays the bare report ID, and the record names its run
    expect(link).toBe(V2_ECONOMY_REPORT_ID);
    const record = await new LocalStorageFlagshipReportStore().findByReportId(V2_ECONOMY_REPORT_ID);
    expect(record?.reportRunId).toBe(V2_REPORT_RUN_ID);
  });

  test('given API v2 answers the report without a run then the run fails and saves nothing', async () => {
    // Given
    stubRunRoutes({
      economy: () =>
        jsonResponse(v2ItemEnvelope(v2RunningEconomyReport({ status: 'not_run', run: null })), 201),
    });
    const store = accountStore();

    // When
    const run = runFlagshipReport({ ...baseArgs, accountReportStore: store, v2: v2Context() });

    // Then
    await expect(run).rejects.toThrow(/without a run/);
    expect(store.create).not.toHaveBeenCalled();
  });

  test('given the catalog has not loaded then the run fails before anything is sent', async () => {
    // Given
    const fetchStub = stubRunRoutes();

    // When
    const run = runFlagshipReport({ ...baseArgs, v2: v2Context({ catalog: null }) });

    // Then
    await expect(run).rejects.toBeInstanceOf(V2CatalogUnavailableError);
    expect(fetchStub).not.toHaveBeenCalled();
  });

  test("given a baseline known only by its v1 policy then the report compares with that policy's parameters as a v2 policy", async () => {
    // Given: a report from before the switch, compared with a saved reform's v1 policy.
    const fetchStub = stubRunRoutes({
      otherRoutes: {
        '/us/policy/77001': () =>
          jsonResponse({
            status: 'ok',
            message: null,
            result: {
              id: 77001,
              country_id: 'us',
              policy_json: { [STANDARD_DEDUCTION]: { '2026-01-01.2100-12-31': 20000 } },
            },
          }),
      },
    });

    // When
    await runFlagshipReport({
      ...baseArgs,
      baseline: { reformId: SAVED_BASELINE_REFORM_ID, label: 'My baseline', policyId: 77001 },
      v2: v2Context(),
    });

    // Then
    const [body] = await bodiesTo(fetchStub, '/v2/reports');
    expect(body.baseline).toEqual({ policy_id: V2_SAVED_BASELINE_POLICY_ID });
  });
});

/** The substitution elasticity left at its current-law 0: a dynamic leaves it out. */
const SUBSTITUTION_ELASTICITY_AT_CURRENT_LAW = {
  path: US_SUBSTITUTION_ELASTICITY,
  breadcrumb: 'Labor supply responses → Elasticities → Substitution elasticity of labor supply',
  unit: '/1',
  baselineValue: 0,
  value: 0,
};

describe('runFlagshipReport on the v2 routes, running current law alone', () => {
  const currentLawArgs = { ...baseArgs, title: 'Current law', provisions: [] };

  beforeEach(() => {
    localStorage.clear();
    forgetAccountReportMeta();
    forgetComparisonReports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given no provisions and no saved reform then neither side names a policy, both name the dynamic, and the row names no saved reform', async () => {
    // Given
    const fetchStub = stubRunRoutes();
    const store = accountStore();

    // When
    const link = await runFlagshipReport({
      ...currentLawArgs,
      region: 'state/ca',
      dynamicId: V2_DYNAMIC_ID,
      accountReportStore: store,
      v2: v2Context(),
    });

    // Then
    expect(link).toBe(REPORT_ROW_ID);
    expect(requestsTo(fetchStub, '/v2/policies')).toEqual([]);
    expect(await bodiesTo(fetchStub, '/v2/reports')).toEqual([
      {
        kind: 'economy',
        country_id: 'us',
        year: 2026,
        region_code: 'state/ca',
        baseline: { dynamic_id: V2_DYNAMIC_ID },
        reform: { dynamic_id: V2_DYNAMIC_ID },
        include_cliffs: false,
      },
    ]);
    expect(store.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Current law',
        reportId: V2_ECONOMY_REPORT_ID,
        reportRunId: V2_REPORT_RUN_ID,
        reformId: null,
        baselineReformId: null,
      })
    );
  });

  test('given no provisions for a saved reform then it refuses to run, and sends nothing', async () => {
    // Given
    const fetchStub = stubRunRoutes();

    // When
    const run = runFlagshipReport({
      ...currentLawArgs,
      reformId: SAVED_BASELINE_REFORM_ID,
      v2: v2Context(),
    });

    // Then
    await expect(run).rejects.toThrow(/no provisions/);
    expect(fetchStub).not.toHaveBeenCalled();
  });

  test('given no provisions then prepareV2RunRecords makes no policy, for either side', async () => {
    // Given
    const fetchStub = stubRunRoutes();

    // When
    const records = await prepareV2RunRecords(
      { countryId: 'us', provisions: [], year: 2026, dynamicId: V2_DYNAMIC_ID },
      v2Context()
    );

    // Then
    expect(records).toMatchObject({
      reformPolicyId: null,
      baselinePolicyId: null,
      dynamicId: V2_DYNAMIC_ID,
      policies: [],
    });
    expect(fetchStub).not.toHaveBeenCalled();
  });
});

describe("runFlagshipReport on the v2 routes, with the run's dynamics", () => {
  /** The run context with the US dynamic-parameter category to load. */
  const dynamicsContext = () =>
    v2Context({ loadDynamicParameters: async () => loadedUsModelAssumptions().catalog });

  /** The run's routes, with POST /v2/dynamics answering the dynamic it made. */
  const stubDynamicRunRoutes = () =>
    stubRunRoutes({
      otherRoutes: {
        '/v2/dynamics': () => jsonResponse(v2ItemEnvelope(v2DynamicItem(V2_DYNAMIC_ID)), 201),
      },
    });

  beforeEach(() => {
    localStorage.clear();
    forgetAccountReportMeta();
    forgetComparisonReports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given dynamics that differ from current law then both sides name the dynamic made from them', async () => {
    // Given
    const fetchStub = stubDynamicRunRoutes();

    // When
    await runFlagshipReport({
      ...baseArgs,
      dynamics: [US_INCOME_ELASTICITY_SET, SUBSTITUTION_ELASTICITY_AT_CURRENT_LAW],
      v2: dynamicsContext(),
    });

    // Then: only the value that differs from current law is in the dynamic.
    const dynamicBodies = await bodiesTo(fetchStub, '/v2/dynamics');
    expect(dynamicBodies).toHaveLength(1);
    const [dynamicBody] = dynamicBodies;
    expect(dynamicBody.country_id).toBe('us');
    expect(dynamicBody.tax_benefit_model_id).toBe(MODEL_ID);
    expect(
      dynamicBody.parameter_values.map((entry: { parameter_id: string; value: unknown }) => [
        entry.parameter_id,
        entry.value,
      ])
    ).toEqual([[US_INCOME_ELASTICITY_ID, -0.1]]);
    expect(requestsTo(fetchStub, '/v2/dynamics')[0].searchParams.get('policyengine_version')).toBe(
      '4.18.11'
    );
    const [reportBody] = await bodiesTo(fetchStub, '/v2/reports');
    expect(reportBody.baseline).toEqual({ dynamic_id: V2_DYNAMIC_ID });
    expect(reportBody.reform).toEqual({
      policy_id: V2_REFORM_POLICY_ID,
      dynamic_id: V2_DYNAMIC_ID,
    });
  });

  test("given dynamics for a run in an earlier year then the dynamic holds their values from 1 January of the run's year", async () => {
    // Given
    const fetchStub = stubDynamicRunRoutes();

    // When
    await runFlagshipReport({
      ...baseArgs,
      year: 2025,
      dynamics: [US_INCOME_ELASTICITY_SET],
      v2: dynamicsContext(),
    });

    // Then
    const dynamicBodies = await bodiesTo(fetchStub, '/v2/dynamics');
    expect(dynamicBodies).toHaveLength(1);
    expect(dynamicBodies[0].parameter_values).toEqual([
      expect.objectContaining({
        parameter_id: US_INCOME_ELASTICITY_ID,
        value: -0.1,
        start_date: expect.stringMatching(/^2025-01-01/),
      }),
    ]);
  });

  test('given dynamics all at current law then no dynamic is made and the report names none', async () => {
    // Given
    const fetchStub = stubDynamicRunRoutes();

    // When
    await runFlagshipReport({
      ...baseArgs,
      dynamics: [SUBSTITUTION_ELASTICITY_AT_CURRENT_LAW],
      v2: dynamicsContext(),
    });

    // Then
    expect(requestsTo(fetchStub, '/v2/dynamics')).toEqual([]);
    const [reportBody] = await bodiesTo(fetchStub, '/v2/reports');
    expect(reportBody.baseline).toEqual({});
    expect(reportBody.reform).toEqual({ policy_id: V2_REFORM_POLICY_ID });
  });

  test("given the dynamic a save of the run's dynamics made then the run names it and makes none", async () => {
    // Given
    const fetchStub = stubDynamicRunRoutes();
    const loadDynamicParameters = vi.fn(async () => loadedUsModelAssumptions().catalog);

    // When
    await runFlagshipReport({
      ...baseArgs,
      dynamics: [US_INCOME_ELASTICITY_SET],
      dynamicId: V2_DYNAMIC_ID,
      v2: v2Context({ loadDynamicParameters }),
    });

    // Then
    expect(requestsTo(fetchStub, '/v2/dynamics')).toEqual([]);
    expect(loadDynamicParameters).not.toHaveBeenCalled();
    const [reportBody] = await bodiesTo(fetchStub, '/v2/reports');
    expect(reportBody.reform).toEqual({
      policy_id: V2_REFORM_POLICY_ID,
      dynamic_id: V2_DYNAMIC_ID,
    });
  });

  test('given dynamics but no dynamic-parameter category to make the dynamic from then the run fails and submits no report', async () => {
    // Given
    const fetchStub = stubDynamicRunRoutes();

    // When
    const run = runFlagshipReport({
      ...baseArgs,
      dynamics: [US_INCOME_ELASTICITY_SET],
      v2: v2Context(),
    });

    // Then
    await expect(run).rejects.toThrow(V2CatalogUnavailableError);
    expect(requestsTo(fetchStub, '/v2/dynamics')).toEqual([]);
    expect(requestsTo(fetchStub, '/v2/reports')).toEqual([]);
  });

  test('given the dynamic cannot be made then the run fails and submits no report', async () => {
    // Given
    const fetchStub = stubRunRoutes({
      otherRoutes: {
        '/v2/dynamics': () => jsonResponse(v2ErrorBody('Service unavailable'), 503),
      },
    });

    // When
    const run = runFlagshipReport({
      ...baseArgs,
      dynamics: [US_INCOME_ELASTICITY_SET],
      v2: dynamicsContext(),
    });

    // Then
    await expect(run).rejects.toThrow();
    expect(requestsTo(fetchStub, '/v2/dynamics')).toHaveLength(1);
    expect(requestsTo(fetchStub, '/v2/reports')).toEqual([]);
  });
});

describe('runFlagshipReport on the v2 routes, moving a saved report', () => {
  /** A saved report that names its v1 report, as a transfer finds it. */
  const SAVED_V1_ROW: FlagshipReportRecord = {
    id: REPORT_ROW_ID,
    countryId: 'us',
    apiReportId: '615',
    title: 'Saved before the switch',
    sourceNote: null,
    year: '2026',
    createdAt: '2026-10-01T09:00:00Z',
  };

  beforeEach(() => {
    localStorage.clear();
    forgetAccountReportMeta();
    forgetComparisonReports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a saved row to move then it is repointed at the v2 report and no new row is saved', async () => {
    // Given
    stubRunRoutes();
    const store = accountStore();
    vi.mocked(store.update).mockImplementation(async (rowId, updates) => ({
      ...SAVED_V1_ROW,
      ...updates,
      id: rowId,
    }));

    // When
    const link = await runFlagshipReport({
      ...baseArgs,
      accountReportStore: store,
      savedReportId: REPORT_ROW_ID,
      v2: v2Context(),
    });

    // Then: the row keeps its link, now naming the v2 report
    expect(link).toBe(REPORT_ROW_ID);
    expect(store.create).not.toHaveBeenCalled();
    expect(store.update).toHaveBeenCalledWith(
      REPORT_ROW_ID,
      expect.objectContaining({
        apiReportId: null,
        reportId: V2_ECONOMY_REPORT_ID,
        year: '2026',
      })
    );
    expect(vi.mocked(store.update).mock.calls[0][1]).not.toHaveProperty('provisions');
  });

  test('given a saved row to move then the update names the new report and the run API v2 started', async () => {
    // Given
    stubRunRoutes();
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(
        reportItem({
          id: REPORT_ROW_ID,
          report_id: V2_ECONOMY_REPORT_ID,
          current_run_id: V2_REPORT_RUN_ID,
          legacy_report_id: null,
        })
      )
    );

    // When
    const link = await runFlagshipReport({
      ...baseArgs,
      accountReportStore: new ApiV2FlagshipReportStore(context),
      savedReportId: REPORT_ROW_ID,
      v2: v2Context(),
    });

    // Then: PATCH /v2/user-reports/{id} repoints the row at the report and its run
    expect(link).toBe(REPORT_ROW_ID);
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.path).toBe(`/v2/user-reports/${REPORT_ROW_ID}`);
    expect(call.body).toMatchObject({
      report_id: V2_ECONOMY_REPORT_ID,
      current_run_id: V2_REPORT_RUN_ID,
    });
  });

  test("given a saved row moved onto a shorter budget window then the row is repointed with that window's size", async () => {
    // Given: the window the row kept is shortened to the years the model covers
    stubRunRoutes();
    const store = accountStore();
    vi.mocked(store.update).mockImplementation(async (rowId, updates) => ({
      ...SAVED_V1_ROW,
      ...updates,
      id: rowId,
    }));

    // When
    await runFlagshipReport({
      ...baseArgs,
      windowYears: 6,
      accountReportStore: store,
      savedReportId: REPORT_ROW_ID,
      v2: v2Context(),
    });

    // Then
    expect(store.update).toHaveBeenCalledWith(
      REPORT_ROW_ID,
      expect.objectContaining({ reportId: V2_BUDGET_WINDOW_REPORT_ID, budgetWindowYears: 6 })
    );
  });

  test('given a saved row moved onto a single year then the row is repointed with no window', async () => {
    // Given
    stubRunRoutes();
    const store = accountStore();
    vi.mocked(store.update).mockImplementation(async (rowId, updates) => ({
      ...SAVED_V1_ROW,
      ...updates,
      id: rowId,
    }));

    // When
    await runFlagshipReport({
      ...baseArgs,
      windowYears: 1,
      accountReportStore: store,
      savedReportId: REPORT_ROW_ID,
      v2: v2Context(),
    });

    // Then
    expect(store.update).toHaveBeenCalledWith(
      REPORT_ROW_ID,
      expect.objectContaining({ reportId: V2_ECONOMY_REPORT_ID, budgetWindowYears: null })
    );
  });

  test('given a saved row moved onto a run whose change is indexed then the update keeps its growth settings', async () => {
    // Given
    stubRunRoutes();
    const store = accountStore();
    vi.mocked(store.update).mockImplementation(async (rowId, updates) => ({
      ...SAVED_V1_ROW,
      ...updates,
      id: rowId,
    }));

    // When
    await runFlagshipReport({
      ...baseArgs,
      provisions: [{ ...PROVISION, ...CPI_U_GROWTH }],
      accountReportStore: store,
      savedReportId: REPORT_ROW_ID,
      v2: v2Context(),
    });

    // Then
    expect(store.update).toHaveBeenCalledWith(
      REPORT_ROW_ID,
      expect.objectContaining({ growthSettings: { [PROVISION.path]: CPI_U_GROWTH } })
    );
  });

  test('given a browser record to move then it names the v2 report and no second record is kept', async () => {
    // Given
    const browserStore = new LocalStorageFlagshipReportStore('v2');
    const { id: _savedId, createdAt: _savedAt, ...savedFields } = SAVED_V1_ROW;
    const saved = await browserStore.create(savedFields);
    stubRunRoutes();

    // When
    const link = await runFlagshipReport({ ...baseArgs, savedReportId: saved.id, v2: v2Context() });

    // Then
    const records = await browserStore.findMine('us');
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      id: saved.id,
      reportId: V2_ECONOMY_REPORT_ID,
      apiReportId: null,
    });
    expect(link).toBe(V2_ECONOMY_REPORT_ID);
  });

  test('given a saved report moved back onto a report whose page kept a failed re-run then the page drops it', async () => {
    // Given: the saved report named that report before, and its page kept a re-run that failed
    const browserStore = new LocalStorageFlagshipReportStore('v2');
    const { id: _savedId, createdAt: _savedAt, ...savedFields } = SAVED_V1_ROW;
    const saved = await browserStore.create(savedFields);
    const sessionKey = savedReportSessionKey({ id: saved.id, reportId: V2_ECONOMY_REPORT_ID });
    sessionPageReruns.set(sessionKey, {
      kind: 'failed',
      message: 'The worker was lost.',
      force: false,
    });
    stubRunRoutes();

    // When
    await runFlagshipReport({ ...baseArgs, savedReportId: saved.id, v2: v2Context() });

    // Then
    expect(sessionPageReruns.get(sessionKey)).toBeUndefined();
  });

  test('given a browser record to move then it keeps the run API v2 started, which its page path names', async () => {
    // Given: a transfer without an account
    const browserStore = new LocalStorageFlagshipReportStore('v2');
    const { id: _savedId, createdAt: _savedAt, ...savedFields } = SAVED_V1_ROW;
    const saved = await browserStore.create(savedFields);
    stubRunRoutes();
    const onV2RecordsCreated = vi.fn();

    // When
    await runFlagshipReport({
      ...baseArgs,
      savedReportId: saved.id,
      v2: v2Context(),
      onV2RecordsCreated,
    });

    // Then
    expect(await browserStore.findById(saved.id)).toMatchObject({
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_REPORT_RUN_ID,
    });
    expect(onV2RecordsCreated).toHaveBeenCalledWith(
      expect.objectContaining({ savedReport: null, pathRunId: V2_REPORT_RUN_ID })
    );
  });
});
