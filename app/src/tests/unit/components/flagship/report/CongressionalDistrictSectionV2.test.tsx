import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import CongressionalDistrictSection from '@/components/flagship/report/CongressionalDistrictSection';
import { CongressionalDistrictDataProvider } from '@/contexts/congressional-district';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { useRegions } from '@/hooks/useRegions';
import { V2_REFORM_POLICY_ID } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { COMPUTE_DISTRICTS_LABEL } from '@/tests/fixtures/components/flagship/report/stateDistrictComputePanelMocks';
import {
  fakeStateDistrictApi,
  NATIONWIDE_OUTPUT_WITH_DISTRICTS,
  STATE_RUNS_YEAR,
  US_STATE_REGIONS,
  type FakeStateApi,
} from '@/tests/fixtures/hooks/useStateDistrictRunsMocks';

vi.mock('@/hooks/useRegions', () => ({
  useRegions: vi.fn(),
}));

vi.mock('@/components/flagship/report/DistrictChoroplethMap', () => ({
  DistrictChoroplethMap: ({ data }: { data: unknown[] }) => (
    <div role="img" aria-label={`District map of ${data.length} districts`} />
  ),
}));

let api: FakeStateApi;

/** Long enough for the state lookups a nationwide v1 report starts at once to be sent. */
const LOOKUP_SETTLE_MS = 200;

/** A nationwide v2 report's Districts tab: its policies are v2 policies. */
function renderNationwideV2Section() {
  api = fakeStateDistrictApi();
  vi.stubGlobal('fetch', api.fetch);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ReportCalculationRoutesContext.Provider value="v2">
        <CongressionalDistrictDataProvider
          reformPolicyId={V2_REFORM_POLICY_ID}
          baselinePolicyId={V2_CURRENT_LAW_POLICY_ID}
          year={STATE_RUNS_YEAR}
          region="us"
        >
          <CongressionalDistrictSection output={NATIONWIDE_OUTPUT_WITH_DISTRICTS} />
        </CongressionalDistrictDataProvider>
      </ReportCalculationRoutesContext.Provider>
    </QueryClientProvider>
  );
}

describe('CongressionalDistrictSection on a v2 report', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useRegions).mockReturnValue({
      data: US_STATE_REGIONS,
      isLoading: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useRegions>);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("given a nationwide report then it sends v1's state runs none of its v2 policies", async () => {
    // When
    renderNationwideV2Section();

    // Then: no v1 state records or economy runs, and no Compute that would start them
    await new Promise((resolve) => setTimeout(resolve, LOOKUP_SETTLE_MS));
    expect(api.reportRequests()).toHaveLength(0);
    expect(api.simulationRequests()).toHaveLength(0);
    expect(api.economyRequests()).toHaveLength(0);
    expect(screen.queryByRole('button', { name: COMPUTE_DISTRICTS_LABEL })).not.toBeInTheDocument();
  });
});
