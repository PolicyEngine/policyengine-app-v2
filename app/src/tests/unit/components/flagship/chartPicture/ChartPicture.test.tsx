import { render, screen } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import ChartPicture from '@/components/flagship/chartPicture/ChartPicture';
import { parseSharedChart } from '@/libs/flagship/sharedCharts';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { V2_REPORT_RUN_ID, v2EconomyReport } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { seedV2ModelCatalog, v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';

vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

describe("a chart's picture", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("given the places' names can't be read then it shows an error, not the place's code", async () => {
    stubPublicApiFetch({
      '/v2/model-catalog': () => jsonResponse({ status: 'error', message: 'Unavailable' }, 503),
    });
    await seedV2ModelCatalog();
    const Wrapper = v3Wrapper();

    render(
      <Wrapper>
        <ChartPicture
          countryId="us"
          report={v2EconomyReport()}
          runId={V2_REPORT_RUN_ID}
          chart={parseSharedChart('winners_and_losers')!}
        />
      </Wrapper>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  test("given the places' names then the picture is headed by the report's place and year", async () => {
    stubPublicApiFetch();
    await seedV2ModelCatalog();
    const Wrapper = v3Wrapper();

    render(
      <Wrapper>
        <ChartPicture
          countryId="us"
          report={v2EconomyReport()}
          runId={V2_REPORT_RUN_ID}
          chart={parseSharedChart('winners_and_losers')!}
        />
      </Wrapper>
    );

    expect(screen.getByRole('heading', { name: 'Winners and losers' })).toBeInTheDocument();
    expect(screen.getByText('California · 2026')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
