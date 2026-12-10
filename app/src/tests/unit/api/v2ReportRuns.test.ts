import { afterEach, describe, expect, test, vi } from 'vitest';
import { createPublicApiClient } from '@/api/publicApi/client';
import {
  listV2ReportRuns,
  RerunNamedRunError,
  rerunV2HouseholdReport,
  rerunV2Report,
} from '@/api/v2ReportRuns';
import { failureMessage, isV2ApiError, UNAUTHENTICATED_USER_HEADER } from '@/api/v2UserClient';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  budgetWindowRunItem,
  budgetWindowRunList,
  CURRENT_RUN_ID,
  currentReportRunItem,
  currentVersions,
  reportRunItem,
  reportRunList,
  RERUN_BUDGET_WINDOW_REPORT_ID,
  RERUN_REPORT_ID,
  rerunBudgetWindowReport,
  rerunEconomyReport,
  resultEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportRunMocks';
import {
  rerunHouseholdReportItem,
  V2_HOUSEHOLD_REPORT_IDS,
  V2_HOUSEHOLD_RERUN_ID,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';

const runsPath = (reportId: string) => `/v2/reports/${reportId}/runs`;

/** The JSON body of the only request the stub received. */
async function onlyRequestBody(fetchStub: ReturnType<typeof stubPublicApiFetch>) {
  expect(fetchStub).toHaveBeenCalledTimes(1);
  return ((fetchStub.mock.calls[0][0] as Request).clone() as Request).json();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('rerunV2Report', () => {
  test('given an economy report then it posts an unforced re-run and answers the run it ended on', async () => {
    // Given
    const answered = rerunEconomyReport({ run: currentReportRunItem({ status: 'pending' }) });
    const fetchStub = stubPublicApiFetch({
      [runsPath(RERUN_REPORT_ID)]: () => jsonResponse(resultEnvelope({ item: answered }), 201),
    });

    // When
    const report = await rerunV2Report('us', RERUN_REPORT_ID);

    // Then
    const [request] = requestsTo(fetchStub, runsPath(RERUN_REPORT_ID));
    expect(request.searchParams.get('country_id')).toBe('us');
    expect((fetchStub.mock.calls[0][0] as Request).method).toBe('POST');
    expect(await onlyRequestBody(fetchStub)).toEqual({ force: false, include_cliffs: false });
    expect(report.kind).toBe('economy');
    expect(report.run?.id).toBe(CURRENT_RUN_ID);
  });

  test('given force then the re-run asks API v2 to calculate both simulations again', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [runsPath(RERUN_REPORT_ID)]: () =>
        jsonResponse(resultEnvelope({ item: rerunEconomyReport() }), 201),
    });

    // When
    await rerunV2Report('us', RERUN_REPORT_ID, { force: true });

    // Then
    expect(await onlyRequestBody(fetchStub)).toEqual({ force: true, include_cliffs: false });
  });

  test('given a budget-window report then it answers the window with its new run', async () => {
    // Given
    stubPublicApiFetch({
      [runsPath(RERUN_BUDGET_WINDOW_REPORT_ID)]: () =>
        jsonResponse(resultEnvelope({ item: rerunBudgetWindowReport() }), 201),
    });

    // When
    const report = await rerunV2Report('us', RERUN_BUDGET_WINDOW_REPORT_ID);

    // Then
    expect(report.kind).toBe('budget_window');
  });

  test('given a credential then the re-run is sent as that user, so API v2 records it', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [runsPath(RERUN_REPORT_ID)]: () =>
        jsonResponse(resultEnvelope({ item: rerunEconomyReport() }), 201),
    });
    const browserUserId = 'd14c5d6e-7f8a-4b9c-8d0e-2f3a4b5c6d7e';
    const client = createPublicApiClient({
      credentials: { kind: 'unauthenticated', userId: browserUserId },
    });

    // When
    await rerunV2Report('us', RERUN_REPORT_ID, {}, client);

    // Then
    const request = fetchStub.mock.calls[0][0] as Request;
    expect(request.headers.get(UNAUTHENTICATED_USER_HEADER)).toBe(browserUserId);
  });

  test('given a forced re-run by someone who is not an admin then the refusal is thrown', async () => {
    // Given
    stubPublicApiFetch({
      [runsPath(RERUN_REPORT_ID)]: () =>
        jsonResponse({ status: 'error', message: 'Only an admin user may force a re-run.' }, 403),
    });

    // When
    const rerun = rerunV2Report('us', RERUN_REPORT_ID, { force: true });

    // Then
    await expect(rerun).rejects.toSatisfy((error: unknown) => isV2ApiError(error, 403));
  });

  test('given a household report in the answer then it throws rather than show it', async () => {
    // Given
    stubPublicApiFetch({
      [runsPath(RERUN_REPORT_ID)]: () =>
        jsonResponse(resultEnvelope({ item: { ...rerunEconomyReport(), kind: 'household' } }), 201),
    });

    // When
    const rerun = rerunV2Report('us', RERUN_REPORT_ID);

    // Then
    await expect(rerun).rejects.toThrow(/household/);
  });
});

describe('rerunV2HouseholdReport', () => {
  const HOUSEHOLD_RUNS_PATH = runsPath(V2_HOUSEHOLD_REPORT_IDS.REPORT);
  const PAGE_VARIABLES = ['household_net_income', 'eitc', 'snap'];

  /** Each request body the stub received, in order. */
  async function requestBodies(fetchStub: ReturnType<typeof stubPublicApiFetch>) {
    return Promise.all(
      fetchStub.mock.calls.map(([request]) => ((request as Request).clone() as Request).json())
    );
  }

  test('given a household report and the variables its page reads then it posts a re-run listing them and answers the run it ended on', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [HOUSEHOLD_RUNS_PATH]: () =>
        jsonResponse(resultEnvelope({ item: rerunHouseholdReportItem('pending') }), 201),
    });

    // When
    const report = await rerunV2HouseholdReport('us', V2_HOUSEHOLD_REPORT_IDS.REPORT, {
      variables: PAGE_VARIABLES,
    });

    // Then
    expect(requestsTo(fetchStub, HOUSEHOLD_RUNS_PATH)[0].searchParams.get('country_id')).toBe('us');
    expect(await onlyRequestBody(fetchStub)).toEqual({
      force: false,
      include_cliffs: false,
      variables: PAGE_VARIABLES,
    });
    expect(report.kind).toBe('household');
    expect(report.run?.id).toBe(V2_HOUSEHOLD_RERUN_ID);
  });

  test('given force then the re-run asks API v2 to calculate it again as an admin', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [HOUSEHOLD_RUNS_PATH]: () =>
        jsonResponse(resultEnvelope({ item: rerunHouseholdReportItem('pending') }), 201),
    });

    // When
    await rerunV2HouseholdReport('us', V2_HOUSEHOLD_REPORT_IDS.REPORT, {
      force: true,
      variables: PAGE_VARIABLES,
    });

    // Then
    expect(await onlyRequestBody(fetchStub)).toMatchObject({ force: true });
  });

  test('given no variables then the re-run lists none, so API v2 calculates every variable', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [HOUSEHOLD_RUNS_PATH]: () =>
        jsonResponse(resultEnvelope({ item: rerunHouseholdReportItem('pending') }), 201),
    });

    // When
    await rerunV2HouseholdReport('us', V2_HOUSEHOLD_REPORT_IDS.REPORT, { variables: [] });

    // Then
    expect(await onlyRequestBody(fetchStub)).toEqual({ force: false, include_cliffs: false });
  });

  test('given variables the model API v2 runs lacks then they are dropped and the re-run is posted again', async () => {
    // Given
    let posts = 0;
    const fetchStub = stubPublicApiFetch({
      [HOUSEHOLD_RUNS_PATH]: () => {
        posts += 1;
        return posts === 1
          ? jsonResponse(
              {
                status: 'error',
                message: 'Unknown variables.',
                code: 'unknown_variables',
                unknown_variables: ['snap'],
              },
              422
            )
          : jsonResponse(resultEnvelope({ item: rerunHouseholdReportItem('pending') }), 201);
      },
    });

    // When
    const report = await rerunV2HouseholdReport('us', V2_HOUSEHOLD_REPORT_IDS.REPORT, {
      variables: PAGE_VARIABLES,
    });

    // Then
    const bodies = await requestBodies(fetchStub);
    expect(bodies.map((body) => body.variables)).toEqual([
      PAGE_VARIABLES,
      ['household_net_income', 'eitc'],
    ]);
    expect(report.run?.id).toBe(V2_HOUSEHOLD_RERUN_ID);
  });

  test('given a refusal naming a run already under way then it throws that run, to be followed', async () => {
    // Given
    stubPublicApiFetch({
      [HOUSEHOLD_RUNS_PATH]: () =>
        jsonResponse(
          {
            status: 'error',
            message: 'A run of this report is already under way.',
            run_id: V2_HOUSEHOLD_RERUN_ID,
          },
          409
        ),
    });

    // When
    const rerun = rerunV2HouseholdReport('us', V2_HOUSEHOLD_REPORT_IDS.REPORT, {
      variables: PAGE_VARIABLES,
    });

    // Then
    await expect(rerun).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof RerunNamedRunError && error.runId === V2_HOUSEHOLD_RERUN_ID
    );
  });

  test('given a refusal naming a run with no message of its own then it still says why, as other refusals do', async () => {
    // Given
    stubPublicApiFetch({
      [HOUSEHOLD_RUNS_PATH]: () =>
        jsonResponse({ status: 'error', run_id: V2_HOUSEHOLD_RERUN_ID }, 409),
    });

    // When
    const rerun = rerunV2HouseholdReport('us', V2_HOUSEHOLD_REPORT_IDS.REPORT, {
      variables: PAGE_VARIABLES,
    });

    // Then
    await expect(rerun).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof RerunNamedRunError && error.message === failureMessage(409, null)
    );
  });

  test('given an economy report in the answer then it throws rather than show it', async () => {
    // Given
    stubPublicApiFetch({
      [HOUSEHOLD_RUNS_PATH]: () =>
        jsonResponse(resultEnvelope({ item: rerunEconomyReport() }), 201),
    });

    // When
    const rerun = rerunV2HouseholdReport('us', V2_HOUSEHOLD_REPORT_IDS.REPORT, {
      variables: PAGE_VARIABLES,
    });

    // Then
    await expect(rerun).rejects.toThrow(/not of the household kind/);
  });
});

describe('listV2ReportRuns', () => {
  test('given an economy report then it answers its runs newest first, beside the current versions', async () => {
    // Given
    const runs = [currentReportRunItem(), reportRunItem()];
    const fetchStub = stubPublicApiFetch({
      [runsPath(RERUN_REPORT_ID)]: () => jsonResponse(resultEnvelope(reportRunList(runs))),
    });

    // When
    const listed = await listV2ReportRuns('us', RERUN_REPORT_ID);

    // Then
    expect((fetchStub.mock.calls[0][0] as Request).method).toBe('GET');
    expect(listed.kind).toBe('economy');
    expect(listed.items.map((run) => run.id)).toEqual(runs.map((run) => run.id));
    expect(listed.current_versions).toEqual(currentVersions());
  });

  test('given a budget window then it answers its budget-window runs', async () => {
    // Given
    stubPublicApiFetch({
      [runsPath(RERUN_BUDGET_WINDOW_REPORT_ID)]: () =>
        jsonResponse(resultEnvelope(budgetWindowRunList([budgetWindowRunItem()]))),
    });

    // When
    const listed = await listV2ReportRuns('us', RERUN_BUDGET_WINDOW_REPORT_ID);

    // Then
    expect(listed.kind).toBe('budget_window');
    expect(listed.items).toHaveLength(1);
  });
});
