import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import AddParameterBar from '@/components/flagship/reform/AddParameterBar';
import { clearDraftReform } from '@/libs/draftReform';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  STANDARD_DEDUCTION_JOINT,
  STANDARD_DEDUCTION_SINGLE,
  US_SEARCH_FILE,
} from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { PageWithCatalogVersion } from '@/tests/fixtures/contexts/pageCatalogVersionMocks';
import { mockScreenWidth, SCREEN_WIDTHS } from '@/tests/fixtures/hooks/useMediaQueryMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** App v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const SEARCH_FILE_PATH = '/v2/parameters/search-file';
const PARAMETERS_PATH = '/v2/model-catalog/parameters';

describe('AddParameterBar with app v3 on the API v2 routes', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
    mockScreenWidth(SCREEN_WIDTHS.DESKTOP);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    store.dispatch(clearMetadata());
  });

  test("given search results then each shows its parameter's current-law value, read from API v2", async () => {
    // Given: the search file names the parameters, with no values
    const user = userEvent.setup();
    const fetchStub = stubPublicApiFetch({
      [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE),
      [PARAMETERS_PATH]: (url) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
    });
    await seedV2ModelCatalog();
    render(
      <QueryClientProvider client={testQueryClient()}>
        <PageWithCatalogVersion>
          <AddParameterBar onPick={vi.fn()} autoFocus />
        </PageWithCatalogVersion>
      </QueryClientProvider>
    );

    // When
    await user.type(
      await screen.findByRole('combobox', { name: 'Search parameters' }),
      'standard deduction'
    );

    // Then: the values the model catalog gives for the results shown
    expect(await screen.findByText('$15,000')).toBeInTheDocument();
    expect(screen.getByText('$30,000')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        requestsTo(fetchStub, PARAMETERS_PATH).flatMap((url) => url.searchParams.getAll('name'))
      ).toEqual(expect.arrayContaining([STANDARD_DEDUCTION_SINGLE, STANDARD_DEDUCTION_JOINT]))
    );
  });
});
