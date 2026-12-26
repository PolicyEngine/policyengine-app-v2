// @vitest-environment node
// These requests carry an abort signal, which Node's Request accepts only from
// Node's own AbortController, not from jsdom's.
import { describe, expect, test, vi } from 'vitest';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import { V2ApiError } from '@/api/v2UserClient';
import {
  plainV2HouseholdError,
  readV2FlagshipHousehold,
  runV2FlagshipHousehold,
  spmOfV2Calculation,
  v2PolicyIdFor,
} from '@/libs/flagship/v2HouseholdRun';
import {
  calculationOutput,
  noWait,
  requestsFor,
  routedClient,
  SUBMIT_CALCULATION,
  V2_CALCULATION_COUNTRY_PACKAGE_VERSION,
  V2_CALCULATION_POLICYENGINE_VERSION,
  V2_REFORM_POLICY_ID,
  V2_SPM_CONFIG,
  V2_SPM_PROVENANCE,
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
  V2_HOUSEHOLD_REPORT_IDS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { itemResponse } from '@/tests/fixtures/api/v2UserMocks';
import { REFORM_POLICY_ID } from '@/tests/fixtures/libs/flagship/householdRunMocks';
import {
  STORED_V2_HOUSEHOLD_ID,
  storedV2Household,
  US_SINGLE_PARENT,
  US_SINGLE_PARENT_CALCULATED_IN_V1_NAMES,
  US_SINGLE_PARENT_V2_BODY,
  V2_CODEC_YEAR,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';

const STORE = 'POST /v2/households';
const READ_STORED_HOUSEHOLD = `GET /v2/households/${STORED_V2_HOUSEHOLD_ID}`;

/** A stored dynamic (`/v2/dynamics`) the economy report ran with. */
const V2_DYNAMIC_ID = 'c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3';

/** The variables the run is asked to calculate, as the Household tab lists them. */
const TAB_VARIABLES = ['household_net_income', 'employment_income', 'eitc', 'marginal_tax_rate'];

/** The single parent under current law and the reform, for the report's year. */
const SINGLE_PARENT_UNDER_REFORM = {
  year: V2_CODEC_YEAR,
  household: US_SINGLE_PARENT,
  payload: US_SINGLE_PARENT.toV1CreationPayload(),
  baselinePolicyId: null,
  reformPolicyId: V2_REFORM_POLICY_ID,
  variables: TAB_VARIABLES,
};

function storedSingleParentAnswer() {
  return itemResponse(storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data), 201);
}

function clientForSingleParent({ reform = true }: { reform?: boolean } = {}) {
  return routedClient({
    [STORE]: storedSingleParentAnswer,
    ...householdReportRoutes({ reform }),
  });
}

describe('runV2FlagshipHousehold', () => {
  test('given a household and a reform then it is stored once and one household report compares current law with the reform, calculating the variables it is given', async () => {
    // Given
    const { client, householdClient, fetchMock } = clientForSingleParent();

    // When
    await runV2FlagshipHousehold(SINGLE_PARENT_UNDER_REFORM, {
      client,
      householdClient,
      wait: noWait,
    });

    // Then
    expect(requestsFor(fetchMock, STORE)).toHaveLength(1);
    const submissions = requestsFor(fetchMock, SUBMIT_REPORT);
    expect(submissions).toHaveLength(1);
    expect(await submissions[0].json()).toEqual({
      kind: 'household',
      country_id: 'us',
      household_id: STORED_V2_HOUSEHOLD_ID,
      baseline: { policy_id: null },
      reform: { policy_id: V2_REFORM_POLICY_ID },
      variables: TAB_VARIABLES,
    });
    expect(requestsFor(fetchMock, SUBMIT_CALCULATION)).toHaveLength(0);
  });

  test('given a household report created then its run is read until it succeeds', async () => {
    // Given
    const { client, householdClient, fetchMock } = clientForSingleParent();

    // When
    await runV2FlagshipHousehold(SINGLE_PARENT_UNDER_REFORM, {
      client,
      householdClient,
      wait: noWait,
    });

    // Then
    const reads = requestsFor(fetchMock, READ_HOUSEHOLD_REPORT);
    expect(reads).toHaveLength(2);
    expect(new URL(reads[1].url).searchParams.get('run_id')).toBe(V2_HOUSEHOLD_REPORT_IDS.RUN);
  });

  test('given a household then the stored household is handed over before its report is created', async () => {
    // Given
    const { client, householdClient, fetchMock } = clientForSingleParent();
    const submissionsWhenStored: number[] = [];
    const onStored = vi.fn(() => {
      submissionsWhenStored.push(requestsFor(fetchMock, SUBMIT_REPORT).length);
    });

    // When
    await runV2FlagshipHousehold(SINGLE_PARENT_UNDER_REFORM, {
      client,
      householdClient,
      wait: noWait,
      onStored,
    });

    // Then
    expect(onStored).toHaveBeenCalledOnce();
    expect(onStored).toHaveBeenCalledWith(
      storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data)
    );
    expect(submissionsWhenStored).toEqual([0]);
  });

  test('given the report created then the caller hears its report and run before the run finishes', async () => {
    // Given
    const { client, householdClient, fetchMock } = clientForSingleParent();
    const readsWhenCreated: number[] = [];
    const onReportCreated = vi.fn(() => {
      readsWhenCreated.push(requestsFor(fetchMock, READ_HOUSEHOLD_REPORT).length);
    });

    // When
    await runV2FlagshipHousehold(SINGLE_PARENT_UNDER_REFORM, {
      client,
      householdClient,
      wait: noWait,
      onReportCreated,
    });

    // Then
    expect(onReportCreated).toHaveBeenCalledOnce();
    expect(onReportCreated).toHaveBeenCalledWith({
      reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
      runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
    });
    expect(readsWhenCreated).toEqual([0]);
  });

  test('given a joined run that calculated fewer variables than the tab reads then the missing ones are calculated for it', async () => {
    // Given: the run someone else started calculated net income only
    const joined = {
      ...householdReportItem(),
      calculated_variables: {
        baseline: ['household_net_income'],
        reform: ['household_net_income'],
      },
    };
    const { client, householdClient, fetchMock } = routedClient({
      [STORE]: storedSingleParentAnswer,
      [SUBMIT_REPORT]: () => householdReportResponse(joined, 201),
      [READ_HOUSEHOLD_REPORT]: () => householdReportResponse(joined),
      [REQUEST_RUN_CALCULATIONS]: () =>
        runCalculationPairResponse(runCalculationItem('baseline'), runCalculationItem('reform')),
    });

    // When
    await runV2FlagshipHousehold(SINGLE_PARENT_UNDER_REFORM, {
      client,
      householdClient,
      wait: noWait,
    });

    // Then
    const [request] = requestsFor(fetchMock, REQUEST_RUN_CALCULATIONS);
    expect(await request.json()).toEqual({
      variables: TAB_VARIABLES.filter((name) => name !== 'household_net_income'),
      axes: null,
    });
  });

  test('given the payload the household is sent as then the household is stored as sent', async () => {
    // Given: the payload carries an input the household model itself lacks,
    // as a UK household's claimant and partner roles do
    const sentPayload = US_SINGLE_PARENT.setPersonVariableAtYear(
      'you',
      'employment_income',
      V2_CODEC_YEAR,
      30000
    ).toV1CreationPayload();
    const { client, householdClient, fetchMock } = clientForSingleParent();

    // When
    await runV2FlagshipHousehold(
      { ...SINGLE_PARENT_UNDER_REFORM, payload: sentPayload },
      { client, householdClient, wait: noWait }
    );

    // Then
    const [storeRequest] = requestsFor(fetchMock, STORE);
    const stored = (await storeRequest.json()) as typeof US_SINGLE_PARENT_V2_BODY;
    expect(stored.household_data.people[0].values.employment_income).toEqual({
      [V2_CODEC_YEAR]: 30000,
    });
  });

  test('given the report succeeds then the run compares its two sides, in the v1 names, and names the report and run it is', async () => {
    // Given
    const { client, householdClient } = clientForSingleParent();

    // When
    const run = await runV2FlagshipHousehold(SINGLE_PARENT_UNDER_REFORM, {
      client,
      householdClient,
      wait: noWait,
    });

    // Then
    expect(run.householdId).toBe(STORED_V2_HOUSEHOLD_ID);
    expect(run.baseline).toEqual(US_SINGLE_PARENT_CALCULATED_IN_V1_NAMES);
    expect(run.netIncome).toEqual({ baseline: 12000, reform: 13500, change: 1500 });
    expect(run.programs.map((program) => [program.id, program.change])).toEqual([['eitc', 1500]]);
    expect(run.report).toEqual({
      reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
      runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
    });
  });

  test('given the same policy as baseline and reform then the report is of the baseline alone', async () => {
    // Given
    const { client, householdClient, fetchMock } = clientForSingleParent({ reform: false });

    // When
    const run = await runV2FlagshipHousehold(
      { ...SINGLE_PARENT_UNDER_REFORM, reformPolicyId: null },
      { client, householdClient, wait: noWait }
    );

    // Then
    const [submission] = requestsFor(fetchMock, SUBMIT_REPORT);
    expect(((await submission.json()) as { reform: unknown }).reform).toBeNull();
    expect(run.reform).toEqual(run.baseline);
    expect(run.netIncome.change).toBe(0);
  });

  test("given a US report then each side keeps its SPM settings and receipt and the versions the report's run used", async () => {
    // Given
    const { client, householdClient } = clientForSingleParent();

    // When
    const run = await runV2FlagshipHousehold(SINGLE_PARENT_UNDER_REFORM, {
      client,
      householdClient,
      wait: noWait,
    });

    // Then
    expect(run.provenance.reform).toEqual({
      policyengineBundle: {
        policyengine_version: V2_CALCULATION_POLICYENGINE_VERSION,
        model_version: V2_CALCULATION_COUNTRY_PACKAGE_VERSION,
      },
      spmConfig: V2_SPM_CONFIG,
      spmProvenance: V2_SPM_PROVENANCE,
    });
  });

  test("given the report's run fails then the run fails with the failed side's reason", async () => {
    // Given
    const { client, householdClient } = routedClient({
      [STORE]: storedSingleParentAnswer,
      [SUBMIT_REPORT]: () => householdReportResponse(householdReportItem('pending'), 201),
      [READ_HOUSEHOLD_REPORT]: () => householdReportResponse(householdReportItem('failed')),
    });

    // When
    const run = runV2FlagshipHousehold(SINGLE_PARENT_UNDER_REFORM, {
      client,
      householdClient,
      wait: noWait,
    });

    // Then
    await expect(run).rejects.toThrow('The model has no input named eitc_bonus.');
  });

  test('given API v1 cannot be reached then the run fails in plain words', async () => {
    // Given
    const { client, householdClient } = routedClient({
      [STORE]: () => Promise.reject(new TypeError('Failed to fetch')),
    });

    // When
    const run = runV2FlagshipHousehold(SINGLE_PARENT_UNDER_REFORM, {
      client,
      householdClient,
      wait: noWait,
    });

    // Then
    await expect(run).rejects.toThrow('Could not reach PolicyEngine. Check your connection.');
  });

  test('given a report whose run does not finish within the time limit then the run says it took too long', async () => {
    // Given
    let clock = 0;
    const { client, householdClient } = routedClient({
      [STORE]: storedSingleParentAnswer,
      [SUBMIT_REPORT]: () => householdReportResponse(householdReportItem('pending'), 201),
      [READ_HOUSEHOLD_REPORT]: () => householdReportResponse(householdReportItem('running')),
    });

    // When
    const run = runV2FlagshipHousehold(SINGLE_PARENT_UNDER_REFORM, {
      client,
      householdClient,
      timeLimitMs: 6000,
      now: () => clock,
      wait: async (milliseconds) => {
        clock += milliseconds;
      },
    });

    // Then
    await expect(run).rejects.toThrow('The calculation took too long.');
  });

  test('given a household whose inputs are in another year then nothing is sent', async () => {
    // Given
    const { client, householdClient, fetchMock } = clientForSingleParent();

    // When
    const run = runV2FlagshipHousehold(
      { ...SINGLE_PARENT_UNDER_REFORM, year: '2027' },
      { client, householdClient, wait: noWait }
    );

    // Then
    await expect(run).rejects.toThrow('The household is set up for 2026, not 2027.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('runV2FlagshipHousehold on a saved report', () => {
  test("given the economy report's dynamic then both sides of the household report run with it", async () => {
    // Given
    const { client, householdClient, fetchMock } = clientForSingleParent();

    // When
    await runV2FlagshipHousehold(
      { ...SINGLE_PARENT_UNDER_REFORM, dynamicId: V2_DYNAMIC_ID },
      { client, householdClient, wait: noWait }
    );

    // Then
    const [submission] = requestsFor(fetchMock, SUBMIT_REPORT);
    const body = (await submission.json()) as { baseline: unknown; reform: unknown };
    expect(body.baseline).toEqual({ policy_id: null, dynamic_id: V2_DYNAMIC_ID });
    expect(body.reform).toEqual({ policy_id: V2_REFORM_POLICY_ID, dynamic_id: V2_DYNAMIC_ID });
  });

  test('given a placement then the stored household is handed to it in place of creating a report, and the report it places is read', async () => {
    // Given
    const { client, householdClient, fetchMock } = clientForSingleParent();
    const placeReport = vi.fn(async () => ({
      reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
      runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
    }));

    // When
    const run = await runV2FlagshipHousehold(SINGLE_PARENT_UNDER_REFORM, {
      client,
      householdClient,
      wait: noWait,
      placeReport,
    });

    // Then
    expect(placeReport).toHaveBeenCalledWith(
      expect.objectContaining({ id: STORED_V2_HOUSEHOLD_ID })
    );
    expect(requestsFor(fetchMock, SUBMIT_REPORT)).toHaveLength(0);
    expect(run.report).toEqual({
      reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
      runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
    });
  });
});

describe('runV2FlagshipHousehold on a saved report, at a run on older versions', () => {
  test('given a placement whose run is on older versions and lacks a variable the tab reads then the run is shown as it was calculated', async () => {
    // Given: the link's run calculated net income only, and its versions
    // are too old for the rest to be calculated for it
    const older = {
      ...householdReportItem(),
      calculated_variables: {
        baseline: ['household_net_income'],
        reform: ['household_net_income'],
      },
    };
    const { client, householdClient } = routedClient({
      [STORE]: storedSingleParentAnswer,
      [READ_HOUSEHOLD_REPORT]: () => householdReportResponse(older),
      [REQUEST_RUN_CALCULATIONS]: () =>
        new Response(JSON.stringify({ status: 'error', message: 'Re-run the report first.' }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        }),
    });
    const placeReport = vi.fn(async () => ({
      reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
      runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
    }));

    // When
    const outcome = await runV2FlagshipHousehold(SINGLE_PARENT_UNDER_REFORM, {
      client,
      householdClient,
      wait: noWait,
      placeReport,
    }).catch((error: unknown) => error);

    // Then
    expect(outcome).toEqual(
      expect.objectContaining({
        householdId: STORED_V2_HOUSEHOLD_ID,
        report: { reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT, runId: V2_HOUSEHOLD_REPORT_IDS.RUN },
      })
    );
  });
});

describe('readV2FlagshipHousehold', () => {
  test('given a household report already created then its stored household and run are read, and nothing is stored or created', async () => {
    // Given
    const { client, householdClient, fetchMock } = routedClient({
      [READ_STORED_HOUSEHOLD]: () =>
        itemResponse(storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data)),
      ...householdReportRoutes(),
    });

    // When
    const run = await readV2FlagshipHousehold(
      {
        countryId: 'us',
        householdId: STORED_V2_HOUSEHOLD_ID,
        reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
        runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
        variables: [],
      },
      { client, householdClient, wait: noWait }
    );

    // Then
    expect(requestsFor(fetchMock, STORE)).toHaveLength(0);
    expect(requestsFor(fetchMock, SUBMIT_REPORT)).toHaveLength(0);
    const reads = requestsFor(fetchMock, READ_HOUSEHOLD_REPORT);
    // Read until it succeeds, always at the run the link names.
    expect([...new Set(reads.map((read) => new URL(read.url).searchParams.get('run_id')))]).toEqual(
      [V2_HOUSEHOLD_REPORT_IDS.RUN]
    );
    expect(run.householdId).toBe(STORED_V2_HOUSEHOLD_ID);
    expect(run.report).toEqual({
      reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
      runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
    });
  });
});

describe('v2PolicyIdFor', () => {
  /** The catalog's current-law policy, as the model catalog names it. */
  const CURRENT_LAW_ID = 2;

  test.each([
    ["the catalog's current-law ID", String(CURRENT_LAW_ID)],
    ["API v2 reports' name for current law", V2_CURRENT_LAW_POLICY_ID],
    ['no policy', undefined],
    ['an empty ID', ''],
  ])('given %s then the calculation is for current law', (_case, policyId) => {
    expect(v2PolicyIdFor(policyId, CURRENT_LAW_ID)).toBeNull();
  });

  test('given a v2 policy ID then the calculation names it', () => {
    expect(v2PolicyIdFor(V2_REFORM_POLICY_ID, CURRENT_LAW_ID)).toBe(V2_REFORM_POLICY_ID);
  });

  test('given a policy known only by its v1 number then it is refused, saying why', () => {
    expect(() => v2PolicyIdFor(REFORM_POLICY_ID, CURRENT_LAW_ID)).toThrow(
      `Policy ${REFORM_POLICY_ID} is a v1 policy, which the v2 household calculations cannot use.`
    );
  });
});

describe('plainV2HouseholdError', () => {
  test('given no answer from API v1 then the failure says PolicyEngine could not be reached', () => {
    // When
    const failure = plainV2HouseholdError(new V2ApiError(0, 'Network error: Failed to fetch'));

    // Then
    expect(failure.message).toBe('Could not reach PolicyEngine. Check your connection.');
  });

  test('given an answer the app could not read then the failure keeps its own reason', () => {
    // Given: the /v2/ clients report a failed request as status 0, never as a TypeError
    const unreadable = new TypeError("Cannot read properties of null (reading 'people')");

    // When
    const failure = plainV2HouseholdError(unreadable);

    // Then
    expect(failure).toBe(unreadable);
  });
});

describe('spmOfV2Calculation', () => {
  test('given a US calculation then its SPM settings and receipt are read as the app types them', () => {
    expect(spmOfV2Calculation(calculationOutput())).toEqual({
      spmConfig: V2_SPM_CONFIG,
      spmProvenance: V2_SPM_PROVENANCE,
    });
  });

  test('given a calculation without SPM settings then neither is read', () => {
    expect(
      spmOfV2Calculation(calculationOutput({ spm_config: null, spm_provenance: null }))
    ).toEqual({});
  });
});
