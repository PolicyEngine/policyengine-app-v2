import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fetchLocalAreaBreakdown } from '@/api/societyWideCalculation';
import UKLocalAreaSection from '@/components/flagship/report/UKLocalAreaSection';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import {
  NATIONAL_OUTPUT_WITHOUT_AREAS,
  UK_SECTION_PROPS,
} from '@/tests/fixtures/components/flagship/report/ukLocalAreaSectionMocks';
import { COMPUTE_BUTTON_LABEL } from '@/tests/fixtures/components/report/UKLocalAreaComputePanelMocks';
import { mockUKBoundaryFetch } from '@/tests/fixtures/components/visualization/choropleth/ukAreaChoroplethMapMocks';

vi.mock('@/api/societyWideCalculation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/societyWideCalculation')>()),
  fetchLocalAreaBreakdown: vi.fn(),
}));

vi.mock('@/hooks/useRegions', async () => {
  const { UK_METADATA_REGIONS } =
    await import('@/tests/fixtures/adapters/ukLocalAreaBreakdownAdapterMocks');
  return { useRegions: () => ({ data: UK_METADATA_REGIONS }) };
});

describe('UKLocalAreaSection on a v2 report', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockUKBoundaryFetch());
    vi.clearAllMocks();
  });

  test('given a result without area impacts then it offers no v1 breakdown run', () => {
    // When
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReportCalculationRoutesContext.Provider value="v2">
          <UKLocalAreaSection output={NATIONAL_OUTPUT_WITHOUT_AREAS} {...UK_SECTION_PROPS} />
        </ReportCalculationRoutesContext.Provider>
      </QueryClientProvider>,
      'uk'
    );

    // Then
    expect(screen.queryByRole('button', { name: COMPUTE_BUTTON_LABEL })).not.toBeInTheDocument();
    expect(vi.mocked(fetchLocalAreaBreakdown)).not.toHaveBeenCalled();
  });
});
