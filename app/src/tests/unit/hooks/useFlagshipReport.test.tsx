import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { CountryProvider } from '@/contexts/CountryContext';
import { useFlagshipReport } from '@/hooks/useFlagshipReport';
import { policyKeys, reportKeys } from '@/libs/queryKeys';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  checkedNonGovPolicy,
  removedParameterWithInvalidRange,
} from '@/tests/fixtures/adapters/PolicyAdapterMocks';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  BASELINE_SIMULATION_ID,
  EXISTING_REPORT_ID,
  EXISTING_REPORT_METADATA,
  MISSING_REPORT_ID,
  nationwideSimulationMetadata,
  POLICY_UNAVAILABLE_ERROR,
  REFORM_SIMULATION_ID,
  REPORT_NOT_FOUND_ERROR,
  REPORT_UNAVAILABLE_ERROR,
  SIMULATION_UNAVAILABLE_ERROR,
} from '@/tests/fixtures/hooks/useFlagshipReportMocks';
import {
  REMOVED_US_PARAMETER,
  v1PolicyContent,
} from '@/tests/fixtures/libs/flagship/missingParametersMocks';

const mockFetchReportById = vi.fn();
const mockFetchSimulationById = vi.fn();
const mockFetchPolicyById = vi.fn();

vi.mock('@/api/report', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/report')>()),
  fetchReportById: (...args: unknown[]) => mockFetchReportById(...args),
}));

vi.mock('@/api/simulation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/simulation')>()),
  fetchSimulationById: (...args: unknown[]) => mockFetchSimulationById(...args),
}));

vi.mock('@/api/policy', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/policy')>()),
  fetchPolicyById: (...args: unknown[]) => mockFetchPolicyById(...args),
}));

// Old association links are not under test here.
vi.mock('@/hooks/useUserReports', () => ({
  useUserReportById: () => ({ report: undefined, simulations: [], policies: [], isLoading: false }),
}));

function renderReportHook(id: string, queryClient = noRetryClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <CountryProvider value="us">{children}</CountryProvider>
      </QueryClientProvider>
    </Provider>
  );
  return { queryClient, ...renderHook(() => useFlagshipReport(id), { wrapper }) };
}

/** No retry delay: a failed request that retries settles at once. */
function noRetryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
}

describe('useFlagshipReport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchPolicyById.mockReset();
    store.dispatch(clearMetadata());
    mockFetchReportById.mockResolvedValue(EXISTING_REPORT_METADATA);
    mockFetchSimulationById.mockImplementation(async (_country: string, id: string) =>
      nationwideSimulationMetadata(id, id === BASELINE_SIMULATION_ID ? '2' : '98557')
    );
  });

  test('given an API-checked reform then the report does not wait for metadata', async () => {
    // Given: v1's metadata has not loaded (beforeEach clears it).
    mockFetchPolicyById.mockImplementation(async (_country: string, id: string) =>
      id === '98557' ? { ...checkedNonGovPolicy, id } : v1PolicyContent({})
    );

    // When
    const { result } = renderReportHook(EXISTING_REPORT_ID);

    // Then: the missing-parameter check reads each policy at once, but on
    // the v1 routes a policy is parsed only once the whole metadata is in,
    // and the report does not wait for that.
    await waitFor(() => expect(result.current.policiesChecked).toBe(true));
    expect(mockFetchPolicyById).toHaveBeenCalledTimes(2);
    expect(result.current.simulations).toHaveLength(2);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.policies).toEqual([]);
  });

  test('given a checked non-gov change then parsing it does not block the report', async () => {
    seedDeductionMetadata();
    mockFetchPolicyById.mockImplementation(async (_country: string, id: string) =>
      id === '98557' ? { ...checkedNonGovPolicy, id } : { id, ...v1PolicyContent({}, []) }
    );

    const { result } = renderReportHook(EXISTING_REPORT_ID);

    await waitFor(() => expect(result.current.policies).toHaveLength(2));
    expect(result.current.policiesChecked).toBe(true);
    expect(result.current.missingParameters).toEqual([]);
  });

  test('given an earlier local warning then the current API list takes precedence', async () => {
    const client = noRetryClient();
    client.setQueryData(policyKeys.byId('98557'), {
      id: '98557',
      missingParameters: [REMOVED_US_PARAMETER],
    });
    mockFetchPolicyById.mockImplementation(async (_country: string, id: string) =>
      id === '98557'
        ? v1PolicyContent({ [REMOVED_US_PARAMETER]: { '2026-01-01.2100-12-31': 0 } }, [])
        : v1PolicyContent({}, [])
    );

    const { result } = renderReportHook(EXISTING_REPORT_ID, client);

    await waitFor(() => expect(result.current.policiesChecked).toBe(true));
    expect(result.current.missingParameters).toEqual([]);
  });

  test('given an unchecked reform that fails to parse then the check settles without retries', async () => {
    seedDeductionMetadata();
    mockFetchPolicyById.mockImplementation(async (_country: string, id: string) =>
      id === '98557'
        ? { ...removedParameterWithInvalidRange, id }
        : { id, ...v1PolicyContent({}, []) }
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: 3, retryDelay: 10_000 } },
    });

    const { result } = renderReportHook(EXISTING_REPORT_ID, client);

    await waitFor(() => expect(result.current.policiesChecked).toBe(true));
    expect(result.current.failedPolicyIds).toEqual(['98557']);
    expect(result.current.isLoading).toBe(false);
  });

  test('given a link to a report then it loads with no error', async () => {
    const { result } = renderReportHook(EXISTING_REPORT_ID);

    await waitFor(() => expect(result.current.simulations).toHaveLength(2));
    expect(result.current.error).toBeNull();
    expect(result.current.notFound).toBe(false);
  });

  test('given a link that names no report then it is not found, asked for once', async () => {
    // Given
    mockFetchReportById.mockRejectedValue(REPORT_NOT_FOUND_ERROR);

    // When
    const { result } = renderReportHook(MISSING_REPORT_ID);

    // Then
    await waitFor(() => expect(result.current.notFound).toBe(true));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe(REPORT_NOT_FOUND_ERROR);
    expect(mockFetchReportById).toHaveBeenCalledTimes(1);
  });

  test('given the report is in then a refetch that fails is not a failed load', async () => {
    // Given
    const { result, rerender, queryClient } = renderReportHook(EXISTING_REPORT_ID);
    await waitFor(() => expect(result.current.simulations).toHaveLength(2));
    mockFetchReportById.mockRejectedValue(REPORT_UNAVAILABLE_ERROR);

    // When — e.g. the reader comes back to the tab while the run goes on
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: reportKeys.byId(EXISTING_REPORT_ID) });
    });
    // A render after the refetch reads the query as it now stands.
    rerender();

    // Then
    expect(queryClient.getQueryState(reportKeys.byId(EXISTING_REPORT_ID))?.error).toBe(
      REPORT_UNAVAILABLE_ERROR
    );
    expect(result.current.error).toBeNull();
    expect(result.current.report).toBeDefined();
  });

  test('given the report is in then a refetch that finds nothing does not make it not found', async () => {
    // Given
    const { result, rerender, queryClient } = renderReportHook(EXISTING_REPORT_ID);
    await waitFor(() => expect(result.current.simulations).toHaveLength(2));
    mockFetchReportById.mockRejectedValue(REPORT_NOT_FOUND_ERROR);

    // When
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: reportKeys.byId(EXISTING_REPORT_ID) });
    });
    rerender();

    // Then
    expect(queryClient.getQueryState(reportKeys.byId(EXISTING_REPORT_ID))?.error).toBe(
      REPORT_NOT_FOUND_ERROR
    );
    expect(result.current.notFound).toBe(false);
    expect(result.current.error).toBeNull();
  });

  test('given a simulation fails to load then the error says so, and the report is found', async () => {
    // Given
    mockFetchSimulationById.mockImplementation(async (_country: string, id: string) => {
      if (id === REFORM_SIMULATION_ID) {
        throw SIMULATION_UNAVAILABLE_ERROR;
      }
      return nationwideSimulationMetadata(id, '2');
    });

    // When
    const { result } = renderReportHook(EXISTING_REPORT_ID);

    // Then
    await waitFor(() => expect(result.current.error).toBe(SIMULATION_UNAVAILABLE_ERROR));
    expect(result.current.notFound).toBe(false);
    expect(result.current.isLoading).toBe(false);
  });

  test('given a policy fails to load then the run is not held up by it', async () => {
    // Given: policies load once the model's metadata is in.
    seedDeductionMetadata();
    mockFetchPolicyById.mockRejectedValue(POLICY_UNAVAILABLE_ERROR);

    // When
    const { result } = renderReportHook(EXISTING_REPORT_ID);

    // Then
    await waitFor(() => expect(mockFetchPolicyById).toHaveBeenCalled());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.simulations).toHaveLength(2);
    expect(result.current.error).toBeNull();
    // Each failed policy is named, so a missing baseline reads as unknown.
    await waitFor(() => expect(result.current.failedPolicyIds).toEqual(['2', '98557']));
  });

  test('given a policy that sets parameters the model no longer has then the report names them, without waiting for the metadata', async () => {
    // Given: no parameter metadata loaded; the reform policy (98557) sets a removed parameter
    mockFetchPolicyById.mockImplementation(async (_country: string, policyId: string) =>
      policyId === '98557'
        ? v1PolicyContent({ [REMOVED_US_PARAMETER]: { '2026-01-01.2100-12-31': 0 } }, [
            REMOVED_US_PARAMETER,
          ])
        : v1PolicyContent({}, [])
    );

    // When
    const { result } = renderReportHook(EXISTING_REPORT_ID);

    // Then
    await waitFor(() => expect(result.current.policiesChecked).toBe(true));
    expect(result.current.missingParameters).toEqual([REMOVED_US_PARAMETER]);
  });

  test('given policies read without a missing-parameter list then nothing is missing', async () => {
    // Given: an API that does not report the field
    mockFetchPolicyById.mockResolvedValue(v1PolicyContent({}));

    // When
    const { result } = renderReportHook(EXISTING_REPORT_ID);

    // Then
    expect(result.current.policiesChecked).toBe(false);
    await waitFor(() => expect(result.current.policiesChecked).toBe(true));
    expect(result.current.missingParameters).toEqual([]);
  });

  test('given a policy that cannot be read then its check settles with nothing missing', async () => {
    // Given
    mockFetchPolicyById.mockRejectedValue(POLICY_UNAVAILABLE_ERROR);

    // When
    const { result } = renderReportHook(EXISTING_REPORT_ID);

    // Then
    await waitFor(() => expect(result.current.policiesChecked).toBe(true));
    expect(result.current.missingParameters).toEqual([]);
  });

  test('given a policy that cannot be read then the check settles without waiting for retries', async () => {
    // Given: the calculator's client, which retries failed queries by default
    mockFetchPolicyById.mockRejectedValue(POLICY_UNAVAILABLE_ERROR);

    // When
    const { result } = renderReportHook(EXISTING_REPORT_ID, new QueryClient());

    // Then: settled well before the default back-off (1 s, 2 s, 4 s) would allow
    await waitFor(() => expect(result.current.policiesChecked).toBe(true), { timeout: 500 });
    expect(result.current.missingParameters).toEqual([]);
  });

  test('given the parameter metadata is ready then each policy is asked for once', async () => {
    // Given
    seedDeductionMetadata();
    mockFetchPolicyById.mockImplementation(async (_country: string, policyId: string) => ({
      id: policyId,
      country_id: 'us',
      label: null,
      api_version: '2.2.1',
      policy_json: {},
      policy_hash: `hash-${policyId}`,
    }));

    // When
    const { result } = renderReportHook(EXISTING_REPORT_ID);

    // Then
    await waitFor(() => expect(result.current.policies).toHaveLength(2));
    expect(mockFetchPolicyById).toHaveBeenCalledTimes(2);
  });

  test('given policies whose missing-parameter list is null then nothing is missing', async () => {
    // Given: an API that could not check
    mockFetchPolicyById.mockResolvedValue(v1PolicyContent({}, null));

    // When
    const { result } = renderReportHook(EXISTING_REPORT_ID);

    // Then
    await waitFor(() => expect(result.current.policiesChecked).toBe(true));
    expect(result.current.missingParameters).toEqual([]);
  });

  test('given a policy that could not be read then asking for it again keeps the check settled', async () => {
    // Given: the metadata is ready, so the policy details ask for the same policy too
    seedDeductionMetadata();
    mockFetchPolicyById.mockRejectedValue(POLICY_UNAVAILABLE_ERROR);
    const { result, queryClient } = renderReportHook(EXISTING_REPORT_ID);
    await waitFor(() => expect(result.current.policiesChecked).toBe(true));
    mockFetchPolicyById.mockReturnValue(new Promise(() => {}));
    const readsBefore = mockFetchPolicyById.mock.calls.length;

    // When: the failed policy is asked for again (a refetch on focus, for example)
    await act(async () => {
      void queryClient.refetchQueries({ queryKey: ['v1-policy'] });
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    // Then: the request is out again, and the check stays settled meanwhile
    expect(mockFetchPolicyById.mock.calls.length).toBeGreaterThan(readsBefore);
    expect(result.current.policiesChecked).toBe(true);
  });

  test('given a failed simulation then retry asks for it again and the error clears', async () => {
    // Given
    mockFetchSimulationById.mockImplementation(async (_country: string, id: string) => {
      if (id === REFORM_SIMULATION_ID) {
        throw SIMULATION_UNAVAILABLE_ERROR;
      }
      return nationwideSimulationMetadata(id, '2');
    });
    const { result } = renderReportHook(EXISTING_REPORT_ID);
    await waitFor(() => expect(result.current.error).not.toBeNull());
    mockFetchSimulationById.mockImplementation(async (_country: string, id: string) =>
      nationwideSimulationMetadata(id, id === BASELINE_SIMULATION_ID ? '2' : '98557')
    );

    // When
    await act(async () => {
      await result.current.retry();
    });

    // Then
    await waitFor(() => expect(result.current.error).toBeNull());
    expect(result.current.simulations).toHaveLength(2);
    // Only the failed simulation is asked for again.
    expect(
      mockFetchSimulationById.mock.calls.filter(([, id]) => id === BASELINE_SIMULATION_ID)
    ).toHaveLength(1);
  });
});
