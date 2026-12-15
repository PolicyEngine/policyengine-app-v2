import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { CountryProvider } from '@/contexts/CountryContext';
import { CalculatorProviders } from '../../../../../calculator-app/src/app/[countryId]/providers';

const selectedLayout = vi.hoisted(() => ({ segments: [] as string[] }));
const mockUseFetchMetadata = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useSelectedLayoutSegments: () => selectedLayout.segments,
}));

vi.mock('@/hooks/useMetadata', () => ({
  useFetchMetadata: mockUseFetchMetadata,
}));

// Outside production the providers load the journey profiler, which needs a window.
vi.mock('@/utils/journeyProfiler', () => ({}));

/**
 * App v3 after the switch: the workspace route group reads the API v2 routes.
 * The function is mocked itself, because mocking the constant doesn't change
 * its default argument.
 */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>();
  return {
    ...original,
    V3_API_ROUTES: 'v2',
    metadataRoutesForRouteGroup: (routeGroup: string | null) =>
      original.metadataRoutesForRouteGroup(routeGroup, 'v2'),
  };
});

function renderCountryPage(segments: string[]) {
  selectedLayout.segments = segments;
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

  test('given an app v3 workspace page then metadata is fetched from the routes app v3 uses', () => {
    // When
    renderCountryPage(['(workspace)', 'build']);

    // Then
    expect(screen.getByText('Country page')).toBeInTheDocument();
    expect(mockUseFetchMetadata).toHaveBeenLastCalledWith('us', 'v2');
  });

  test('given an app v2 page then metadata is fetched from API v1', () => {
    // When
    renderCountryPage(['(calculator)', 'reports']);

    // Then
    expect(mockUseFetchMetadata).toHaveBeenLastCalledWith('us', 'v1');
  });
});
