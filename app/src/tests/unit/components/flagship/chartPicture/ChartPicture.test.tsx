import { render, screen } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import ChartPicture from '@/components/flagship/chartPicture/ChartPicture';
import { parseSharedChart } from '@/libs/flagship/sharedCharts';
import {
  catalogVariablesEnvelope,
  VARIABLES_PATH,
} from '@/tests/fixtures/api/publicApi/catalogVariablesMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  householdReportItem,
  V2_HOUSEHOLD_REPORT_IDS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { seedV2ModelCatalog, v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  STORED_V2_HOUSEHOLD_ID,
  storedV2Household,
  US_SINGLE_PARENT_V2_BODY,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';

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

  test.each([
    ['summary', 'Household impact', true],
    ['net-income', 'Household impact: net income', false],
  ])(
    "given a household's %s then the picture is that output alone, in one frame",
    async (output, heading, showsWhatChanges) => {
      stubPublicApiFetch({
        [VARIABLES_PATH]: () => jsonResponse(catalogVariablesEnvelope()),
        [`/v2/households/${STORED_V2_HOUSEHOLD_ID}`]: () =>
          jsonResponse(
            v2ItemEnvelope(storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data))
          ),
      });
      await seedV2ModelCatalog();
      const Wrapper = v3Wrapper();

      const { container } = render(
        <Wrapper>
          <ChartPicture
            countryId="us"
            report={householdReportItem()}
            runId={V2_HOUSEHOLD_REPORT_IDS.RUN}
            chart={parseSharedChart(`household_result.${output}`)!}
          />
        </Wrapper>
      );

      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
      expect(!!screen.queryByText('What changes')).toBe(showsWhatChanges);
      expect(container.querySelectorAll('[data-chart-picture]')).toHaveLength(1);
      expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    }
  );
});
