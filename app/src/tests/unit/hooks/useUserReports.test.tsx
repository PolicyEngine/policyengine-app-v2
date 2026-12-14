import React from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@test-utils';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as householdApi from '@/api/household';
import * as policyApi from '@/api/policy';
import * as reportApi from '@/api/report';
import * as simulationApi from '@/api/simulation';
import { CountryProvider } from '@/contexts/CountryContext';
import { useRegions } from '@/hooks/useRegions';
import { useSharedReportData } from '@/hooks/useSharedReportData';
import { useHouseholdAssociationsByUser } from '@/hooks/useUserHousehold';
import { usePolicyAssociationsByUser } from '@/hooks/useUserPolicy';
import {
  useReportAssociationById,
  useReportAssociationsByUser,
} from '@/hooks/useUserReportAssociations';
import { useUserReportById, useUserReports } from '@/hooks/useUserReports';
import { useSimulationAssociationsByUser } from '@/hooks/useUserSimulationAssociations';
import metadataReducer, { fetchMetadataThunk } from '@/reducers/metadataReducer';
import {
  policyWithRemovedParameter,
  TEST_PARAMETER_NAMES,
} from '@/tests/fixtures/adapters/PolicyAdapterMocks';
import { mockReport, mockReportMetadata } from '@/tests/fixtures/adapters/reportMocks';
import { mockMetadataResponse } from '@/tests/fixtures/api/metadataMocks';
import {
  mockUserReportList,
  TEST_LABEL,
  TEST_REPORT_ID,
  TEST_TIMESTAMP,
  TEST_USER_ID,
} from '@/tests/fixtures/api/reportAssociationMocks';
import { createMockQueryClient } from '@/tests/fixtures/hooks/hooksMocks';
import { SOCIETY_WIDE_INPUT } from '@/tests/fixtures/hooks/useFetchReportIngredientsMocks';
import {
  ERROR_MESSAGES,
  mockHouseholdMetadata,
  mockMetadataInitialState,
  mockPolicyMetadata1,
  mockPolicyMetadata2,
  mockSimulationMetadata1,
  mockSimulationMetadata2,
  mockUserHouseholds,
  mockUserPolicies,
  mockUserSimulations,
  TEST_HOUSEHOLD_ID,
  TEST_POLICY_ID_1,
  TEST_POLICY_ID_2,
  TEST_SIMULATION_ID_1,
  TEST_SIMULATION_ID_2,
} from '@/tests/fixtures/hooks/useUserReportsMocks';

// Mock the association hooks
vi.mock('@/hooks/useUserReportAssociations', () => ({
  useReportAssociationsByUser: vi.fn(),
  useReportAssociationById: vi.fn(),
}));

vi.mock('@/hooks/useUserSimulationAssociations', () => ({
  useSimulationAssociationsByUser: vi.fn(),
}));

vi.mock('@/hooks/useUserPolicy', () => ({
  usePolicyAssociationsByUser: vi.fn(),
}));

vi.mock('@/hooks/useUserHousehold', () => ({
  useHouseholdAssociationsByUser: vi.fn(),
}));

vi.mock('@/hooks/useUserGeographic', () => ({
  useGeographicAssociationsByUser: vi.fn(() => ({
    data: [],
    isLoading: false,
    error: null,
  })),
}));

vi.mock('@/hooks/useRegions', () => ({
  useRegions: vi.fn(() => ({
    data: [
      {
        id: 'region-state-ca',
        countryId: 'us',
        code: 'state/ca',
        label: 'California',
        regionType: 'state',
        parentCode: 'us',
        filterField: null,
        filterValue: null,
        requiresFilter: false,
        stateCode: 'CA',
        stateName: 'California',
      },
    ],
    isLoading: false,
    error: null,
  })),
}));

// Helper to create mock store
const createMockStore = () => {
  return configureStore({
    reducer: {
      metadata: metadataReducer,
    },
    preloadedState: mockMetadataInitialState,
  });
};

describe('useUserReports', () => {
  let queryClient: ReturnType<typeof createMockQueryClient>;
  let store: ReturnType<typeof createMockStore>;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = createMockQueryClient();
    store = createMockStore();
    vi.mocked(useRegions).mockReturnValue({
      data: [
        {
          id: 'region-state-ca',
          countryId: 'us',
          code: 'state/ca',
          label: 'California',
          regionType: 'state',
          parentCode: 'us',
          filterField: null,
          filterValue: null,
          filterStrategy: null,
          requiresFilter: false,
          stateCode: 'CA',
          stateName: 'California',
        },
      ],
      isLoading: false,
      error: null,
    } as ReturnType<typeof useRegions>);

    // Setup default mock implementations
    (useReportAssociationsByUser as any).mockReturnValue({
      data: mockUserReportList,
      isLoading: false,
      error: null,
    });

    (useSimulationAssociationsByUser as any).mockReturnValue({
      data: mockUserSimulations,
      isLoading: false,
      error: null,
    });

    (usePolicyAssociationsByUser as any).mockReturnValue({
      data: mockUserPolicies,
      isLoading: false,
      error: null,
    });

    (useHouseholdAssociationsByUser as any).mockReturnValue({
      data: mockUserHouseholds,
      isLoading: false,
      error: null,
    });

    // Mock API calls
    vi.spyOn(reportApi, 'fetchReportById').mockImplementation((_country, id) => {
      if (id === mockReport.id || id === TEST_REPORT_ID) {
        return Promise.resolve(mockReportMetadata);
      }
      if (id === 'report-1' || id === '1') {
        return Promise.resolve({
          ...mockReportMetadata,
          id: 1,
          simulation_1_id: '456', // Match the numeric part of TEST_SIMULATION_ID_1
          simulation_2_id: '789', // Match the numeric part of TEST_SIMULATION_ID_2
        });
      }
      if (id === 'report-2' || id === '2') {
        return Promise.resolve({
          ...mockReportMetadata,
          id: 2,
          simulation_1_id: '456', // Match the numeric part of TEST_SIMULATION_ID_1
          simulation_2_id: null,
        });
      }
      return Promise.reject(new Error(ERROR_MESSAGES.REPORT_NOT_FOUND(id)));
    });

    vi.spyOn(simulationApi, 'fetchSimulationById').mockImplementation((_country, id) => {
      if (id === TEST_SIMULATION_ID_1 || id === '456') {
        return Promise.resolve(mockSimulationMetadata1);
      }
      if (id === TEST_SIMULATION_ID_2 || id === '789') {
        return Promise.resolve(mockSimulationMetadata2);
      }
      return Promise.reject(new Error(ERROR_MESSAGES.SIMULATION_NOT_FOUND(id)));
    });

    vi.spyOn(policyApi, 'fetchPolicyById').mockImplementation((_country, id) => {
      if (id === TEST_POLICY_ID_1) {
        return Promise.resolve(mockPolicyMetadata1);
      }
      if (id === TEST_POLICY_ID_2) {
        return Promise.resolve(mockPolicyMetadata2);
      }
      return Promise.reject(new Error(ERROR_MESSAGES.POLICY_NOT_FOUND(id)));
    });

    vi.spyOn(householdApi, 'fetchHouseholdById').mockImplementation((_country, id) => {
      if (id === TEST_HOUSEHOLD_ID) {
        return Promise.resolve(mockHouseholdMetadata);
      }
      return Promise.reject(new Error(ERROR_MESSAGES.HOUSEHOLD_NOT_FOUND(id)));
    });
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/us/reports']}>
          <CountryProvider value="us">
            <Routes>
              <Route path="/:countryId/*" element={children} />
            </Routes>
          </CountryProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );

  describe('data fetching', () => {
    test('given user ID when fetching reports then returns enhanced report data', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      // Then
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.data).toHaveLength(3); // Based on mockUserReportList (now has 3 items)
      expect(result.current.isError).toBe(false);
    });

    test('given reports with simulations then fetches all related data', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      // Then
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const firstReport = result.current.data[0];
      expect(firstReport).toBeDefined();
      expect(firstReport.userReport).toBeDefined();
      expect(firstReport.report).toBeDefined();
      expect(firstReport.simulations).toBeDefined();
      expect(firstReport.policies).toBeDefined();
    });

    test('given parameter metadata is loading then waits to fetch policies until it is ready', async () => {
      // Given
      store.dispatch(fetchMetadataThunk.pending('metadata-request', 'us'));

      // When
      const { result } = renderHook(() => useUserReports(TEST_USER_ID), { wrapper });

      // Then
      await waitFor(() => {
        expect(simulationApi.fetchSimulationById).toHaveBeenCalled();
      });
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
      expect(policyApi.fetchPolicyById).not.toHaveBeenCalled();

      act(() => {
        store.dispatch(
          fetchMetadataThunk.fulfilled(
            { data: mockMetadataResponse, country: 'us' },
            'metadata-request',
            'us'
          )
        );
      });

      await waitFor(() => {
        expect(policyApi.fetchPolicyById).toHaveBeenCalled();
      });
    });

    test('given reports with household populations then includes household data', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      // Then
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const reports = result.current.data;

      const reportWithHousehold = reports.find((r) =>
        r.simulations?.some((s) => s.populationType === 'household')
      );

      expect(reportWithHousehold).toBeDefined();
      expect(reportWithHousehold?.households).toBeDefined();
      expect(reportWithHousehold?.userHouseholds).toBeDefined();
    });

    test('given reports with geography populations then includes geography data', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      // Then
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const reports = result.current.data;
      const reportWithGeography = reports.find((r) =>
        r.simulations?.some((s) => s.populationType === 'geography')
      );

      expect(reportWithGeography).toBeDefined();
      expect(reportWithGeography?.geographies).toBeDefined();
      expect(reportWithGeography?.geographies?.[0]).toMatchObject({
        geographyId: 'state/ca',
        name: 'California',
        countryId: 'us',
        scope: 'subnational',
      });
    });

    test('given regions lookup fails then it still returns reports with fallback geography data', async () => {
      vi.mocked(useRegions).mockReturnValue({
        data: undefined,
        isLoading: false,
        error: new Error('regions unavailable'),
      } as ReturnType<typeof useRegions>);

      const { result } = renderHook(() => useUserReports(TEST_USER_ID), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.isError).toBe(false);
      const reportWithGeography = result.current.data.find((r) =>
        r.simulations?.some((s) => s.populationType === 'geography')
      );
      expect(reportWithGeography?.geographies?.[0]).toMatchObject({
        geographyId: 'state/ca',
        name: 'ca',
      });
    });

    test('given no reports then returns empty array', async () => {
      // Given
      const userId = TEST_USER_ID;
      (useReportAssociationsByUser as any).mockReturnValue({
        data: [],
        isLoading: false,
        error: null,
      });

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      // Then
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.data).toEqual([]);
      expect(result.current.isError).toBe(false);
    });
  });

  describe('error handling', () => {
    test('given report association fetch fails then returns error state', async () => {
      // Given
      const userId = TEST_USER_ID;
      const error = new Error(ERROR_MESSAGES.FETCH_ASSOCIATIONS_FAILED);
      (useReportAssociationsByUser as any).mockReturnValue({
        data: null,
        isLoading: false,
        error,
      });

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      // Then
      await waitFor(() => {
        expect(result.current.isError).toBe(true);
      });

      expect(result.current.error).toBeDefined();
    });

    test('given simulation fetch fails then continues with partial data', async () => {
      // Given
      const userId = TEST_USER_ID;
      vi.spyOn(simulationApi, 'fetchSimulationById').mockRejectedValue(
        new Error(ERROR_MESSAGES.SIMULATION_FETCH_FAILED)
      );

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      // Then
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Should still return reports but simulations will be undefined or partial
      // The hook doesn't guarantee empty arrays when fetches fail
      expect(result.current.data).toBeDefined();
      expect(result.current.data.length).toBeGreaterThan(0);
      // Some simulations might still be cached, so we just verify the structure
      expect(result.current.data[0]).toHaveProperty('simulations');
      expect(result.current.isError).toBe(false);
      expect(result.current.error).toBeNull();
      expect(result.current.data.some((report) => report.error)).toBe(true);
    });

    test('given policy fetch fails then marks affected reports without page-level error', async () => {
      // Given
      const userId = TEST_USER_ID;
      const error = new Error('Policy fetch failed');
      vi.spyOn(policyApi, 'fetchPolicyById').mockRejectedValue(error);

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      // Then
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.data).toBeDefined();
      expect(result.current.data.length).toBeGreaterThan(0);
      expect(result.current.isError).toBe(false);
      expect(result.current.error).toBeNull();
      expect(result.current.data.some((report) => report.error === error)).toBe(true);
    });
  });

  describe('helper functions', () => {
    test('given report ID when using getReportWithFullContext then returns specific report', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const report = result.current.getReportWithFullContext('report-1');

      // Then
      expect(report).toBeDefined();
      expect(report?.userReport.reportId).toBe('report-1');
    });

    test('given simulation ID when using getReportsBySimulation then returns matching reports', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Use '456' instead of TEST_SIMULATION_ID_1 because simulations are adapted to have numeric string IDs
      const reports = result.current.getReportsBySimulation('456');

      // Then
      expect(reports).toBeDefined();
      expect(reports.length).toBeGreaterThan(0);
    });

    test('given policy ID when using getReportsByPolicy then returns matching reports', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const reports = result.current.getReportsByPolicy(TEST_POLICY_ID_1);

      // Then
      expect(reports).toBeDefined();
    });

    test('given household ID when using getReportsByHousehold then returns matching reports', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const reports = result.current.getReportsByHousehold(TEST_HOUSEHOLD_ID);

      // Then
      expect(reports).toBeDefined();
    });
  });

  describe('normalized cache access', () => {
    test('given fetched data then getNormalizedReport returns cached report by adapted ID', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Reports are fetched and cached under their adapted ID (string from metadata.id)
      const cachedReport = result.current.getNormalizedReport(String(mockReport.id));

      // Then
      expect(cachedReport).toBeDefined();
    });

    test('given fetched data then getNormalizedSimulation returns cached simulation by adapted ID', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Simulations are cached under adapted IDs (String(metadata.id) = '456')
      const cachedSimulation = result.current.getNormalizedSimulation('456');

      // Then
      expect(cachedSimulation).toBeDefined();
      expect(cachedSimulation?.id).toBe('456');
    });

    test('given non-existent ID then getNormalizedPolicy returns undefined', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const cachedPolicy = result.current.getNormalizedPolicy('nonexistent');

      // Then
      expect(cachedPolicy).toBeUndefined();
    });

    test('given non-existent ID then getNormalizedHousehold returns undefined', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const cachedHousehold = result.current.getNormalizedHousehold('nonexistent');

      // Then
      expect(cachedHousehold).toBeUndefined();
    });
  });

  describe('loading states', () => {
    test('given associations loading then isLoading is true', async () => {
      // Given
      const userId = TEST_USER_ID;
      (useReportAssociationsByUser as any).mockReturnValue({
        data: null,
        isLoading: true,
        error: null,
      });

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      // Then
      expect(result.current.isLoading).toBe(true);
    });

    test('given all data loaded then isLoading is false', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      // Then
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
    });
  });

  describe('associations', () => {
    test('given user ID when fetching then returns raw associations', async () => {
      // Given
      const userId = TEST_USER_ID;

      // When
      const { result } = renderHook(() => useUserReports(userId), { wrapper });

      // Then
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.associations).toBeDefined();
      expect(result.current.associations.reports).toEqual(mockUserReportList);
      expect(result.current.associations.simulations).toEqual(mockUserSimulations);
      expect(result.current.associations.policies).toEqual(mockUserPolicies);
      expect(result.current.associations.households).toEqual(mockUserHouseholds);
    });
  });
});

describe('useUserReportById', () => {
  let queryClient: ReturnType<typeof createMockQueryClient>;
  let store: ReturnType<typeof createMockStore>;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = createMockQueryClient();
    store = createMockStore();

    // Setup API mocks - use IDs that match mockReport's simulationIds
    vi.spyOn(reportApi, 'fetchReportById').mockResolvedValue({
      ...mockReportMetadata,
      simulation_1_id: TEST_SIMULATION_ID_1,
      simulation_2_id: TEST_SIMULATION_ID_2,
    });
    vi.spyOn(simulationApi, 'fetchSimulationById').mockImplementation((_country, id) => {
      if (id === TEST_SIMULATION_ID_1 || id === '456') {
        return Promise.resolve(mockSimulationMetadata1);
      }
      if (id === TEST_SIMULATION_ID_2 || id === '789') {
        return Promise.resolve(mockSimulationMetadata2);
      }
      return Promise.reject(new Error(ERROR_MESSAGES.SIMULATION_NOT_FOUND(id)));
    });
    vi.spyOn(policyApi, 'fetchPolicyById').mockImplementation((_country, id) => {
      if (id === TEST_POLICY_ID_1) {
        return Promise.resolve(mockPolicyMetadata1);
      }
      if (id === TEST_POLICY_ID_2) {
        return Promise.resolve(mockPolicyMetadata2);
      }
      return Promise.reject(new Error(ERROR_MESSAGES.POLICY_NOT_FOUND(id)));
    });
    vi.spyOn(householdApi, 'fetchHouseholdById').mockResolvedValue(mockHouseholdMetadata);

    // Setup association mocks
    (useSimulationAssociationsByUser as any).mockReturnValue({
      data: mockUserSimulations,
      isLoading: false,
      error: null,
    });
    (usePolicyAssociationsByUser as any).mockReturnValue({
      data: mockUserPolicies,
      isLoading: false,
      error: null,
    });
    (useHouseholdAssociationsByUser as any).mockReturnValue({
      data: mockUserHouseholds,
      isLoading: false,
      error: null,
    });

    // Mock useReportAssociationById to return a UserReport
    (useReportAssociationById as any).mockReturnValue({
      data: {
        id: TEST_REPORT_ID,
        userId: TEST_USER_ID,
        reportId: TEST_REPORT_ID,
        label: TEST_LABEL,
        createdAt: TEST_TIMESTAMP,
        updatedAt: TEST_TIMESTAMP,
        isCreated: true,
      },
      isLoading: false,
      error: null,
    });
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/us/reports']}>
          <CountryProvider value="us">
            <Routes>
              <Route path="/:countryId/*" element={children} />
            </Routes>
          </CountryProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );

  test('given user report ID when fetching then returns single report with full context', async () => {
    // Given
    const userReportId = TEST_REPORT_ID;

    // When
    const { result } = renderHook(() => useUserReportById(userReportId), { wrapper });

    // Then
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.report).toBeDefined();
    expect(result.current.simulations).toBeDefined();
    expect(result.current.policies).toBeDefined();
    expect(result.current.userSimulations).toBeDefined();
    expect(result.current.userPolicies).toBeDefined();
    expect(result.current.userReport).toBeDefined();
  });

  test.each([
    ['an owned', () => useUserReportById(TEST_REPORT_ID)],
    ['a shared', () => useSharedReportData(SOCIETY_WIDE_INPUT)],
  ] as const)(
    'given %s report waiting for metadata then it stays loading until its policies are checked',
    async (_, useReport) => {
      store.dispatch(fetchMetadataThunk.pending('metadata-request', 'us'));
      vi.mocked(policyApi.fetchPolicyById).mockResolvedValueOnce({
        ...policyWithRemovedParameter,
        id: TEST_POLICY_ID_1,
      });

      const { result } = renderHook(() => useReport(), { wrapper });

      await waitFor(() => expect(result.current.households).toHaveLength(1));
      expect(result.current.isLoading).toBe(true);
      act(() => {
        store.dispatch(
          fetchMetadataThunk.fulfilled(
            { data: mockMetadataResponse, country: 'us' },
            'metadata-request',
            'us'
          )
        );
      });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.error).toBeNull();
      expect(result.current.policies[0].missingParameters).toContain(TEST_PARAMETER_NAMES.REMOVED);
    }
  );

  test.each([
    ['an owned', () => useUserReportById(TEST_REPORT_ID)],
    ['a shared', () => useSharedReportData(SOCIETY_WIDE_INPUT)],
  ] as const)(
    'given %s report when metadata fails then the report loads without parsed policies',
    async (_, useReport) => {
      store.dispatch(fetchMetadataThunk.pending('metadata-request', 'us'));
      store.dispatch(
        fetchMetadataThunk.rejected(
          new Error(ERROR_MESSAGES.POLICY_FETCH_FAILED),
          'metadata-request',
          'us'
        )
      );

      const { result } = renderHook(() => useReport(), { wrapper });

      await waitFor(() => expect(result.current.households).toHaveLength(1));
      expect(result.current.isLoading).toBe(false);
      expect(result.current.error).toBeNull();
      expect(result.current.report).toBeDefined();
      expect(result.current.policies).toEqual([]);
      expect(policyApi.fetchPolicyById).not.toHaveBeenCalled();
    }
  );

  test('given non-existent report ID then fetches from API', async () => {
    // Given
    const userReportId = 'non-cached-report';
    const baseReportId = 'non-cached-base-report';
    const fetchSpy = vi.spyOn(reportApi, 'fetchReportById');

    // Mock useReportAssociationById for this specific test
    (useReportAssociationById as any).mockReturnValueOnce({
      data: {
        id: userReportId,
        userId: TEST_USER_ID,
        reportId: baseReportId,
        label: 'Non-cached Report',
        createdAt: TEST_TIMESTAMP,
        updatedAt: TEST_TIMESTAMP,
        isCreated: true,
      },
      isLoading: false,
      error: null,
    });

    // When
    renderHook(() => useUserReportById(userReportId), { wrapper });

    // Then
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith('us', baseReportId);
    });
  });

  test('given valid user report ID then fetches and returns report', async () => {
    // Given
    const userReportId = TEST_REPORT_ID;

    // When
    const { result } = renderHook(() => useUserReportById(userReportId), { wrapper });

    // Then
    await waitFor(() => {
      expect(result.current.report).toBeDefined();
    });
    expect(result.current.report?.id).toBe(String(mockReport.id));
  });

  test('given report with household simulations then includes household data', async () => {
    // Given
    const userReportId = TEST_REPORT_ID;

    // When
    const { result } = renderHook(() => useUserReportById(userReportId), { wrapper });

    // Then
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.households).toBeDefined();
    expect(result.current.households.length).toBeGreaterThan(0);
    expect(result.current.userHouseholds).toBeDefined();
  });

  test('given report with geography simulations then constructs geography data', async () => {
    // Given
    const userReportId = TEST_REPORT_ID;

    // When
    const { result } = renderHook(() => useUserReportById(userReportId), { wrapper });

    // Then
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.geographies).toBeDefined();
    expect(result.current.geographies.length).toBeGreaterThan(0);

    const geography = result.current.geographies.find((g) => g.geographyId === 'state/ca');
    expect(geography).toBeDefined();
    expect(geography?.name).toBe('California');
    expect(geography?.countryId).toBe('us');
    expect(geography?.scope).toBe('subnational');
  });

  test('given regions lookup fails then it still returns report context with fallback geography data', async () => {
    vi.mocked(useRegions).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('regions unavailable'),
    } as ReturnType<typeof useRegions>);

    const { result } = renderHook(() => useUserReportById(TEST_REPORT_ID), { wrapper });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toBeNull();
    const geography = result.current.geographies.find((g) => g.geographyId === 'state/ca');
    expect(geography?.name).toBe('ca');
  });

  test('given geography simulation with no matching region data then falls back to populationId as name', async () => {
    // Given
    const userReportId = TEST_REPORT_ID;

    // Mock simulations with non-existent geography
    vi.spyOn(simulationApi, 'fetchSimulationById').mockImplementation((_country, id) => {
      if (id === TEST_SIMULATION_ID_1) {
        return Promise.resolve(mockSimulationMetadata1);
      }
      if (id === TEST_SIMULATION_ID_2) {
        return Promise.resolve({
          ...mockSimulationMetadata2,
          population_id: 'nonexistent-region',
          population_type: 'geography',
        });
      }
      return Promise.reject(new Error('Simulation not found'));
    });

    // When
    const { result } = renderHook(() => useUserReportById(userReportId), { wrapper });

    // Then
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    // Geography is still constructed, using populationId as the fallback name
    expect(result.current.geographies).toBeDefined();
    const fallbackGeo = result.current.geographies.find(
      (g) => g.geographyId === 'nonexistent-region'
    );
    expect(fallbackGeo).toBeDefined();
    expect(fallbackGeo?.name).toBe('nonexistent-region');
  });

  test('given report with both household and geography simulations then includes both types of data', async () => {
    // Given
    const userReportId = TEST_REPORT_ID;

    // When
    const { result } = renderHook(() => useUserReportById(userReportId), { wrapper });

    // Then
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.households).toBeDefined();
    expect(result.current.geographies).toBeDefined();
    expect(result.current.households.length).toBeGreaterThan(0);
    expect(result.current.geographies.length).toBeGreaterThan(0);
  });
});
