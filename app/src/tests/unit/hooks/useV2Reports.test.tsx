import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { useBudgetWindow } from '@/hooks/useBudgetWindow';
import { useV2EconomyReport, useV2ReportYearEconomies } from '@/hooks/useV2Reports';
import { comparisonReports, forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_POLICY_ID,
  V2_REPORT_REGION,
  V2_SECOND_YEAR_REPORT_ID,
  v2BudgetWindowReport,
  v2BudgetWindowRun,
  v2EconomyReport,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

const WINDOW = { region: V2_REPORT_REGION, startYear: 2026, windowSize: 3 };
const COMPARISON = {
  countryId: 'us',
  regionCode: V2_REPORT_REGION,
  baselinePolicyId: null,
  reformPolicyId: V2_REFORM_POLICY_ID,
};
const reportPath = (reportId: string) => `/v2/reports/${reportId}`;

/** Wraps a hook in a query client and, when given, the routes the shown report is on. */
function wrapperFor(routes?: 'v1' | 'v2') {
  const queryClient = testQueryClient();
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      {routes ? (
        <ReportCalculationRoutesContext.Provider value={routes}>
          {children}
        </ReportCalculationRoutesContext.Provider>
      ) : (
        children
      )}
    </QueryClientProvider>
  );
}

/** The POST /v2/reports bodies the stub received. */
async function submittedBodies(fetchStub: ReturnType<typeof stubPublicApiFetch>) {
  const requests = fetchStub.mock.calls
    .map(([input]) => input as Request)
    .filter(
      (request) =>
        request.method === 'POST' && publicApiPathOf(new URL(request.url)) === '/v2/reports'
    );
  return Promise.all(requests.map((request) => request.clone().json()));
}

beforeEach(() => {
  forgetComparisonReports();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useBudgetWindow on a v2 report', () => {
  test('given no report of the window yet then it submits one for the comparison and shows it', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      '/v2/reports': () => jsonResponse(v2ItemEnvelope(v2BudgetWindowReport()), 201),
    });

    // When
    const { result } = renderHook(
      () =>
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
      { wrapper: wrapperFor('v2') }
    );

    // Then
    await waitFor(() => expect(result.current.data?.status).toBe('computing'));
    expect(await submittedBodies(fetchStub)).toEqual([
      {
        kind: 'budget_window',
        country_id: 'us',
        year: 2026,
        budget_window_size: 3,
        region_code: V2_REPORT_REGION,
        baseline: {},
        reform: { policy_id: V2_REFORM_POLICY_ID },
      },
    ]);
    expect(comparisonReports.budgetWindow(COMPARISON, WINDOW)).toBe(V2_BUDGET_WINDOW_REPORT_ID);
  });

  test('given the window report is known then it is read, not submitted again', async () => {
    // Given
    comparisonReports.rememberBudgetWindow(COMPARISON, WINDOW, V2_BUDGET_WINDOW_REPORT_ID);
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2FinishedBudgetWindowReport())),
    });

    // When
    const { result } = renderHook(
      () =>
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
      { wrapper: wrapperFor('v2') }
    );

    // Then
    await waitFor(() => expect(result.current.data?.status).toBe('ok'));
    expect(result.current.data?.result?.totals.budgetaryImpact).toBe(-6e9);
    expect(await submittedBodies(fetchStub)).toEqual([]);
  });

  test('given a v1 report then the v1 budget-window route is asked, as before', async () => {
    // Given
    const fetchStub = stubPublicApiFetch();

    // When
    renderHook(
      () =>
        useBudgetWindow('us', '98557', '2', { ...WINDOW, region: 'state/ca' }, { enabled: true }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() =>
      expect(requestsTo(fetchStub, '/us/economy/98557/over/2/budget-window')).toHaveLength(1)
    );
    expect(requestsTo(fetchStub, '/v2/reports')).toHaveLength(0);
  });
});

describe('useV2EconomyReport', () => {
  test('given a running report then it is read again until its run succeeds', async () => {
    // Given
    let reads = 0;
    stubPublicApiFetch({
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => {
        reads += 1;
        return jsonResponse(
          v2ItemEnvelope(reads === 1 ? v2RunningEconomyReport() : v2EconomyReport())
        );
      },
    });

    // When
    const { result } = renderHook(
      () => useV2EconomyReport('us', V2_ECONOMY_REPORT_ID, { pollIntervalMs: 10 }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() => expect(result.current.state?.status).toBe('complete'));
    expect(reads).toBe(2);
    expect(result.current.state?.output).not.toBeNull();
  });

  test('given a report that does not exist then it says not found without asking again', async () => {
    // Given
    let reads = 0;
    stubPublicApiFetch({
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => {
        reads += 1;
        return jsonResponse({ status: 'error', message: 'Report not found' }, 404);
      },
    });

    // When
    const { result } = renderHook(() => useV2EconomyReport('us', V2_ECONOMY_REPORT_ID), {
      wrapper: wrapperFor(),
    });

    // Then
    await waitFor(() => expect(result.current.notFound).toBe(true));
    expect(reads).toBe(1);
  });
});

describe('useV2ReportYearEconomies', () => {
  test('given a year asked for then an economy report of the comparison is submitted for it and read', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      '/v2/reports': () =>
        jsonResponse(
          v2ItemEnvelope(v2EconomyReport({ id: V2_SECOND_YEAR_REPORT_ID, year: 2027 })),
          201
        ),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2ReportYearEconomies({
          countryId: 'us',
          reformPolicyId: V2_REFORM_POLICY_ID,
          baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
          region: V2_REPORT_REGION,
          years: ['2027'],
        }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() => expect(result.current['2027']?.status).toBe('complete'));
    expect((await submittedBodies(fetchStub)).map((body) => [body.kind, body.year])).toEqual([
      ['economy', 2027],
    ]);
    expect(comparisonReports.year(COMPARISON, 2027)).toBe(V2_SECOND_YEAR_REPORT_ID);
  });

  test('given a year already submitted this session then its report is read again', async () => {
    // Given
    comparisonReports.rememberYear(COMPARISON, 2027, V2_SECOND_YEAR_REPORT_ID);
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_SECOND_YEAR_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2RunningEconomyReport({ id: V2_SECOND_YEAR_REPORT_ID }))),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2ReportYearEconomies({
          countryId: 'us',
          reformPolicyId: V2_REFORM_POLICY_ID,
          baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
          region: V2_REPORT_REGION,
          years: ['2027'],
        }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() => expect(result.current['2027']?.status).toBe('pending'));
    await waitFor(() =>
      expect(requestsTo(fetchStub, reportPath(V2_SECOND_YEAR_REPORT_ID)).length).toBeGreaterThan(0)
    );
    expect(await submittedBodies(fetchStub)).toEqual([]);
  });

  test('given the API refuses the year then it is not submitted again', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      '/v2/reports': () =>
        jsonResponse({ status: 'error', message: 'No region state/ca in this catalog' }, 422),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2ReportYearEconomies({
          countryId: 'us',
          reformPolicyId: V2_REFORM_POLICY_ID,
          baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
          region: V2_REPORT_REGION,
          years: ['2027'],
        }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() => expect(result.current['2027']?.status).toBe('error'));
    expect(result.current['2027']?.message).toBe('No region state/ca in this catalog');
    expect(await submittedBodies(fetchStub)).toHaveLength(1);
  });
});

describe('trying failed v2 reports again', () => {
  const FAILED_WINDOW_ID = '9c4e5f6a-7b8c-4d9e-a0f1-2b3c4d5e6f7a';
  const failedWindow = () =>
    v2BudgetWindowReport({
      id: FAILED_WINDOW_ID,
      status: 'failed',
      run: v2BudgetWindowRun({ status: 'failed', error_message: '2027 could not be calculated' }),
    });

  test('given a failed budget window then trying again submits a new window', async () => {
    // Given
    comparisonReports.rememberBudgetWindow(COMPARISON, WINDOW, FAILED_WINDOW_ID);
    const fetchStub = stubPublicApiFetch({
      [reportPath(FAILED_WINDOW_ID)]: () => jsonResponse(v2ItemEnvelope(failedWindow())),
      '/v2/reports': () => jsonResponse(v2ItemEnvelope(v2BudgetWindowReport()), 201),
    });
    const { result } = renderHook(
      () =>
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
      { wrapper: wrapperFor('v2') }
    );
    await waitFor(() => expect(result.current.data?.status).toBe('error'));

    // When
    await act(() => result.current.refetch());

    // Then
    await waitFor(() => expect(result.current.data?.status).toBe('computing'));
    expect(await submittedBodies(fetchStub)).toHaveLength(1);
    expect(comparisonReports.budgetWindow(COMPARISON, WINDOW)).toBe(V2_BUDGET_WINDOW_REPORT_ID);
  });

  test('given a budget window submission fails on the server then it is not sent again', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      '/v2/reports': () => jsonResponse({ status: 'error', message: 'Unavailable' }, 503),
    });

    // When
    const { result } = renderHook(
      () =>
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
      { wrapper: wrapperFor('v2') }
    );

    // Then
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(await submittedBodies(fetchStub)).toHaveLength(1);
  });

  test("given a year's submission fails on the server then it is not sent again", async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      '/v2/reports': () => jsonResponse({ status: 'error', message: 'Unavailable' }, 503),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2ReportYearEconomies({
          countryId: 'us',
          reformPolicyId: V2_REFORM_POLICY_ID,
          baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
          region: V2_REPORT_REGION,
          years: ['2027'],
        }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() => expect(result.current['2027']?.status).toBe('error'));
    expect(await submittedBodies(fetchStub)).toHaveLength(1);
  });
});
