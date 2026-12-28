import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { useV2ReportPolicies } from '@/hooks/useV2ReportPolicies';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { V2_REFORM_POLICY_ID, v2ItemEnvelope } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  CPI_INDEXING,
  INDEXED_PARAMETERS,
  STANDARD_DEDUCTION_PATH,
} from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';
import { V2_REFORM_POLICY } from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';

/** The reform's policy as API v2 stores one change that has an `indexing`. */
const policyIndexedWith = (indexing: unknown) => ({
  ...V2_REFORM_POLICY,
  parameter_values: [
    {
      ...V2_REFORM_POLICY.parameter_values[0],
      parameter_name: STANDARD_DEDUCTION_PATH,
      value: 18000,
      start_date: '2026-01-01T00:00:00Z',
      end_date: null,
      indexing,
    },
  ],
});

function renderPolicies(indexing: unknown) {
  const fetchStub = stubPublicApiFetch({
    [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () =>
      jsonResponse(v2ItemEnvelope(policyIndexedWith(indexing))),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rendered = renderHook(() => useV2ReportPolicies('us', [V2_REFORM_POLICY_ID]), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
  return { ...rendered, fetchStub };
}

describe('useV2ReportPolicies with an indexed change', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given an indexed value then the policy has one change with its indexing', async () => {
    // When
    const { result } = renderPolicies(CPI_INDEXING);

    // Then
    await waitFor(() => expect(result.current.policies).toHaveLength(1));
    expect(result.current.policies[0].parameters).toEqual(INDEXED_PARAMETERS);
    expect(result.current.failedPolicyIds).toEqual([]);
  });

  test('given a change in an unknown form then the policy is listed as failed, and the page still draws', async () => {
    // When
    const { result, fetchStub } = renderPolicies({ grow_from: 'previous_value' });

    // Then
    await waitFor(() => expect(result.current.failedPolicyIds).toEqual([V2_REFORM_POLICY_ID]));
    expect(result.current.policies).toEqual([]);

    // When: "Try again"
    await act(async () => {
      await result.current.retry();
    });

    // Then
    expect(requestsTo(fetchStub, `/v2/policies/${V2_REFORM_POLICY_ID}`)).toHaveLength(2);
  });
});
