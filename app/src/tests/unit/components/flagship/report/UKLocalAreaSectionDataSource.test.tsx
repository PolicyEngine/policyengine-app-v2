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
} from '@/tests/fixtures/components/flagship/report/ukLocalAreaSectionDataSourceMocks';
import {
  STORED_OUTPUT_WITH_AREAS,
  UK_SECTION_PROPS,
  UNVERSIONED_OUTPUT_WITHOUT_AREAS,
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
  runListOf,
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

/** A detailed-save national result without local areas: API v1's results name no .py version. */
const V2_OUTPUT_WITHOUT_AREAS = UNVERSIONED_OUTPUT_WITHOUT_AREAS;

function renderV2Section({
  output = V2_OUTPUT_WITHOUT_AREAS,
  shown = { report: ukNationalReport() },
}: {
  output?: typeof V2_OUTPUT_WITHOUT_AREAS;
  shown?: V2ShownReport | null;
} = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ReportCalculationRoutesContext.Provider value="v2">
        <V2ShownReportContext.Provider value={shown}>
          <UKLocalAreaSection output={output} {...UK_SECTION_PROPS} />
        </V2ShownReportContext.Provider>
      </ReportCalculationRoutesContext.Provider>
    </QueryClientProvider>,
    'uk'
  );
}

/** The search finds the national report and its local-area report, whose run is the given one. */
function localAreaReportFound(run = localAreaRunOn(UK_CURRENT_VERSIONS)) {
  mockFind.mockResolvedValue([ukLocalAreaReport(), ukNationalReport()]);
  mockListRuns.mockResolvedValue(runListOf(UK_LOCAL_AREA_REPORT_ID, [run]));
}

describe('UKLocalAreaSection on the detailed-save routes', () => {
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
    expect(await screen.findByText(COMPUTING_MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(mockSubmit).toHaveBeenCalledWith(ukNationalReport());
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
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    // Then
    await waitFor(() => expect(mockRerun).toHaveBeenCalledWith('uk', UK_LOCAL_AREA_REPORT_ID));
  });

  test('given a national run on an older version with no local-area run on it then the tab explains, and its button re-runs the report and then its local areas', async () => {
    // Given
    const user = userEvent.setup();
    localAreaReportFound();
    const rerunReport = vi.fn(async () => undefined);
    mockSubmit.mockResolvedValue(calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID));
    const national = olderNationalReport();
    renderV2Section({ shown: { report: national, rerunReport } });
    expect(await screen.findByText(OLDER_VERSIONS_TEXT)).toBeInTheDocument();
    expect(mockSubmit).not.toHaveBeenCalled();

    // When
    await user.click(screen.getByRole('button', { name: RERUN_WITH_LOCAL_AREAS_LABEL }));

    // Then
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledWith(national));
    expect(rerunReport).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(COMPUTING_MESSAGE)).toBeInTheDocument();
  });

  test('given a national run on an older version and a page with no re-run then the tab explains with no button', async () => {
    // Given
    localAreaReportFound();

    // When
    renderV2Section({ shown: { report: olderNationalReport() } });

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
