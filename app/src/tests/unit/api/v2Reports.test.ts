import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  budgetWindowRequest,
  budgetWindowResponse,
  economyReportState,
  fetchV2Report,
  fetchV2WindowYear,
  listV2Reports,
  policyChoice,
  simulationPolicyId,
  submitV2BudgetWindowReport,
  submitV2EconomyReport,
  V2_CURRENT_LAW_POLICY_ID,
  V2_REPORT_LIST_LIMIT,
  windowYearState,
  type V2EconomyReportItem,
} from '@/api/v2Reports';
import { mockReportOutput } from '@/tests/fixtures/adapters/reportMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_POLICY_ID,
  V2_REPORT_REGION,
  V2_REPORT_RUN_ID,
  V2_REPORT_YEAR,
  V2_SAVED_BASELINE_POLICY_ID,
  v2BudgetWindowReport,
  v2BudgetWindowRun,
  v2BudgetWindowYear,
  v2DuplicateConstituencyReport,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
  v2ItemsEnvelope,
  v2RunningEconomyReport,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { V2_DYNAMIC_ID } from '@/tests/fixtures/api/savedDynamicMocks';
import { MOCK_UK_REPORT_OUTPUT_WITH_LA } from '@/tests/fixtures/pages/local-authority/localAuthorityComponentMocks';
import { incompleteSocietyWideResults } from '@/tests/fixtures/pages/reportOutputMocks';

const REPORTS_PATH = '/v2/reports';
const reportPath = (reportId: string) => `/v2/reports/${reportId}`;

/** The JSON body of the first request the stub received for a path. */
async function firstBody(fetchStub: ReturnType<typeof stubPublicApiFetch>, path: string) {
  const call = fetchStub.mock.calls.find(
    ([input]) => publicApiPathOf(new URL((input as Request).url)) === path
  );
  return (call![0] as Request).json();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('policyChoice', () => {
  test('given a v2 policy then the side names it', () => {
    expect(policyChoice(V2_REFORM_POLICY_ID)).toEqual({ policy_id: V2_REFORM_POLICY_ID });
  });

  test('given current law then the side names no policy', () => {
    expect(policyChoice(V2_CURRENT_LAW_POLICY_ID)).toEqual({});
    expect(policyChoice(null)).toEqual({});
  });

  test('given a dynamic then the side names it beside its policy', () => {
    expect(policyChoice(V2_REFORM_POLICY_ID, V2_DYNAMIC_ID)).toEqual({
      policy_id: V2_REFORM_POLICY_ID,
      dynamic_id: V2_DYNAMIC_ID,
    });
  });

  test('given current law with a dynamic then the side names only the dynamic', () => {
    expect(policyChoice(V2_CURRENT_LAW_POLICY_ID, V2_DYNAMIC_ID)).toEqual({
      dynamic_id: V2_DYNAMIC_ID,
    });
  });

  test('given no dynamic then the side names none', () => {
    expect(policyChoice(V2_REFORM_POLICY_ID, null)).toEqual({ policy_id: V2_REFORM_POLICY_ID });
  });

  test('given a simulation without a policy then the app holds it as current law', () => {
    expect(simulationPolicyId({ policy_id: null })).toBe(V2_CURRENT_LAW_POLICY_ID);
    expect(simulationPolicyId({ policy_id: V2_REFORM_POLICY_ID })).toBe(V2_REFORM_POLICY_ID);
  });

  test('given a report that names no simulation for a side then the app holds it as current law', () => {
    expect(simulationPolicyId(null)).toBe(V2_CURRENT_LAW_POLICY_ID);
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
      include_cliffs: false,
    });
  });

  test('given a dynamic then both sides of the report name it', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [REPORTS_PATH]: () => jsonResponse(v2ItemEnvelope(v2RunningEconomyReport()), 201),
    });

    // When
    await submitV2EconomyReport({
      countryId: 'us',
      regionCode: V2_REPORT_REGION,
      baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
      reformPolicyId: V2_REFORM_POLICY_ID,
      dynamicId: V2_DYNAMIC_ID,
      year: V2_REPORT_YEAR,
    });

    // Then
    const body = await firstBody(fetchStub, REPORTS_PATH);
    expect(body.baseline).toEqual({ dynamic_id: V2_DYNAMIC_ID });
    expect(body.reform).toEqual({ policy_id: V2_REFORM_POLICY_ID, dynamic_id: V2_DYNAMIC_ID });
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
      year: V2_REPORT_YEAR,
      budget_window_size: 10,
      region_code: V2_REPORT_REGION,
      baseline: { policy_id: V2_SAVED_BASELINE_POLICY_ID },
      reform: { policy_id: V2_REFORM_POLICY_ID },
    });
  });
});

describe('submitV2BudgetWindowReport with a dynamic', () => {
  test('given a dynamic then both sides of the window name it', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [REPORTS_PATH]: () => jsonResponse(v2ItemEnvelope(v2BudgetWindowReport()), 201),
    });

    // When
    await submitV2BudgetWindowReport({
      countryId: 'us',
      regionCode: V2_REPORT_REGION,
      baselinePolicyId: V2_SAVED_BASELINE_POLICY_ID,
      reformPolicyId: V2_REFORM_POLICY_ID,
      dynamicId: V2_DYNAMIC_ID,
      startYear: V2_REPORT_YEAR,
      windowSize: 10,
    });

    // Then
    const body = await firstBody(fetchStub, REPORTS_PATH);
    expect(body.baseline).toEqual({
      policy_id: V2_SAVED_BASELINE_POLICY_ID,
      dynamic_id: V2_DYNAMIC_ID,
    });
    expect(body.reform).toEqual({ policy_id: V2_REFORM_POLICY_ID, dynamic_id: V2_DYNAMIC_ID });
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

  test('given a run ID then it reads the report at that run', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });

    // When
    await fetchV2Report('us', V2_ECONOMY_REPORT_ID, { runId: V2_REPORT_RUN_ID });

    // Then
    expect(
      requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID))[0].searchParams.get('run_id')
    ).toBe(V2_REPORT_RUN_ID);
  });

  test('given no run ID then it reads the report as API v2 chooses its run', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });

    // When
    await fetchV2Report('us', V2_ECONOMY_REPORT_ID);

    // Then
    expect(
      requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID))[0].searchParams.has('run_id')
    ).toBe(false);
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

describe('fetchV2WindowYear', () => {
  test("given a year of a budget window then it reads that year at the window's run, as an economy report", async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () =>
        jsonResponse(
          v2ItemEnvelope(v2EconomyReport({ id: V2_BUDGET_WINDOW_REPORT_ID, year: 2027 }))
        ),
    });

    // When
    const year = await fetchV2WindowYear(
      'us',
      V2_BUDGET_WINDOW_REPORT_ID,
      2027,
      V2_BUDGET_WINDOW_RUN_ID
    );

    // Then
    expect(year).toMatchObject({ kind: 'economy', year: 2027 });
    const [read] = requestsTo(fetchStub, reportPath(V2_BUDGET_WINDOW_REPORT_ID));
    expect(read.searchParams.get('year')).toBe('2027');
    expect(read.searchParams.get('run_id')).toBe(V2_BUDGET_WINDOW_RUN_ID);
    expect(read.searchParams.get('country_id')).toBe('us');
  });

  test('given a year answered as a budget window then it fails', async () => {
    // Given
    stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2BudgetWindowReport())),
    });

    // When
    const read = fetchV2WindowYear('us', V2_BUDGET_WINDOW_REPORT_ID, 2027, V2_BUDGET_WINDOW_RUN_ID);

    // Then
    await expect(read).rejects.toThrow(/not of the economy kind/);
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

describe('windowYearState', () => {
  test("given a year calculating then its start time is when its run was made, as a single-year report's", () => {
    // Given
    const madeAt = '2026-10-29T12:00:00Z';
    const window = v2BudgetWindowReport({
      run: v2BudgetWindowRun({
        years: [
          v2BudgetWindowYear(2026, {
            status: 'running',
            created_at: madeAt,
            started_at: '2026-10-29T12:03:00Z',
            completed_at: null,
          }),
        ],
      }),
    });

    // When
    const state = windowYearState(window, 2026, undefined);

    // Then
    expect(state).toMatchObject({ status: 'pending', startedAt: madeAt });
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

  test('given a running report then it is pending, with no stage to show', () => {
    // When
    const state = economyReportState(v2RunningEconomyReport());

    // Then
    expect(state.status).toBe('pending');
    expect(state.runStage).toBeUndefined();
  });

  test('given a failed run then it fails with the run error message', () => {
    // When
    const state = economyReportState(
      v2EconomyReport({
        status: 'failed',
        result: null,
        run: v2EconomyRun({
          status: 'failed',
          error_message: 'The policy changes an unknown parameter',
        }),
      })
    );

    // Then
    expect(state).toMatchObject({
      status: 'error',
      message: 'The policy changes an unknown parameter',
    });
  });

  test('given a report with no run then it says it has not been calculated, not that a start failed', () => {
    // When: reading starts no run, so nothing tried to start it
    const state = economyReportState(
      v2EconomyReport({ status: 'not_run', run: null, result: null })
    );

    // Then
    expect(state.status).toBe('error');
    expect(state.message).toBe(
      'This report has not been calculated yet, on this or any earlier model version.'
    );
  });
});

describe('budgetWindowResponse', () => {
  test('given a running window then it is computing with its years and progress', () => {
    // When
    const response = budgetWindowResponse(v2BudgetWindowReport());

    // Then
    expect(response).toMatchObject({
      status: 'computing',
      progress: 33,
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
          error_message: '2027 could not be calculated',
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

describe('budgetWindowRequest', () => {
  test('given a budget window whose sides ran with a dynamic then trying it again names the dynamic', () => {
    // Given
    const window = v2BudgetWindowReport({
      baseline_simulation: v2Simulation({ dynamic_id: V2_DYNAMIC_ID }),
      reform_simulation: v2Simulation({
        policy_id: V2_REFORM_POLICY_ID,
        dynamic_id: V2_DYNAMIC_ID,
      }),
    });

    // When
    const request = budgetWindowRequest(window);

    // Then
    expect(request?.dynamicId).toBe(V2_DYNAMIC_ID);
    expect(request?.reformPolicyId).toBe(V2_REFORM_POLICY_ID);
  });
});

describe('finished economy results', () => {
  test.each(incompleteSocietyWideResults)(
    'given incomplete output %j then the result is missing',
    (result) => {
      const report = v2EconomyReport({ result: result as V2EconomyReportItem['result'] });
      expect(economyReportState(report)).toMatchObject({
        status: 'error',
        output: null,
        message: 'The report finished without a result.',
      });
    }
  );

  test.each([
    ['US', mockReportOutput],
    ['UK', MOCK_UK_REPORT_OUTPUT_WITH_LA],
    [
      'zero impact',
      {
        ...mockReportOutput,
        budget: {
          ...mockReportOutput.budget,
          budgetary_impact: 0,
          benefit_spending_impact: 0,
          tax_revenue_impact: 0,
          state_tax_revenue_impact: 0,
        },
        intra_decile: {
          ...mockReportOutput.intra_decile,
          all: {
            'Gain less than 5%': 0,
            'Gain more than 5%': 0,
            'Lose less than 5%': 0,
            'Lose more than 5%': 0,
            'No change': 1,
          },
        },
      },
    ],
  ] as const)('given a valid %s result then it stays complete', (_, result) => {
    const report = v2EconomyReport({ result: result as unknown as V2EconomyReportItem['result'] });
    expect(economyReportState(report)).toMatchObject({ status: 'complete', output: result });
  });

  test.each([
    { poverty: { ...mockReportOutput.poverty, poverty: { child: {} } } },
    { inequality: { ...mockReportOutput.inequality, gini: null } },
    { decile: { average: [], relative: {} } },
    { intra_decile: { all: {} } },
    { budget: { ...mockReportOutput.budget, budgetary_impact: null } },
  ])('given an incomplete chart section %j then the overview still opens', (section) => {
    const result = { ...mockReportOutput, ...section } as unknown as V2EconomyReportItem['result'];
    expect(economyReportState(v2EconomyReport({ result })).status).toBe('complete');
  });

  test('given a duplicate constituency code then the report returns the normalization error', () => {
    const report = v2DuplicateConstituencyReport();

    expect(economyReportState(report)).toEqual({
      status: 'error',
      output: null,
      message: 'Duplicate constituency_code: E14001063',
      startedAt: report.run?.created_at,
    });
  });
});
