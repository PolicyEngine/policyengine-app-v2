import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { savedReportReformParameters } from '@/libs/flagship/reportReformPolicy';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  v2EconomyReport,
  v2ItemsEnvelope,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { v1PolicyContent } from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import {
  CTC_AMOUNT,
  V2_REPORT_PAGE_ROUTES,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const mockFetchReportById = vi.fn();
vi.mock('@/api/report', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/report')>()),
  fetchReportById: (...args: unknown[]) => mockFetchReportById(...args),
}));

const mockFetchSimulationById = vi.fn();
vi.mock('@/api/simulation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/simulation')>()),
  fetchSimulationById: (...args: unknown[]) => mockFetchSimulationById(...args),
}));

const mockFetchPolicyById = vi.fn();
vi.mock('@/api/policy', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/policy')>()),
  fetchPolicyById: (...args: unknown[]) => mockFetchPolicyById(...args),
}));

const STANDARD_DEDUCTION_SINGLE = 'gov.irs.deductions.standard.amount.SINGLE';
const V1_REPORT_NUMBER = '902';
const V1_BASELINE_SIMULATION_ID = '9';
const V1_REFORM_SIMULATION_ID = '10';
const V1_REFORM_POLICY_ID = '88';

/** A report saved in this browser or an account, as the stores now keep it: no copy of its changes. */
const V1_SAVED_REPORT = { reportId: null, apiReportId: V1_REPORT_NUMBER };
const V2_SAVED_REPORT = { reportId: V2_ECONOMY_REPORT_ID, apiReportId: null };

const V2_REPORTS_PATH = '/v2/reports';
const V2_POLICY_PATH = Object.keys(V2_REPORT_PAGE_ROUTES).find((path) =>
  path.startsWith('/v2/policies/')
)!;

describe('savedReportReformParameters', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchReportById.mockResolvedValue({
      id: V1_REPORT_NUMBER,
      status: 'complete',
      year: '2026',
      simulation_1_id: V1_BASELINE_SIMULATION_ID,
      simulation_2_id: V1_REFORM_SIMULATION_ID,
    });
    mockFetchSimulationById.mockImplementation(
      async (_countryId: string, simulationId: string) => ({
        id: simulationId,
        population_type: 'geography',
        population_id: 'us',
        policy_id: simulationId === V1_REFORM_SIMULATION_ID ? V1_REFORM_POLICY_ID : '2',
      })
    );
    mockFetchPolicyById.mockResolvedValue(
      v1PolicyContent({ [STANDARD_DEDUCTION_SINGLE]: { '2026-01-01.2100-12-31': 20000 } }, [])
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("given a report that names an API v1 report then its reform simulation's policy is read", async () => {
    // When
    const parameters = await savedReportReformParameters(testQueryClient(), 'us', V1_SAVED_REPORT);

    // Then
    expect(mockFetchReportById).toHaveBeenCalledWith('us', V1_REPORT_NUMBER);
    expect(mockFetchSimulationById).toHaveBeenCalledWith('us', V1_REFORM_SIMULATION_ID);
    expect(mockFetchPolicyById).toHaveBeenCalledWith('us', V1_REFORM_POLICY_ID);
    expect(parameters).toEqual([
      {
        name: STANDARD_DEDUCTION_SINGLE,
        values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 20000 }],
      },
    ]);
  });

  test("given a report on the API v2 routes then its reform simulation's v2 policy is read", async () => {
    // Given
    stubPublicApiFetch({
      [V2_REPORTS_PATH]: () => jsonResponse(v2ItemsEnvelope([v2EconomyReport()])),
      ...V2_REPORT_PAGE_ROUTES,
    });

    // When
    const parameters = await savedReportReformParameters(testQueryClient(), 'us', V2_SAVED_REPORT);

    // Then
    expect(parameters).toEqual([
      {
        name: CTC_AMOUNT,
        values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 2500 }],
      },
    ]);
    expect(mockFetchReportById).not.toHaveBeenCalled();
  });

  test('given an API v2 report whose reform runs current law then it has no changes and no policy is read', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [V2_REPORTS_PATH]: () =>
        jsonResponse(v2ItemsEnvelope([v2EconomyReport({ reform_simulation: v2Simulation() })])),
      ...V2_REPORT_PAGE_ROUTES,
    });

    // When
    const parameters = await savedReportReformParameters(testQueryClient(), 'us', V2_SAVED_REPORT);

    // Then
    expect(parameters).toEqual([]);
    expect(requestsTo(fetchStub, V2_POLICY_PATH)).toHaveLength(0);
  });

  test('given the same report read twice with one query client then its policy is requested once', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [V2_REPORTS_PATH]: () => jsonResponse(v2ItemsEnvelope([v2EconomyReport()])),
      ...V2_REPORT_PAGE_ROUTES,
    });
    const queryClient = testQueryClient();

    // When
    await savedReportReformParameters(queryClient, 'us', V2_SAVED_REPORT);
    await savedReportReformParameters(queryClient, 'us', V2_SAVED_REPORT);

    // Then
    expect(requestsTo(fetchStub, V2_POLICY_PATH)).toHaveLength(1);
  });

  test('given a report that names no API report then the read fails', async () => {
    await expect(
      savedReportReformParameters(testQueryClient(), 'us', { reportId: null, apiReportId: null })
    ).rejects.toThrow();
  });

  test('given an API v2 report the API does not have then the read fails', async () => {
    // Given
    stubPublicApiFetch({
      [V2_REPORTS_PATH]: () => jsonResponse(v2ItemsEnvelope([])),
      ...V2_REPORT_PAGE_ROUTES,
    });

    // Then
    await expect(
      savedReportReformParameters(testQueryClient(), 'us', V2_SAVED_REPORT)
    ).rejects.toThrow();
  });
});
