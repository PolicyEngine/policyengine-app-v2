import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { CountryProvider } from '@/contexts/CountryContext';
import type { V3ApiRoutes } from '@/libs/flagship/v3ApiRoutes';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { PageWithCatalogVersion } from '@/tests/fixtures/contexts/pageCatalogVersionMocks';
import { CalculatorProviders } from '../../../../../calculator-app/src/app/[countryId]/providers';

const routesSetting = vi.hoisted(() => ({ value: 'v1' as V3ApiRoutes }));
const mockUseFetchMetadata = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useMetadata', () => ({
  useFetchMetadata: mockUseFetchMetadata,
}));

/** The setting each test names: the constant in v3ApiRoutes.ts, read when a page renders. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>();
  return {
    ...original,
    get V3_API_ROUTES() {
      return routesSetting.value;
    },
  };
});

function renderCountryPage(pageCatalogVersion: string | null = null) {
  render(
    <CountryProvider value="us">
      <PageWithCatalogVersion version={pageCatalogVersion}>
        <CalculatorProviders>
          <p>Country page</p>
        </CalculatorProviders>
      </PageWithCatalogVersion>
    </CountryProvider>
  );
}

describe('CalculatorProviders metadata routes', () => {
  beforeEach(() => {
    mockUseFetchMetadata.mockClear();
  });

  test('given V3_API_ROUTES is v1 then a country page loads its metadata from those routes', () => {
    // Given
    routesSetting.value = 'v1';

    // When
    renderCountryPage();

    // Then
    expect(screen.getByText('Country page')).toBeInTheDocument();
    expect(mockUseFetchMetadata).toHaveBeenLastCalledWith('us', 'v1', undefined);
  });

  test("given V3_API_ROUTES is v2 then a country page loads the model catalog of the page's version", () => {
    // Given
    routesSetting.value = 'v2';

    // When
    renderCountryPage(TEST_POLICYENGINE_VERSION);

    // Then
    expect(screen.getByText('Country page')).toBeInTheDocument();
    expect(mockUseFetchMetadata).toHaveBeenLastCalledWith('us', 'v2', TEST_POLICYENGINE_VERSION);
  });

  test('given V3_API_ROUTES is v2 and the page has no version then the load names none', () => {
    // Given
    routesSetting.value = 'v2';

    // When
    renderCountryPage(null);

    // Then
    expect(mockUseFetchMetadata).toHaveBeenLastCalledWith('us', 'v2', undefined);
  });
});
