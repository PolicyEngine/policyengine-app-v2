import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Provider } from 'react-redux';
import { CountryProvider } from '@/contexts/CountryContext';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { clearMetadata, fetchMetadataThunk, metadataRequest } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';

/** A fresh query client per test, retrying nothing, so a failure shows at once. */
export function testQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
}

/**
 * A query client like the app's, which sets no retries of its own (so
 * react-query's three apply), but without their back-off.
 */
export function retryingTestQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
}

export function v3Wrapper(queryClient: QueryClient = testQueryClient()) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          <CountryProvider value="us">{children}</CountryProvider>
        </QueryClientProvider>
      </Provider>
    );
  };
}

/**
 * v3Wrapper inside an API v2 report's page, which says its report's
 * policies are API v2 policies (ReportCalculationRoutesContext 'v2'), as
 * V2EconomyReportPage and SavedHouseholdReportPage do.
 */
export function v3WrapperOnApiV2Report(queryClient: QueryClient = testQueryClient()) {
  const Wrapper = v3Wrapper(queryClient);
  return function ApiV2ReportWrapper({ children }: { children: ReactNode }) {
    return (
      <Wrapper>
        <ReportCalculationRoutesContext.Provider value="v2">
          {children}
        </ReportCalculationRoutesContext.Provider>
      </Wrapper>
    );
  };
}

/**
 * The store with v2 model metadata loaded, as v3 has it after the switch:
 * the model catalog of the version the page's server read.
 */
export async function seedV2ModelCatalog(): Promise<void> {
  store.dispatch(clearMetadata());
  await store.dispatch(fetchMetadataThunk(metadataRequest('us', 'v2', TEST_POLICYENGINE_VERSION)));
}
