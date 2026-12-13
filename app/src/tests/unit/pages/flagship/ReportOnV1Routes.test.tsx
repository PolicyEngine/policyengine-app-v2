import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useStartCalculationOnLoad } from '@/hooks/useStartCalculationOnLoad';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { requestsTo, stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_LEGACY_REPORT_NUMBER,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { EXISTING_REPORT_ID } from '@/tests/fixtures/hooks/useFlagshipReportMocks';
import { REMOVED_US_PARAMETER } from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import { reportWithRemovedParameterRoutes } from '@/tests/fixtures/pages/flagship/reportOnV1RoutesMocks';

/** The v1 report view starts its calculation through the orchestrator, which this test leaves out. */
vi.mock('@/hooks/useStartCalculationOnLoad', () => ({
  useStartCalculationOnLoad: vi.fn(),
}));

function renderPage(link: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <FlagshipReportPage userReportId={link} />
    </QueryClientProvider>
  );
}

describe('FlagshipReportPage before the switch (V3_API_ROUTES v1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test(
    'given stored results and a removed parameter then both changes show alongside the notice',
    { timeout: 30_000 },
    async () => {
      // Given
      seedDeductionMetadata();
      stubPublicApiFetch(reportWithRemovedParameterRoutes('complete', [REMOVED_US_PARAMETER]));

      // When
      renderPage(EXISTING_REPORT_ID);

      // Then
      expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(REMOVED_US_PARAMETER);
      const changes = within(await screen.findByRole('region', { name: 'Policy changes' }));
      expect(changes.getByRole('cell', { name: '$20,000' })).toBeInTheDocument();
      expect(changes.getByText(REMOVED_US_PARAMETER)).toBeInTheDocument();
      expect(changes.getByRole('cell', { name: '0' })).toBeInTheDocument();
      expect(useStartCalculationOnLoad).not.toHaveBeenCalledWith(
        expect.objectContaining({ enabled: true })
      );
    }
  );

  test(
    'given a pending report and an unchecked removed parameter then its changes show and no calculation starts',
    { timeout: 30_000 },
    async () => {
      // Given
      seedDeductionMetadata();
      stubPublicApiFetch(reportWithRemovedParameterRoutes('pending', null));

      // When
      renderPage(EXISTING_REPORT_ID);

      // Then
      expect(await screen.findByRole('alert')).toHaveTextContent(REMOVED_US_PARAMETER);
      const changes = within(await screen.findByRole('region', { name: 'Policy changes' }));
      expect(changes.getByText(REMOVED_US_PARAMETER)).toBeInTheDocument();
      expect(changes.getByRole('cell', { name: '$20,000' })).toBeInTheDocument();
      expect(useStartCalculationOnLoad).not.toHaveBeenCalledWith(
        expect.objectContaining({ enabled: true })
      );
    }
  );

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
