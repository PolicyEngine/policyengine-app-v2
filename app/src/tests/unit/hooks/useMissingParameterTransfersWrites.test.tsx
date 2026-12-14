import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Provider as ReduxProvider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CountryProvider } from '@/contexts/CountryContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { useFlagshipReportStore, useReformStore } from '@/hooks/useFlagshipStores';
import {
  useSavedReformTransfer,
  useSavedReportTransfer,
} from '@/hooks/useMissingParameterTransfers';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { store } from '@/store';
import { STANDARD_DEDUCTION_SINGLE_ID } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import { TEST_TAX_BENEFIT_MODEL_ID } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_POLICY_ID,
  V2_REPORT_RUN_ID,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { ASSOCIATION_IDS } from '@/tests/fixtures/api/v2UserMocks';
import {
  KEPT_STANDARD_DEDUCTION,
  missingParameterTransferRoutes,
  REPORT_ON_API_V1,
  type ReceivedWrite,
} from '@/tests/fixtures/hooks/missingParameterTransferRoutes';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import { REMOVED_US_PARAMETER } from '@/tests/fixtures/libs/flagship/missingParametersMocks';

/**
 * Where a missing-parameter transfer writes, with the app's own choice of
 * routes (V3_API_ROUTES is not mocked) and every store and run real, down
 * to the requests the server receives.
 */

/** The `POST /v2/policies` a transfer sends: the saved changes without the removed parameter. */
const API_V2_POLICY_CREATION: ReceivedWrite = {
  method: 'POST',
  path: '/v2/policies',
  body: {
    country_id: 'us',
    tax_benefit_model_id: TEST_TAX_BENEFIT_MODEL_ID,
    parameter_values: [
      {
        parameter_id: STANDARD_DEDUCTION_SINGLE_ID,
        value: KEPT_STANDARD_DEDUCTION,
        start_date: '2026-01-01T00:00:00Z',
        end_date: '2100-12-31T00:00:00Z',
      },
    ],
  },
};

let writes: ReceivedWrite[];

/** The transfers and what they read, for a signed-in session in the US. */
function renderTransfers() {
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ReduxProvider store={store}>
        <CountryProvider value="us">
          <AuthTestProvider value={signedInAuthValue()}>
            <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
              {children}
            </NavigationProvider>
          </AuthTestProvider>
        </CountryProvider>
      </ReduxProvider>
    </QueryClientProvider>
  );
  return renderHook(
    () => ({
      reformStore: useReformStore(),
      reportStore: useFlagshipReportStore().store,
      modelAssumptions: useV3ModelAssumptions(),
      reformTransfer: useSavedReformTransfer(),
      reportTransfer: useSavedReportTransfer(),
    }),
    { wrapper }
  ).result;
}

describe('where a missing-parameter transfer writes', () => {
  beforeEach(async () => {
    const routes = missingParameterTransferRoutes();
    writes = routes.writes;
    stubPublicApiFetch(routes.handlers);
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a saved reform naming only an API v1 policy then the transfer creates an API v2 policy and saves its ID', async () => {
    // Given
    const transfers = renderTransfers();
    const reform = await transfers.current.reformStore.findById(ASSOCIATION_IDS.REFORM);

    // When
    await act(() => transfers.current.reformTransfer.mutateAsync(reform!));

    // Then: nothing is written to API v1
    expect(writes).toEqual([
      API_V2_POLICY_CREATION,
      {
        method: 'PATCH',
        path: `/v2/user-policies/${ASSOCIATION_IDS.REFORM}`,
        body: { policy_id: V2_REFORM_POLICY_ID },
      },
    ]);
  });

  test('given a saved report naming only an API v1 report then the transfer creates an API v2 report and saves its ID and current run', async () => {
    // Given
    const transfers = renderTransfers();
    const report = await transfers.current.reportStore.findById(ASSOCIATION_IDS.REPORT);
    await waitFor(() => expect(transfers.current.modelAssumptions.status).toBe('ready'));

    // When
    await act(() =>
      transfers.current.reportTransfer.mutateAsync({
        report: report!,
        missingParameters: [REMOVED_US_PARAMETER],
        title: REPORT_ON_API_V1.name!,
        sourceNote: REPORT_ON_API_V1.source_note!,
        currentLink: ASSOCIATION_IDS.REPORT,
      })
    );

    // Then: nothing is written to API v1
    expect(writes).toEqual([
      API_V2_POLICY_CREATION,
      {
        method: 'POST',
        path: '/v2/reports',
        body: {
          kind: 'economy',
          country_id: 'us',
          year: 2026,
          region_code: 'us',
          baseline: {},
          reform: { policy_id: V2_REFORM_POLICY_ID },
          include_cliffs: false,
        },
      },
      {
        method: 'PATCH',
        path: `/v2/user-reports/${ASSOCIATION_IDS.REPORT}`,
        body: expect.objectContaining({
          report_id: V2_ECONOMY_REPORT_ID,
          current_run_id: V2_REPORT_RUN_ID,
          legacy_report_id: null,
        }),
      },
    ]);
  });
});
