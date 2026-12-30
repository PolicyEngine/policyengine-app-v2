import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { requestsTo, stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_LEGACY_REPORT_NUMBER,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

/** The v1 report view starts its calculation through the orchestrator, which this test leaves out. */
vi.mock('@/hooks/useStartCalculationOnLoad', () => ({
  useStartCalculationOnLoad: () => undefined,
}));

function renderPage(link: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <FlagshipReportPage userReportId={link} />
    </QueryClientProvider>
  );
}

describe("FlagshipReportPage on API v1's routes", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a v1 report number then the v1 report is read and no v2 report is looked up', async () => {
    // Given
    const fetchStub = stubPublicApiFetch();

    // When
    renderPage(String(V2_LEGACY_REPORT_NUMBER));

    // Then
    await waitFor(() =>
      expect(requestsTo(fetchStub, `/us/report/${V2_LEGACY_REPORT_NUMBER}`).length).toBeGreaterThan(
        0
      )
    );
    expect(
      requestsTo(fetchStub, `/v2/reports/by-legacy-number/${V2_LEGACY_REPORT_NUMBER}`)
    ).toHaveLength(0);
  });

  test('given a UUID link then the saved report is read and no v2 report is', async () => {
    // Given
    const fetchStub = stubPublicApiFetch();

    // When
    renderPage(V2_ECONOMY_REPORT_ID);

    // Then
    await waitFor(() =>
      expect(
        requestsTo(fetchStub, `/v2/shared-reports/${V2_ECONOMY_REPORT_ID}`).length
      ).toBeGreaterThan(0)
    );
    expect(requestsTo(fetchStub, `/v2/reports/${V2_ECONOMY_REPORT_ID}`)).toHaveLength(0);
  });
});
