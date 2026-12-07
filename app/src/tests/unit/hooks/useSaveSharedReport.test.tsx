import React from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { LocalStorageReportStore } from '@/api/reportAssociation';
import { useSaveSharedReport } from '@/hooks/useSaveSharedReport';
import {
  createMockMutation,
  createMockReportStore,
  CURRENT_LAW_ID,
  MOCK_EXISTING_USER_REPORT,
  MOCK_SAVE_SHARE_DATA,
  MOCK_SAVED_USER_HOUSEHOLD,
  MOCK_SAVED_USER_POLICY,
  MOCK_SAVED_USER_REPORT,
  MOCK_SHARE_DATA_WITH_CURRENT_LAW,
  MOCK_SHARE_DATA_WITH_HOUSEHOLD,
  MOCK_SHARE_DATA_WITHOUT_LABEL,
  TEST_ERRORS,
  TEST_IDS,
} from '@/tests/fixtures/hooks/useSaveSharedReportMocks';
import type { UserReport } from '@/types/ingredients/UserReport';

// Mock hooks
const mockCreateSimulation = createMockMutation();
const mockCreatePolicy = createMockMutation();
const mockCreateHousehold = createMockMutation();
const mockCreateGeography = createMockMutation();
const mockCreateReport = createMockMutation();
const mockReportStore = createMockReportStore();

vi.mock('@/hooks/useUserSimulationAssociations', () => ({
  useCreateSimulationAssociation: () => mockCreateSimulation,
}));

vi.mock('@/hooks/useUserPolicy', () => ({
  useCreatePolicyAssociation: () => mockCreatePolicy,
}));

vi.mock('@/hooks/useUserHousehold', () => ({
  useCreateHouseholdAssociation: () => mockCreateHousehold,
}));

vi.mock('@/hooks/useUserGeographic', () => ({
  useCreateGeographicAssociation: () => mockCreateGeography,
}));

vi.mock('@/hooks/useUserReportAssociations', () => ({
  useCreateReportAssociation: () => mockCreateReport,
  useUserReportStore: () => mockReportStore,
}));

describe('useSaveSharedReport', () => {
  let queryClient: QueryClient;

  const createMockStore = (currentLawId: string = CURRENT_LAW_ID) => {
    const metadataReducer = () => ({
      currentCountry: 'us',
      currentLawId,
      economyOptions: { region: [], time_period: [], datasets: [] },
    });

    return configureStore({
      reducer: { metadata: metadataReducer },
    });
  };

  const createWrapper = (store: ReturnType<typeof createMockStore>) => {
    return ({ children }: { children: React.ReactNode }) => (
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </Provider>
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'preview');
    vi.spyOn(console, 'info').mockImplementation(() => {});
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    // Reset mock implementations
    mockCreateSimulation.mutateAsync.mockResolvedValue({});
    mockCreatePolicy.mutateAsync.mockResolvedValue(MOCK_SAVED_USER_POLICY);
    mockCreateHousehold.mutateAsync.mockResolvedValue(MOCK_SAVED_USER_HOUSEHOLD);
    mockCreateGeography.mutateAsync.mockResolvedValue({});
    mockCreateReport.mutateAsync.mockResolvedValue(MOCK_SAVED_USER_REPORT);
    mockReportStore.findByUserReportId.mockResolvedValue(null);
  });

  test('given valid shareData then saves all associations and returns userReport', async () => {
    // Given
    const store = createMockStore();
    const wrapper = createWrapper(store);

    // When
    const { result } = renderHook(() => useSaveSharedReport(), { wrapper });

    let savedReport;
    await act(async () => {
      savedReport = await result.current.saveSharedReport(MOCK_SAVE_SHARE_DATA);
    });

    // Then
    expect(savedReport).toEqual(MOCK_SAVED_USER_REPORT);
    expect(mockCreateSimulation.mutateAsync).toHaveBeenCalledWith({
      userId: 'anonymous',
      simulationId: TEST_IDS.SIMULATION,
      countryId: 'us',
      label: 'Baseline',
    });
    expect(mockCreatePolicy.mutateAsync).toHaveBeenCalledWith({
      userId: 'anonymous',
      policyId: TEST_IDS.POLICY,
      countryId: 'us',
      label: 'My Policy',
    });
    expect(mockCreateGeography.mutateAsync).toHaveBeenCalledWith({
      userId: 'anonymous',
      geographyId: 'us',
      countryId: 'us',
      scope: 'national',
      label: 'United States',
    });
    expect(mockCreateReport.mutateAsync).toHaveBeenCalled();
  });

  test('given empty association IDs then saving reports from each country twice uses distinct keys', async () => {
    const { reportId } = MOCK_SAVE_SHARE_DATA.userReport;
    const shareData = {
      ...MOCK_SAVE_SHARE_DATA,
      userReport: { ...MOCK_SAVE_SHARE_DATA.userReport, id: '' },
    };
    const otherCountry = {
      ...shareData,
      userReport: { ...shareData.userReport, countryId: 'uk' as const },
    };
    const savedReports = new Map<string, UserReport>();
    mockCreateReport.mutateAsync.mockImplementation(
      async (association: Omit<UserReport, 'createdAt'>) => {
        const report = { ...MOCK_SAVED_USER_REPORT, ...association };
        savedReports.set(report.id, report);
        return report;
      }
    );
    mockReportStore.findByUserReportId.mockImplementation(
      async (id: string) => savedReports.get(id) ?? null
    );
    const { result } = renderHook(() => useSaveSharedReport(), {
      wrapper: createWrapper(createMockStore()),
    });

    await act(async () => {
      const usReport = await result.current.saveSharedReport(shareData);
      const ukReport = await result.current.saveSharedReport(otherCountry);
      expect(usReport).toMatchObject({ countryId: 'us', reportId });
      expect(ukReport).toMatchObject({ countryId: 'uk', reportId });
      expect(usReport.id).not.toBe(ukReport.id);
      expect(await result.current.saveSharedReport(shareData)).toEqual(usReport);
      expect(await result.current.saveSharedReport(otherCountry)).toEqual(ukReport);
    });
    expect(mockCreateReport.mutateAsync).toHaveBeenCalledTimes(2);
    expect(result.current.saveResult).toBe('already_saved');
  });

  test.each([true, false])(
    'given an explicit ID collides with an empty-ID share then rejects the second save (empty first: %s)',
    async (emptyFirst) => {
      const { countryId, reportId } = MOCK_SAVE_SHARE_DATA.userReport;
      const id = `shared-${countryId}-${reportId}`;
      const emptyShare = {
        ...MOCK_SAVE_SHARE_DATA,
        userReport: { ...MOCK_SAVE_SHARE_DATA.userReport, id: '' },
      };
      const explicitShare = {
        ...MOCK_SAVE_SHARE_DATA,
        userReport: { ...MOCK_SAVE_SHARE_DATA.userReport, id, reportId: '456' },
      };
      const [first, second] = emptyFirst
        ? [emptyShare, explicitShare]
        : [explicitShare, emptyShare];
      const store = new LocalStorageReportStore();
      mockReportStore.findByUserReportId.mockImplementation(store.findByUserReportId.bind(store));
      mockCreateReport.mutateAsync.mockImplementation(store.createWithId.bind(store));
      const { result } = renderHook(() => useSaveSharedReport(), {
        wrapper: createWrapper(createMockStore()),
      });

      try {
        await act(async () => {
          expect(await result.current.saveSharedReport(first)).toMatchObject({
            id,
            reportId: first.userReport.reportId,
          });
          await expect(result.current.saveSharedReport(second)).rejects.toThrow(
            'A different saved report already uses this ID.'
          );
        });
        expect(mockCreateReport.mutateAsync).toHaveBeenCalledTimes(1);
        expect(await store.findByUser('anonymous', countryId)).toEqual([
          expect.objectContaining({ id, reportId: first.userReport.reportId }),
        ]);
      } finally {
        window.localStorage.removeItem('user-report-associations');
      }
    }
  );

  test('given existing report then returns already_saved without creating duplicates', async () => {
    // Given
    mockReportStore.findByUserReportId.mockResolvedValue(MOCK_EXISTING_USER_REPORT);
    const store = createMockStore();
    const wrapper = createWrapper(store);

    // When
    const { result } = renderHook(() => useSaveSharedReport(), { wrapper });

    let savedReport;
    await act(async () => {
      savedReport = await result.current.saveSharedReport(MOCK_SAVE_SHARE_DATA);
    });

    // Then
    expect(savedReport).toEqual(MOCK_EXISTING_USER_REPORT);
    expect(mockCreateSimulation.mutateAsync).not.toHaveBeenCalled();
    expect(mockCreateReport.mutateAsync).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(result.current.saveResult).toBe('already_saved');
    });
  });

  test('given shareData with current law policy then skips current law', async () => {
    // Given
    const store = createMockStore();
    const wrapper = createWrapper(store);

    // When
    const { result } = renderHook(() => useSaveSharedReport(), { wrapper });

    await act(async () => {
      await result.current.saveSharedReport(MOCK_SHARE_DATA_WITH_CURRENT_LAW);
    });

    // Then - should only create one policy (skip current law)
    expect(mockCreatePolicy.mutateAsync).toHaveBeenCalledTimes(1);
    expect(mockCreatePolicy.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ policyId: TEST_IDS.POLICY })
    );
    expect(mockCreatePolicy.mutateAsync).not.toHaveBeenCalledWith(
      expect.objectContaining({ policyId: TEST_IDS.CURRENT_LAW_POLICY })
    );
  });

  test('given shareData with household then saves household associations', async () => {
    // Given
    const store = createMockStore();
    const wrapper = createWrapper(store);

    // When
    const { result } = renderHook(() => useSaveSharedReport(), { wrapper });

    await act(async () => {
      await result.current.saveSharedReport(MOCK_SHARE_DATA_WITH_HOUSEHOLD);
    });

    // Then
    expect(mockCreateHousehold.mutateAsync).toHaveBeenCalledWith({
      userId: 'anonymous',
      householdId: TEST_IDS.HOUSEHOLD,
      countryId: 'uk',
      label: 'My Household',
    });
    expect(mockCreateGeography.mutateAsync).not.toHaveBeenCalled();
  });

  test('given shareData without label then generates default label', async () => {
    // Given
    const store = createMockStore();
    const wrapper = createWrapper(store);

    // When
    const { result } = renderHook(() => useSaveSharedReport(), { wrapper });

    await act(async () => {
      await result.current.saveSharedReport(MOCK_SHARE_DATA_WITHOUT_LABEL);
    });

    // Then
    expect(mockCreateReport.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        label: expect.stringContaining('Saved report'),
      })
    );
  });

  test('given ingredient save failure then returns partial result', async () => {
    // Given
    mockCreateSimulation.mutateAsync.mockRejectedValue(TEST_ERRORS.SAVE_FAILED);
    const store = createMockStore();
    const wrapper = createWrapper(store);

    // When
    const { result } = renderHook(() => useSaveSharedReport(), { wrapper });

    await act(async () => {
      await result.current.saveSharedReport(MOCK_SAVE_SHARE_DATA);
    });

    // Then - report should still be saved, but result is partial
    expect(mockCreateReport.mutateAsync).toHaveBeenCalled();
    await waitFor(() => {
      expect(result.current.saveResult).toBe('partial');
    });
  });

  test('given success then sets saveResult to success', async () => {
    // Given
    const store = createMockStore();
    const wrapper = createWrapper(store);

    // When
    const { result } = renderHook(() => useSaveSharedReport(), { wrapper });

    await act(async () => {
      await result.current.saveSharedReport(MOCK_SAVE_SHARE_DATA);
    });

    // Then
    await waitFor(() => {
      expect(result.current.saveResult).toBe('success');
    });
  });

  test('given race condition then handles second concurrent save', async () => {
    // Given - first findByUserReportId returns null, createReportAssociation fails,
    // but then findByUserReportId finds existing report
    mockReportStore.findByUserReportId
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(MOCK_EXISTING_USER_REPORT);
    mockCreateReport.mutateAsync.mockRejectedValue(new Error('Duplicate key'));

    const store = createMockStore();
    const wrapper = createWrapper(store);

    // When
    const { result } = renderHook(() => useSaveSharedReport(), { wrapper });

    let savedReport;
    await act(async () => {
      savedReport = await result.current.saveSharedReport(MOCK_SAVE_SHARE_DATA);
    });

    // Then - should return the existing report
    expect(savedReport).toEqual(MOCK_EXISTING_USER_REPORT);
    await waitFor(() => {
      expect(result.current.saveResult).toBe('already_saved');
    });
  });

  test('given setSaveResult then allows manual result override', async () => {
    // Given
    const store = createMockStore();
    const wrapper = createWrapper(store);

    // When
    const { result } = renderHook(() => useSaveSharedReport(), { wrapper });

    act(() => {
      result.current.setSaveResult('success');
    });

    // Then
    expect(result.current.saveResult).toBe('success');
  });
});
