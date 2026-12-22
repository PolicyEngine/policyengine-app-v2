import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import { useFlagshipHouseholdPolicies } from '@/hooks/useFlagshipHousehold';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { STANDARD_DEDUCTION_SINGLE } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { v2ItemEnvelope } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  API_V1_REFORM_POLICY_JSON,
  apiV1ReportHouseholdRoutes,
} from '@/tests/fixtures/components/flagship/report/apiV1ReportHouseholdMocks';
import {
  answerParameters,
  CURRENT_LAW_POLICY,
  CURRENT_LAW_POLICY_ID,
  failingOnce,
  HOUSEHOLD_REFORM_POLICY,
  HOUSEHOLD_REFORM_POLICY_ID,
  HOUSEHOLD_REFORM_POLICY_ITEM,
  householdPolicyRoutes,
  PARAMETERS_PATH,
  SAVED_BASELINE_POLICY,
  SAVED_BASELINE_POLICY_ID,
  v1PolicyPath,
  V2_CURRENT_LAW_POLICY,
  v2PolicyPath,
} from '@/tests/fixtures/hooks/useFlagshipHouseholdPoliciesMocks';
import {
  seedV2ModelCatalog,
  v3Wrapper,
  v3WrapperOnApiV2Report,
} from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  BASELINE_POLICY_ID,
  REFORM_POLICY_ID,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';
import {
  REMOVED_US_PARAMETER,
  v1PolicyContent,
} from '@/tests/fixtures/libs/flagship/missingParametersMocks';

/** App v3 on API v2's routes: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** The standalone household report's policies: current law and a reform. */
const REPORT_POLICY_IDS = [CURRENT_LAW_POLICY_ID, HOUSEHOLD_REFORM_POLICY_ID];

/** The hook on an API v2 report's page, whose policies are API v2 policies. */
function renderPolicies(policyIds: string[] = REPORT_POLICY_IDS, enabled = true) {
  return renderHook(() => useFlagshipHouseholdPolicies({ countryId: 'us', policyIds, enabled }), {
    wrapper: v3WrapperOnApiV2Report(),
  });
}

/**
 * The hook on an API v1 report's page (FlagshipReportPage), which provides
 * no ReportCalculationRoutesContext: its policies are API v1 policies.
 */
function renderApiV1ReportPolicies(policyIds: string[]) {
  return renderHook(
    () => useFlagshipHouseholdPolicies({ countryId: 'us', policyIds, enabled: true }),
    { wrapper: v3Wrapper() }
  );
}

describe('useFlagshipHouseholdPolicies with V3_API_ROUTES at v2', () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(async () => {
    fetchStub = stubPublicApiFetch(householdPolicyRoutes());
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    // Unmounted first: clearing the metadata changes current law's ID, which
    // a mounted hook would then ask for as a policy.
    cleanup();
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given current law and a reform saved as a /v2/policies record then the reform is read from /v2/policies with its dated values', async () => {
    // When
    const { result } = renderPolicies();

    // Then
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.policies).toEqual([CURRENT_LAW_POLICY, HOUSEHOLD_REFORM_POLICY]);
  });

  test("given current law and a reform then API v1's policy route is asked for neither", async () => {
    // When
    const { result } = renderPolicies();

    // Then
    await waitFor(() => expect(result.current.policies).toHaveLength(2));
    expect(requestsTo(fetchStub, v2PolicyPath(HOUSEHOLD_REFORM_POLICY_ID))).toHaveLength(1);
    expect([
      ...requestsTo(fetchStub, v1PolicyPath(CURRENT_LAW_POLICY_ID)),
      ...requestsTo(fetchStub, v1PolicyPath(HOUSEHOLD_REFORM_POLICY_ID)),
    ]).toEqual([]);
  });

  test('given the policies are read then the parameters they set are loaded from the catalog', async () => {
    // When
    const { result } = renderPolicies();

    // Then
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(store.getState().metadata.parameters[STANDARD_DEDUCTION_SINGLE]?.values).toBeDefined();
  });

  test('given a saved reform as the baseline then both policies are read from /v2/policies', async () => {
    // When
    const { result } = renderPolicies([SAVED_BASELINE_POLICY_ID, HOUSEHOLD_REFORM_POLICY_ID]);

    // Then
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.policies).toEqual([SAVED_BASELINE_POLICY, HOUSEHOLD_REFORM_POLICY]);
    expect(requestsTo(fetchStub, v2PolicyPath(SAVED_BASELINE_POLICY_ID))).toHaveLength(1);
    expect(requestsTo(fetchStub, v2PolicyPath(HOUSEHOLD_REFORM_POLICY_ID))).toHaveLength(1);
  });

  test('given current law named as the API v2 report pages name it then nothing is read for it', async () => {
    // When
    const { result } = renderPolicies([V2_CURRENT_LAW_POLICY_ID, HOUSEHOLD_REFORM_POLICY_ID]);

    // Then
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.policies).toEqual([V2_CURRENT_LAW_POLICY, HOUSEHOLD_REFORM_POLICY]);
    expect([
      ...requestsTo(fetchStub, v2PolicyPath(V2_CURRENT_LAW_POLICY_ID)),
      ...requestsTo(fetchStub, v1PolicyPath(V2_CURRENT_LAW_POLICY_ID)),
    ]).toEqual([]);
  });

  test('given a policy read that fails then it reports an error, and retry reads it again', async () => {
    // Given
    fetchStub = stubPublicApiFetch({
      ...householdPolicyRoutes(),
      [v2PolicyPath(HOUSEHOLD_REFORM_POLICY_ID)]: failingOnce(() =>
        jsonResponse(v2ItemEnvelope(HOUSEHOLD_REFORM_POLICY_ITEM))
      ),
    });
    const { result } = renderPolicies();
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.isLoading).toBe(false);

    // When
    await act(() => result.current.retry!());

    // Then
    await waitFor(() => expect(result.current.policies).toHaveLength(2));
    expect(result.current.error).toBeNull();
  });

  test('given the parameters a policy sets fail to load then it reports an error, and retry loads them', async () => {
    // Given
    fetchStub = stubPublicApiFetch({
      ...householdPolicyRoutes(),
      [PARAMETERS_PATH]: failingOnce(answerParameters),
    });
    const { result } = renderPolicies();
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.isLoading).toBe(false);

    // When
    await act(() => result.current.retry!());

    // Then
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(2);
  });

  test('given the policies are not asked for yet then nothing is read', async () => {
    // When
    const { result } = renderPolicies(REPORT_POLICY_IDS, false);

    // Then
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(requestsTo(fetchStub, v2PolicyPath(HOUSEHOLD_REFORM_POLICY_ID))).toEqual([]);
    expect(result.current.policies).toEqual([]);
  });

  test("given an API v1 report's policies then each is read from API v1, with the parameters it sets loaded from the catalog", async () => {
    // Given
    fetchStub = stubPublicApiFetch(apiV1ReportHouseholdRoutes());

    // When
    const { result } = renderApiV1ReportPolicies([BASELINE_POLICY_ID, REFORM_POLICY_ID]);

    // Then
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.policies.map(({ id, parameters }) => ({ id, parameters }))).toEqual([
      { id: BASELINE_POLICY_ID, parameters: [] },
      {
        id: REFORM_POLICY_ID,
        parameters: [
          {
            name: STANDARD_DEDUCTION_SINGLE,
            values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 20000 }],
          },
        ],
      },
    ]);
    expect(requestsTo(fetchStub, v2PolicyPath(REFORM_POLICY_ID))).toEqual([]);
  });

  test("given an API v1 report's policy that cannot be read then the error names it and trying again reads it", async () => {
    // Given
    const routes = apiV1ReportHouseholdRoutes();
    const path = v1PolicyPath(REFORM_POLICY_ID);
    fetchStub = stubPublicApiFetch({ ...routes, [path]: failingOnce(routes[path]) });
    const { result } = renderApiV1ReportPolicies([REFORM_POLICY_ID]);
    await waitFor(() =>
      expect(result.current.error?.message).toBe(`Could not load policy ${REFORM_POLICY_ID}`)
    );

    // When
    await act(() => result.current.retry!());

    // Then
    await waitFor(() => expect(result.current.policies).toHaveLength(1));
    expect(result.current.error).toBeNull();
  });

  test("given an API v1 report's policy that sets a parameter the catalog lacks then it is withheld and the error names both, with nothing to try again", async () => {
    // Given
    fetchStub = stubPublicApiFetch({
      ...apiV1ReportHouseholdRoutes(),
      [v1PolicyPath(REFORM_POLICY_ID)]: () =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: {
            id: Number(REFORM_POLICY_ID),
            country_id: 'us',
            ...v1PolicyContent({
              ...API_V1_REFORM_POLICY_JSON,
              [REMOVED_US_PARAMETER]: { '2026-01-01.2100-12-31': 5000 },
            }),
          },
        }),
    });

    // When
    const { result } = renderApiV1ReportPolicies([BASELINE_POLICY_ID, REFORM_POLICY_ID]);

    // Then: a household's variation sends the policy, which the model would refuse
    await waitFor(() =>
      expect(result.current.error?.message).toBe(
        `Policy ${REFORM_POLICY_ID} sets parameters the model no longer has: ${REMOVED_US_PARAMETER}`
      )
    );
    expect(result.current.policies.map(({ id }) => id)).toEqual([BASELINE_POLICY_ID]);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.retry).toBeUndefined();
  });
});
