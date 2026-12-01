import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { Provider as ReduxProvider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CountryProvider } from '@/contexts/CountryContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import type { RunFlagshipReportArgs, V2ReportRunContext } from '@/libs/flagship/runReport';
import { store } from '@/store';
import {
  TEST_POLICYENGINE_VERSION,
  TEST_TAX_BENEFIT_MODEL_ID,
} from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REPORT_RUN_ID,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';

const mockRunFlagshipReport = vi.fn();

vi.mock('@/libs/flagship/runReport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/runReport')>()),
  runFlagshipReport: (...args: unknown[]) => mockRunFlagshipReport(...args),
}));

const PROVISIONS = [
  {
    path: 'gov.irs.credits.ctc.amount',
    breadcrumb: 'CTC',
    unit: null,
    baselineValue: 2000,
    value: 3000,
  },
];

function renderRun(push = vi.fn()) {
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ReduxProvider store={store}>
        <CountryProvider value="us">
          <AuthTestProvider value={makeAuthValue({ status: 'disabled' })}>
            <NavigationProvider value={{ push, replace: vi.fn(), back: vi.fn() }}>
              {children}
            </NavigationProvider>
          </AuthTestProvider>
        </CountryProvider>
      </ReduxProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useRunFlagshipReport(), { wrapper });
}

describe('useRunFlagshipReport and the v2 routes', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
    mockRunFlagshipReport.mockResolvedValue(V2_ECONOMY_REPORT_ID);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("given the v2 catalog is loaded then the run gets its version and the catalog's regions", async () => {
    // Given
    const push = vi.fn();
    const { result } = renderRun(push);

    // When
    await act(() => result.current.run('CTC', 'Draft', PROVISIONS, null, 2026));

    // Then
    const context: V2ReportRunContext = mockRunFlagshipReport.mock.calls[0][0].v2;
    expect(context.catalog).toEqual({
      policyengineVersion: TEST_POLICYENGINE_VERSION,
      taxBenefitModelId: TEST_TAX_BENEFIT_MODEL_ID,
    });
    expect(context.regions.map((region) => region.name)).toContain('state/ca');
    expect(push).toHaveBeenCalledWith(`/us/report/${V2_ECONOMY_REPORT_ID}`);
  });

  test('given a run kept only in this browser then its report page opens at the run API v2 started', async () => {
    // Given: the run hands back no saved row, and the run its link must name
    const push = vi.fn();
    mockRunFlagshipReport.mockImplementation(async (args: RunFlagshipReportArgs) => {
      args.onV2RecordsCreated?.({ savedReport: null, policies: [], pathRunId: V2_REPORT_RUN_ID });
      return V2_ECONOMY_REPORT_ID;
    });
    const { result } = renderRun(push);

    // When
    await act(() => result.current.run('CTC', 'Draft', PROVISIONS, null, 2026));

    // Then
    expect(push).toHaveBeenCalledWith(`/us/report/${V2_ECONOMY_REPORT_ID}?run=${V2_REPORT_RUN_ID}`);
  });

  test('given a transfer of a report kept only in this browser then its report page opens at the new run', async () => {
    // Given: the saved report's page shows the old report; the run moves it onto a new one
    const push = vi.fn();
    mockRunFlagshipReport.mockImplementation(async (args: RunFlagshipReportArgs) => {
      args.onV2RecordsCreated?.({ savedReport: null, policies: [], pathRunId: V2_REPORT_RUN_ID });
      return V2_ECONOMY_REPORT_ID;
    });
    const { result } = renderRun(push);

    // When
    await act(() =>
      result.current.run('CTC', 'Draft', PROVISIONS, null, 2026, {
        savedReportId: 'lfr-saved-record',
        currentLink: '4512',
      })
    );

    // Then
    expect(mockRunFlagshipReport.mock.calls[0][0].savedReportId).toBe('lfr-saved-record');
    expect(push).toHaveBeenCalledWith(`/us/report/${V2_ECONOMY_REPORT_ID}?run=${V2_REPORT_RUN_ID}`);
  });
});
