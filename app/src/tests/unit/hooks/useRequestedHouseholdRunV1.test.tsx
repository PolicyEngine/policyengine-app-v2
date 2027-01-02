import type { ReactNode } from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@test-utils';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useRequestedHouseholdRun } from '@/hooks/useFlagshipHousehold';
import metadataReducer from '@/reducers/metadataReducer';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  BASELINE_POLICY_ID,
  CREATED_HOUSEHOLD_ID,
  REFORM_POLICY_ID,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';
import {
  STORED_V2_HOUSEHOLD_ID,
  US_SINGLE_PARENT,
  US_SINGLE_PARENT_WITH_ZERO_TRACT,
  V2_CODEC_YEAR,
  ZERO_TRACT_REFUSED_MESSAGE,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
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

const V1_RUN = { householdId: String(CREATED_HOUSEHOLD_ID) };

function wrapper({ children }: { children: ReactNode }) {
  const store = configureStore({ reducer: { metadata: metadataReducer } });
  return (
    <Provider store={store}>
      <QueryClientProvider client={testQueryClient()}>{children}</QueryClientProvider>
    </Provider>
  );
}

describe('useRequestedHouseholdRun before v3 moves to the v2 routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRunV1Household.mockResolvedValue(V1_RUN);
  });

  test('given a requested household then it runs on the v1 household routes, as today', async () => {
    // Given
    const { result } = renderHook(
      () =>
        useRequestedHouseholdRun({
          year: V2_CODEC_YEAR,
          baselinePolicyId: BASELINE_POLICY_ID,
          reformPolicyId: REFORM_POLICY_ID,
        }),
      { wrapper }
    );

    // When
    act(() => result.current.request(US_SINGLE_PARENT));

    // Then
    await waitFor(() => expect(result.current.result).toEqual(V1_RUN));
    expect(mockRunV1Household).toHaveBeenCalledWith(
      expect.objectContaining({
        year: V2_CODEC_YEAR,
        payload: US_SINGLE_PARENT.toV1CreationPayload(),
        baselinePolicyId: BASELINE_POLICY_ID,
        reformPolicyId: REFORM_POLICY_ID,
      })
    );
    expect(mockRunV2Household).not.toHaveBeenCalled();
  });

  test('given a stored report and a tract GEOID of 0 then the household is refused, as API v1 would be sent it', () => {
    // Given
    const { result } = renderHook(
      () =>
        useRequestedHouseholdRun({
          year: V2_CODEC_YEAR,
          baselinePolicyId: BASELINE_POLICY_ID,
          reformPolicyId: REFORM_POLICY_ID,
        }),
      { wrapper }
    );

    // When
    act(() => {
      result.current.request(US_SINGLE_PARENT_WITH_ZERO_TRACT, {
        reportId: 'report-uuid',
        runId: 'run-uuid',
        householdId: STORED_V2_HOUSEHOLD_ID,
      });
    });

    // Then
    expect(result.current.error?.message).toBe(ZERO_TRACT_REFUSED_MESSAGE);
    expect(result.current.requested).toBeNull();
    expect(mockRunV1Household).not.toHaveBeenCalled();
  });
});
