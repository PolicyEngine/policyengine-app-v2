import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { V2_CURRENT_LAW_POLICY_ID, type V2EconomyReportItem } from '@/api/v2Reports';
import ReportView from '@/components/flagship/report/ReportView';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { V2ShownReportContext } from '@/contexts/V2ShownReportContext';
import { V2_STATE_REPORT_REQUEST_CONCURRENCY } from '@/hooks/useV2StateDistrictRuns';
import { V2_REFORM_POLICY_ID } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { CALIFORNIA, STATE_COUNT } from '@/tests/fixtures/hooks/useStateDistrictRunsMocks';
import {
  ALL_STATE_DISTRICT_COUNT,
  fakeV2StateApi,
  olderUsNationwideReport,
  ON_OPEN_US_CARD_COPY,
  PLAIN_US_CARD_COPY,
  STATE_QUEUE_TIMEOUT_MS,
  US_REPORT_YEAR,
  usNationwideReport,
  V2_NATIONWIDE_OUTPUT_WITHOUT_DISTRICTS,
  type FakeV2StateApi,
} from '@/tests/fixtures/hooks/useV2StateDistrictRunsMocks';
import { readerApi } from '@/tests/fixtures/hooks/v2ReaderApiMocks';

// US reports read the 50 states and DC.
vi.mock('@/hooks/useRegions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useRegions')>();
  const { US_STATE_REGIONS } = await import('@/tests/fixtures/hooks/useStateDistrictRunsMocks');
  return {
    useRegions: (...args: Parameters<typeof actual.useRegions>) =>
      args[0] === 'us'
        ? { ...actual.useRegions(...args), data: US_STATE_REGIONS }
        : actual.useRegions(...args),
  };
});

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

function reportView(shown: V2EconomyReportItem) {
  return (
    <ReportCalculationRoutesContext.Provider value="v2">
      <V2ShownReportContext.Provider value={{ report: shown }}>
        <ReportView
          title="Higher CTC"
          sourceNote="Hand-built"
          provisions={[]}
          year={String(shown.year)}
          region="us"
          reformPolicyId={V2_REFORM_POLICY_ID}
          baselinePolicyId={V2_CURRENT_LAW_POLICY_ID}
          output={V2_NATIONWIDE_OUTPUT_WITHOUT_DISTRICTS}
          calibration={null}
          trackRecord={null}
        />
      </V2ShownReportContext.Provider>
    </ReportCalculationRoutesContext.Provider>
  );
}

/** A US nationwide report on an API v2 report page, with API v2 answering its state reports. */
function renderV2USReport(
  shown: V2EconomyReportItem = usNationwideReport(),
  stateApi: FakeV2StateApi = fakeV2StateApi()
) {
  readerApi.fetch = stateApi.fetch;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: 404 }))
  );
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={queryClient}>{reportView(shown)}</QueryClientProvider>
  );
  const show = (next: V2EconomyReportItem) =>
    view.rerender(
      <QueryClientProvider client={queryClient}>{reportView(next)}</QueryClientProvider>
    );
  return { stateApi, show };
}

/** Long enough for the 51 states to pass through the requests in flight. */
const QUEUED = { timeout: STATE_QUEUE_TIMEOUT_MS };

/** Long enough for any state request a render starts to be sent. */
const SETTLE_MS = 100;

/** An answer slow enough that most states wait for one of the requests in flight. */
const SLOW_ANSWER_MS = 200;

describe('ReportView US districts on the API v2 routes', { timeout: 30_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a nationwide report then the overview card says each state’s districts calculate when the tab opens', () => {
    // When
    renderV2USReport();

    // Then
    expect(screen.getByRole('button', { name: 'Explore districts' })).toHaveTextContent(
      ON_OPEN_US_CARD_COPY
    );
  });

  test('given a nationwide run on an older version then the overview card promises nothing', () => {
    // When
    renderV2USReport(olderUsNationwideReport());

    // Then
    const card = screen.getByRole('button', { name: 'Explore districts' });
    expect(card).toHaveTextContent(PLAIN_US_CARD_COPY);
    expect(card).not.toHaveTextContent(/when you open the tab/);
  });

  test('given the Districts tab not opened then no state’s report is asked for', async () => {
    // When
    const { stateApi } = renderV2USReport();

    // Then
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    expect(stateApi.creates()).toHaveLength(0);
  });

  test('given the Districts tab opened then each state’s report is asked for', async () => {
    // Given
    const user = userEvent.setup();
    const { stateApi } = renderV2USReport();

    // When
    await user.click(screen.getByRole('tab', { name: 'Districts' }));

    // Then
    await waitFor(() => expect(stateApi.creates()).toHaveLength(STATE_COUNT), QUEUED);
  });

  test('given the tab visited and then hidden then another year’s report asks for no state until the tab opens again', async () => {
    // Given
    const user = userEvent.setup();
    const { stateApi, show } = renderV2USReport();
    await user.click(screen.getByRole('tab', { name: 'Districts' }));
    await waitFor(() => expect(stateApi.creates()).toHaveLength(STATE_COUNT), QUEUED);
    await user.click(screen.getByRole('tab', { name: 'Overview' }));

    // When: a budget window shows its next year, with its own run
    const nextYear = usNationwideReport({
      year: US_REPORT_YEAR + 1,
      run: { ...usNationwideReport().run!, id: 'c2d3e4f5-a6b7-4c8d-9e0f-0a1b2c3d4e5f' },
    });
    show(nextYear);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

    // Then
    expect(stateApi.creates()).toHaveLength(STATE_COUNT);

    // When
    await user.click(screen.getByRole('tab', { name: 'Districts' }));

    // Then
    await waitFor(() => expect(stateApi.creates()).toHaveLength(2 * STATE_COUNT), QUEUED);
    expect(stateApi.creates().at(-1)).toMatchObject({ year: US_REPORT_YEAR + 1 });
  });

  test('given the tab hidden while states wait for a request then those states are not asked for until it opens again', async () => {
    // Given: each answer takes a while, so most states wait for one of the requests in flight
    const user = userEvent.setup();
    const { stateApi } = renderV2USReport(
      usNationwideReport(),
      fakeV2StateApi({ delayMs: SLOW_ANSWER_MS })
    );
    await user.click(screen.getByRole('tab', { name: 'Districts' }));
    await waitFor(() => expect(stateApi.maxInFlight()).toBe(V2_STATE_REPORT_REQUEST_CONCURRENCY));

    // When
    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    await new Promise((resolve) => setTimeout(resolve, 6 * SLOW_ANSWER_MS));

    // Then: only the requests already sent were answered
    expect(stateApi.creates().length).toBeLessThanOrEqual(2 * V2_STATE_REPORT_REQUEST_CONCURRENCY);

    // When
    await user.click(screen.getByRole('tab', { name: 'Districts' }));

    // Then
    await waitFor(() => expect(new Set(stateApi.createdStates()).size).toBe(STATE_COUNT), QUEUED);
  });

  test('given the tab hidden while a failed state’s Retry is on its way then the state is asked for again when the tab opens', async () => {
    // Given: California's first run failed, and each answer takes a while
    const user = userEvent.setup();
    const { stateApi } = renderV2USReport(
      usNationwideReport(),
      fakeV2StateApi({
        create: (state, attempt) =>
          state === CALIFORNIA && attempt === 0 ? { status: 'failed' } : {},
        delayMs: SLOW_ANSWER_MS,
      })
    );
    await user.click(screen.getByRole('tab', { name: 'Districts' }));
    await screen.findByText(
      `${STATE_COUNT - 1} of ${STATE_COUNT} states are in.`,
      undefined,
      QUEUED
    );

    // When: the reader retries, and leaves the tab before the answer comes
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    await new Promise((resolve) => setTimeout(resolve, 2 * SLOW_ANSWER_MS));
    await user.click(screen.getByRole('tab', { name: 'Districts' }));

    // Then
    expect(
      await screen.findByRole(
        'img',
        { name: `District map of ${ALL_STATE_DISTRICT_COUNT} districts` },
        QUEUED
      )
    ).toBeInTheDocument();
    // The first run failed, the Retry was dropped, and the tab asked again
    expect(stateApi.createdStates().filter((state) => state === CALIFORNIA)).toHaveLength(3);
  });
});
