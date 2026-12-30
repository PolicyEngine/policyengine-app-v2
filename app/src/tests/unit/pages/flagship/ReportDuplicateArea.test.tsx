import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@test-utils';
import { afterEach, expect, test, vi } from 'vitest';
import { fetchReportById } from '@/api/report';
import { CalcOrchestratorProvider } from '@/contexts/CalcOrchestratorContext';
import { cacheCreatedReport } from '@/hooks/useFlagshipReport';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  EXISTING_REPORT_ID,
  EXISTING_REPORT_METADATA,
} from '@/tests/fixtures/hooks/useFlagshipReportMocks';
import { MOCK_UK_REPORT_OUTPUT_WITH_LA } from '@/tests/fixtures/pages/local-authority/localAuthorityComponentMocks';

vi.mock('@/api/report', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/report')>()),
  fetchReportById: vi.fn(),
}));

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

test.each(['created', 'address'])('a duplicate reaches the reader via %s', async (route) => {
  stubPublicApiFetch({});
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const report = {
    ...EXISTING_REPORT_METADATA,
    country_id: 'uk' as const,
    status: 'complete' as const,
    output: JSON.stringify({
      ...MOCK_UK_REPORT_OUTPUT_WITH_LA,
      constituency_impact: [
        { constituency_name: 'First', constituency_code: 'E14001063' },
        { constituency_name: 'Second', constituency_code: 'E14001063' },
      ],
    }),
  };
  if (route === 'created') {
    cacheCreatedReport(client, { report, simulations: [] });
  } else {
    vi.mocked(fetchReportById).mockResolvedValue(report);
  }

  render(
    <QueryClientProvider client={client}>
      <CalcOrchestratorProvider>
        <FlagshipReportPage userReportId={EXISTING_REPORT_ID} />
      </CalcOrchestratorProvider>
    </QueryClientProvider>
  );

  expect(await screen.findByText('Duplicate constituency_code: E14001063')).toBeInTheDocument();
  expect(screen.queryByText('Report not found')).not.toBeInTheDocument();
  expect(fetchReportById).toHaveBeenCalledTimes(route === 'created' ? 0 : 1);
});

test('a keyed result with a repeated code fails before map placement', async () => {
  stubPublicApiFetch({});
  const client = new QueryClient();
  const area = { code: 'E14001063' };
  vi.mocked(fetchReportById).mockResolvedValue({
    ...EXISTING_REPORT_METADATA,
    country_id: 'uk',
    status: 'complete',
    output: JSON.stringify({
      ...MOCK_UK_REPORT_OUTPUT_WITH_LA,
      constituency_impact: { by_constituency: { First: area, Second: area } },
    }),
  });

  render(
    <QueryClientProvider client={client}>
      <CalcOrchestratorProvider>
        <FlagshipReportPage userReportId={EXISTING_REPORT_ID} />
      </CalcOrchestratorProvider>
    </QueryClientProvider>
  );

  expect(await screen.findByText('Duplicate constituency_code: E14001063')).toBeInTheDocument();
});
