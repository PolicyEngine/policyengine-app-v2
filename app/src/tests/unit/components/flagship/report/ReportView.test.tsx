import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor, within } from '@test-utils';
import { useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import { afterEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import ReportView from '@/components/flagship/report/ReportView';
import { BillExternalEstimates } from '@/components/flagship/ValidationPanel';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { colors } from '@/designTokens';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import {
  NATIONAL_UK_BODY_FROM_BREAKDOWN_RELEASE,
  nationalResultFromBody,
} from '@/tests/fixtures/api/localAreaBreakdownMocks';
import { requestUrlOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { COMPUTE_DISTRICTS_LABEL } from '@/tests/fixtures/components/flagship/report/stateDistrictComputePanelMocks';
import {
  NATIONAL_OUTPUT_WITHOUT_AREAS,
  SAVED_OUTPUT_WITH_VERSION_IN_BUNDLE_ONLY,
  STORED_OUTPUT_WITH_AREAS,
  UK_REPORT_SOURCE_NOTE,
  UK_REPORT_TITLE,
  UK_SECTION_PROPS,
  UNVERSIONED_OUTPUT_WITHOUT_AREAS,
} from '@/tests/fixtures/components/flagship/report/ukLocalAreaSectionMocks';
import { COMPUTE_BUTTON_LABEL } from '@/tests/fixtures/components/report/UKLocalAreaComputePanelMocks';
import {
  economyWhere,
  fakeStateDistrictApi,
  NATIONWIDE_OUTPUT_WITH_DISTRICTS,
  OTHER_STATE_RUNS_YEAR,
  STATE_COMPUTING,
  STATE_COUNT,
  STATE_RUNS_BASELINE_POLICY_ID,
  STATE_RUNS_REFORM_POLICY_ID,
  STATE_RUNS_YEAR,
  stateOk,
  UTAH,
  UTAH_REPORT_OUTPUT,
  type FakeStateApi,
} from '@/tests/fixtures/hooks/useStateDistrictRunsMocks';
import { OTHER_BREAKDOWN_YEAR } from '@/tests/fixtures/hooks/useUKLocalAreaBreakdownMocks';
import { mockCalibrationMatches } from '@/tests/fixtures/libs/flagship/calibrationMatchingMocks';
import { TRACKED_BILL } from '@/tests/fixtures/libs/flagship/trackedBillMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';
import { subscribeToEvents } from '@/utils/analytics';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

// US reports read the 50 states and DC; other countries read their own regions as before.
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

vi.mock('@/utils/isSocietyWideReportNoOp', () => ({
  isSocietyWideReportNoOp: () => true,
}));

vi.mock('@/api/budgetWindow', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/budgetWindow')>()),
  fetchBudgetWindow: async () => ({ status: 'computing', result: null, progress: 10 }),
}));

function renderCover(populationLabel?: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ReportView
        title="Bigger CTC"
        sourceNote="Hand-built"
        populationLabel={populationLabel}
        provisions={[]}
        year="2026"
        output={null}
        calibration={null}
        trackRecord={null}
      />
    </QueryClientProvider>
  );
}

describe('ReportView overview', () => {
  test('given a reform that changes nothing then the overview says so first', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReportView
          title="Bigger CTC"
          sourceNote="Hand-built"
          provisions={[]}
          year="2026"
          output={createMockSocietyWideOutput()}
          calibration={null}
          trackRecord={null}
        />
      </QueryClientProvider>
    );

    const panel = screen.getByRole('tabpanel');
    expect(panel.querySelector('[aria-label="No change in this year"]')).toHaveTextContent(
      'This reform changes nothing in 2026'
    );
  });

  test('given a report compared with a saved reform then the cover and the notice name it', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReportView
          title="Bigger CTC"
          sourceNote="Hand-built"
          provisions={[]}
          customBaselineLabel="Plan B"
          year="2026"
          output={createMockSocietyWideOutput()}
          calibration={null}
          trackRecord={null}
        />
      </QueryClientProvider>
    );

    expect(screen.getByText('Compared with Plan B')).toBeInTheDocument();
    const notice = screen.getByRole('region', { name: 'No change in this year' });
    expect(notice).toHaveTextContent('Every result matches Plan B.');
    expect(notice).not.toHaveTextContent('matches current law');
  });
});

describe('ReportView compared with a saved reform', () => {
  const PROVISION = {
    path: 'gov.irs.credits.ctc.amount.base',
    breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
    unit: 'currency-USD',
    baselineValue: 2000,
    value: 2500,
  };
  /** The saved reform it is compared with: a smaller CTC rise, and the EITC. */
  const PLAN_B_PROVISIONS: RunReportProvision[] = [
    { ...PROVISION, value: 2200 },
    {
      path: 'gov.irs.credits.eitc.max[0].amount',
      breadcrumb: 'IRS → Credits → EITC maximum → Bracket 1 → Amount',
      unit: 'currency-USD',
      baselineValue: 632,
      value: 700,
    },
  ];
  const renderWith = (customBaselineLabel?: string, baselineProvisions?: RunReportProvision[]) => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReportView
          title="Bigger CTC"
          sourceNote="Hand-built"
          provisions={[PROVISION]}
          customBaselineLabel={customBaselineLabel}
          baselineProvisions={baselineProvisions}
          year="2026"
          output={null}
          calibration={null}
          trackRecord={null}
        />
      </QueryClientProvider>
    );
  };
  const valueHeadings = () =>
    within(screen.getByRole('region', { name: 'Policy changes' }))
      .getAllByRole('columnheader')
      .map((header) => header.textContent);

  test('then the changes table says its first values are current law', () => {
    renderWith('Plan B');

    expect(valueHeadings()).toEqual(['Change', 'Current law', 'After', 'Start', 'End']);
  });

  test("given the saved reform's changes then the changes table shows them in a column of its own, between current law and after", () => {
    renderWith('Plan B', PLAN_B_PROVISIONS);

    const card = screen.getByRole('region', { name: 'Policy changes' });
    expect(valueHeadings()).toEqual(['Change', 'Current law', 'Plan B', 'After', 'Start', 'End']);
    // Every change either makes; current law where one of them makes none.
    expect(
      within(card)
        .getAllByRole('row')
        .slice(1)
        .map((row) =>
          within(row)
            .getAllByRole('cell')
            .slice(0, 3)
            .map((cell) => cell.textContent)
        )
    ).toEqual([
      ['$2,000', '$2,200', '$2,500'],
      ['$632', '$700', '$632'],
    ]);
    // Only the reform's values are teal and bold; Plan B's are plain, as current law's.
    const [, planB, after] = within(within(card).getAllByRole('row')[1]).getAllByRole('cell');
    expect(planB).toHaveStyle({ color: colors.text.secondary });
    expect(planB.style.fontWeight).toBe('');
    expect(after).toHaveStyle({ color: colors.primary[700] });
  });

  test('given current law then the changes table also reads current law and after', () => {
    renderWith();

    expect(valueHeadings()).toEqual(['Change', 'Current law', 'After', 'Start', 'End']);
  });
});

describe('ReportView budget window', () => {
  const renderWith = (budgetWindow?: { startYear: number; windowSize: number }) => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReportView
          title="Bigger CTC"
          sourceNote="Hand-built"
          provisions={[]}
          year="2026"
          reformPolicyId="9"
          baselinePolicyId="2"
          budgetWindow={budgetWindow}
          output={null}
          calibration={null}
          trackRecord={null}
        />
      </QueryClientProvider>
    );
  };

  test('given a window asked for in Build then the overview carries it', async () => {
    renderWith({ startYear: 2026, windowSize: 10 });

    expect(await screen.findByRole('region', { name: 'Budget window' })).toHaveTextContent(
      'Budget, 2026–2035'
    );
  });

  test('given no window asked for then the overview has none', () => {
    renderWith();

    expect(screen.queryByRole('region', { name: 'Budget window' })).not.toBeInTheDocument();
  });
});

describe('ReportView cover', () => {
  test('given a population then the cover reads it and the year, not how the reform was made', () => {
    renderCover('Delaware');

    expect(screen.getByRole('heading', { level: 1, name: 'Bigger CTC' })).toBeInTheDocument();
    expect(screen.getByText('Delaware · 2026')).toBeInTheDocument();
    expect(screen.queryByText(/Hand-built/)).not.toBeInTheDocument();
  });

  test('given a UK report then the cover reads the fiscal year and says so', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReportView
          title="Higher personal allowance"
          sourceNote="Hand-built"
          populationLabel="United Kingdom"
          provisions={[]}
          year="2026"
          output={null}
          calibration={null}
          trackRecord={null}
        />
      </QueryClientProvider>,
      'uk'
    );

    expect(screen.getByText('United Kingdom · 2026-27')).toBeInTheDocument();
    expect(
      screen.getByText('UK figures are for fiscal years, April to March.')
    ).toBeInTheDocument();
  });

  test('given a US report then the cover reads the calendar year, with no fiscal-year note', () => {
    renderCover('Delaware');

    expect(screen.getByText('Delaware · 2026')).toBeInTheDocument();
    expect(screen.queryByText(/fiscal years/)).not.toBeInTheDocument();
  });

  test('given no population then the cover has no line under the title', () => {
    renderCover();

    expect(screen.queryByText(/· 2026/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Hand-built/)).not.toBeInTheDocument();
  });

  test('given current law then the cover names no comparison', () => {
    renderCover('Delaware');

    expect(screen.queryByText(/Compared with/)).not.toBeInTheDocument();
  });
});

describe('ReportView validation', () => {
  const CTC_PROVISION: RunReportProvision = {
    path: 'gov.irs.credits.ctc.refundable.individual_max',
    breadcrumb: 'IRS → Credits → CTC → Refundable maximum',
    unit: 'currency-USD',
    baselineValue: 1700,
    value: 499,
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const renderValidationTab = async (extra: Partial<Parameters<typeof ReportView>[0]> = {}) => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ built: null, rows: [], unmappedCount: 0 }))
    );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReportView
          title="Smaller refundable CTC"
          sourceNote="Hand-built"
          provisions={[CTC_PROVISION]}
          year="2026"
          output={null}
          calibration={mockCalibrationMatches}
          trackRecord={{ modelVersion: '1.808.0', reachedCount: 12, programs: [], rows: [] }}
          {...extra}
        />
      </QueryClientProvider>
    );
    await user.click(screen.getByRole('tab', { name: 'Validation' }));
    return screen.getByRole('tabpanel');
  };

  test('given a custom report then validation says no external estimate is available', async () => {
    const panel = await renderValidationTab();

    expect(
      await within(panel).findByText('No external estimate is available for this reform.')
    ).toBeInTheDocument();
    expect(within(panel).getByRole('table', { name: 'Calibration targets' })).toBeInTheDocument();
    expect(
      within(panel).getByRole('heading', { level: 3, name: 'Baseline comparisons' })
    ).toBeInTheDocument();
    // The reform's changes live in the overview; validation does not list them again.
    expect(within(panel).queryByText(/Your reform/)).not.toBeInTheDocument();
    expect(within(panel).queryByText('IRS → Credits → CTC → Refundable maximum')).toBeNull();
  });

  test('given a bill report then validation leads with its fiscal note and the range chip', async () => {
    const panel = await renderValidationTab({
      externalEstimates: (
        <BillExternalEstimates billId={TRACKED_BILL.id} validation={TRACKED_BILL.validation!} />
      ),
    });

    expect(
      within(panel).getByRole('table', { name: 'Estimates for this bill' })
    ).toBeInTheDocument();
    expect(within(panel).getByText('Within fiscal-note range · Δ 2%')).toBeInTheDocument();
    expect(
      within(panel).queryByText('No external estimate is available for this reform.')
    ).not.toBeInTheDocument();
  });

  test('given a custom baseline then validation marks the scorecard not comparable', async () => {
    const panel = await renderValidationTab({ customBaselineLabel: 'Smaller CTC' });

    expect(within(panel).getAllByText('Not comparable')).toHaveLength(2);
    expect(within(panel).getByRole('table', { name: 'Calibration targets' })).toBeInTheDocument();
    // External scores assume current law: the scorecard is not asked.
    const urls = vi.mocked(fetch).mock.calls.map(([url]) => String(url));
    expect(urls).not.toContain('/api/scorecard-comparisons');
  });

  test('given current law then validation asks the scorecard and marks nothing', async () => {
    const panel = await renderValidationTab();

    await within(panel).findByText('No external estimate is available for this reform.');
    const urls = vi.mocked(fetch).mock.calls.map(([url]) => String(url));
    expect(urls).toContain('/api/scorecard-comparisons');
    expect(within(panel).queryByText('Not comparable')).not.toBeInTheDocument();
  });
});

describe('ReportView districts by country', () => {
  const renderIn = (countryId: string, region?: string) => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={queryClient}>
        <ReportView
          title="Higher personal allowance"
          sourceNote="Hand-built"
          provisions={[]}
          year="2026"
          region={region}
          output={null}
          districtsPending={<p>Maps load with the results</p>}
          calibration={null}
          trackRecord={null}
        />
      </QueryClientProvider>,
      countryId
    );
  };

  test('given a US report then the tab and the card read districts, as before', () => {
    renderIn('us');

    expect(screen.getByRole('tab', { name: 'Districts' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Explore districts' })).toHaveTextContent(
      'District impacts'
    );
  });

  test('given a UK report then the tab and the card read local areas', async () => {
    const user = userEvent.setup();
    renderIn('uk');

    expect(screen.queryByRole('tab', { name: 'Districts' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Explore local areas' })).toHaveTextContent(
      'Compare income changes across constituencies and local authorities on a map.'
    );

    await user.click(screen.getByRole('tab', { name: 'Local areas' }));

    expect(
      screen.getByRole('heading', { name: 'Constituencies and local authorities' })
    ).toBeInTheDocument();
  });

  test('given a UK report on a country then it keeps the local areas tab', () => {
    renderIn('uk', 'country/scotland');

    expect(screen.getByRole('tab', { name: 'Local areas' })).toBeInTheDocument();
  });

  test.each(['constituency/Bedford', 'local_authority/Bedford'])(
    'given a UK report on %s then it has no local areas tab or card',
    (region) => {
      renderIn('uk', region);

      expect(screen.queryByRole('tab', { name: 'Local areas' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Explore local areas' })).not.toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Household' })).toBeInTheDocument();
    }
  );
});

describe('ReportView UK local areas', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const renderUKReport = (
    output: Parameters<typeof ReportView>[0]['output'],
    {
      // A computing answer with the server's time, so the local areas' bar shows
      fetchImpl = async () =>
        Response.json({
          status: 'computing',
          queue_position: 1,
          elapsed_seconds: 5,
          stage_elapsed_seconds: 5,
          result: null,
        }),
      runsBlocked = false,
    }: { fetchImpl?: () => Promise<Response>; runsBlocked?: boolean } = {}
  ) => {
    vi.stubGlobal('fetch', vi.fn(fetchImpl));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={queryClient}>
        <ReportView
          title={UK_REPORT_TITLE}
          sourceNote={UK_REPORT_SOURCE_NOTE}
          provisions={[]}
          year={UK_SECTION_PROPS.year}
          region={UK_SECTION_PROPS.region}
          reformPolicyId={UK_SECTION_PROPS.reformPolicyId}
          baselinePolicyId={UK_SECTION_PROPS.baselinePolicyId}
          output={output}
          runsBlocked={runsBlocked}
          calibration={null}
          trackRecord={null}
        />
      </QueryClientProvider>,
      'uk'
    );
  };

  const economyRequests = () =>
    vi
      .mocked(fetch)
      .mock.calls.map(([url]) => String(url))
      .filter((url) => url.includes('/economy/'));

  test('given results without area impacts then the card says they calculate in the background', () => {
    // When
    renderUKReport(NATIONAL_OUTPUT_WITHOUT_AREAS);

    // Then
    expect(screen.getByRole('button', { name: 'Explore local areas' })).toHaveTextContent(
      'Compare income changes across constituencies and local authorities on a map. They calculate in the background, in a few minutes.'
    );
  });

  test('given results without area impacts then one breakdown request goes for the report region and year before the tab opens', async () => {
    // When
    renderUKReport(NATIONAL_OUTPUT_WITHOUT_AREAS);

    // Then
    await waitFor(() => expect(economyRequests()).toHaveLength(1));
    expect(economyRequests()[0]).toContain(
      `/uk/economy/${UK_SECTION_PROPS.reformPolicyId}/over/${UK_SECTION_PROPS.baselinePolicyId}?region=uk&time_period=${UK_SECTION_PROPS.year}&breakdown=local_areas`
    );
  });

  test('given the background run computing then the local areas tab shows its progress with no compute button', async () => {
    // Given
    const user = userEvent.setup();
    renderUKReport(NATIONAL_OUTPUT_WITHOUT_AREAS);
    await waitFor(() => expect(economyRequests()).toHaveLength(1));

    // When
    await user.click(screen.getByRole('tab', { name: 'Local areas' }));

    // Then
    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: COMPUTE_BUTTON_LABEL })).not.toBeInTheDocument();
    expect(economyRequests()).toHaveLength(1);
  });

  test('given the background run failed then the tab offers Retry and no second request goes by itself', async () => {
    // Given
    const user = userEvent.setup();
    renderUKReport(NATIONAL_OUTPUT_WITHOUT_AREAS, {
      fetchImpl: async () => {
        throw new Error('Network down');
      },
    });
    await user.click(screen.getByRole('tab', { name: 'Local areas' }));

    // When
    const retry = await screen.findByRole('button', { name: 'Retry' });

    // Then
    expect(retry).toBeInTheDocument();
    expect(economyRequests()).toHaveLength(1);
  });

  test('given the Public API body for a .py 6.10.0 national result then the local areas tab shows the background run', async () => {
    // Given
    const user = userEvent.setup();
    const output = await nationalResultFromBody(NATIONAL_UK_BODY_FROM_BREAKDOWN_RELEASE);
    renderUKReport(output);

    // When
    await user.click(screen.getByRole('tab', { name: 'Local areas' }));

    // Then
    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText('No constituency data available')).not.toBeInTheDocument();
  });

  test('given a saved .py 6.10.0 result with the version only in its bundle then the local areas tab shows the background run', async () => {
    // Given
    const user = userEvent.setup();
    renderUKReport(SAVED_OUTPUT_WITH_VERSION_IN_BUNDLE_ONLY);

    // When
    await user.click(screen.getByRole('tab', { name: 'Local areas' }));

    // Then
    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
  });

  test('given runs are blocked then the local areas tab says why, offers no compute and sends nothing', async () => {
    // Given
    const user = userEvent.setup();
    renderUKReport(NATIONAL_OUTPUT_WITHOUT_AREAS, { runsBlocked: true });

    // When
    await user.click(screen.getByRole('tab', { name: 'Local areas' }));

    // Then
    expect(
      screen.getByText(/local-area results cannot be calculated for this report/i)
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: COMPUTE_BUTTON_LABEL })).not.toBeInTheDocument();
    expect(economyRequests()).toEqual([]);
  });

  test('given runs are blocked then the overview card does not say local areas calculate in the background', () => {
    renderUKReport(NATIONAL_OUTPUT_WITHOUT_AREAS, { runsBlocked: true });

    expect(screen.getByRole('button', { name: 'Explore local areas' })).not.toHaveTextContent(
      /calculate in the background/i
    );
  });

  test('given the report switched to another year then the breakdown request for that year goes too', async () => {
    // Given
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ status: 'computing', queue_position: 1, result: null }))
    );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const reportForYear = (year: string) => (
      <QueryClientProvider client={queryClient}>
        <ReportView
          title={UK_REPORT_TITLE}
          sourceNote={UK_REPORT_SOURCE_NOTE}
          provisions={[]}
          year={year}
          region={UK_SECTION_PROPS.region}
          reformPolicyId={UK_SECTION_PROPS.reformPolicyId}
          baselinePolicyId={UK_SECTION_PROPS.baselinePolicyId}
          output={NATIONAL_OUTPUT_WITHOUT_AREAS}
          calibration={null}
          trackRecord={null}
        />
      </QueryClientProvider>
    );
    const { rerender } = render(reportForYear(UK_SECTION_PROPS.year), 'uk');
    await waitFor(() => expect(economyRequests()).toHaveLength(1));

    // When
    rerender(reportForYear(OTHER_BREAKDOWN_YEAR));

    // Then
    await waitFor(() => expect(economyRequests()).toHaveLength(2));
    expect(economyRequests()[1]).toContain(
      `time_period=${OTHER_BREAKDOWN_YEAR}&breakdown=local_areas`
    );
  });

  test('given stored results with no version and no area data then the card and the tab read as before, with no compute', async () => {
    // Given
    const user = userEvent.setup();
    renderUKReport(UNVERSIONED_OUTPUT_WITHOUT_AREAS);
    expect(screen.getByRole('button', { name: 'Explore local areas' })).toHaveTextContent(
      'Compare income changes across constituencies and local authorities on a map.'
    );

    // When
    await user.click(screen.getByRole('tab', { name: 'Local areas' }));

    // Then
    expect(screen.getByText('No constituency data available')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: COMPUTE_BUTTON_LABEL })).not.toBeInTheDocument();
    expect(economyRequests()).toEqual([]);
  });

  test('given saved results with area impacts then the tab shows the maps with no button', async () => {
    // Given
    const user = userEvent.setup();
    renderUKReport(STORED_OUTPUT_WITH_AREAS);
    expect(screen.getByRole('button', { name: 'Explore local areas' })).toHaveTextContent(
      'Compare income changes across constituencies and local authorities on a map.'
    );

    // When
    await user.click(screen.getByRole('tab', { name: 'Local areas' }));

    // Then
    expect(
      screen.getByText('Absolute household income change by constituency')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: COMPUTE_BUTTON_LABEL })).not.toBeInTheDocument();
    expect(economyRequests()).toEqual([]);
  });
});

describe('ReportView US districts from state runs', () => {
  let api: FakeStateApi;

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const reportFor = (
    queryClient: QueryClient,
    {
      region = 'us',
      year = STATE_RUNS_YEAR,
      output = NATIONWIDE_OUTPUT_WITH_DISTRICTS,
      runsBlocked = false,
    }: {
      region?: string;
      year?: string;
      output?: Parameters<typeof ReportView>[0]['output'];
      runsBlocked?: boolean;
    } = {}
  ) => (
    <QueryClientProvider client={queryClient}>
      <ReportView
        title="Higher CTC"
        sourceNote="Hand-built"
        provisions={[]}
        year={year}
        region={region}
        reformPolicyId={STATE_RUNS_REFORM_POLICY_ID}
        baselinePolicyId={STATE_RUNS_BASELINE_POLICY_ID}
        output={output}
        runsBlocked={runsBlocked}
        calibration={null}
        trackRecord={null}
      />
    </QueryClientProvider>
  );

  const openDistricts = async (
    options: Parameters<typeof reportFor>[1] = {},
    economy = economyWhere({ [UTAH]: () => stateOk(UTAH) }, () => STATE_COMPUTING)
  ) => {
    api = fakeStateDistrictApi({ economy });
    vi.stubGlobal('fetch', api.fetch);
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(reportFor(queryClient, options));
    await user.click(screen.getByRole('tab', { name: 'Districts' }));
    return { ...view, user, queryClient };
  };

  const economyRequestsFor = (year: string) =>
    api
      .economyRequests()
      .filter((url) => requestUrlOf(url).searchParams.get('time_period') === year);

  test('given a nationwide report then its districts tab offers Compute and maps none of the result’s districts', async () => {
    // When
    await openDistricts();

    // Then
    const panel = screen.getByRole('tabpanel');
    expect(
      await within(panel).findByRole('button', { name: COMPUTE_DISTRICTS_LABEL })
    ).toBeInTheDocument();
    expect(within(panel).queryByText('$999')).not.toBeInTheDocument();
    expect(within(panel).queryByText('AL-01')).not.toBeInTheDocument();
  });

  test('given the districts tab opened then every state is looked up and nothing is computed', async () => {
    // When
    await openDistricts();
    await screen.findByRole('button', { name: COMPUTE_DISTRICTS_LABEL });

    // Then
    expect(api.reportRequests()).toHaveLength(STATE_COUNT);
    expect(api.economyRequests()).toHaveLength(0);
  });

  test('given runs are blocked then the districts tab says why, maps the stored results and asks for no state', async () => {
    // When
    await openDistricts({ runsBlocked: true });

    // Then
    const panel = screen.getByRole('tabpanel');
    expect(
      within(panel).getByText(/district results cannot be calculated for this report/i)
    ).toBeInTheDocument();
    expect((await within(panel).findAllByText('AL-01')).length).toBeGreaterThan(0);
    expect(
      within(panel).queryByRole('button', { name: COMPUTE_DISTRICTS_LABEL })
    ).not.toBeInTheDocument();
    expect(api.reportRequests()).toHaveLength(0);
    expect(api.economyRequests()).toHaveLength(0);
  });

  test('given runs are blocked then the overview card does not say each state runs on its own data', () => {
    // When
    api = fakeStateDistrictApi();
    vi.stubGlobal('fetch', api.fetch);
    render(
      reportFor(new QueryClient({ defaultOptions: { queries: { retry: false } } }), {
        runsBlocked: true,
      })
    );

    // Then
    expect(screen.getByRole('button', { name: 'Explore districts' })).not.toHaveTextContent(
      /run on its own data/i
    );
  });

  test('given Compute then the states fill in the map, with how many are in', async () => {
    // Given
    const { user } = await openDistricts();

    // When
    await user.click(await screen.findByRole('button', { name: COMPUTE_DISTRICTS_LABEL }));

    // Then
    expect(await screen.findByText('1 of 51 states')).toBeInTheDocument();
    expect(within(screen.getByRole('tabpanel')).getAllByText('UT-01').length).toBeGreaterThan(0);
    await waitFor(() => expect(api.economyRequests()).toHaveLength(STATE_COUNT));
  });

  test('given a state report then its districts tab maps its own districts and computes nothing', async () => {
    // When
    await openDistricts({ region: UTAH, output: UTAH_REPORT_OUTPUT });

    // Then
    const panel = screen.getByRole('tabpanel');
    expect((await within(panel).findAllByText('UT-01')).length).toBeGreaterThan(0);
    expect(
      within(panel).queryByRole('button', { name: COMPUTE_DISTRICTS_LABEL })
    ).not.toBeInTheDocument();
    expect(api.requests().filter((request) => !request.url.endsWith('.json'))).toEqual(
      api.requests().filter((request) => !request.url.includes('/us/'))
    );
  });

  test('given a nationwide report then the overview card says each state runs on its own data', () => {
    // When
    api = fakeStateDistrictApi();
    vi.stubGlobal('fetch', api.fetch);
    render(reportFor(new QueryClient({ defaultOptions: { queries: { retry: false } } })));

    // Then
    expect(screen.getByRole('button', { name: 'Explore districts' })).toHaveTextContent(
      'Compare income changes across districts on a map. Each state’s districts come from a run on its own data, which takes a few minutes.'
    );
  });

  test('given a state report then the overview card reads as before', () => {
    // When
    api = fakeStateDistrictApi();
    vi.stubGlobal('fetch', api.fetch);
    render(
      reportFor(new QueryClient({ defaultOptions: { queries: { retry: false } } }), {
        region: UTAH,
        output: UTAH_REPORT_OUTPUT,
      })
    );

    // Then
    expect(
      within(screen.getByRole('button', { name: 'Explore districts' })).getByText(
        'Compare income changes across districts on a map.'
      )
    ).toBeInTheDocument();
  });

  test('given the report switched to another year then nothing is computed for it until its own Compute', async () => {
    // Given
    const { user, queryClient, rerender } = await openDistricts();
    await user.click(await screen.findByRole('button', { name: COMPUTE_DISTRICTS_LABEL }));
    await waitFor(() => expect(economyRequestsFor(STATE_RUNS_YEAR)).toHaveLength(STATE_COUNT));

    // When
    rerender(reportFor(queryClient, { year: OTHER_STATE_RUNS_YEAR }));

    // Then
    expect(
      await screen.findByRole('button', { name: COMPUTE_DISTRICTS_LABEL })
    ).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(economyRequestsFor(OTHER_STATE_RUNS_YEAR)).toHaveLength(0);
  });
});

describe('ReportView analytics', () => {
  test('given tabs opened then each sends one event with its tab and the region kind only', async () => {
    const user = userEvent.setup();
    const listener = vi.fn();
    onTestFinished(subscribeToEvents(listener));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReportView
          title="Higher CTC"
          sourceNote="Hand-built"
          provisions={[]}
          year="2026"
          region="state/ca"
          output={null}
          calibration={null}
          trackRecord={null}
        />
      </QueryClientProvider>
    );

    // The open tab again sends nothing.
    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    await user.click(screen.getByRole('tab', { name: 'Household' }));
    await user.click(screen.getByRole('tab', { name: 'Districts' }));

    expect(listener.mock.calls).toEqual([
      ['event', 'report_tab_viewed', { country_id: 'us', tab: 'household', region_kind: 'state' }],
      ['event', 'report_tab_viewed', { country_id: 'us', tab: 'districts', region_kind: 'state' }],
    ]);
  });
});

describe('ReportView section history', () => {
  let historyNavigate: NavigateFunction;

  /** Shows the address's query, and keeps the router's navigate for Back and Forward. */
  function AddressProbe() {
    historyNavigate = useNavigate();
    const location = useLocation();
    return <output aria-label="Address query">{location.search}</output>;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const reportView = (extra: Partial<Parameters<typeof ReportView>[0]> = {}) => (
    <ReportView
      title="Smaller refundable CTC"
      sourceNote="Hand-built"
      provisions={[]}
      year="2026"
      region="state/ca"
      output={null}
      calibration={null}
      trackRecord={null}
      {...extra}
    />
  );

  const renderWithHistory = () => {
    // Validation asks for its comparisons when it opens.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ built: null, rows: [], unmappedCount: 0 }))
    );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <AddressProbe />
        {reportView()}
      </QueryClientProvider>
    );
  };

  /** Renders the report at a fixed address, with navigation recorded rather than followed. */
  const renderAtAddressRecordingNavigation = (
    search: string,
    countryId = 'us',
    region?: string
  ) => {
    const push = vi.fn();
    const replace = vi.fn();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <LocationProvider value={{ pathname: '/us/report/3741', search }}>
          <NavigationProvider value={{ push, replace, back: vi.fn() }}>
            {reportView({ region })}
          </NavigationProvider>
        </LocationProvider>
      </QueryClientProvider>,
      countryId
    );
    return { push, replace };
  };

  const renderAtAddress = (search: string, countryId = 'us', region?: string) =>
    renderAtAddressRecordingNavigation(search, countryId, region).push;

  const selectedTab = () => screen.getByRole('tab', { selected: true });
  const addressQuery = () => screen.getByLabelText('Address query');
  const goBack = () =>
    act(async () => {
      await historyNavigate(-1);
    });
  const goForward = () =>
    act(async () => {
      await historyNavigate(1);
    });

  test('given validation opened from its overview card then Back returns to the overview', async () => {
    const user = userEvent.setup();
    renderWithHistory();

    await user.click(screen.getByRole('button', { name: 'Review validation' }));

    expect(selectedTab()).toHaveAccessibleName('Validation');
    expect(addressQuery()).toHaveTextContent('?tab=validation');

    await goBack();

    await waitFor(() => expect(selectedTab()).toHaveAccessibleName('Overview'));
    expect(addressQuery()).toBeEmptyDOMElement();

    await goForward();

    await waitFor(() => expect(selectedTab()).toHaveAccessibleName('Validation'));
  });

  test('given tabs opened in turn then Back steps through each to the overview', async () => {
    const user = userEvent.setup();
    renderWithHistory();

    await user.click(screen.getByRole('tab', { name: 'Household' }));
    await user.click(screen.getByRole('tab', { name: 'Districts' }));
    await goBack();

    await waitFor(() => expect(selectedTab()).toHaveAccessibleName('Household'));

    await goBack();

    await waitFor(() => expect(selectedTab()).toHaveAccessibleName('Overview'));
  });

  test('given the open tab clicked again then no history entry is added', async () => {
    const user = userEvent.setup();
    const push = renderAtAddress('');

    await user.click(screen.getByRole('tab', { name: 'Overview' }));

    expect(push).not.toHaveBeenCalled();
  });

  test('given the address updating after the click then each section opened adds one entry', async () => {
    // A tab asks to open on press and again on focus; Next.js can update
    // the address after both, as this fixed address never does.
    const user = userEvent.setup();
    const push = renderAtAddress('?tab=household');

    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    await user.click(screen.getByRole('tab', { name: 'Districts' }));

    expect(push.mock.calls).toEqual([['/us/report/3741'], ['/us/report/3741?tab=districts']]);
  });

  test('given arrow keys moving across several tabs then Back returns to the overview', async () => {
    const user = userEvent.setup();
    renderWithHistory();

    // Clicking the open tab only focuses it.
    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    for (const tabName of ['Economic impacts', 'Districts', 'Household']) {
      await user.keyboard('{ArrowRight}');
      await waitFor(() => expect(selectedTab()).toHaveAccessibleName(tabName));
    }

    await goBack();

    await waitFor(() => expect(selectedTab()).toHaveAccessibleName('Overview'));
    expect(addressQuery()).toBeEmptyDOMElement();
  });

  test('given an arrow key leaving the overview then the section is a new history entry', async () => {
    const user = userEvent.setup();
    const { push, replace } = renderAtAddressRecordingNavigation('');

    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    await user.keyboard('{ArrowRight}');

    await waitFor(() => expect(push).toHaveBeenCalledWith('/us/report/3741?tab=economy'));
    expect(replace).not.toHaveBeenCalled();
  });

  test('given an arrow key moving from one section to another then it replaces the entry', async () => {
    const user = userEvent.setup();
    const { push, replace } = renderAtAddressRecordingNavigation('?tab=economy');

    await user.click(screen.getByRole('tab', { name: 'Economic impacts' }));
    await user.keyboard('{ArrowRight}');

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/us/report/3741?tab=districts'));
    expect(push).not.toHaveBeenCalled();
  });

  test('given a click after an arrow key move then the clicked section is a new entry', async () => {
    const user = userEvent.setup();
    const { push, replace } = renderAtAddressRecordingNavigation('?tab=economy');

    await user.click(screen.getByRole('tab', { name: 'Economic impacts' }));
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('tab', { name: 'Validation' }));

    expect(push.mock.calls).toEqual([['/us/report/3741?tab=validation']]);
  });

  test('given an address naming a section then that section opens', () => {
    renderAtAddress('?tab=economy');

    expect(selectedTab()).toHaveAccessibleName('Economic impacts');
  });

  test('given an address naming a section the report does not have then the overview opens', () => {
    renderAtAddress('?tab=districts', 'uk', 'constituency/Bedford');

    expect(selectedTab()).toHaveAccessibleName('Overview');
  });

  test('given Back and Forward restore sections then no tab events are sent', async () => {
    const user = userEvent.setup();
    const listener = vi.fn();
    onTestFinished(subscribeToEvents(listener));
    renderWithHistory();

    await user.click(screen.getByRole('tab', { name: 'Household' }));
    await goBack();
    await waitFor(() => expect(selectedTab()).toHaveAccessibleName('Overview'));
    await goForward();
    await waitFor(() => expect(selectedTab()).toHaveAccessibleName('Household'));

    expect(listener.mock.calls).toEqual([
      ['event', 'report_tab_viewed', { country_id: 'us', tab: 'household', region_kind: 'state' }],
    ]);
  });

  test.each([
    ['us', 'us', '$'],
    ['uk', 'uk', '£'],
    ['us', 'state/ut', '$'],
  ])('shows current law levels for %s in %s', async (countryId, region, currency) => {
    const output = createMockSocietyWideOutput({
      budget: {
        households: 2000,
        baseline_net_income: 60000000,
        budgetary_impact: 0,
        tax_revenue_impact: 0,
        benefit_spending_impact: 0,
        state_tax_revenue_impact: 0,
      },
      detailed_budget: { income_tax: { baseline: 1234 }, housing_benefit: { baseline: 567 } },
      inequality: { gini: { baseline: 0.321 } },
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        {reportView({ currentLawOnly: true, region, output })}
      </QueryClientProvider>,
      countryId
    );

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Overview',
      'Household',
      'Validation',
    ]);
    expect(screen.queryByText(/This reform changes nothing/)).toBeNull();
    for (const value of ['60,000,000', '30,000', '1,234', '567']) {
      expect(screen.getByText(currency + value)).toBeInTheDocument();
    }
    expect(screen.getByText('2,000')).toBeInTheDocument();
    expect(screen.getByText('10%')).toBeInTheDocument();
    expect(screen.getByText('0.321')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Open Current law' }));
    expect(screen.getByRole('button', { name: 'Edit in Build' })).toBeEnabled();
  });
});
