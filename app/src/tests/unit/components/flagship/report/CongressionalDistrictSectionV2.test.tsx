import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { V2_CURRENT_LAW_POLICY_ID, type V2EconomyReportItem } from '@/api/v2Reports';
import CongressionalDistrictSection from '@/components/flagship/report/CongressionalDistrictSection';
import { US_STATE_DISTRICT_RUN_TIME_LIMIT_MS } from '@/constants/calculationDurations';
import { CongressionalDistrictDataProvider } from '@/contexts/congressional-district';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { ReportRerunContext, type ReportRerun } from '@/contexts/ReportRerunContext';
import { V2ShownReportContext } from '@/contexts/V2ShownReportContext';
import { useRegions } from '@/hooks/useRegions';
import { V2_STATE_REPORT_REQUEST_CONCURRENCY } from '@/hooks/useV2StateDistrictRuns';
import {
  V2_REFORM_POLICY_ID,
  v2DuplicateConstituencyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  COMPUTE_DISTRICTS_LABEL,
  TIME_LIMIT_FAILURE,
} from '@/tests/fixtures/components/flagship/report/stateDistrictComputePanelMocks';
import { ALL_US_STATE_CODES } from '@/tests/fixtures/contexts/congressional-district/congressionalDistrictMocks';
import {
  CALIFORNIA,
  fakeStateDistrictApi,
  NATIONWIDE_OUTPUT_WITH_DISTRICTS,
  STATE_COUNT,
  STATE_RUNS_YEAR,
  stateDistricts,
  stateName,
  US_STATE_REGIONS,
  UTAH,
  type FakeStateApi,
} from '@/tests/fixtures/hooks/useStateDistrictRunsMocks';
import { pageRerun, readerPageRerun } from '@/tests/fixtures/hooks/useV2LocalAreaReportMocks';
import {
  ALL_STATE_DISTRICT_COUNT,
  fakeV2StateApi,
  OLDER_VERSIONS_DISTRICTS_TEXT,
  olderUsNationwideReport,
  REFUSED,
  RERUN_WITH_DISTRICTS_LABEL,
  STATE_QUEUE_TIMEOUT_MS,
  stateRunIdOf,
  US_NEWER_VERSIONS,
  US_REPORT_DYNAMIC_ID,
  US_REPORT_YEAR,
  usNationwideReport,
  V2_NATIONWIDE_OUTPUT_WITHOUT_DISTRICTS,
  type FakeV2StateApi,
} from '@/tests/fixtures/hooks/useV2StateDistrictRunsMocks';
import { readerApi } from '@/tests/fixtures/hooks/v2ReaderApiMocks';

vi.mock('@/hooks/useRegions', () => ({
  useRegions: vi.fn(),
}));

// An API v2 page sends its report requests as its reader.
vi.mock('@/hooks/useV2Reports', async (importOriginal) => {
  const { READER_API_CLIENT } = await import('@/tests/fixtures/hooks/v2ReaderApiMocks');
  return {
    ...(await importOriginal<typeof import('@/hooks/useV2Reports')>()),
    useV2ReportClient: () => READER_API_CLIENT,
  };
});

vi.mock('@/components/flagship/report/DistrictChoroplethMap', () => ({
  DistrictChoroplethMap: ({ data }: { data: unknown[] }) => (
    <div role="img" aria-label={`District map of ${data.length} districts`} />
  ),
}));

let api: FakeStateApi;

/** Long enough for the state lookups a nationwide v1 report starts at once to be sent. */
const LOOKUP_SETTLE_MS = 200;

/** A nationwide v2 report's Districts tab: its policies are v2 policies. */
function renderNationwideV2Section() {
  api = fakeStateDistrictApi();
  vi.stubGlobal('fetch', api.fetch);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ReportCalculationRoutesContext.Provider value="v2">
        <CongressionalDistrictDataProvider
          reformPolicyId={V2_REFORM_POLICY_ID}
          baselinePolicyId={V2_CURRENT_LAW_POLICY_ID}
          year={STATE_RUNS_YEAR}
          region="us"
        >
          <CongressionalDistrictSection output={NATIONWIDE_OUTPUT_WITH_DISTRICTS} />
        </CongressionalDistrictDataProvider>
      </ReportCalculationRoutesContext.Provider>
    </QueryClientProvider>
  );
}

function mockUSStateRegions() {
  vi.mocked(useRegions).mockReturnValue({
    data: US_STATE_REGIONS,
    isLoading: false,
    isError: false,
    error: null,
  } as unknown as ReturnType<typeof useRegions>);
}

describe('CongressionalDistrictSection on a v2 report', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUSStateRegions();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("given a nationwide report then it sends v1's state runs none of its v2 policies", async () => {
    // When
    renderNationwideV2Section();

    // Then: no v1 state records or economy runs, and no Compute that would start them
    await new Promise((resolve) => setTimeout(resolve, LOOKUP_SETTLE_MS));
    expect(api.reportRequests()).toHaveLength(0);
    expect(api.simulationRequests()).toHaveLength(0);
    expect(api.economyRequests()).toHaveLength(0);
    expect(screen.queryByRole('button', { name: COMPUTE_DISTRICTS_LABEL })).not.toBeInTheDocument();
  });
});

interface V2PageSetup {
  /** The nationwide report the page shows. */
  shown?: V2EconomyReportItem;
  /** The page's re-run, as ReportRerunContext gives it; none where the page offers none. */
  reportRerun?: ReportRerun | null;
  stateApi?: FakeV2StateApi;
}

/** A nationwide report's Districts tab on an API v2 report page, open. */
function renderV2Page({
  shown = usNationwideReport(),
  reportRerun = null,
  stateApi = fakeV2StateApi(),
}: V2PageSetup = {}) {
  readerApi.fetch = stateApi.fetch;
  // Every API v2 request goes as the reader: nothing reaches the global fetch.
  const globalFetch = vi.fn(async () => new Response('{}', { status: 404 }));
  vi.stubGlobal('fetch', globalFetch);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ReportCalculationRoutesContext.Provider value="v2">
        <ReportRerunContext.Provider value={reportRerun}>
          <V2ShownReportContext.Provider value={{ report: shown }}>
            <CongressionalDistrictDataProvider
              reformPolicyId={V2_REFORM_POLICY_ID}
              baselinePolicyId={V2_CURRENT_LAW_POLICY_ID}
              year={String(US_REPORT_YEAR)}
              region="us"
            >
              <CongressionalDistrictSection output={V2_NATIONWIDE_OUTPUT_WITHOUT_DISTRICTS} />
            </CongressionalDistrictDataProvider>
          </V2ShownReportContext.Provider>
        </ReportRerunContext.Provider>
      </ReportCalculationRoutesContext.Provider>
    </QueryClientProvider>
  );
  return { stateApi, globalFetch };
}

/** Long enough for the 51 states to pass through the requests in flight. */
const QUEUED = { timeout: STATE_QUEUE_TIMEOUT_MS };

/** The map once it shows this many districts. */
const mapOf = (districtCount: number) =>
  screen.findByRole('img', { name: `District map of ${districtCount} districts` }, QUEUED);

/** How many create requests named the state. */
const createsFor = (stateApi: FakeV2StateApi, state: string) =>
  stateApi.createdStates().filter((created) => created === state).length;

describe('CongressionalDistrictSection on an API v2 report page', { timeout: 30_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUSStateRegions();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('given a nationwide report then it asks API v2 for each state’s report as the reader, with the report’s policies, dynamics and year', async () => {
    // When
    const { stateApi, globalFetch } = renderV2Page();

    // Then
    await waitFor(() => expect(stateApi.creates()).toHaveLength(STATE_COUNT), QUEUED);
    expect([...stateApi.createdStates()].sort()).toEqual([...ALL_US_STATE_CODES].sort());
    expect(stateApi.creates()[0]).toEqual({
      kind: 'economy',
      country_id: 'us',
      year: US_REPORT_YEAR,
      region_code: stateApi.createdStates()[0],
      baseline: { dynamic_id: US_REPORT_DYNAMIC_ID },
      reform: { policy_id: V2_REFORM_POLICY_ID, dynamic_id: US_REPORT_DYNAMIC_ID },
      include_cliffs: false,
    });
    expect(globalFetch).not.toHaveBeenCalled();
  });

  test('given every state’s report succeeded then the map shows every state’s districts', async () => {
    // When
    renderV2Page();

    // Then
    expect(await mapOf(ALL_STATE_DISTRICT_COUNT)).toBeInTheDocument();
    expect(screen.queryByText(/No congressional district/)).not.toBeInTheDocument();
  });

  test('given the states’ requests then at most four are in flight at once', async () => {
    // When
    const { stateApi } = renderV2Page();

    // Then
    await mapOf(ALL_STATE_DISTRICT_COUNT);
    expect(stateApi.creates()).toHaveLength(STATE_COUNT);
    expect(stateApi.maxInFlight()).toBeLessThanOrEqual(4);
  });

  test('given a state still calculating then the map shows the other states, and the state fills in once its run succeeds', async () => {
    // Given
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const stateApi = fakeV2StateApi({
      create: (state) => (state === CALIFORNIA ? { status: 'running' } : {}),
      read: (state, readIndex) =>
        state === CALIFORNIA && readIndex === 0 ? { status: 'running' } : {},
    });

    // When
    renderV2Page({ stateApi });

    // Then
    const californiaDistricts = stateDistricts(CALIFORNIA).length;
    expect(await mapOf(ALL_STATE_DISTRICT_COUNT - californiaDistricts)).toBeInTheDocument();
    expect(screen.getByText(`${STATE_COUNT - 1} of ${STATE_COUNT} states`)).toBeInTheDocument();

    // When: the next read, a few seconds later, finds California's run succeeded
    await act(() => vi.advanceTimersByTimeAsync(5000));

    // Then
    expect(await mapOf(ALL_STATE_DISTRICT_COUNT)).toBeInTheDocument();
    expect(stateApi.readRuns()).toContain(stateRunIdOf(CALIFORNIA));
  });

  test('given a state’s run failed then the panel names it, and Retry asks API v2 for that state again', async () => {
    // Given
    const failure = 'The worker ran out of memory.';
    const stateApi = fakeV2StateApi({
      create: (state, attempt) =>
        state === CALIFORNIA && attempt === 0 ? { status: 'failed', errorMessage: failure } : {},
    });
    const user = userEvent.setup();
    renderV2Page({ stateApi });

    // When
    expect(
      await screen.findByText(
        `${STATE_COUNT - 1} of ${STATE_COUNT} states are in.`,
        undefined,
        QUEUED
      )
    ).toBeInTheDocument();
    expect(screen.getByText(`${stateName(CALIFORNIA)}: ${failure}`)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    // Then
    expect(await mapOf(ALL_STATE_DISTRICT_COUNT)).toBeInTheDocument();
    expect(createsFor(stateApi, CALIFORNIA)).toBe(2);
    expect(createsFor(stateApi, UTAH)).toBe(1);
  });

  test('given API v2 could not create a state’s report then the panel names it, and Retry asks again', async () => {
    // Given
    const stateApi = fakeV2StateApi({
      create: (state, attempt) => (state === UTAH && attempt === 0 ? REFUSED : {}),
    });
    const user = userEvent.setup();
    renderV2Page({ stateApi });

    // When
    expect(
      await screen.findByText(
        `${STATE_COUNT - 1} of ${STATE_COUNT} states are in.`,
        undefined,
        QUEUED
      )
    ).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^${stateName(UTAH)}: `))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    // Then
    expect(await mapOf(ALL_STATE_DISTRICT_COUNT)).toBeInTheDocument();
    expect(createsFor(stateApi, UTAH)).toBe(2);
  });

  test('given a state’s result without districts then the panel says so', async () => {
    // Given
    const stateApi = fakeV2StateApi({
      create: (state) => (state === UTAH ? { districts: null } : {}),
    });

    // When
    renderV2Page({ stateApi });

    // Then
    expect(
      await screen.findByText(
        `The result for ${stateName(UTAH)} has no congressional districts.`,
        undefined,
        QUEUED
      )
    ).toBeInTheDocument();
  });

  test('given a state calculating past the time limit then it fails with Retry, which reads the same run again', async () => {
    // Given
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let californiaFinished = false;
    const stateApi = fakeV2StateApi({
      create: (state) => (state === CALIFORNIA ? { status: 'running' } : {}),
      read: (state) => (state === CALIFORNIA && !californiaFinished ? { status: 'running' } : {}),
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderV2Page({ stateApi });
    await screen.findByText(`${STATE_COUNT - 1} of ${STATE_COUNT} states`, undefined, QUEUED);

    // When: California's run is still calculating when the limit has passed
    await act(() => vi.advanceTimersByTimeAsync(US_STATE_DISTRICT_RUN_TIME_LIMIT_MS + 1));
    await act(() => vi.advanceTimersByTimeAsync(5000));

    // Then
    expect(
      await screen.findByText(`${stateName(CALIFORNIA)}: ${TIME_LIMIT_FAILURE}`, undefined, QUEUED)
    ).toBeInTheDocument();

    // When: the run has finished by the time the reader retries
    californiaFinished = true;
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    // Then: the same run is read again, and no new one is asked for
    expect(await mapOf(ALL_STATE_DISTRICT_COUNT)).toBeInTheDocument();
    expect(createsFor(stateApi, CALIFORNIA)).toBe(1);
  });

  test('given a nationwide run on an older version then it asks for no state, and the owner may re-run the report and its districts', async () => {
    // Given
    const reportRerun = pageRerun();
    const user = userEvent.setup();
    const { stateApi } = renderV2Page({ shown: olderUsNationwideReport(), reportRerun });

    // When
    expect(
      await screen.findByText(OLDER_VERSIONS_DISTRICTS_TEXT, undefined, QUEUED)
    ).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, LOOKUP_SETTLE_MS));
    expect(stateApi.creates()).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: RERUN_WITH_DISTRICTS_LABEL }));

    // Then: the page re-runs its report, and each state's report starts beside it
    expect(reportRerun.rerun).toHaveBeenCalledWith({ force: false });
    await waitFor(() => expect(stateApi.creates()).toHaveLength(STATE_COUNT), QUEUED);
  });

  test('given a reader of someone else’s report on an older version then it explains, with no re-run', async () => {
    // When
    const { stateApi } = renderV2Page({
      shown: olderUsNationwideReport(),
      reportRerun: readerPageRerun(),
    });

    // Then
    expect(
      await screen.findByText(OLDER_VERSIONS_DISTRICTS_TEXT, undefined, QUEUED)
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: RERUN_WITH_DISTRICTS_LABEL })
    ).not.toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, LOOKUP_SETTLE_MS));
    expect(stateApi.creates()).toHaveLength(0);
  });

  test('given API v2 answering a state’s run on newer versions than the nationwide run then it shows the older-version notice', async () => {
    // Given
    const stateApi = fakeV2StateApi({
      create: (state) => (state === UTAH ? { versions: US_NEWER_VERSIONS } : {}),
    });

    // When
    renderV2Page({ stateApi });

    // Then
    expect(
      await screen.findByText(OLDER_VERSIONS_DISTRICTS_TEXT, undefined, QUEUED)
    ).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /District map/ })).not.toBeInTheDocument();
  });

  test('given a state answered on newer versions then the states still waiting are not asked for', async () => {
    // Given: California, fifth to be asked for, answers on newer versions, and
    // each answer takes a while, so most states still wait for a request
    const stateApi = fakeV2StateApi({
      create: (state) => (state === CALIFORNIA ? { versions: US_NEWER_VERSIONS } : {}),
      delayMs: 50,
    });

    // When
    renderV2Page({ stateApi });
    expect(
      await screen.findByText(OLDER_VERSIONS_DISTRICTS_TEXT, undefined, QUEUED)
    ).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 500));

    // Then: only the requests in flight when California answered were sent
    expect(stateApi.createdStates().length).toBeLessThanOrEqual(
      4 * V2_STATE_REPORT_REQUEST_CONCURRENCY
    );
  });

  test('given an unreadable state result then only that state fails and the other stays on the map', async () => {
    // Given
    vi.mocked(useRegions).mockReturnValue({
      data: US_STATE_REGIONS.filter(({ code }) => code === CALIFORNIA || code === UTAH),
    } as ReturnType<typeof useRegions>);
    const stateApi = fakeV2StateApi({
      create: (state, attempt) =>
        state === CALIFORNIA && attempt === 0
          ? { result: v2DuplicateConstituencyReport().result }
          : {},
    });
    const user = userEvent.setup();

    // When
    renderV2Page({ stateApi });

    // Then
    expect(
      await screen.findByText(`${stateName(CALIFORNIA)}: Duplicate constituency_code: E14001063.`)
    ).toBeInTheDocument();
    expect(await mapOf(stateDistricts(UTAH).length)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    const total = stateDistricts(UTAH).length + stateDistricts(CALIFORNIA).length;
    expect(await mapOf(total)).toBeInTheDocument();
    expect(createsFor(stateApi, CALIFORNIA)).toBe(2);
    expect(createsFor(stateApi, UTAH)).toBe(1);
  });
});
