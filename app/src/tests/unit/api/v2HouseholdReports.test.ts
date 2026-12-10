// @vitest-environment node
// These requests carry an abort signal, which Node's Request accepts only from
// Node's own AbortController, not from jsdom's.
import { describe, expect, test } from 'vitest';
import {
  completeV2HouseholdReport,
  fetchV2HouseholdReport,
  rerunV2HouseholdReport,
  submitV2HouseholdReport,
  V2HouseholdReportFailedError,
  V2HouseholdReportNotRunError,
  V2HouseholdReportOutOfDateError,
  V2NotHouseholdReportError,
  waitForV2HouseholdReport,
} from '@/api/v2HouseholdReports';
import { isV2ApiError } from '@/api/v2UserClient';
import { householdRunFromV2Report } from '@/libs/flagship/v2HouseholdRun';
import {
  noWait,
  requestsFor,
  routedClient,
  V2_CALCULATION_COUNTRY_PACKAGE_VERSION,
  V2_CALCULATION_POLICYENGINE_VERSION,
  V2_REFORM_POLICY_ID,
  V2_SPM_CONFIG,
} from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import {
  householdReportItem,
  householdReportResponse,
  householdReportRoutes,
  READ_HOUSEHOLD_REPORT,
  REQUEST_RUN_CALCULATIONS,
  runCalculationItem,
  runCalculationPairResponse,
  SUBMIT_REPORT,
  unknownVariablesResponse,
  V2_HOUSEHOLD_REPORT_IDS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  STORED_V2_HOUSEHOLD_ID,
  storedV2Household,
  US_SINGLE_PARENT_CALCULATED_IN_V1_NAMES,
  US_SINGLE_PARENT_V2_BODY,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';

/** A stored dynamic (`/v2/dynamics`) an economy report ran with. */
const V2_DYNAMIC_ID = 'c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3';

/** An economy report, as a read of a report of another kind answers it. */
const ECONOMY_REPORT = { ...householdReportItem(), kind: 'economy' };

const SINGLE_PARENT_UNDER_REFORM = {
  countryId: 'us',
  householdId: STORED_V2_HOUSEHOLD_ID,
  baselinePolicyId: null,
  reformPolicyId: V2_REFORM_POLICY_ID,
};

/** `POST /v2/reports/{report_id}/runs` for the single parent's household report. */
const RERUN_REPORT = `POST /v2/reports/${V2_HOUSEHOLD_REPORT_IDS.REPORT}/runs`;

describe('rerunV2HouseholdReport', () => {
  test('given a household report then it is run again, as a new run calculating the variables listed', async () => {
    // Given
    const { client, fetchMock } = routedClient({
      [RERUN_REPORT]: () => householdReportResponse(householdReportItem('pending'), 201),
    });

    // When
    const report = await rerunV2HouseholdReport(
      'us',
      V2_HOUSEHOLD_REPORT_IDS.REPORT,
      ['household_net_income'],
      client
    );

    // Then
    const reruns = requestsFor(fetchMock, RERUN_REPORT);
    expect(reruns).toHaveLength(1);
    expect(new URL(reruns[0].url).searchParams.get('country_id')).toBe('us');
    expect(await reruns[0].json()).toEqual({
      force: false,
      include_cliffs: false,
      variables: ['household_net_income'],
    });
    expect(report.run?.id).toBe(V2_HOUSEHOLD_REPORT_IDS.RUN);
  });

  test('given a re-run answered with a report of another kind then it is refused', async () => {
    // Given
    const { client } = routedClient({
      [RERUN_REPORT]: () => householdReportResponse(ECONOMY_REPORT, 201),
    });

    // When / Then
    await expect(
      rerunV2HouseholdReport('us', V2_HOUSEHOLD_REPORT_IDS.REPORT, [], client)
    ).rejects.toBeInstanceOf(V2NotHouseholdReportError);
  });
});

describe('submitV2HouseholdReport', () => {
  test('given a stored household and a reform then a household report comparing current law with the reform is created', async () => {
    // Given
    const { client, fetchMock } = routedClient(householdReportRoutes());

    // When
    const report = await submitV2HouseholdReport(SINGLE_PARENT_UNDER_REFORM, client);

    // Then
    const [request] = requestsFor(fetchMock, SUBMIT_REPORT);
    expect(new URL(request.url).searchParams.get('country_id')).toBe('us');
    expect(await request.json()).toEqual({
      kind: 'household',
      country_id: 'us',
      household_id: STORED_V2_HOUSEHOLD_ID,
      baseline: { policy_id: null },
      reform: { policy_id: V2_REFORM_POLICY_ID },
    });
    expect(report.id).toBe(V2_HOUSEHOLD_REPORT_IDS.REPORT);
    expect(report.run?.id).toBe(V2_HOUSEHOLD_REPORT_IDS.RUN);
  });

  test('given variables then the household report asks each side for only those', async () => {
    // Given
    const { client, fetchMock } = routedClient(householdReportRoutes());

    // When
    await submitV2HouseholdReport(
      { ...SINGLE_PARENT_UNDER_REFORM, variables: ['household_net_income', 'eitc'] },
      client
    );

    // Then
    const [request] = requestsFor(fetchMock, SUBMIT_REPORT);
    expect(((await request.json()) as { variables: unknown }).variables).toEqual([
      'household_net_income',
      'eitc',
    ]);
  });

  test('given an empty list of variables then the household report asks for every variable, not none', async () => {
    // Given
    const { client, fetchMock } = routedClient(householdReportRoutes());

    // When
    await submitV2HouseholdReport({ ...SINGLE_PARENT_UNDER_REFORM, variables: [] }, client);

    // Then
    const [request] = requestsFor(fetchMock, SUBMIT_REPORT);
    expect(await request.json()).not.toHaveProperty('variables');
  });

  test("given an economy report's dynamic then both sides of the household report run with it", async () => {
    // Given
    const { client, fetchMock } = routedClient(householdReportRoutes());

    // When
    await submitV2HouseholdReport(
      { ...SINGLE_PARENT_UNDER_REFORM, dynamicId: V2_DYNAMIC_ID },
      client
    );

    // Then
    const [request] = requestsFor(fetchMock, SUBMIT_REPORT);
    const body = (await request.json()) as { baseline: unknown; reform: unknown };
    expect(body.baseline).toEqual({ policy_id: null, dynamic_id: V2_DYNAMIC_ID });
    expect(body.reform).toEqual({ policy_id: V2_REFORM_POLICY_ID, dynamic_id: V2_DYNAMIC_ID });
  });

  test('given the same policy as baseline and reform then the report is of the baseline alone', async () => {
    // Given
    const { client, fetchMock } = routedClient(householdReportRoutes({ reform: false }));

    // When
    await submitV2HouseholdReport({ ...SINGLE_PARENT_UNDER_REFORM, reformPolicyId: null }, client);

    // Then
    const [request] = requestsFor(fetchMock, SUBMIT_REPORT);
    expect(((await request.json()) as { reform: unknown }).reform).toBeNull();
  });

  test('given a submission answered with a report of another kind then it is refused', async () => {
    // Given
    const { client } = routedClient({
      [SUBMIT_REPORT]: () => householdReportResponse(ECONOMY_REPORT, 201),
    });

    // When
    const submission = submitV2HouseholdReport(SINGLE_PARENT_UNDER_REFORM, client);

    // Then
    await expect(submission).rejects.toThrow('not of the household kind');
  });

  test('given variables the model lacks then the report is created again without them', async () => {
    // Given
    const { client, fetchMock } = routedClient({
      [SUBMIT_REPORT]: [
        () => unknownVariablesResponse(['retired_variable']),
        () => householdReportResponse(householdReportItem('pending'), 201),
      ],
    });

    // When
    const report = await submitV2HouseholdReport(
      { ...SINGLE_PARENT_UNDER_REFORM, variables: ['household_net_income', 'retired_variable'] },
      client
    );

    // Then
    const submissions = (await Promise.all(
      requestsFor(fetchMock, SUBMIT_REPORT).map((request) => request.json())
    )) as { variables?: string[] }[];
    expect(submissions.map((body) => body.variables)).toEqual([
      ['household_net_income', 'retired_variable'],
      ['household_net_income'],
    ]);
    expect(report.id).toBe(V2_HOUSEHOLD_REPORT_IDS.REPORT);
  });

  test('given only variables the model lacks then creating the report fails with that refusal, submitted once', async () => {
    // Given
    const { client, fetchMock } = routedClient({
      [SUBMIT_REPORT]: () => unknownVariablesResponse(['retired_variable']),
    });

    // When
    const failure = await submitV2HouseholdReport(
      { ...SINGLE_PARENT_UNDER_REFORM, variables: ['retired_variable'] },
      client
    ).catch((error: unknown) => error);

    // Then
    expect(isV2ApiError(failure, 422)).toBe(true);
    expect(requestsFor(fetchMock, SUBMIT_REPORT)).toHaveLength(1);
  });
});

describe('fetchV2HouseholdReport', () => {
  test('given a report and one of its runs then the report is read at that run', async () => {
    // Given
    const { client, fetchMock } = routedClient({
      [READ_HOUSEHOLD_REPORT]: () => householdReportResponse(householdReportItem()),
    });

    // When
    const report = await fetchV2HouseholdReport('us', V2_HOUSEHOLD_REPORT_IDS.REPORT, {
      runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
      client,
    });

    // Then
    const [request] = requestsFor(fetchMock, READ_HOUSEHOLD_REPORT);
    expect(new URL(request.url).searchParams.get('run_id')).toBe(V2_HOUSEHOLD_REPORT_IDS.RUN);
    expect(new URL(request.url).searchParams.get('country_id')).toBe('us');
    expect(report.status).toBe('succeeded');
  });

  test('given a report of another kind then reading it is refused as not a household report', async () => {
    // Given
    const { client } = routedClient({
      [READ_HOUSEHOLD_REPORT]: () => householdReportResponse(ECONOMY_REPORT),
    });

    // When
    const read = fetchV2HouseholdReport('us', V2_HOUSEHOLD_REPORT_IDS.REPORT, {
      runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
      client,
    });

    // Then
    await expect(read).rejects.toBeInstanceOf(V2NotHouseholdReportError);
  });
});

describe('waitForV2HouseholdReport', () => {
  test('given a run still running then the report is read at that run until it succeeds', async () => {
    // Given
    const { client, fetchMock } = routedClient(householdReportRoutes());

    // When
    const report = await waitForV2HouseholdReport(
      'us',
      V2_HOUSEHOLD_REPORT_IDS.REPORT,
      V2_HOUSEHOLD_REPORT_IDS.RUN,
      { client, wait: noWait }
    );

    // Then
    const reads = requestsFor(fetchMock, READ_HOUSEHOLD_REPORT);
    expect(reads).toHaveLength(2);
    expect(reads.map((read) => new URL(read.url).searchParams.get('run_id'))).toEqual([
      V2_HOUSEHOLD_REPORT_IDS.RUN,
      V2_HOUSEHOLD_REPORT_IDS.RUN,
    ]);
    expect(report.status).toBe('succeeded');
  });

  test("given a failed run then the wait fails with the failed side's reason", async () => {
    // Given
    const { client } = routedClient({
      [READ_HOUSEHOLD_REPORT]: () => householdReportResponse(householdReportItem('failed')),
    });

    // When
    const waiting = waitForV2HouseholdReport(
      'us',
      V2_HOUSEHOLD_REPORT_IDS.REPORT,
      V2_HOUSEHOLD_REPORT_IDS.RUN,
      { client, wait: noWait }
    );

    // Then
    await expect(waiting).rejects.toBeInstanceOf(V2HouseholdReportFailedError);
    await expect(waiting).rejects.toThrow('The model has no input named eitc_bonus.');
  });

  test("given a failed run whose sides gave no error then the wait fails with the run's reason", async () => {
    // Given
    const failedWithoutSides = { ...householdReportItem('failed'), failure: null };
    const { client } = routedClient({
      [READ_HOUSEHOLD_REPORT]: () => householdReportResponse(failedWithoutSides),
    });

    // When
    const waiting = waitForV2HouseholdReport(
      'us',
      V2_HOUSEHOLD_REPORT_IDS.REPORT,
      V2_HOUSEHOLD_REPORT_IDS.RUN,
      { client, wait: noWait }
    );

    // Then
    await expect(waiting).rejects.toThrow('The household function failed.');
  });

  test('given a report with no run then the wait fails, saying it has not been calculated', async () => {
    // Given
    const { client } = routedClient({
      [READ_HOUSEHOLD_REPORT]: () => householdReportResponse(householdReportItem('not_run')),
    });

    // When
    const waiting = waitForV2HouseholdReport('us', V2_HOUSEHOLD_REPORT_IDS.REPORT, null, {
      client,
      wait: noWait,
    });

    // Then
    await expect(waiting).rejects.toBeInstanceOf(V2HouseholdReportNotRunError);
  });
});

describe('householdRunFromV2Report', () => {
  const stored = storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data);

  test('given a succeeded report then the run compares its two calculated households, in the v1 names', () => {
    // When
    const run = householdRunFromV2Report(householdReportItem(), stored);

    // Then
    expect(run.householdId).toBe(STORED_V2_HOUSEHOLD_ID);
    expect(run.baseline).toEqual(US_SINGLE_PARENT_CALCULATED_IN_V1_NAMES);
    expect(run.netIncome).toEqual({ baseline: 12000, reform: 13500, change: 1500 });
    expect(run.report).toEqual({
      reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
      runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
    });
  });

  test('given a succeeded report then each side keeps the versions its run used and its SPM settings', () => {
    // When
    const run = householdRunFromV2Report(householdReportItem(), stored);

    // Then
    expect(run.provenance.reform.policyengineBundle).toEqual({
      policyengine_version: V2_CALCULATION_POLICYENGINE_VERSION,
      model_version: V2_CALCULATION_COUNTRY_PACKAGE_VERSION,
    });
    expect(run.provenance.baseline.spmConfig).toEqual(V2_SPM_CONFIG);
  });

  test("given a report of the baseline alone then both sides are the baseline's household", () => {
    // When
    const run = householdRunFromV2Report(
      householdReportItem('succeeded', { reform: false }),
      stored
    );

    // Then
    expect(run.reform).toEqual(run.baseline);
    expect(run.netIncome.change).toBe(0);
  });
});

describe('completeV2HouseholdReport', () => {
  /** A side's calculated household without the EITC, as a run that was not asked for it holds it. */
  function withoutEitc(output: ReturnType<typeof householdReportItem>['result']) {
    const household = structuredClone(output!.baseline.household) as {
      tax_units: Record<string, Record<string, unknown>>;
    };
    delete household.tax_units['tax_unit-1'].eitc;
    return household as never;
  }

  /** The single parent's report whose run calculated net income only. */
  function reportWithoutEitc() {
    const item = householdReportItem();
    return {
      ...item,
      calculated_variables: {
        baseline: ['household_net_income'],
        reform: ['household_net_income'],
      },
      result: {
        baseline: { ...item.result!.baseline, household: withoutEitc(item.result) },
        reform: { ...item.result!.reform!, household: withoutEitc(item.result) },
      },
    };
  }

  test("given a run that calculated fewer variables than the page reads then the rest are calculated for it, with no axes, and filled into each side's household", async () => {
    // Given
    const { client, fetchMock } = routedClient({
      [REQUEST_RUN_CALCULATIONS]: () =>
        runCalculationPairResponse(
          runCalculationItem('baseline', 'succeeded', { variables: ['eitc'] }),
          runCalculationItem('reform', 'succeeded', { variables: ['eitc'] })
        ),
    });

    // When
    const completed = await completeV2HouseholdReport(
      reportWithoutEitc(),
      ['household_net_income', 'eitc'],
      { client, wait: noWait }
    );

    // Then
    const [request] = requestsFor(fetchMock, REQUEST_RUN_CALCULATIONS);
    expect(await request.json()).toEqual({ variables: ['eitc'], axes: null });
    const taxUnit = (side: 'baseline' | 'reform') =>
      (completed.result![side]!.household as { tax_units: Record<string, unknown> }).tax_units[
        'tax_unit-1'
      ];
    expect(taxUnit('baseline')).toEqual(expect.objectContaining({ eitc: { 2026: 4000 } }));
    expect(taxUnit('reform')).toEqual(expect.objectContaining({ eitc: { 2026: 5500 } }));
  });

  test('given a run that calculated every variable then nothing more is calculated', async () => {
    // Given
    const { client, fetchMock } = routedClient({});
    const report = { ...householdReportItem(), calculated_variables: null };

    // When
    const completed = await completeV2HouseholdReport(report, ['household_net_income', 'eitc'], {
      client,
      wait: noWait,
    });

    // Then
    expect(fetchMock).not.toHaveBeenCalled();
    expect(completed).toEqual(report);
  });

  test('given a run that calculated every variable the page reads then nothing more is calculated', async () => {
    // Given
    const { client, fetchMock } = routedClient({});
    const report = {
      ...householdReportItem(),
      calculated_variables: {
        baseline: ['household_net_income', 'eitc'],
        reform: ['household_net_income', 'eitc'],
      },
    };

    // When
    await completeV2HouseholdReport(report, ['eitc'], { client, wait: noWait });

    // Then
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('given a run on older versions than the current ones then completing it fails with the report and the variables it lacks', async () => {
    // Given
    const { client } = routedClient({
      [REQUEST_RUN_CALCULATIONS]: () =>
        new Response(JSON.stringify({ status: 'error', message: 'Re-run the report first.' }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        }),
    });
    const report = reportWithoutEitc();

    // When
    const failure = await completeV2HouseholdReport(report, ['household_net_income', 'eitc'], {
      client,
      wait: noWait,
    }).catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(V2HouseholdReportOutOfDateError);
    expect((failure as V2HouseholdReportOutOfDateError).report).toEqual(report);
    expect((failure as V2HouseholdReportOutOfDateError).lacking).toEqual(['eitc']);
  });

  test('given the only variables a run lacks are ones the model lacks then the report is answered as read, with nothing more calculated', async () => {
    // Given
    const { client, fetchMock } = routedClient({
      [REQUEST_RUN_CALCULATIONS]: () => unknownVariablesResponse(['retired_variable']),
    });
    const report = reportWithoutEitc();

    // When
    const completed = await completeV2HouseholdReport(
      report,
      ['household_net_income', 'retired_variable'],
      { client, wait: noWait }
    );

    // Then
    expect(completed).toEqual(report);
    expect(requestsFor(fetchMock, REQUEST_RUN_CALCULATIONS)).toHaveLength(1);
  });
});
