import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fetchLocalAreaBreakdown } from '@/api/societyWideCalculation';
import {
  findV2ReportsByDatasetIndependentKey,
  submitV2LocalAreaReport,
} from '@/api/v2LocalAreaReports';
import { listV2ReportRuns, rerunV2Report } from '@/api/v2ReportRuns';
import { fetchV2Report } from '@/api/v2Reports';
import { V2ApiError } from '@/api/v2UserClient';
import UKLocalAreaSection from '@/components/flagship/report/UKLocalAreaSection';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { ReportRerunContext, type ReportRerun } from '@/contexts/ReportRerunContext';
import { V2ShownReportContext, type V2ShownReport } from '@/contexts/V2ShownReportContext';
import {
  NO_LOCAL_AREA_DATASET_MESSAGE,
  UK_CURRENT_VERSIONS,
  UK_LOCAL_AREA_REPORT_ID,
  ukLocalAreaReport,
  ukNationalReport,
} from '@/tests/fixtures/api/publicApi/v2LocalAreaReportMocks';
import {
  CONSTITUENCY_MAP_TITLE,
  NO_LOCAL_AREA_DATASET_TEXT,
  OLDER_VERSIONS_TEXT,
  RERUN_WITH_LOCAL_AREAS_LABEL,
  TWO_WITHHELD_CONSTITUENCIES_NOTE,
  V2_NATIONAL_OUTPUT_WITHOUT_AREAS,
} from '@/tests/fixtures/components/flagship/report/ukLocalAreaSectionDataSourceMocks';
import {
  STORED_OUTPUT_WITH_AREAS,
  UK_SECTION_PROPS,
} from '@/tests/fixtures/components/flagship/report/ukLocalAreaSectionMocks';
import {
  COMPUTE_BUTTON_LABEL,
  COMPUTING_MESSAGE,
  ERROR_MESSAGE,
} from '@/tests/fixtures/components/report/UKLocalAreaComputePanelMocks';
import { mockUKBoundaryFetch } from '@/tests/fixtures/components/visualization/choropleth/ukAreaChoroplethMapMocks';
import {
  calculatingLocalAreaReport,
  failedLocalAreaReport,
  localAreaRunOn,
  NEW_LOCAL_AREA_RUN_ID,
  olderNationalReport,
  PAGE_RERUN_FAILURE_MESSAGE,
  pageRerun,
  readerPageRerun,
  runListOf,
  runningPageRerunState,
} from '@/tests/fixtures/hooks/useV2LocalAreaReportMocks';

vi.mock('@/api/societyWideCalculation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/societyWideCalculation')>()),
  fetchLocalAreaBreakdown: vi.fn(),
}));

vi.mock('@/api/v2LocalAreaReports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2LocalAreaReports')>()),
  findV2ReportsByDatasetIndependentKey: vi.fn(),
  submitV2LocalAreaReport: vi.fn(),
}));

vi.mock('@/api/v2ReportRuns', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2ReportRuns')>()),
  listV2ReportRuns: vi.fn(),
  rerunV2Report: vi.fn(),
}));

vi.mock('@/api/v2Reports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2Reports')>()),
  fetchV2Report: vi.fn(),
}));

const mockFind = vi.mocked(findV2ReportsByDatasetIndependentKey);
const mockSubmit = vi.mocked(submitV2LocalAreaReport);
const mockListRuns = vi.mocked(listV2ReportRuns);
const mockRerun = vi.mocked(rerunV2Report);
const mockFetchReport = vi.mocked(fetchV2Report);

interface V2SectionSetup {
  output?: typeof V2_NATIONAL_OUTPUT_WITHOUT_AREAS;
  shown?: V2ShownReport | null;
  /** The page's re-run, as ReportRerunContext gives it; none outside a page that offers one. */
  reportRerun?: ReportRerun | null;
  open?: boolean;
}

function sectionTree({
  output = V2_NATIONAL_OUTPUT_WITHOUT_AREAS,
  shown = { report: ukNationalReport() },
  reportRerun = null,
  open = true,
}: V2SectionSetup) {
  return (
    <ReportCalculationRoutesContext.Provider value="v2">
      <ReportRerunContext.Provider value={reportRerun}>
        <V2ShownReportContext.Provider value={shown}>
          <UKLocalAreaSection output={output} open={open} {...UK_SECTION_PROPS} />
        </V2ShownReportContext.Provider>
      </ReportRerunContext.Provider>
    </ReportCalculationRoutesContext.Provider>
  );
}

function renderV2Section(setup: V2SectionSetup = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={queryClient}>{sectionTree(setup)}</QueryClientProvider>,
    'uk'
  );
  /** Draws the section again with other props, as ReportView does when the tab or page changes. */
  const redraw = (next: V2SectionSetup) =>
    view.rerender(
      <QueryClientProvider client={queryClient}>
        {sectionTree({ ...setup, ...next })}
      </QueryClientProvider>
    );
  return { ...view, redraw };
}

/** The search finds the national report and its local-area report, whose run is the given one. */
function localAreaReportFound(run = localAreaRunOn(UK_CURRENT_VERSIONS)) {
  mockFind.mockResolvedValue([ukLocalAreaReport(), ukNationalReport()]);
  mockListRuns.mockResolvedValue(runListOf(UK_LOCAL_AREA_REPORT_ID, [run]));
}

describe('UKLocalAreaSection on the API v2 routes', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockUKBoundaryFetch());
    vi.clearAllMocks();
  });

  test('given the tab opens on a UK-wide report then it shows its local-area report’s maps and withheld areas', async () => {
    // Given
    localAreaReportFound();
    mockFetchReport.mockResolvedValue(ukLocalAreaReport());

    // When
    renderV2Section();

    // Then
    expect(await screen.findByText(CONSTITUENCY_MAP_TITLE)).toBeInTheDocument();
    expect(screen.getByText(TWO_WITHHELD_CONSTITUENCIES_NOTE)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: COMPUTE_BUTTON_LABEL })).not.toBeInTheDocument();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(vi.mocked(fetchLocalAreaBreakdown)).not.toHaveBeenCalled();
  });

  test('given no local-area report then the tab creates one and shows its progress', async () => {
    // Given
    mockFind.mockResolvedValue([ukNationalReport()]);
    mockSubmit.mockResolvedValue(calculatingLocalAreaReport());
    mockFetchReport.mockResolvedValue(calculatingLocalAreaReport());

    // When
    renderV2Section();

    // Then
    // The panel shows a bar once the created run's start time is known.
    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByText(COMPUTING_MESSAGE)).toBeInTheDocument();
    expect(mockSubmit).toHaveBeenCalledWith(ukNationalReport(), expect.anything());
    expect(screen.queryByRole('button', { name: COMPUTE_BUTTON_LABEL })).not.toBeInTheDocument();
  });

  test('given the local-area run failed then Retry runs the local-area report again', async () => {
    // Given
    const user = userEvent.setup();
    localAreaReportFound(failedLocalAreaReport().run!);
    mockFetchReport.mockResolvedValue(failedLocalAreaReport());
    mockRerun.mockResolvedValue(calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID));
    renderV2Section();
    expect(await screen.findByText(ERROR_MESSAGE)).toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    await waitFor(() =>
      expect(mockRerun).toHaveBeenCalledWith('uk', UK_LOCAL_AREA_REPORT_ID, {}, expect.anything())
    );
  });

  test('given a national run on an older version with no local-area run on it then the tab explains, and its button re-runs the report and then its local areas', async () => {
    // Given
    const user = userEvent.setup();
    localAreaReportFound();
    const reportRerun = pageRerun();
    mockSubmit.mockResolvedValue(calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID));
    const national = olderNationalReport();
    const { redraw } = renderV2Section({ shown: { report: national }, reportRerun });
    expect(await screen.findByText(OLDER_VERSIONS_TEXT)).toBeInTheDocument();
    expect(mockSubmit).not.toHaveBeenCalled();

    // When: the page's re-run calculates, as the page shows it once asked.
    await user.click(screen.getByRole('button', { name: RERUN_WITH_LOCAL_AREAS_LABEL }));
    redraw({ reportRerun: { ...reportRerun, state: runningPageRerunState() } });

    // Then
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledWith(national, expect.anything()));
    expect(reportRerun.rerun).toHaveBeenCalledWith({ force: false });
    expect(await screen.findByText(COMPUTING_MESSAGE)).toBeInTheDocument();
  });

  test('given the page’s re-run fails after it started then the tab shows its error with Retry', async () => {
    // Given
    const user = userEvent.setup();
    localAreaReportFound();
    const reportRerun = pageRerun();
    mockSubmit.mockResolvedValue(calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID));
    const shown = { report: olderNationalReport() };
    const { redraw } = renderV2Section({ shown, reportRerun });
    await user.click(await screen.findByRole('button', { name: RERUN_WITH_LOCAL_AREAS_LABEL }));
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));

    // When
    redraw({
      reportRerun: {
        ...reportRerun,
        state: { status: 'failed', force: false, message: PAGE_RERUN_FAILURE_MESSAGE },
      },
    });

    // Then
    expect(await screen.findByText(PAGE_RERUN_FAILURE_MESSAGE)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(reportRerun.rerun).toHaveBeenCalledTimes(2));
  });

  test('given the tab hidden after its maps showed then the maps stay drawn', async () => {
    // Given
    localAreaReportFound();
    mockFetchReport.mockResolvedValue(ukLocalAreaReport());
    const { redraw } = renderV2Section();
    expect(await screen.findByText(CONSTITUENCY_MAP_TITLE)).toBeInTheDocument();

    // When
    redraw({ open: false });

    // Then
    expect(screen.getByText(CONSTITUENCY_MAP_TITLE)).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  test('given a national run on an older version and a page with no re-run then the tab explains with no button', async () => {
    // Given
    localAreaReportFound();

    // When
    renderV2Section({ shown: { report: olderNationalReport() }, reportRerun: null });

    // Then
    expect(await screen.findByText(OLDER_VERSIONS_TEXT)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: RERUN_WITH_LOCAL_AREAS_LABEL })
    ).not.toBeInTheDocument();
  });

  test('given a reader of someone else’s shared report and a national run on an older version then the tab explains with no button', async () => {
    // Given
    localAreaReportFound();

    // When
    renderV2Section({ shown: { report: olderNationalReport() }, reportRerun: readerPageRerun() });

    // Then
    expect(await screen.findByText(OLDER_VERSIONS_TEXT)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: RERUN_WITH_LOCAL_AREAS_LABEL })
    ).not.toBeInTheDocument();
  });

  test('given the release refuses the local-area data source then the tab says the national results hold the local areas', async () => {
    // Given
    mockFind.mockResolvedValue([ukNationalReport()]);
    mockSubmit.mockRejectedValue(new V2ApiError(422, NO_LOCAL_AREA_DATASET_MESSAGE));

    // When
    renderV2Section();

    // Then
    expect(await screen.findByText(NO_LOCAL_AREA_DATASET_TEXT)).toBeInTheDocument();
  });

  test('given a national result that holds both levels then the tab shows them and searches for nothing', async () => {
    // When
    renderV2Section({ output: STORED_OUTPUT_WITH_AREAS });

    // Then
    expect(await screen.findByText(CONSTITUENCY_MAP_TITLE)).toBeInTheDocument();
    expect(mockFind).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  test('given no shown report on the page then the tab searches for nothing', () => {
    // When
    renderV2Section({ shown: null });

    // Then
    expect(mockFind).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: COMPUTE_BUTTON_LABEL })).not.toBeInTheDocument();
  });
});
