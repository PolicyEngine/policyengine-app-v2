import { QueryClientProvider } from '@tanstack/react-query';
import { renderWithCountry, screen } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ReformsPage from '@/pages/flagship/Reforms.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  dynamicParametersBody,
  US_DYNAMIC_PARAMETERS_RESULT,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { savedDynamic } from '@/tests/fixtures/api/savedDynamicMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ findMine: async () => [] }),
}));

vi.mock('@/api/flagshipReportStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/flagshipReportStore')>()),
  getFlagshipReportStore: () => ({ findMine: async () => [] }),
}));

vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: vi.fn(), isRunning: false, error: null }),
}));

vi.mock('@/api/billFeed', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/billFeed')>()),
  fetchTrackerBills: async () => [],
}));

const mockFindSavedDynamics = vi.fn();
vi.mock('@/api/savedDynamicStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedDynamicStore')>()),
  getSavedDynamicStore: () => ({ findMine: mockFindSavedDynamics }),
}));

describe('ReformsPage saved dynamics with v3 on the v2 routes', () => {
  beforeEach(async () => {
    stubPublicApiFetch({
      '/v2/model-catalog/dynamic-parameters': () =>
        jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
    });
    await seedV2ModelCatalog();
    mockFindSavedDynamics.mockResolvedValue([savedDynamic()]);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given saved dynamics then your library lists them under Dynamics', async () => {
    // When
    renderWithCountry(
      <QueryClientProvider client={testQueryClient()}>
        <ReformsPage />
      </QueryClientProvider>,
      'us',
      '/us/reforms?filter=yours'
    );

    // Then
    expect(await screen.findByRole('heading', { name: 'Dynamics' })).toBeInTheDocument();
    expect(
      await screen.findByRole('listitem', { name: 'Short-run elasticities' })
    ).toBeInTheDocument();
  });
});
