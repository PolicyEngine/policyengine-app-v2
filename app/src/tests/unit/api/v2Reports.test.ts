import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  budgetWindowResponse,
  economyReportState,
  fetchV2Report,
  fetchV2ReportByLegacyNumber,
  listV2Reports,
  simulationChoice,
  simulationPolicyId,
  submitV2BudgetWindowReport,
  submitV2EconomyReport,
  V2_CURRENT_LAW_POLICY_ID,
  V2_REPORT_LIST_LIMIT,
} from '@/api/v2Reports';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_ECONOMY_REPORT_ID,
  V2_LEGACY_REPORT_NUMBER,
  V2_REFORM_POLICY_ID,
  V2_REPORT_REGION,
  V2_REPORT_YEAR,
  V2_SAVED_BASELINE_POLICY_ID,
  v2BudgetWindowReport,
  v2BudgetWindowRun,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
  v2ItemsEnvelope,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';

const REPORTS_PATH = '/v2/reports';
const reportPath = (reportId: string) => `/v2/reports/${reportId}`;

/** The JSON body of the first request the stub received for a path. */
async function firstBody(fetchStub: ReturnType<typeof stubPublicApiFetch>, path: string) {
  const call = fetchStub.mock.calls.find(
    ([input]) => new URL((input as Request).url).pathname === path
  );
  return (call![0] as Request).json();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('simulationChoice', () => {
  test('given a v2 policy then the side names it', () => {
    expect(simulationChoice(V2_REFORM_POLICY_ID)).toEqual({ policy_id: V2_REFORM_POLICY_ID });
  });

  test('given current law then the side names no policy', () => {
    expect(simulationChoice(V2_CURRENT_LAW_POLICY_ID)).toEqual({});
    expect(simulationChoice(null)).toEqual({});
  });

  test('given a simulation without a policy then the app holds it as current law', () => {
    expect(simulationPolicyId({ policy_id: null })).toBe(V2_CURRENT_LAW_POLICY_ID);
    expect(simulationPolicyId({ policy_id: V2_REFORM_POLICY_ID })).toBe(V2_REFORM_POLICY_ID);
  });
});

describe('submitV2EconomyReport', () => {
  test('given a reform against current law then it posts an economy report by region code', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [REPORTS_PATH]: () => jsonResponse(v2ItemEnvelope(v2RunningEconomyReport()), 201),
    });

    // When
    const report = await submitV2EconomyReport({
      countryId: 'us',
      regionCode: V2_REPORT_REGION,
      baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
      reformPolicyId: V2_REFORM_POLICY_ID,
      year: V2_REPORT_YEAR,
    });

    // Then
    expect(report.id).toBe(V2_ECONOMY_REPORT_ID);
    expect(requestsTo(fetchStub, REPORTS_PATH)[0].searchParams.get('country_id')).toBe('us');
    expect(await firstBody(fetchStub, REPORTS_PATH)).toEqual({
      kind: 'economy',
      country_id: 'us',
      year: V2_REPORT_YEAR,
      region_code: V2_REPORT_REGION,
      baseline: {},
      reform: { policy_id: V2_REFORM_POLICY_ID },
    });
  });

  test('given the API refuses the report then its message is the error', async () => {
    // Given
    stubPublicApiFetch({
      [REPORTS_PATH]: () => jsonResponse(v2ErrorBody('No region state/zz in this catalog'), 422),
    });

    // When
    const submission = submitV2EconomyReport({
      countryId: 'us',
      regionCode: 'state/zz',
      reformPolicyId: V2_REFORM_POLICY_ID,
      year: V2_REPORT_YEAR,
    });

    // Then
    await expect(submission).rejects.toMatchObject({
      status: 422,
      message: 'No region state/zz in this catalog',
    });
  });
});

describe('submitV2BudgetWindowReport', () => {
  test('given a window then it posts a budget-window report of the same comparison', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [REPORTS_PATH]: () => jsonResponse(v2ItemEnvelope(v2BudgetWindowReport()), 201),
    });

    // When
    const report = await submitV2BudgetWindowReport({
      countryId: 'us',
      regionCode: V2_REPORT_REGION,
      baselinePolicyId: V2_SAVED_BASELINE_POLICY_ID,
      reformPolicyId: V2_REFORM_POLICY_ID,
      startYear: V2_REPORT_YEAR,
      windowSize: 10,
    });

    // Then
    expect(report.id).toBe(V2_BUDGET_WINDOW_REPORT_ID);
    expect(await firstBody(fetchStub, REPORTS_PATH)).toEqual({
      kind: 'budget_window',
      country_id: 'us',
      start_year: V2_REPORT_YEAR,
      window_size: 10,
      region_code: V2_REPORT_REGION,
      baseline: { policy_id: V2_SAVED_BASELINE_POLICY_ID },
      reform: { policy_id: V2_REFORM_POLICY_ID },
    });
  });
});

describe('fetchV2Report', () => {
  test('given a report ID then it reads the report in the country', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });

    // When
    const report = await fetchV2Report('us', V2_ECONOMY_REPORT_ID);

    // Then
    expect(report.kind).toBe('economy');
    expect(
      requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID))[0].searchParams.get('country_id')
    ).toBe('us');
  });

  test('given a budget-window report ID then it answers the budget-window kind', async () => {
    // Given
    stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2BudgetWindowReport())),
    });

    // When
    const report = await fetchV2Report('us', V2_BUDGET_WINDOW_REPORT_ID);

    // Then
    expect(report.kind).toBe('budget_window');
  });
});

describe('fetchV2ReportByLegacyNumber', () => {
  const legacyPath = `/v2/reports/by-legacy-number/${V2_LEGACY_REPORT_NUMBER}`;

  test('given a migrated v1 report number then it answers the economy report', async () => {
    // Given
    stubPublicApiFetch({
      [legacyPath]: () =>
        jsonResponse(
          v2ItemEnvelope(v2EconomyReport({ legacy_report_id: V2_LEGACY_REPORT_NUMBER }))
        ),
    });

    // When
    const report = await fetchV2ReportByLegacyNumber('us', V2_LEGACY_REPORT_NUMBER);

    // Then
    expect(report?.id).toBe(V2_ECONOMY_REPORT_ID);
  });

  test('given a number no report was migrated from then it answers null', async () => {
    // Given
    stubPublicApiFetch({ [legacyPath]: () => jsonResponse(v2ErrorBody('Not found'), 404) });

    // When
    const report = await fetchV2ReportByLegacyNumber('us', V2_LEGACY_REPORT_NUMBER);

    // Then
    expect(report).toBeNull();
  });

  test('given the API is unavailable then the lookup fails', async () => {
    // Given
    stubPublicApiFetch({ [legacyPath]: () => jsonResponse(v2ErrorBody('Unavailable'), 503) });

    // When
    const lookup = fetchV2ReportByLegacyNumber('us', V2_LEGACY_REPORT_NUMBER);

    // Then
    await expect(lookup).rejects.toMatchObject({ status: 503 });
  });
});

describe('listV2Reports', () => {
  test('given more reports than one request lists then it asks in groups, each ID repeated', async () => {
    // Given
    const reportIds = Array.from(
      { length: V2_REPORT_LIST_LIMIT + 2 },
      (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`
    );
    const fetchStub = stubPublicApiFetch({
      [REPORTS_PATH]: (url) =>
        jsonResponse(
          v2ItemsEnvelope(
            url.searchParams
              .getAll('report_id')
              .map((id) => v2EconomyReport({ id, result: undefined }))
          )
        ),
    });

    // When
    const reports = await listV2Reports('us', [...reportIds, reportIds[0]]);

    // Then
    const requests = requestsTo(fetchStub, REPORTS_PATH);
    expect(requests.map((url) => url.searchParams.getAll('report_id').length)).toEqual([
      V2_REPORT_LIST_LIMIT,
      2,
    ]);
    expect(reports.map((report) => report.id)).toEqual(reportIds);
  });

  test('given no reports then it asks nothing', async () => {
    // Given
    const fetchStub = stubPublicApiFetch();

    // When
    const reports = await listV2Reports('us', []);

    // Then
    expect(reports).toEqual([]);
    expect(requestsTo(fetchStub, REPORTS_PATH)).toHaveLength(0);
  });
});

describe('economyReportState', () => {
  test('given a succeeded report then it is complete with its result', () => {
    // When
    const state = economyReportState(v2EconomyReport());

    // Then
    expect(state.status).toBe('complete');
    expect(state.output?.budget).toBeDefined();
  });

  test('given a running report then it is pending at its stage', () => {
    // When
    const state = economyReportState(v2RunningEconomyReport());

    // Then
    expect(state).toMatchObject({ status: 'pending', runStage: { stage: 'simulating' } });
  });

  test('given a failed run then it fails with the run error message', () => {
    // When
    const state = economyReportState(
      v2EconomyReport({
        status: 'failed',
        result: null,
        run: v2EconomyRun({
          status: 'failed',
          error: { code: 'invalid_input', message: 'The policy changes an unknown parameter' },
        }),
      })
    );

    // Then
    expect(state).toMatchObject({
      status: 'error',
      message: 'The policy changes an unknown parameter',
    });
  });

  test('given a report the read could not start then it fails, saying so', () => {
    // When
    const state = economyReportState(
      v2EconomyReport({ status: 'not_run', run: null, result: null })
    );

    // Then
    expect(state.status).toBe('error');
    expect(state.message).toMatch(/could not start/);
  });
});

describe('budgetWindowResponse', () => {
  test('given a running window then it is computing with its years and progress', () => {
    // When
    const response = budgetWindowResponse(v2BudgetWindowReport());

    // Then
    expect(response).toMatchObject({
      status: 'computing',
      progress: 30,
      message: 'Scoring 2027 (1 of 3 complete)',
      completed_years: ['2026'],
      computing_years: ['2027'],
      queued_years: ['2028'],
    });
  });

  test('given every year succeeded then it is the window result', () => {
    // When
    const response = budgetWindowResponse(v2FinishedBudgetWindowReport());

    // Then
    expect(response.status).toBe('ok');
    expect(response.result?.totals.budgetaryImpact).toBe(-6e9);
  });

  test('given a failed run then it is an error with the run error message', () => {
    // When
    const response = budgetWindowResponse(
      v2BudgetWindowReport({
        status: 'failed',
        run: v2BudgetWindowRun({
          status: 'failed',
          error: { code: 'year_failed', message: '2027 could not be calculated' },
        }),
      })
    );

    // Then
    expect(response).toMatchObject({ status: 'error', error: '2027 could not be calculated' });
  });
});

describe('submissions answered with the other kind', () => {
  test('given a budget-window submission answered with an economy report then it fails', async () => {
    // Given
    stubPublicApiFetch({
      [REPORTS_PATH]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport()), 201),
    });

    // When
    const submission = submitV2BudgetWindowReport({
      countryId: 'us',
      regionCode: V2_REPORT_REGION,
      reformPolicyId: V2_REFORM_POLICY_ID,
      startYear: V2_REPORT_YEAR,
      windowSize: 3,
    });

    // Then
    await expect(submission).rejects.toThrow(/not of the budget_window kind/);
  });
});
