import { render, screen } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import WorkspaceLayout from '@/components/flagship/WorkspaceLayout';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { requestsTo, stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { PageWithCatalogVersion } from '@/tests/fixtures/contexts/pageCatalogVersionMocks';
import { CalculatorProviders } from '../../../../../calculator-app/src/app/[countryId]/providers';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

describe('a country page whose server read no version, on the v2 routes', () => {
  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given the page has no version then it says the model could not load, and reads no catalog', async () => {
    // Given: the country layout could not read API v2's running version
    const fetchStub = stubPublicApiFetch();
    store.dispatch(clearMetadata());

    // When
    render(
      <PageWithCatalogVersion version={null}>
        <CalculatorProviders>
          <WorkspaceLayout>
            <p>Page content</p>
          </WorkspaceLayout>
        </CalculatorProviders>
      </PageWithCatalogVersion>
    );

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the model');
    expect(screen.queryByText('Page content')).not.toBeInTheDocument();
    expect(requestsTo(fetchStub, '/v2/model-catalog')).toHaveLength(0);
    expect(requestsTo(fetchStub, '/v2/parameters/search-file')).toHaveLength(0);
  });
});
