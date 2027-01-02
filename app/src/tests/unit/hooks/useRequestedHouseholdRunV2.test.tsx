import type { ReactNode } from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@test-utils';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { V2HouseholdReportFailedError } from '@/api/v2HouseholdReports';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { useRequestedHouseholdRun } from '@/hooks/useFlagshipHousehold';
import type { V2HouseholdRunOptions } from '@/libs/flagship/v2HouseholdRun';
import { v2StoredHouseholdKeys } from '@/libs/queryKeys';
import metadataReducer from '@/reducers/metadataReducer';
import { TEST_CURRENT_LAW_ID } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { V2_REFORM_POLICY_ID } from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  BASELINE_RESULT,
  REFORM_POLICY_ID,
  REFORM_RESULT,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';
import {
  STORED_V2_HOUSEHOLD_ID,
  storedV2Household,
  US_SINGLE_PARENT,
  US_SINGLE_PARENT_V2_BODY,
  US_SINGLE_PARENT_WITH_ZERO_TRACT,
  V2_CODEC_YEAR,
  ZERO_TRACT_REFUSED_MESSAGE,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** How the hook prepares a household to send; the household itself unless a test says otherwise. */
const mockHouseholdAsSent = vi.fn();
vi.mock('@/utils/householdAsSent', () => ({
  householdAsSent: (...args: unknown[]) => mockHouseholdAsSent(...args),
}));

const mockRunV2Household = vi.fn();
const mockRunV1Household = vi.fn();
vi.mock('@/libs/flagship/v2HouseholdRun', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v2HouseholdRun')>()),
  runV2FlagshipHousehold: (...args: unknown[]) => mockRunV2Household(...args),
}));
vi.mock('@/libs/flagship/householdRun', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/householdRun')>()),
  runFlagshipHouseholdPayload: (...args: unknown[]) => mockRunV1Household(...args),
}));

const STORED_SINGLE_PARENT = storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data);

/** The run the v2 routes answer with, as the hook passes it on. */
const V2_RUN = {
  householdId: STORED_V2_HOUSEHOLD_ID,
  baseline: BASELINE_RESULT,
  reform: REFORM_RESULT,
  netIncome: { baseline: 1, reform: 2, change: 1 },
  changes: [],
  provenance: { baseline: { policyengineBundle: null }, reform: { policyengineBundle: null } },
};

/**
 * The model's variables in these tests: net income, made of earnings and
 * SNAP, and the marginal tax rate. Each is one the Household tab reads.
 */
const TAB_METADATA_VARIABLES = {
  household_net_income: { entity: 'household', adds: ['employment_income', 'snap'] },
  employment_income: { entity: 'person' },
  snap: { entity: 'spm_unit' },
  marginal_tax_rate: { entity: 'person' },
};

/** What the run is asked to calculate from those: net income's tree; the marginal tax rate is the chart's own calculation. */
const TAB_VARIABLES = ['household_net_income', 'employment_income', 'snap'];

/** The household report and run the v2 run creates. */
const REPORT_RUN = { reportId: 'report-uuid', runId: 'run-uuid' };

/** The v2 run stores the household and creates its report, saying so each time, then answers. */
async function storeThenAnswer(_args: unknown, options: V2HouseholdRunOptions) {
  options.onStored?.(STORED_SINGLE_PARENT);
  options.onReportCreated?.(REPORT_RUN);
  return V2_RUN;
}

function wrapperWith(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    const store = configureStore({
      reducer: { metadata: metadataReducer },
      preloadedState: {
        metadata: {
          ...metadataReducer(undefined, { type: 'test/init' }),
          currentLawId: TEST_CURRENT_LAW_ID,
          variables: TAB_METADATA_VARIABLES,
        },
      },
    });
    // An API v2 report's page: its households calculate on API v2.
    return (
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          <ReportCalculationRoutesContext.Provider value="v2">
            {children}
          </ReportCalculationRoutesContext.Provider>
        </QueryClientProvider>
      </Provider>
    );
  };
}

/** The hook for current law against a reform, on a fresh query client. */
function renderRunHook(
  reformPolicyId: string,
  onCreated?: Parameters<typeof useRequestedHouseholdRun>[0]['onCreated']
) {
  const queryClient = testQueryClient();
  const rendered = renderHook(
    () =>
      useRequestedHouseholdRun({
        year: V2_CODEC_YEAR,
        baselinePolicyId: String(TEST_CURRENT_LAW_ID),
        reformPolicyId,
        onCreated,
      }),
    { wrapper: wrapperWith(queryClient) }
  );
  return { ...rendered, queryClient };
}

describe('useRequestedHouseholdRun with v3 on the v2 routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHouseholdAsSent.mockImplementation((household: unknown) => household);
    mockRunV2Household.mockImplementation(storeThenAnswer);
  });

  test('given a requested household then it runs on the v2 routes, current law as no policy and the reform by its v2 policy, asking for the variables the Household tab reads', async () => {
    // Given
    const { result } = renderRunHook(V2_REFORM_POLICY_ID);

    // When
    act(() => result.current.request(US_SINGLE_PARENT));

    // Then
    await waitFor(() => expect(result.current.result).toEqual(V2_RUN));
    expect(mockRunV2Household).toHaveBeenCalledWith(
      {
        year: V2_CODEC_YEAR,
        household: US_SINGLE_PARENT,
        payload: US_SINGLE_PARENT.toV1CreationPayload(),
        baselinePolicyId: null,
        reformPolicyId: V2_REFORM_POLICY_ID,
        variables: TAB_VARIABLES,
        // No dynamic given: the model's defaults.
        dynamicId: null,
      },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(mockRunV1Household).not.toHaveBeenCalled();
  });

  test('given a result and a tract GEOID of 0 on screen then the result is not for it, and asking for it fails with the reason, sends nothing and keeps the result for later', async () => {
    // Given: a result for the household without a tract
    const { result, rerender } = renderHook(
      ({ household }) => {
        const run = useRequestedHouseholdRun({
          year: V2_CODEC_YEAR,
          baselinePolicyId: String(TEST_CURRENT_LAW_ID),
          reformPolicyId: V2_REFORM_POLICY_ID,
        });
        return { ...run, isShown: run.shows(household) };
      },
      { wrapper: wrapperWith(testQueryClient()), initialProps: { household: US_SINGLE_PARENT } }
    );
    act(() => result.current.request(US_SINGLE_PARENT));
    await waitFor(() => expect(result.current.result).toEqual(V2_RUN));
    expect(result.current.isShown).toBe(true);

    // When: the household on screen takes a tract that can't be sent
    rerender({ household: US_SINGLE_PARENT_WITH_ZERO_TRACT });

    // Then
    expect(result.current.isShown).toBe(false);
    expect(result.current.result).toEqual(V2_RUN);

    // When: it is asked for
    act(() => result.current.request(US_SINGLE_PARENT_WITH_ZERO_TRACT));

    // Then
    expect(result.current.failed).toBe(true);
    expect(result.current.running).toBe(false);
    expect(result.current.result).toBeUndefined();
    expect(result.current.error?.message).toBe(ZERO_TRACT_REFUSED_MESSAGE);
    expect(mockRunV2Household).toHaveBeenCalledOnce();
    expect(mockRunV1Household).not.toHaveBeenCalled();

    // When: it is edited back
    act(() => result.current.clearError());
    rerender({ household: US_SINGLE_PARENT });

    // Then
    expect(result.current.failed).toBe(false);
    expect(result.current.isShown).toBe(true);
    expect(result.current.result).toEqual(V2_RUN);
    expect(mockRunV2Household).toHaveBeenCalledOnce();
  });

  test('given the household as it is sent then the v2 run is given that household and its payload', async () => {
    // Given: the household as sent carries more than the one described, as
    // a UK household's claimant and partner roles make it
    const sentHousehold = US_SINGLE_PARENT.setPersonVariableAtYear(
      'you',
      'employment_income',
      V2_CODEC_YEAR,
      30000
    );
    mockHouseholdAsSent.mockReturnValue(sentHousehold);
    const { result } = renderRunHook(V2_REFORM_POLICY_ID);

    // When
    act(() => result.current.request(US_SINGLE_PARENT));

    // Then
    await waitFor(() => expect(result.current.result).toEqual(V2_RUN));
    expect(mockHouseholdAsSent).toHaveBeenCalledWith(
      US_SINGLE_PARENT,
      expect.objectContaining({ currentLawId: TEST_CURRENT_LAW_ID }),
      V2_CODEC_YEAR
    );
    expect(mockRunV2Household).toHaveBeenCalledWith(
      expect.objectContaining({
        household: sentHousehold,
        payload: sentHousehold.toV1CreationPayload(),
      }),
      expect.anything()
    );
  });

  test('given a reform known only by its v1 policy number then the run fails, saying why', async () => {
    // Given
    const { result } = renderRunHook(REFORM_POLICY_ID);

    // When
    act(() => result.current.request(US_SINGLE_PARENT));

    // Then
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.run.error?.message).toBe(
      `Policy ${REFORM_POLICY_ID} is a v1 policy, which the v2 household calculations cannot use.`
    );
    expect(mockRunV2Household).not.toHaveBeenCalled();
  });

  test('given the household report created then the caller hears the stored household, the household sent, and the report and run', async () => {
    // Given
    const onCreated = vi.fn();
    const { result } = renderRunHook(V2_REFORM_POLICY_ID, onCreated);

    // When
    act(() => result.current.request(US_SINGLE_PARENT));

    // Then
    await waitFor(() => expect(result.current.result).toEqual(V2_RUN));
    expect(onCreated).toHaveBeenCalledOnce();
    expect(onCreated).toHaveBeenCalledWith(
      STORED_V2_HOUSEHOLD_ID,
      US_SINGLE_PARENT.toV1CreationPayload(),
      REPORT_RUN
    );
  });

  test('given the household stored then it is in the query cache under its stored-household key', async () => {
    // Given
    const { result, queryClient } = renderRunHook(V2_REFORM_POLICY_ID);

    // When
    act(() => result.current.request(US_SINGLE_PARENT));

    // Then
    await waitFor(() => expect(result.current.result).toEqual(V2_RUN));
    expect(
      queryClient.getQueryData(v2StoredHouseholdKeys.byId('us', STORED_V2_HOUSEHOLD_ID))
    ).toEqual(STORED_SINGLE_PARENT);
  });

  test('given a placement then every request runs and places its household, even inputs asked for before', async () => {
    // Given
    const placeReport = vi.fn().mockResolvedValue(REPORT_RUN);
    const { result } = renderPlacingHook(placeReport);
    const edited = US_SINGLE_PARENT.setPersonVariableAtYear(
      'you',
      'employment_income',
      V2_CODEC_YEAR,
      65000
    );

    // When: the household, an edit of it, then the household again
    for (const household of [US_SINGLE_PARENT, edited, US_SINGLE_PARENT]) {
      const runsBefore = mockRunV2Household.mock.calls.length;
      act(() => result.current.request(household));
      await waitFor(() => expect(mockRunV2Household).toHaveBeenCalledTimes(runsBefore + 1));
      await waitFor(() => expect(result.current.running).toBe(false));
    }

    // Then: each was run, so each was placed (saved) again
    expect(
      mockRunV2Household.mock.calls.map(([args]) => (args as { household: unknown }).household)
    ).toEqual([US_SINGLE_PARENT, edited, US_SINGLE_PARENT]);
  });

  test('given a placement and a failed run then asking again for the same household places it as a re-run', async () => {
    // Given: the run places the household, then fails the first time
    const placeReport = vi.fn().mockResolvedValue(REPORT_RUN);
    let runs = 0;
    mockRunV2Household.mockImplementation(
      async (_args: unknown, options: V2HouseholdRunOptions) => {
        await options.placeReport?.(STORED_SINGLE_PARENT);
        runs += 1;
        if (runs === 1) {
          throw new V2HouseholdReportFailedError('The household function failed.');
        }
        return V2_RUN;
      }
    );
    const { result } = renderPlacingHook(placeReport);
    act(() => result.current.request(US_SINGLE_PARENT));
    await waitFor(() => expect(result.current.failed).toBe(true));

    // When
    act(() => result.current.request(US_SINGLE_PARENT));

    // Then
    await waitFor(() => expect(result.current.result).toEqual(V2_RUN));
    expect(placeReport.mock.calls).toEqual([
      [STORED_SINGLE_PARENT, { rerun: false, variables: TAB_VARIABLES }],
      [STORED_SINGLE_PARENT, { rerun: true, variables: TAB_VARIABLES }],
    ]);
  });
});

describe('useRequestedHouseholdRun with a placement, after a failure that is not a failed run', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHouseholdAsSent.mockImplementation((household: unknown) => household);
  });

  test('given a request that failed without its household report run failing then asking again for the same household is not a re-run', async () => {
    // Given: the run places the household, then the API fails the first time
    const placeReport = vi.fn().mockResolvedValue(REPORT_RUN);
    let runs = 0;
    mockRunV2Household.mockImplementation(
      async (_args: unknown, options: V2HouseholdRunOptions) => {
        await options.placeReport?.(STORED_SINGLE_PARENT);
        runs += 1;
        if (runs === 1) {
          throw new Error('Internal server error');
        }
        return V2_RUN;
      }
    );
    const { result } = renderPlacingHook(placeReport);
    act(() => result.current.request(US_SINGLE_PARENT));
    await waitFor(() => expect(result.current.failed).toBe(true));

    // When
    act(() => result.current.request(US_SINGLE_PARENT));

    // Then
    await waitFor(() => expect(result.current.result).toEqual(V2_RUN));
    expect(placeReport.mock.calls).toEqual([
      [STORED_SINGLE_PARENT, { rerun: false, variables: TAB_VARIABLES }],
      [STORED_SINGLE_PARENT, { rerun: false, variables: TAB_VARIABLES }],
    ]);
  });
});

/** The hook for current law against a reform, placing each household's report as a saved report's owner does. */
function renderPlacingHook(placeReport: (...args: never[]) => unknown) {
  return renderHook(
    () =>
      useRequestedHouseholdRun({
        year: V2_CODEC_YEAR,
        baselinePolicyId: String(TEST_CURRENT_LAW_ID),
        reformPolicyId: V2_REFORM_POLICY_ID,
        placeReport: placeReport as Parameters<typeof useRequestedHouseholdRun>[0]['placeReport'],
      }),
    { wrapper: wrapperWith(testQueryClient()) }
  );
}
