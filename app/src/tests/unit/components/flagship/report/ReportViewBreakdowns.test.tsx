import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { V2_CURRENT_LAW_POLICY_ID, type V2EconomyReportItem } from '@/api/v2Reports';
import ReportView from '@/components/flagship/report/ReportView';
import { useGeoJSONLoader } from '@/components/visualization/choropleth/useGeoJSONLoader';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { V2ShownReportContext } from '@/contexts/V2ShownReportContext';
import { jsonResponse } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { V2_REFORM_POLICY_ID } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { hexMapFile } from '@/tests/fixtures/components/flagship/report/survey-households/districtMapMocks';
import {
  fakeSurveyHouseholdsApi,
  MONTANA_REGION,
  montanaSurveyHouseholds,
  surveyHouseholdsEnvelope,
  surveyHouseholdsPath,
} from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';
import { allowSharedSelectPointerEvents } from '@/tests/fixtures/components/ui/searchableSelectMocks';
import {
  stateReportAnswer,
  stateReportIdOf,
  stateRunIdOf,
  US_NATIONWIDE_RUN_ID,
  US_REPORT_YEAR,
  usNationwideReport,
  V2_NATIONWIDE_OUTPUT_WITHOUT_DISTRICTS,
} from '@/tests/fixtures/hooks/useV2StateDistrictRunsMocks';
import { readerApi } from '@/tests/fixtures/hooks/v2ReaderApiMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

// An API v2 page sends its report requests as its reader.
vi.mock('@/hooks/useV2Reports', async (importOriginal) => {
  const { READER_API_CLIENT } = await import('@/tests/fixtures/hooks/v2ReaderApiMocks');
  return {
    ...(await importOriginal<typeof import('@/hooks/useV2Reports')>()),
    useV2ReportClient: () => READER_API_CLIENT,
  };
});

// The tab's district chart reads the hex map's file.
vi.mock('@/components/visualization/choropleth/useGeoJSONLoader');

const HEX_MAP = hexMapFile();

interface ReportOptions {
  countryId?: 'us' | 'uk';
  region?: string;
  /** The address's query string. */
  search?: string;
  /** Whether the report's results are in. */
  finished?: boolean;
  /** Whether the report is saved on API v1 alone: its page has no API v2 report. */
  savedOnApiV1?: boolean;
  /** The API v2 report the page shows, once its results are in. */
  shown?: V2EconomyReportItem;
  /** Whether the report is of current law alone, with no reform to compare. */
  currentLawOnly?: boolean;
}

function renderReport({
  countryId = 'us',
  region = countryId,
  search = '',
  finished = true,
  savedOnApiV1 = false,
  shown = usNationwideReport(),
  currentLawOnly = false,
}: ReportOptions = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const output =
    countryId === 'us' ? V2_NATIONWIDE_OUTPUT_WITHOUT_DISTRICTS : createMockSocietyWideOutput();
  render(
    <QueryClientProvider client={queryClient}>
      <LocationProvider value={{ pathname: `/${countryId}/report/3741`, search }}>
        <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
          <ReportCalculationRoutesContext.Provider value={savedOnApiV1 ? 'v1' : 'v2'}>
            <V2ShownReportContext.Provider
              value={finished && countryId === 'us' && !savedOnApiV1 ? { report: shown } : null}
            >
              <ReportView
                title="Higher CTC"
                sourceNote="Hand-built"
                provisions={[]}
                year={String(US_REPORT_YEAR)}
                region={region}
                reformPolicyId={V2_REFORM_POLICY_ID}
                baselinePolicyId={V2_CURRENT_LAW_POLICY_ID}
                output={finished ? output : null}
                pending={<p>Calculating the report</p>}
                calibration={null}
                trackRecord={null}
                currentLawOnly={currentLawOnly}
              />
            </V2ShownReportContext.Provider>
          </ReportCalculationRoutesContext.Provider>
        </NavigationProvider>
      </LocationProvider>
    </QueryClientProvider>,
    countryId
  );
}

const tabNames = () =>
  within(screen.getByRole('tablist', { name: 'Report sections' }))
    .getAllByRole('tab')
    .map((tab) => tab.textContent);

const openTab = () => screen.getByRole('tab', { selected: true });

describe('ReportView Breakdowns tab', () => {
  let api: ReturnType<typeof fakeSurveyHouseholdsApi>;

  beforeAll(allowSharedSelectPointerEvents);

  beforeEach(() => {
    api = fakeSurveyHouseholdsApi();
    readerApi.fetch = api.fetch;
    vi.mocked(useGeoJSONLoader).mockReturnValue({ geoJSON: HEX_MAP, loading: false, error: null });
  });

  test('given a US nationwide report then the Breakdowns tab comes after Districts', () => {
    // When
    renderReport();

    // Then
    const names = tabNames();
    expect(names.indexOf('Breakdowns')).toBe(names.indexOf('Districts') + 1);
    expect(names.indexOf('Breakdowns')).toBeGreaterThan(0);
  });

  test('given a US nationwide report saved on API v1 then it has no Breakdowns tab, and the address opens the Overview', () => {
    // When
    renderReport({ savedOnApiV1: true, search: 'tab=breakdowns' });

    // Then
    expect(tabNames()).not.toContain('Breakdowns');
    expect(openTab()).toHaveTextContent('Overview');
    expect(api.requests()).toHaveLength(0);
  });

  test('given the tab not opened then the report’s households are not asked for', () => {
    // When
    renderReport();

    // Then
    expect(api.requests()).toHaveLength(0);
  });

  test('given an address that opens the tab then it reads the shown run’s households', async () => {
    // When
    renderReport({ search: '?tab=breakdowns' });

    // Then
    expect(openTab()).toHaveAccessibleName('Breakdowns');
    expect(
      within(screen.getByRole('tabpanel')).getByRole('heading', { name: 'Households' })
    ).toBeInTheDocument();
    await waitFor(() => expect(api.requests()).toHaveLength(1));
    expect(api.requests()[0].searchParams.get('run_id')).toBe(US_NATIONWIDE_RUN_ID);
  });

  test('given a US state report then the Breakdowns tab comes after Districts and reads the shown run’s households', async () => {
    // Given
    const user = userEvent.setup();
    api = fakeSurveyHouseholdsApi(() =>
      jsonResponse(surveyHouseholdsEnvelope(montanaSurveyHouseholds()))
    );
    readerApi.fetch = api.fetch;

    // When
    renderReport({
      region: MONTANA_REGION,
      shown: stateReportAnswer(MONTANA_REGION, 0),
      search: '?tab=breakdowns',
    });

    // Then
    const names = tabNames();
    expect(names.indexOf('Breakdowns')).toBe(names.indexOf('Districts') + 1);
    expect(openTab()).toHaveAccessibleName('Breakdowns');
    await waitFor(() => expect(api.requests()).toHaveLength(1));
    const [request] = api.requests();
    expect(request.pathname).toContain(surveyHouseholdsPath(stateReportIdOf(MONTANA_REGION)));
    expect(request.searchParams.get('run_id')).toBe(stateRunIdOf(MONTANA_REGION));

    // When
    await user.click(await screen.findByRole('combobox', { name: 'Color' }));

    // Then: the tab is the state's own, so no color tells its households apart by state
    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual([
      'Change in net income',
      'Income decile',
      'People in the household',
    ]);
  });

  test.each([
    { report: 'of current law alone', options: { currentLawOnly: true } },
    { report: 'saved on API v1', options: { savedOnApiV1: true } },
  ])(
    'given a US state report $report then it has no Breakdowns tab, and an address naming it opens the Overview',
    ({ options }) => {
      // When
      renderReport({
        region: MONTANA_REGION,
        shown: stateReportAnswer(MONTANA_REGION, 0),
        search: '?tab=breakdowns',
        ...options,
      });

      // Then
      expect(tabNames()).not.toContain('Breakdowns');
      expect(openTab()).toHaveAccessibleName('Overview');
      expect(api.requests()).toHaveLength(0);
    }
  );

  test('given a report still calculating then the tab says so and asks for no households', () => {
    // When
    renderReport({ search: '?tab=breakdowns', finished: false });

    // Then
    expect(within(screen.getByRole('tabpanel')).getByText('Calculating the report')).toBeVisible();
    expect(api.requests()).toHaveLength(0);
  });

  test.each([
    { report: 'a UK report', countryId: 'uk', region: 'uk' },
    { report: 'a UK report on a country', countryId: 'uk', region: 'country/scotland' },
    { report: 'a UK report on a constituency', countryId: 'uk', region: 'constituency/Bedford' },
    { report: 'a UK report on state/ca', countryId: 'uk', region: 'state/ca' },
    { report: 'a district report', countryId: 'us', region: 'congressional_district/CA-12' },
  ] as const)(
    'given $report then it has no Breakdowns tab, and an address naming it opens the Overview',
    ({ countryId, region }) => {
      // When
      renderReport({ countryId, region, search: '?tab=breakdowns' });

      // Then
      expect(tabNames()).not.toContain('Breakdowns');
      expect(openTab()).toHaveAccessibleName('Overview');
      expect(api.requests()).toHaveLength(0);
    }
  );
});
