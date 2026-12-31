import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@test-utils';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useV2ReportDynamic } from '@/hooks/useV2ReportDynamic';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import { useV3Policies } from '@/hooks/useV3Policies';
import { fetchV1Policy } from '@/libs/flagship/policyChecks';
import { store } from '@/store';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { v2ItemEnvelope } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_DYNAMIC_ID, v2DynamicItem } from '@/tests/fixtures/api/savedDynamicMocks';
import {
  CPI_U_PATH,
  INDEXED_POLICY_JSON,
  STANDARD_DEDUCTION_PATH,
} from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';

vi.mock('@/hooks/useV3Parameters', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Parameters')>()),
  useEnsureV3Parameters: vi.fn(() => ({ status: 'loading', waiting: true, retry: vi.fn() })),
}));

vi.mock('@/hooks/useV3ModelAssumptions', () => ({
  useV3ModelAssumptions: () => ({ catalog: { parameters: {} }, status: 'ready', retry: vi.fn() }),
}));

vi.mock('@/libs/flagship/policyChecks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/policyChecks')>()),
  fetchV1Policy: vi.fn(),
}));

const V1_POLICY_ID = '95762';

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </Provider>
  );
}

describe('hooks that read stored policy values', () => {
  beforeEach(() => {
    vi.mocked(useEnsureV3Parameters).mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a dynamic with a value in an unknown form then it could not be read, and the page still draws', async () => {
    // Given
    const dynamic = v2DynamicItem();
    const unreadable = {
      ...dynamic,
      parameter_values: dynamic.parameter_values.map((stored) => ({
        ...stored,
        indexing: { grow_from: 'previous_value' },
      })),
    };
    const fetchStub = stubPublicApiFetch({
      [`/v2/dynamics/${V2_DYNAMIC_ID}`]: () => jsonResponse(v2ItemEnvelope(unreadable)),
    });

    // When
    const { result } = renderHook(() => useV2ReportDynamic('us', V2_DYNAMIC_ID, '2026'), {
      wrapper,
    });

    // Then
    await waitFor(() => expect(result.current).toMatchObject({ status: 'error', dynamics: [] }));

    // When: "Try again"
    await act(async () => {
      await (result.current as Extract<typeof result.current, { status: 'error' }>).retry();
    });

    // Then
    expect(requestsTo(fetchStub, `/v2/dynamics/${V2_DYNAMIC_ID}`)).toHaveLength(2);
  });

  test('given an API v1 policy with an indexed change then the index is loaded with its parameter', async () => {
    // Given
    vi.mocked(fetchV1Policy).mockResolvedValue({
      id: V1_POLICY_ID,
      country_id: 'us',
      api_version: '1',
      policy_json: INDEXED_POLICY_JSON,
      policy_hash: '',
    });

    // When
    renderHook(() => useV3Policies('us', [V1_POLICY_ID], true), { wrapper });

    // Then
    await waitFor(() =>
      expect(useEnsureV3Parameters).toHaveBeenLastCalledWith([CPI_U_PATH, STANDARD_DEDUCTION_PATH])
    );
  });
});
