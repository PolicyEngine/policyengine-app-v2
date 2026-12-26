import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Provider as ReduxProvider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { CountryProvider } from '@/contexts/CountryContext';
import { useSavedReportTransfer } from '@/hooks/useMissingParameterTransfers';
import type { V3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { REPORT_META_KEY } from '@/libs/flagship/runReport';
import { store } from '@/store';
import { US_INCOME_ELASTICITY } from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  failedModelAssumptions,
  loadedUsModelAssumptions,
  loadingModelAssumptions,
} from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import {
  REMOVED_US_PARAMETER,
  v1PolicyContent,
} from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import {
  KEPT_PARAMETER,
  KEPT_PROVISION,
  REMOVED_PROVISION,
} from '@/tests/fixtures/libs/flagship/missingParameterTransferMocks';
import { CPI_U_GROWTH } from '@/tests/fixtures/libs/flagship/reportGrowthSettingsMocks';

const mockRun = vi.fn();
const mockRerunSettings = vi.fn();
const mockFetchPolicyById = vi.fn();

/**
 * The model's dynamics as the hook reads them. App v3 loads them from API v2,
 * and the transfer refuses while they load. In these tests the real loader
 * has no model catalog version to ask for, so it would never finish: each
 * test starts with them loaded, unless it sets another state.
 */
const mockModelAssumptions = vi.hoisted(() => ({ current: null as V3ModelAssumptions | null }));
vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () => mockModelAssumptions.current,
}));

vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: mockRun, isRunning: false, error: null }),
}));

vi.mock('@/libs/flagship/reportRerun', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/reportRerun')>()),
  rerunSettings: (...args: unknown[]) => mockRerunSettings(...args),
}));

/** The saved report's v1 report: its baseline simulation runs current law, its reform the reform policy. */
const CURRENT_LAW_POLICY_ID = '2';
const REFORM_POLICY_ID = '77';

vi.mock('@/api/report', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/report')>()),
  fetchReportById: async () => ({ simulation_1_id: '101', simulation_2_id: '102', year: '2026' }),
}));

vi.mock('@/api/simulation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/simulation')>()),
  fetchSimulationById: async (_countryId: string, simulationId: string) => ({
    population_type: 'geography',
    population_id: 'us',
    policy_id: simulationId === '101' ? CURRENT_LAW_POLICY_ID : REFORM_POLICY_ID,
  }),
}));

vi.mock('@/api/policy', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/policy')>()),
  fetchPolicyById: (...args: unknown[]) => mockFetchPolicyById(...args),
}));

/**
 * A saved report whose reform changes a kept parameter and a removed one.
 * Saved before the stores dropped their copy of a report's changes, it
 * still carries one; the transfer reads the reform policy instead.
 */
const SAVED_REPORT = {
  id: 'lfr-saved1',
  countryId: 'us',
  apiReportId: '55',
  title: 'Bigger CTC',
  sourceNote: 'Hand-built',
  provisions: [KEPT_PROVISION, REMOVED_PROVISION],
  year: '2026',
  createdAt: '2026-10-14T09:00:00Z',
  reformId: 'rf-local1',
} as FlagshipReportRecord;

/** The run's changes as path and value pairs. */
const runChanges = () =>
  mockRun.mock.calls[0][2].map((provision: { path: string; value: unknown }) => [
    provision.path,
    provision.value,
  ]);

function renderTransfer() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ReduxProvider store={store}>
        <CountryProvider value="us">{children}</CountryProvider>
      </ReduxProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useSavedReportTransfer(), { wrapper });
}

describe('useSavedReportTransfer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockModelAssumptions.current = loadedUsModelAssumptions();
    mockRerunSettings.mockResolvedValue({ year: 2026 });
    mockRun.mockResolvedValue('56');
    mockFetchPolicyById.mockImplementation(async (_countryId: string, policyId: string) =>
      policyId === REFORM_POLICY_ID
        ? v1PolicyContent(
            {
              [KEPT_PARAMETER]: { '2026-01-01.2100-12-31': 3600 },
              [REMOVED_US_PARAMETER]: { '2026-01-01.2100-12-31': 0 },
            },
            [REMOVED_US_PARAMETER]
          )
        : v1PolicyContent({}, [])
    );
  });

  test("given a list without the reform policy's missing parameters then the transfer still leaves them out", async () => {
    // Given: the check the dialog opened from could not read the reform policy
    const { result } = renderTransfer();

    // When
    await act(async () => {
      await result.current
        .mutateAsync({
          report: SAVED_REPORT,
          missingParameters: [],
          title: 'Bigger CTC',
          sourceNote: 'Hand-built',
        })
        .catch(() => undefined);
    });

    // Then: the new run sets none of them
    expect(mockRun).toHaveBeenCalledTimes(1);
    expect(runChanges()).toEqual([[KEPT_PARAMETER, 3600]]);
  });

  test("given the report's reform policy then the transfer runs its changes, not the record's copy", async () => {
    // Given: the policy the report ran sets the kept parameter to 4,000; the copy says 3,600
    mockFetchPolicyById.mockImplementation(async (_countryId: string, policyId: string) =>
      policyId === REFORM_POLICY_ID
        ? v1PolicyContent(
            {
              [KEPT_PARAMETER]: { '2026-01-01.2100-12-31': 4000 },
              [REMOVED_US_PARAMETER]: { '2026-01-01.2100-12-31': 0 },
            },
            [REMOVED_US_PARAMETER]
          )
        : v1PolicyContent({}, [])
    );
    const { result } = renderTransfer();

    // When
    await act(async () => {
      await result.current
        .mutateAsync({
          report: SAVED_REPORT,
          missingParameters: [REMOVED_US_PARAMETER],
          title: 'Bigger CTC',
          sourceNote: 'Hand-built',
        })
        .catch(() => undefined);
    });

    // Then
    expect(mockRun).toHaveBeenCalledTimes(1);
    expect(runChanges()).toEqual([[KEPT_PARAMETER, 4000]]);
    expect(mockRun.mock.calls[0][2][0].intervals).toEqual([
      { startDate: '2026-01-01', endDate: '2100-12-31', value: 4000 },
    ]);
  });

  test("given the saved report's growth settings then the transfer runs its kept change indexed as it was", async () => {
    // Given: the saved report keeps how Build indexed both of its changes
    const { result } = renderTransfer();

    // When
    await act(async () => {
      await result.current
        .mutateAsync({
          report: {
            ...SAVED_REPORT,
            growthSettings: {
              [KEPT_PARAMETER]: CPI_U_GROWTH,
              [REMOVED_US_PARAMETER]: CPI_U_GROWTH,
            },
          },
          missingParameters: [REMOVED_US_PARAMETER],
          title: 'Bigger CTC',
          sourceNote: 'Hand-built',
        })
        .catch(() => undefined);
    });

    // Then: the run (and the saved report it repoints) keeps the kept change's settings
    expect(mockRun).toHaveBeenCalledTimes(1);
    expect(mockRun.mock.calls[0][2]).toEqual([
      expect.objectContaining({ path: KEPT_PARAMETER, ...CPI_U_GROWTH }),
    ]);
  });

  test('given a browser record without growth settings whose report details kept a copy of the changes then the transfer runs its kept change indexed as it was', async () => {
    // Given: a build that kept no settings rewrote the record without its
    // copy; the details under its link (its v1 report, 55) still hold it.
    localStorage.setItem(
      REPORT_META_KEY,
      JSON.stringify({
        [SAVED_REPORT.apiReportId as string]: {
          schemaVersion: 2,
          title: 'Bigger CTC',
          sourceNote: 'Hand-built',
          createdAt: '2026-10-14T09:00:00Z',
          provisions: [{ ...KEPT_PROVISION, ...CPI_U_GROWTH }, REMOVED_PROVISION],
        },
      })
    );
    const { result } = renderTransfer();

    // When
    await act(async () => {
      await result.current
        .mutateAsync({
          report: SAVED_REPORT,
          missingParameters: [REMOVED_US_PARAMETER],
          title: 'Bigger CTC',
          sourceNote: 'Hand-built',
        })
        .catch(() => undefined);
    });
    localStorage.removeItem(REPORT_META_KEY);

    // Then
    expect(mockRun).toHaveBeenCalledTimes(1);
    expect(mockRun.mock.calls[0][2]).toEqual([
      expect.objectContaining({ path: KEPT_PARAMETER, ...CPI_U_GROWTH }),
    ]);
  });

  test('given a policy of the report that cannot be read then nothing is transferred', async () => {
    // Given
    mockFetchPolicyById.mockRejectedValue(new Error(`Failed to fetch policy ${REFORM_POLICY_ID}`));
    const { result } = renderTransfer();

    // When
    await act(async () => {
      await result.current
        .mutateAsync({
          report: SAVED_REPORT,
          missingParameters: [REMOVED_US_PARAMETER],
          title: 'Bigger CTC',
          sourceNote: 'Hand-built',
        })
        .catch(() => undefined);
    });

    // Then
    await waitFor(() =>
      expect(result.current.error?.message).toBe('Could not transfer the report. Try again.')
    );
    expect(mockFetchPolicyById).toHaveBeenCalledWith('us', REFORM_POLICY_ID);
    expect(mockRun).not.toHaveBeenCalled();
  });

  describe('with a dynamic parameter in the policy, or dynamics not loaded', () => {
    /** The reform policy of a report run before dynamics had their own control: it sets one. */
    const policyWithDynamic = async (_countryId: string, policyId: string) =>
      policyId === REFORM_POLICY_ID
        ? v1PolicyContent(
            {
              [KEPT_PARAMETER]: { '2026-01-01.2100-12-31': 3600 },
              [REMOVED_US_PARAMETER]: { '2026-01-01.2100-12-31': 0 },
              [US_INCOME_ELASTICITY]: { '2026-01-01.2100-12-31': -0.1 },
            },
            [REMOVED_US_PARAMETER]
          )
        : v1PolicyContent({}, []);

    test("given a report whose reform policy sets a dynamic parameter then the transfer runs it as a dynamic, apart from the policy's changes", async () => {
      // Given
      mockModelAssumptions.current = loadedUsModelAssumptions();
      mockFetchPolicyById.mockImplementation(policyWithDynamic);
      const { result } = renderTransfer();

      // When
      await act(async () => {
        await result.current
          .mutateAsync({
            report: SAVED_REPORT,
            missingParameters: [REMOVED_US_PARAMETER],
            title: 'Bigger CTC',
            sourceNote: 'Hand-built',
          })
          .catch(() => undefined);
      });

      // Then
      expect(mockRun).toHaveBeenCalledTimes(1);
      expect(runChanges()).toEqual([[KEPT_PARAMETER, 3600]]);
      expect(mockRun.mock.calls[0][5].dynamics).toEqual([
        expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.1 }),
      ]);
    });

    test('given the dynamics category has not loaded then nothing is transferred', async () => {
      // Given: which of the policy's parameters are dynamic is not known yet.
      mockModelAssumptions.current = loadingModelAssumptions();
      mockFetchPolicyById.mockImplementation(policyWithDynamic);
      const { result } = renderTransfer();

      // When
      await act(async () => {
        await result.current
          .mutateAsync({
            report: SAVED_REPORT,
            missingParameters: [REMOVED_US_PARAMETER],
            title: 'Bigger CTC',
            sourceNote: 'Hand-built',
          })
          .catch(() => undefined);
      });

      // Then
      await waitFor(() =>
        expect(result.current.error?.message).toBe('Could not transfer the report. Try again.')
      );
      expect(mockRun).not.toHaveBeenCalled();
    });

    test("given the dynamics category failed to load then the transfer runs the policy's changes, as other runs do", async () => {
      // Given: a report whose reform policy sets no dynamic parameter.
      mockModelAssumptions.current = failedModelAssumptions();
      const { result } = renderTransfer();

      // When
      await act(async () => {
        await result.current
          .mutateAsync({
            report: SAVED_REPORT,
            missingParameters: [REMOVED_US_PARAMETER],
            title: 'Bigger CTC',
            sourceNote: 'Hand-built',
          })
          .catch(() => undefined);
      });

      // Then
      expect(mockRun).toHaveBeenCalledTimes(1);
      expect(runChanges()).toEqual([[KEPT_PARAMETER, 3600]]);
    });
  });
});
