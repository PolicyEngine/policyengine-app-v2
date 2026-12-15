import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { CountryProvider } from '@/contexts/CountryContext';
import type { V3ApiRoutes } from '@/libs/flagship/v3ApiRoutes';
import { CalculatorProviders } from '../../../../../calculator-app/src/app/[countryId]/providers';

const routesSetting = vi.hoisted(() => ({ value: 'v1' as V3ApiRoutes }));
const mockUseFetchMetadata = vi.hoisted(() => vi.fn());

// The Build page's segments below `[countryId]`.
vi.mock('next/navigation', () => ({
  useSelectedLayoutSegments: () => ['(workspace)', 'build'],
}));

vi.mock('@/hooks/useMetadata', () => ({
  useFetchMetadata: mockUseFetchMetadata,
}));

// Outside production the providers load the journey profiler, which needs a window.
vi.mock('@/utils/journeyProfiler', () => ({}));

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

function renderCountryPage() {
  render(
    <CountryProvider value="us">
      <CalculatorProviders>
        <p>Country page</p>
      </CalculatorProviders>
    </CountryProvider>
  );
}

describe('CalculatorProviders metadata routes', () => {
  beforeEach(() => {
    mockUseFetchMetadata.mockClear();
  });

  test.each<V3ApiRoutes>(['v1', 'v2'])(
    'given V3_API_ROUTES is %s then a country page loads its metadata from those routes',
    (routes) => {
      // Given
      routesSetting.value = routes;

      // When
      renderCountryPage();

      // Then
      expect(screen.getByText('Country page')).toBeInTheDocument();
      expect(mockUseFetchMetadata).toHaveBeenLastCalledWith('us', routes);
    }
  );
});
