import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import HouseholdBreakdowns, {
  type HouseholdBreakdownView,
} from '@/components/flagship/report/household/HouseholdBreakdowns';
import {
  policyRecordWithoutParameters,
  SPM_REVIEW_BREAKDOWN_SOURCE,
  variationWithSPMReceipt,
} from '@/tests/fixtures/components/flagship/report/householdBreakdownsSPMMocks';
import { reviewMetadata } from '@/tests/fixtures/spm/spmReviewMocks';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

/**
 * App v3's Household tab hides the SPM methodology footnote under its
 * variation views, as it did before the US SPM geography choice: the
 * footnote was app v2's report's. The calculations still carry their SPM
 * settings and receipt.
 */

const mockFetchPolicyById = vi.fn();
const mockUseHouseholdVariation = vi.fn();

// The US model's variables, loaded, so the views can read the variation.
vi.mock('react-redux', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-redux')>()),
  useSelector: (selector: (state: any) => unknown) => selector({ metadata: reviewMetadata }),
}));
vi.mock('@/api/policy', () => ({
  fetchPolicyById: (...args: unknown[]) => mockFetchPolicyById(...args),
}));
// The model's parameters, loaded: the policies parse at once.
vi.mock('@/hooks/useParameterMetadata', () => ({
  useParameterMetadata: () => ({ parameters: {}, isReady: true }),
}));
// Each policy's variation, calculated with its SPM settings and receipt.
vi.mock('@/hooks/useHouseholdVariation', () => ({
  useHouseholdVariation: (params: unknown) => mockUseHouseholdVariation(params),
}));
// The earnings charts, tested on their own: stand-ins show that the chart drew.
vi.mock('@/pages/report-output/earnings-variation/BaselineAndReformChart', () => ({
  default: () => <div>Earnings chart</div>,
}));
vi.mock('@/pages/report-output/earnings-variation/BaselineOnlyChart', () => ({
  default: () => <div>Earnings chart</div>,
}));
// jsdom has no layout, so the container hands each chart a fixed size.
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) => (
      <div style={{ width: 700, height: 260 }}>
        {React.cloneElement(children, { width: 700, height: 260 } as any)}
      </div>
    ),
  };
});

function renderBreakdowns(view: HouseholdBreakdownView) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <HouseholdBreakdowns view={view} source={SPM_REVIEW_BREAKDOWN_SOURCE} />
    </QueryClientProvider>
  );
}

const variationMethodology = () =>
  screen.queryByRole('region', { name: 'SPM variation methodology' });

describe('HouseholdBreakdowns SPM methodology', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchPolicyById.mockImplementation(async (_country: string, policyId: string) =>
      policyRecordWithoutParameters(policyId)
    );
    mockUseHouseholdVariation.mockImplementation(variationWithSPMReceipt);
  });

  test('given a variation calculated with SPM settings then the earnings variation shows no SPM methodology', async () => {
    renderBreakdowns('earnings-variation');

    expect(await screen.findByText('Earnings chart')).toBeInTheDocument();
    expect(variationMethodology()).not.toBeInTheDocument();
  });

  test('given a variation calculated with SPM settings then the marginal tax rates show no SPM methodology', async () => {
    renderBreakdowns('marginal-tax-rates');

    expect(
      await screen.findByText(/Marginal tax rates show the percentage of the next dollar/)
    ).toBeInTheDocument();
    expect(variationMethodology()).not.toBeInTheDocument();
  });
});
