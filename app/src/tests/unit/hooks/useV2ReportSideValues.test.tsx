import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import { useV2ReportSideValues } from '@/hooks/useV2ReportSideValues';
import { v2DynamicKey, v2PolicyKey } from '@/libs/queryKeys';
import { US_INCOME_ELASTICITY } from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_REFORM_POLICY_ID,
  v2ErrorBody,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_DYNAMIC_ID, v2DynamicItem } from '@/tests/fixtures/api/savedDynamicMocks';
import {
  CTC_AMOUNT,
  V2_REFORM_POLICY,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';

const POLICY_PATH = `/v2/policies/${V2_REFORM_POLICY_ID}`;
const DYNAMIC_PATH = `/v2/dynamics/${V2_DYNAMIC_ID}`;

const CURRENT_LAW_SIDE = { policy_id: V2_CURRENT_LAW_POLICY_ID, dynamic_id: null };
const REFORM_SIDE = { policy_id: V2_REFORM_POLICY_ID, dynamic_id: V2_DYNAMIC_ID };

function renderSideValues(
  baselineSimulation: typeof CURRENT_LAW_SIDE | null | undefined,
  reformSimulation: typeof REFORM_SIDE | typeof CURRENT_LAW_SIDE | null | undefined,
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
) {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => useV2ReportSideValues('us', baselineSimulation, reformSimulation), {
    wrapper,
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useV2ReportSideValues', () => {
  test('given current law and no dynamic then both sides are empty, and nothing is read', async () => {
    // Given
    const fetchStub = stubPublicApiFetch();

    // When
    const { result } = renderSideValues(CURRENT_LAW_SIDE, CURRENT_LAW_SIDE);

    // Then
    expect(result.current).toEqual({
      status: 'ready',
      baseline: { policy: {}, dynamic: {} },
      reform: { policy: {}, dynamic: {} },
    });
    expect(fetchStub).not.toHaveBeenCalled();
  });

  test('given a report not yet read then it waits for it', () => {
    // Given
    stubPublicApiFetch();

    // When
    const { result } = renderSideValues(undefined, undefined);

    // Then
    expect(result.current).toEqual({ status: 'loading' });
  });

  test("given a reform with a policy and a dynamic then each is read under the page's query keys, with the service's periods", async () => {
    // Given
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    stubPublicApiFetch({
      [POLICY_PATH]: () => jsonResponse(v2ItemEnvelope(V2_REFORM_POLICY)),
      [DYNAMIC_PATH]: () => jsonResponse(v2ItemEnvelope(v2DynamicItem())),
    });

    // When
    const { result } = renderSideValues(CURRENT_LAW_SIDE, REFORM_SIDE, queryClient);

    // Then
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current).toEqual({
      status: 'ready',
      baseline: { policy: {}, dynamic: {} },
      reform: {
        policy: { [CTC_AMOUNT]: { '2026-01-01.2200-12-31': 2500 } },
        dynamic: { [US_INCOME_ELASTICITY]: { '2026-01-01.2100-12-31': -0.05 } },
      },
    });
    expect(queryClient.getQueryData(v2PolicyKey('us', V2_REFORM_POLICY_ID))).toBeDefined();
    expect(queryClient.getQueryData(v2DynamicKey('us', V2_DYNAMIC_ID))).toBeDefined();
  });

  test('given a policy already read by the page then it is not read again', async () => {
    // Given
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(v2PolicyKey('us', V2_REFORM_POLICY_ID), V2_REFORM_POLICY);
    const fetchStub = stubPublicApiFetch();

    // When
    const { result } = renderSideValues(
      CURRENT_LAW_SIDE,
      { policy_id: V2_REFORM_POLICY_ID, dynamic_id: null },
      queryClient
    );

    // Then
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(requestsTo(fetchStub, POLICY_PATH)).toHaveLength(0);
  });

  test('given a dynamic that cannot be read then it says so, and trying again reads it again', async () => {
    // Given
    let dynamicReadable = false;
    const fetchStub = stubPublicApiFetch({
      [POLICY_PATH]: () => jsonResponse(v2ItemEnvelope(V2_REFORM_POLICY)),
      [DYNAMIC_PATH]: () =>
        dynamicReadable
          ? jsonResponse(v2ItemEnvelope(v2DynamicItem()))
          : jsonResponse(v2ErrorBody('Unavailable'), 503),
    });
    const { result } = renderSideValues(CURRENT_LAW_SIDE, REFORM_SIDE);
    await waitFor(() => expect(result.current.status).toBe('error'));

    // When
    dynamicReadable = true;
    await act(async () => {
      if (result.current.status === 'error') {
        await result.current.retry();
      }
    });

    // Then
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(requestsTo(fetchStub, DYNAMIC_PATH)).toHaveLength(2);
    expect(requestsTo(fetchStub, POLICY_PATH)).toHaveLength(1);
  });
});
