import { QueryClientProvider } from '@tanstack/react-query';
import { renderWithCountry, screen } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import ReformsPage from '@/pages/flagship/Reforms.page';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 before the switch: V3_API_ROUTES is 'v1', which has no dynamics. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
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

describe('ReformsPage saved dynamics with v3 on the v1 routes', () => {
  test('given the API v1 routes then your library has no dynamics and reads none', async () => {
    // When
    renderWithCountry(
      <QueryClientProvider client={testQueryClient()}>
        <ReformsPage />
      </QueryClientProvider>,
      'us',
      '/us/reforms?filter=yours'
    );

    // Then
    expect(await screen.findByText('No saved reforms yet.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Dynamics' })).toBeNull();
    expect(mockFindSavedDynamics).not.toHaveBeenCalled();
  });
});
