// @vitest-environment node
// These requests carry an abort signal, which Node's Request accepts only from
// Node's own AbortController, not from jsdom's.
import { describe, expect, test } from 'vitest';
import {
  calculateV2HouseholdRunSides,
  V2HouseholdRunCalculationFailedError,
} from '@/api/v2HouseholdRunCalculations';
import { isV2ApiError, V2ApiError } from '@/api/v2UserClient';
import {
  EARNINGS_AXES,
  noWait,
  requestsFor,
  routedClient,
} from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import {
  readRunCalculation,
  REQUEST_RUN_CALCULATIONS,
  runCalculationItem,
  runCalculationPairResponse,
  unknownVariablesResponse,
  V2_HOUSEHOLD_REPORT_IDS,
  V2_RUN_CALCULATION_IDS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { itemResponse } from '@/tests/fixtures/api/v2UserMocks';

/** The earnings variation of the single parent's household report's run. */
const EARNINGS_VARIATION = {
  countryId: 'us',
  reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
  runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
  variables: ['household_net_income', 'marginal_tax_rate', 'employment_income'],
  axes: EARNINGS_AXES,
};

describe('calculateV2HouseholdRunSides', () => {
  test("given variables and axes then each side's extra calculation is found or started with them", async () => {
    // Given
    const { client, fetchMock } = routedClient({
      [REQUEST_RUN_CALCULATIONS]: () =>
        runCalculationPairResponse(runCalculationItem('baseline'), runCalculationItem('reform')),
    });

    // When
    await calculateV2HouseholdRunSides(EARNINGS_VARIATION, { client, wait: noWait });

    // Then
    const [request] = requestsFor(fetchMock, REQUEST_RUN_CALCULATIONS);
    expect(new URL(request.url).searchParams.get('country_id')).toBe('us');
    expect(await request.json()).toEqual({
      variables: EARNINGS_VARIATION.variables,
      axes: EARNINGS_AXES,
    });
  });

  test('given both sides already calculated then their results are answered at once, with nothing read again', async () => {
    // Given
    const { client, fetchMock } = routedClient({
      [REQUEST_RUN_CALCULATIONS]: () =>
        runCalculationPairResponse(runCalculationItem('baseline'), runCalculationItem('reform')),
    });

    // When
    const sides = await calculateV2HouseholdRunSides(EARNINGS_VARIATION, {
      client,
      wait: noWait,
    });

    // Then
    expect(sides.baseline.id).toBe(V2_RUN_CALCULATION_IDS.BASELINE);
    expect(sides.reform?.id).toBe(V2_RUN_CALCULATION_IDS.REFORM);
    expect(sides.reform?.result?.household).toBeDefined();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  test('given sides still running then each is read until it succeeds', async () => {
    // Given
    const { client, fetchMock } = routedClient({
      [REQUEST_RUN_CALCULATIONS]: () =>
        runCalculationPairResponse(
          runCalculationItem('baseline', 'pending'),
          runCalculationItem('reform', 'running')
        ),
      [readRunCalculation(V2_RUN_CALCULATION_IDS.BASELINE)]: [
        () => itemResponse(runCalculationItem('baseline', 'running')),
        () => itemResponse(runCalculationItem('baseline')),
      ],
      [readRunCalculation(V2_RUN_CALCULATION_IDS.REFORM)]: () =>
        itemResponse(runCalculationItem('reform')),
    });

    // When
    const sides = await calculateV2HouseholdRunSides(EARNINGS_VARIATION, {
      client,
      wait: noWait,
    });

    // Then
    expect(sides.baseline.status).toBe('succeeded');
    expect(sides.reform?.status).toBe('succeeded');
    expect(
      requestsFor(fetchMock, readRunCalculation(V2_RUN_CALCULATION_IDS.BASELINE))
    ).toHaveLength(2);
    expect(
      new URL(
        requestsFor(fetchMock, readRunCalculation(V2_RUN_CALCULATION_IDS.REFORM))[0].url
      ).searchParams.get('country_id')
    ).toBe('us');
  });

  test('given a report of the baseline alone then only the baseline is calculated', async () => {
    // Given
    const { client } = routedClient({
      [REQUEST_RUN_CALCULATIONS]: () =>
        runCalculationPairResponse(runCalculationItem('baseline'), null),
    });

    // When
    const sides = await calculateV2HouseholdRunSides(EARNINGS_VARIATION, {
      client,
      wait: noWait,
    });

    // Then
    expect(sides.reform).toBeNull();
  });

  test("given one side's calculation fails then the wait fails with its reason, and the other side is no longer read", async () => {
    // Given
    const { client, fetchMock } = routedClient({
      [REQUEST_RUN_CALCULATIONS]: () =>
        runCalculationPairResponse(
          runCalculationItem('baseline', 'running'),
          runCalculationItem('reform', 'running')
        ),
      [readRunCalculation(V2_RUN_CALCULATION_IDS.BASELINE)]: () =>
        itemResponse(runCalculationItem('baseline', 'running')),
      [readRunCalculation(V2_RUN_CALCULATION_IDS.REFORM)]: () =>
        itemResponse(runCalculationItem('reform', 'failed')),
    });

    // When
    await expect(
      calculateV2HouseholdRunSides(EARNINGS_VARIATION, { client, pollIntervalMs: 5 })
    ).rejects.toThrow('The reform calculation failed.');
    const readsAtFailure = requestsFor(
      fetchMock,
      readRunCalculation(V2_RUN_CALCULATION_IDS.BASELINE)
    ).length;
    await new Promise((resolve) => {
      setTimeout(resolve, 60);
    });

    // Then
    expect(
      requestsFor(fetchMock, readRunCalculation(V2_RUN_CALCULATION_IDS.BASELINE))
    ).toHaveLength(readsAtFailure);
  });

  test("given the reform's calculation fails then the failure names the reform side", async () => {
    // Given
    const { client } = routedClient({
      [REQUEST_RUN_CALCULATIONS]: () =>
        runCalculationPairResponse(
          runCalculationItem('baseline'),
          runCalculationItem('reform', 'failed')
        ),
    });

    // When
    const failure = await calculateV2HouseholdRunSides(EARNINGS_VARIATION, {
      client,
      wait: noWait,
    }).catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(V2HouseholdRunCalculationFailedError);
    expect((failure as V2HouseholdRunCalculationFailedError).side).toBe('reform');
  });

  test('given a run on older versions then the refusal says to re-run the report', async () => {
    // Given
    const { client } = routedClient({
      [REQUEST_RUN_CALCULATIONS]: () =>
        new Response(
          JSON.stringify({
            status: 'error',
            message: 'The run is on other versions than the current ones: re-run the report first.',
          }),
          { status: 409, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    // When
    const calculation = calculateV2HouseholdRunSides(EARNINGS_VARIATION, {
      client,
      wait: noWait,
    });

    // Then
    await expect(calculation).rejects.toBeInstanceOf(V2ApiError);
    await expect(calculation).rejects.toThrow('re-run the report first');
  });

  test('given variables the model lacks then the extra calculations are requested again without them', async () => {
    // Given
    const { client, fetchMock } = routedClient({
      [REQUEST_RUN_CALCULATIONS]: [
        () => unknownVariablesResponse(['retired_variable']),
        () =>
          runCalculationPairResponse(runCalculationItem('baseline'), runCalculationItem('reform')),
      ],
    });

    // When
    const sides = await calculateV2HouseholdRunSides(
      { ...EARNINGS_VARIATION, variables: [...EARNINGS_VARIATION.variables, 'retired_variable'] },
      { client, wait: noWait }
    );

    // Then
    const requests = (await Promise.all(
      requestsFor(fetchMock, REQUEST_RUN_CALCULATIONS).map((request) => request.json())
    )) as { variables: string[] }[];
    expect(requests.map((body) => body.variables)).toEqual([
      [...EARNINGS_VARIATION.variables, 'retired_variable'],
      EARNINGS_VARIATION.variables,
    ]);
    expect(sides.baseline.id).toBe(V2_RUN_CALCULATION_IDS.BASELINE);
  });

  test('given variables the model lacks and a request that keeps the refusal then it fails with that refusal, requested once', async () => {
    // Given
    const { client, fetchMock } = routedClient({
      [REQUEST_RUN_CALCULATIONS]: () => unknownVariablesResponse(['retired_variable']),
    });
    const pickedVariable = {
      ...EARNINGS_VARIATION,
      variables: [...EARNINGS_VARIATION.variables, 'retired_variable'],
      unknownVariables: 'refuse' as const,
    };

    // When
    const failure = await calculateV2HouseholdRunSides(pickedVariable, {
      client,
      wait: noWait,
    }).catch((error: unknown) => error);

    // Then
    expect(isV2ApiError(failure, 422)).toBe(true);
    expect(requestsFor(fetchMock, REQUEST_RUN_CALCULATIONS)).toHaveLength(1);
  });

  test('given only variables the model lacks then the calculation fails naming them, requested once', async () => {
    // Given
    const { client, fetchMock } = routedClient({
      [REQUEST_RUN_CALCULATIONS]: () => unknownVariablesResponse(['retired_variable']),
    });

    // When
    const failure = await calculateV2HouseholdRunSides(
      { ...EARNINGS_VARIATION, variables: ['retired_variable'] },
      { client, wait: noWait }
    ).catch((error: unknown) => error);

    // Then
    expect((failure as Error).name).toBe('V2HouseholdRunVariablesUnknownError');
    expect((failure as { variables?: unknown }).variables).toEqual(['retired_variable']);
    expect(requestsFor(fetchMock, REQUEST_RUN_CALCULATIONS)).toHaveLength(1);
  });
});
