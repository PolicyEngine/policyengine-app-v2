import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CURRENT_YEAR } from '@/constants';
import { billRegion, useBillEconomy } from '@/hooks/useBillEconomy';
import { SocietyWideCalcStrategy } from '@/libs/calculations/economy/SocietyWideCalcStrategy';
import { NETWORK_ERROR_MESSAGE } from '@/tests/fixtures/libs/calculations/strategyFixtures';
import {
  hideBrowserTab,
  restoreBrowserTabTracking,
} from '@/tests/fixtures/libs/queries/browserTabMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const { mockCreatePolicy, mockFetchSocietyWide } = vi.hoisted(() => ({
  mockCreatePolicy: vi.fn(),
  mockFetchSocietyWide: vi.fn(),
}));

vi.mock('@/api/policy', () => ({ createPolicy: mockCreatePolicy }));
// The rest of the module is real: the strategy reads its error types to tell
// a failed request from a failed calculation.
vi.mock('@/api/societyWideCalculation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/societyWideCalculation')>()),
  fetchSocietyWideCalculation: mockFetchSocietyWide,
}));
vi.mock('@/hooks/useCurrentCountry', () => ({ useCurrentCountry: () => 'us' }));

const BILL = {
  id: 'ut-sb60',
  title: 'Utah SB60',
  state: 'UT',
  provisions: [{ path: 'gov.states.ut.tax.income.rate', value: 0.0445 }],
};

/** How often a bill's run still computing is checked on. */
const BILL_POLL_INTERVAL_MS = 2000;

/** A bill's run still computing, third in the queue. */
const BILL_RUN_COMPUTING = { status: 'computing', queue_position: 3, result: null };

function wrapper({ children }: { children: React.ReactNode }) {
  const store = configureStore({
    reducer: { metadata: () => ({ currentLawId: 2 }) },
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </Provider>
  );
}

describe('useBillEconomy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreatePolicy.mockResolvedValue({ result: { policy_id: '98557' } });
  });

  test('given a state bill then its reform is scored against current law on state data', async () => {
    const output = createMockSocietyWideOutput();
    mockFetchSocietyWide.mockResolvedValue({ status: 'ok', result: output });

    const { result } = renderHook(() => useBillEconomy(BILL), { wrapper });

    await waitFor(() => expect(result.current.status).toBe('complete'));
    expect(mockCreatePolicy).toHaveBeenCalledWith('us', {
      data: { 'gov.states.ut.tax.income.rate': { [`${CURRENT_YEAR}-01-01.2100-12-31`]: 0.0445 } },
    });
    // The policy carries only the changes; the bill's title is never sent.
    expect(mockCreatePolicy.mock.calls[0][1]).not.toHaveProperty('label');
    expect(mockFetchSocietyWide).toHaveBeenCalledWith('us', '98557', '2', {
      region: 'state/ut',
      time_period: CURRENT_YEAR,
    });
    expect(result.current.output).toBe(output);
    expect(result.current.reformPolicyId).toBe('98557');
    expect(result.current.baselinePolicyId).toBe('2');
  });

  test('given a bill from a later year then it runs in that year with its own dates', async () => {
    mockFetchSocietyWide.mockResolvedValue({ status: 'ok', result: createMockSocietyWideOutput() });
    const later = {
      ...BILL,
      provisions: [
        {
          path: 'gov.states.ut.tax.income.rate',
          value: 0.044,
          intervals: [{ startDate: '2027-01-01', endDate: '2100-12-31', value: 0.044 }],
        },
      ],
    };

    const { result } = renderHook(() => useBillEconomy(later), { wrapper });

    await waitFor(() => expect(result.current.status).toBe('complete'));
    // A 2027 change scored in 2026 would show an effect the bill does not have then.
    expect(mockCreatePolicy).toHaveBeenCalledWith('us', {
      data: { 'gov.states.ut.tax.income.rate': { '2027-01-01.2100-12-31': 0.044 } },
    });
    // The policy carries only the changes; the bill's title is never sent.
    expect(mockCreatePolicy.mock.calls[0][1]).not.toHaveProperty('label');
    expect(mockFetchSocietyWide).toHaveBeenCalledWith('us', '98557', '2', {
      region: 'state/ut',
      time_period: '2027',
    });
    expect(result.current.year).toBe('2027');
  });

  test('given the run is queued then it stays pending with the queue message', async () => {
    mockFetchSocietyWide.mockResolvedValue({
      status: 'computing',
      queue_position: 3,
      result: null,
    });

    const { result } = renderHook(() => useBillEconomy(BILL), { wrapper });

    await waitFor(() => expect(mockFetchSocietyWide).toHaveBeenCalled());
    await waitFor(() => expect(result.current.message).toMatch(/3/));
    expect(result.current.status).toBe('pending');
    expect(result.current.output).toBeNull();
  });

  test('given a state bill then the run asks for the region estimate', async () => {
    mockFetchSocietyWide.mockResolvedValue({ status: 'computing', result: null });
    const execute = vi.spyOn(SocietyWideCalcStrategy.prototype, 'execute');

    renderHook(() => useBillEconomy(BILL), { wrapper });

    await waitFor(() => expect(execute).toHaveBeenCalled());
    // A run's first request has no last status to give the strategy.
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({ region: 'state/ut', estimateByRegion: true }),
      expect.anything(),
      undefined
    );
    execute.mockRestore();
  });

  test('given the run fails then the error is reported', async () => {
    mockFetchSocietyWide.mockResolvedValue({ status: 'error', result: null, error: 'Worker lost' });

    const { result } = renderHook(() => useBillEconomy(BILL), { wrapper });

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.message).toBe('Worker lost');
  });

  test('given the request fails then only the API message is reported', async () => {
    mockFetchSocietyWide.mockRejectedValue(
      new Error(
        'Society-wide calculation failed (502): {"status": "error", "message": "Simulation failed", "result": null}'
      )
    );

    const { result } = renderHook(() => useBillEconomy(BILL), { wrapper });

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.message).toBe('Simulation failed');
  });

  test('given the policy cannot be created then the error is reported', async () => {
    mockCreatePolicy.mockRejectedValue(new Error('Failed to create policy'));

    const { result } = renderHook(() => useBillEconomy(BILL), { wrapper });

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(mockFetchSocietyWide).not.toHaveBeenCalled();
  });

  test('given the run failed then retrying runs it again', async () => {
    const output = createMockSocietyWideOutput();
    mockFetchSocietyWide
      .mockResolvedValueOnce({ status: 'error', result: null, error: 'Worker lost' })
      .mockResolvedValueOnce({ status: 'ok', result: output });

    const { result } = renderHook(() => useBillEconomy(BILL), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('error'));

    act(() => result.current.retry());

    await waitFor(() => expect(result.current.status).toBe('complete'));
    expect(result.current.output).toBe(output);
  });

  test('given the policy could not be created then retrying creates it again', async () => {
    mockCreatePolicy
      .mockRejectedValueOnce(new Error('Failed to create policy'))
      .mockResolvedValueOnce({ result: { policy_id: '98557' } });
    mockFetchSocietyWide.mockResolvedValue({ status: 'ok', result: createMockSocietyWideOutput() });

    const { result } = renderHook(() => useBillEconomy(BILL), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('error'));

    act(() => result.current.retry());

    await waitFor(() => expect(result.current.status).toBe('complete'));
    expect(mockCreatePolicy).toHaveBeenCalledTimes(2);
  });

  test('given the run is disabled then no policy is created and nothing runs', async () => {
    const { result } = renderHook(() => useBillEconomy(BILL, { enabled: false }), { wrapper });

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mockCreatePolicy).not.toHaveBeenCalled();
    expect(mockFetchSocietyWide).not.toHaveBeenCalled();
    expect(result.current.output).toBeNull();
  });

  describe('after a failed poll', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    test('given a poll fails while the run computes then it stays pending and is checked again', async () => {
      // Given
      mockFetchSocietyWide
        .mockResolvedValueOnce(BILL_RUN_COMPUTING)
        .mockRejectedValueOnce(new Error(NETWORK_ERROR_MESSAGE))
        .mockResolvedValue(BILL_RUN_COMPUTING);
      const { result } = renderHook(() => useBillEconomy(BILL), { wrapper });
      await waitFor(() => expect(mockFetchSocietyWide).toHaveBeenCalledTimes(1));

      // When
      await act(() => vi.advanceTimersByTimeAsync(BILL_POLL_INTERVAL_MS * 2));

      // Then
      expect(mockFetchSocietyWide).toHaveBeenCalledTimes(3);
      expect(result.current.status).toBe('pending');
    });
  });

  describe('the run’s start time', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    /** One query cache for the page opened, left and opened again. */
    function sharedCacheWrapper() {
      const store = configureStore({ reducer: { metadata: () => ({ currentLawId: 2 }) } });
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      return ({ children }: { children: React.ReactNode }) => (
        <Provider store={store}>
          <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        </Provider>
      );
    }

    test('given the page is left and opened again while the run computes then the run keeps its first start time', async () => {
      // Given
      mockFetchSocietyWide.mockResolvedValue(BILL_RUN_COMPUTING);
      const sharedCache = sharedCacheWrapper();
      const firstVisit = renderHook(() => useBillEconomy(BILL), { wrapper: sharedCache });
      await waitFor(() => expect(firstVisit.result.current.startedAt).toBeDefined());
      const firstStartedAt = firstVisit.result.current.startedAt;
      await act(() => vi.advanceTimersByTimeAsync(BILL_POLL_INTERVAL_MS / 2));
      firstVisit.unmount();

      // When
      const secondVisit = renderHook(() => useBillEconomy(BILL), { wrapper: sharedCache });
      await act(() => vi.advanceTimersByTimeAsync(BILL_POLL_INTERVAL_MS * 2));

      // Then
      expect(mockFetchSocietyWide.mock.calls.length).toBeGreaterThan(1);
      expect(secondVisit.result.current.startedAt).toBe(firstStartedAt);
    });
  });

  describe('while the tab is hidden', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      hideBrowserTab();
    });

    afterEach(() => {
      restoreBrowserTabTracking();
      vi.useRealTimers();
    });

    test('given the tab hidden while the run computes then it is still checked on', async () => {
      // Given
      mockFetchSocietyWide.mockResolvedValue({
        status: 'computing',
        queue_position: 3,
        result: null,
      });
      renderHook(() => useBillEconomy(BILL), { wrapper });
      await waitFor(() => expect(mockFetchSocietyWide).toHaveBeenCalledTimes(1));

      // When
      await act(() => vi.advanceTimersByTimeAsync(BILL_POLL_INTERVAL_MS * 2));

      // Then
      expect(mockFetchSocietyWide).toHaveBeenCalledTimes(3);
    });
  });
});

describe('billRegion', () => {
  test('given a state or federal bill then returns the region it is scored on', () => {
    expect(billRegion({ state: 'CA' }, 'us')).toBe('state/ca');
    expect(billRegion({}, 'us')).toBe('us');
  });
});
