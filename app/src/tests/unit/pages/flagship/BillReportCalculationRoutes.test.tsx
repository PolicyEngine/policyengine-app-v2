import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { BillEconomy } from '@/hooks/useBillEconomy';
import BillReportPage from '@/pages/flagship/BillReport.page';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  v2EconomyReport,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { TRACKED_BILL } from '@/tests/fixtures/libs/flagship/trackedBillMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

const mockFetchTrackerBills = vi.fn();

vi.mock('@/api/billFeed', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/billFeed')>();
  return {
    ...actual,
    fetchTrackerBills: () => mockFetchTrackerBills(),
    fetchTrackerBillDistricts: () => Promise.resolve(null),
  };
});

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const mockUseBillEconomy = vi.fn();

vi.mock('@/hooks/useBillEconomy', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useBillEconomy')>()),
  useBillEconomy: (...args: unknown[]) => mockUseBillEconomy(...args),
}));

/**
 * The report's sections, reduced to the routes their calculations are told
 * to use, the report they are told the results come from, and what stands
 * in for the results until they are in.
 */
vi.mock('@/components/flagship/report/ReportView', async () => {
  const { useReportCalculationRoutes } = await import('@/contexts/ReportCalculationRoutesContext');
  const { useV2ShownReport } = await import('@/contexts/V2ShownReportContext');
  return {
    default: function ReportSectionsRoutes({ pending }: { pending: React.ReactNode }) {
      return (
        <div>
          <div>Sections calculate on the {useReportCalculationRoutes()} routes</div>
          <div>Results from report {useV2ShownReport()?.report.id ?? 'none'}</div>
          {pending}
        </div>
      );
    },
  };
});

function billEconomy(overrides: Partial<BillEconomy> = {}): BillEconomy {
  return {
    output: null,
    status: 'pending',
    reformPolicyId: '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
    baselinePolicyId: 'current-law',
    year: '2026',
    region: 'us',
    retry: vi.fn(),
    ...overrides,
  };
}

function renderBillPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <BillReportPage billId={TRACKED_BILL.id} />
    </QueryClientProvider>
  );
}

async function loadFullResults() {
  const user = userEvent.setup();
  renderBillPage();
  await user.click(await screen.findByRole('button', { name: 'Calculate full results' }));
}

describe('BillReportPage and the routes its sections calculate on', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchTrackerBills.mockResolvedValue([TRACKED_BILL]);
    mockUseBillEconomy.mockReturnValue(billEconomy());
    stubPublicApiFetch({
      '/v2/model-catalog/parameters': (url: URL) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given app v3 on the v2 routes then the sections calculate on the v2 routes', async () => {
    // When
    renderBillPage();

    // Then: its policies are v2 policies, so no section runs them on the v1 routes
    const sections = await screen.findByText(/^Sections calculate on the v[12] routes$/);
    expect(sections).toHaveTextContent('Sections calculate on the v2 routes');
  });

  test("given the full results are in then the sections are given the bill's API v2 report", async () => {
    // Given
    const report = v2EconomyReport();
    mockUseBillEconomy.mockReturnValue(
      billEconomy({ status: 'complete', output: createMockSocietyWideOutput(), report })
    );

    // When
    await loadFullResults();

    // Then
    expect(await screen.findByText(`Results from report ${report.id}`)).toBeInTheDocument();
  });

  test('given the full results are still calculating then the sections are given no report', async () => {
    // Given
    mockUseBillEconomy.mockReturnValue(billEconomy({ report: v2RunningEconomyReport() }));

    // When
    await loadFullResults();

    // Then
    expect(await screen.findByText('Calculating the full results')).toBeInTheDocument();
    expect(screen.getByText('Results from report none')).toBeInTheDocument();
  });

  test('given the full results are calculating then the card shows the time taken and a percentage', async () => {
    // Given
    mockUseBillEconomy.mockReturnValue(billEconomy({ startedAt: Date.now() - 60_000 }));

    // When
    await loadFullResults();

    // Then
    const card = (await screen.findByText('Calculating the full results')).closest(
      '[role="status"]'
    );
    expect(card).toHaveTextContent(/1m \ds · \d+%/);
  });
});
