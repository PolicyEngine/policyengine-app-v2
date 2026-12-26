import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  findV2ReportsByDatasetIndependentKey,
  submitV2LocalAreaReport,
} from '@/api/v2LocalAreaReports';
import { fetchV2Report, type V2EconomyReportItem } from '@/api/v2Reports';
import ReportView from '@/components/flagship/report/ReportView';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { V2ShownReportContext } from '@/contexts/V2ShownReportContext';
import {
  UK_DATASET_INDEPENDENT_KEY,
  ukNationalReport,
} from '@/tests/fixtures/api/publicApi/v2LocalAreaReportMocks';
import {
  NEXT_YEAR_KEY,
  nextYearReport,
  ON_OPEN_CARD_COPY,
  PLAIN_CARD_COPY,
  V2_NATIONAL_OUTPUT_WITHOUT_AREAS,
} from '@/tests/fixtures/components/flagship/report/ukLocalAreaSectionDataSourceMocks';
import {
  NATIONAL_OUTPUT_WITHOUT_AREAS,
  UK_REPORT_SOURCE_NOTE,
  UK_REPORT_TITLE,
  UK_SECTION_PROPS,
} from '@/tests/fixtures/components/flagship/report/ukLocalAreaSectionMocks';
import { mockUKBoundaryFetch } from '@/tests/fixtures/components/visualization/choropleth/ukAreaChoroplethMapMocks';
import {
  calculatingLocalAreaReport,
  olderNationalReport,
} from '@/tests/fixtures/hooks/useV2LocalAreaReportMocks';

vi.mock('@/api/v2LocalAreaReports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2LocalAreaReports')>()),
  findV2ReportsByDatasetIndependentKey: vi.fn(),
  submitV2LocalAreaReport: vi.fn(),
}));

vi.mock('@/api/v2Reports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2Reports')>()),
  fetchV2Report: vi.fn(),
}));

const mockFind = vi.mocked(findV2ReportsByDatasetIndependentKey);

function reportView(
  shown: V2EconomyReportItem,
  year = UK_SECTION_PROPS.year,
  output: typeof V2_NATIONAL_OUTPUT_WITHOUT_AREAS = V2_NATIONAL_OUTPUT_WITHOUT_AREAS
) {
  return (
    <ReportCalculationRoutesContext.Provider value="v2">
      <V2ShownReportContext.Provider value={{ report: shown }}>
        <ReportView
          title={UK_REPORT_TITLE}
          sourceNote={UK_REPORT_SOURCE_NOTE}
          provisions={[]}
          year={year}
          region={UK_SECTION_PROPS.region}
          reformPolicyId={UK_SECTION_PROPS.reformPolicyId}
          baselinePolicyId={UK_SECTION_PROPS.baselinePolicyId}
          output={output}
          calibration={null}
          trackRecord={null}
        />
      </V2ShownReportContext.Provider>
    </ReportCalculationRoutesContext.Provider>
  );
}

function renderV2UKReport(
  shown: V2EconomyReportItem = ukNationalReport(),
  output: typeof V2_NATIONAL_OUTPUT_WITHOUT_AREAS = V2_NATIONAL_OUTPUT_WITHOUT_AREAS
) {
  const fetchStub = mockUKBoundaryFetch();
  vi.stubGlobal('fetch', fetchStub);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={queryClient}>
      {reportView(shown, UK_SECTION_PROPS.year, output)}
    </QueryClientProvider>,
    'uk'
  );
  const showYear = (shown: V2EconomyReportItem, year: string) =>
    view.rerender(
      <QueryClientProvider client={queryClient}>{reportView(shown, year)}</QueryClientProvider>
    );
  return { fetchStub, showYear };
}

const economyRequestsOf = (fetchStub: ReturnType<typeof mockUKBoundaryFetch>) =>
  fetchStub.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('/economy/'));

describe('ReportView UK local areas on the API v2 routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFind.mockResolvedValue([ukNationalReport()]);
    vi.mocked(submitV2LocalAreaReport).mockResolvedValue(calculatingLocalAreaReport());
    vi.mocked(fetchV2Report).mockResolvedValue(calculatingLocalAreaReport());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given results without local areas then nothing calculates them before the Local areas tab opens', async () => {
    // When
    const { fetchStub } = renderV2UKReport();

    // Then: wait out a render's effects; no API v1 breakdown and no local-area report goes.
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Local areas' })).toBeVisible());
    expect(economyRequestsOf(fetchStub)).toEqual([]);
    expect(mockFind).not.toHaveBeenCalled();
    expect(vi.mocked(submitV2LocalAreaReport)).not.toHaveBeenCalled();
  });

  test('given a result from a release that serves local-area breakdowns then nothing calculates them before the Local areas tab opens', async () => {
    // When: a result API v1's background start would act on, shown on the API v2 routes.
    const { fetchStub } = renderV2UKReport(ukNationalReport(), NATIONAL_OUTPUT_WITHOUT_AREAS);

    // Then
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Local areas' })).toBeVisible());
    expect(economyRequestsOf(fetchStub)).toEqual([]);
    expect(mockFind).not.toHaveBeenCalled();
  });

  test('given results without local areas then the overview card says they calculate when the tab opens', () => {
    // When
    renderV2UKReport();

    // Then
    expect(screen.getByRole('button', { name: 'Explore local areas' })).toHaveTextContent(
      ON_OPEN_CARD_COPY
    );
  });

  test('given the Local areas tab opened then it searches for the report’s local-area report', async () => {
    // Given
    const user = userEvent.setup();
    const { fetchStub } = renderV2UKReport();

    // When
    await user.click(screen.getByRole('tab', { name: 'Local areas' }));

    // Then
    await waitFor(() =>
      expect(mockFind).toHaveBeenCalledWith('uk', UK_DATASET_INDEPENDENT_KEY, expect.anything())
    );
    expect(economyRequestsOf(fetchStub)).toEqual([]);
  });

  test('given the tab visited and then hidden then another year’s report searches for nothing until the tab opens again', async () => {
    // Given
    const user = userEvent.setup();
    const { showYear } = renderV2UKReport();
    await user.click(screen.getByRole('tab', { name: 'Local areas' }));
    await waitFor(() =>
      expect(mockFind).toHaveBeenCalledWith('uk', UK_DATASET_INDEPENDENT_KEY, expect.anything())
    );
    await user.click(screen.getByRole('tab', { name: 'Overview' }));

    // When
    showYear(nextYearReport(), '2027');

    // Then
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Overview' })).toBeVisible());
    expect(mockFind).not.toHaveBeenCalledWith('uk', NEXT_YEAR_KEY, expect.anything());
    await user.click(screen.getByRole('tab', { name: 'Local areas' }));
    await waitFor(() =>
      expect(mockFind).toHaveBeenCalledWith('uk', NEXT_YEAR_KEY, expect.anything())
    );
  });

  test('given a national run on an older version then the overview card promises no calculation', () => {
    // When
    renderV2UKReport(olderNationalReport());

    // Then
    expect(screen.getByRole('button', { name: 'Explore local areas' })).toHaveTextContent(
      PLAIN_CARD_COPY
    );
    expect(screen.getByRole('button', { name: 'Explore local areas' })).not.toHaveTextContent(
      /when you open the tab/
    );
  });
});
