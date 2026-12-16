import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ReportAdjustPanel from '@/components/flagship/ReportAdjustPanel';
import {
  addDraftProvision,
  clearDraftReform,
  getDraftReform,
  startDraftReform,
} from '@/libs/draftReform';
import {
  provisionPeriods,
  type RunReportBaseline,
  type RunReportProvision,
} from '@/libs/flagship/runReport';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { UK_REGIONS, US_REGIONS } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  CTC_BASE_LABEL,
  failedAdjustPanelSearchCatalog,
  FLAT_3000_REFORM,
  FLAT_CTC_PROVISION,
  PAST_REPORT_YEAR,
  PHASED_CTC_INTERVALS,
  PHASED_CTC_PROVISION,
  PHASED_CTC_REFORM,
  PHASED_REPORT_YEAR,
  READY_ADJUST_PANEL_SEARCH_CATALOG,
  seedAdjustPanelMetadata,
  SNAP_ALLOTMENT_PATH,
  TEN_YEAR_WINDOW_FROM_2026,
  UK_PERSONAL_ALLOWANCE_PROVISION,
  UK_WINDOW_CHOICES_TO_2032,
  UNSAVED_STANDARD_DEDUCTION,
} from '@/tests/fixtures/components/flagship/reportAdjustPanelMocks';
import {
  UK_FIRST_SUPPORTED_YEAR,
  UK_LAST_SUPPORTED_YEAR,
  UK_REPORT_START_YEAR,
} from '@/tests/fixtures/libs/flagship/calculationErrorMocks';
import {
  MATCHING_REFORM_POLICY_ID,
  SAVED_REFORM_POLICY_ID,
  SAVED_REFORM_V2_POLICY_ID,
} from '@/tests/fixtures/libs/flagship/runReportMocks';
import {
  US_FIRST_SUPPORTED_YEAR,
  US_LAST_SUPPORTED_YEAR,
} from '@/tests/fixtures/libs/flagship/supportedYearsMocks';

const mockRun = vi.fn();
const mockFindMine = vi.fn();
const mockCreate = vi.fn();

/** The parameter search catalog, which groups a breakdown's rows: in, unless a test fails it. */
const mockSearchCatalog = vi.hoisted(() => ({ failed: false, retry: vi.fn() }));
vi.mock('@/hooks/useV3SearchCatalog', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3SearchCatalog')>()),
  useV3SearchCatalog: () =>
    mockSearchCatalog.failed
      ? failedAdjustPanelSearchCatalog(mockSearchCatalog.retry)
      : READY_ADJUST_PANEL_SEARCH_CATALOG,
}));

vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: mockRun, isRunning: false, error: null }),
}));

vi.mock('@/api/reformStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/reformStore')>();
  return {
    ...actual,
    getReformStore: () => ({ findMine: mockFindMine, create: mockCreate }),
  };
});

const mockPush = vi.fn();

vi.mock('@/contexts/NavigationContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/contexts/NavigationContext')>();
  return { ...actual, useAppNavigate: () => ({ push: mockPush, replace: vi.fn(), back: vi.fn() }) };
});

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useParams: () => ({ countryId: 'us' }),
  };
});

const PROVISIONS = [
  {
    path: 'gov.irs.credits.ctc.amount.base[0].amount',
    breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
    unit: 'currency-USD',
    baselineValue: 2000,
    value: 2500,
  },
  {
    path: 'gov.usda.snap.max_allotment',
    breadcrumb: 'USDA → SNAP → Maximum allotment',
    unit: 'currency-USD',
    baselineValue: 300,
    value: 350,
  },
];

async function renderPanel({
  region,
  year,
  baseline,
  baselineUnknown,
}: {
  region?: string;
  year?: string;
  baseline?: RunReportBaseline;
  baselineUnknown?: boolean;
} = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <ReportAdjustPanel
        title="CTC expansion"
        sourceNote="Federal · Introduced"
        provisions={PROVISIONS}
        region={region}
        year={year}
        baseline={baseline}
        baselineUnknown={baselineUnknown}
      />
    </QueryClientProvider>
  );
  // Collapsed by default — expand via the edge tab before interacting.
  await userEvent.setup().click(screen.getByRole('button', { name: /open adjust parameters/i }));
  return result;
}

/**
 * Opens the credit's row and types a value in its details, from `year`
 * on: a change that starts in another year than the report's shows only
 * its summary in the row, as in Build.
 */
async function setCreditInDetails(
  user: ReturnType<typeof userEvent.setup>,
  year: string | number,
  value: string
) {
  await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
  const box = within(screen.getByLabelText(`${CTC_BASE_LABEL}, ${year}`)).getByRole('spinbutton');
  await user.clear(box);
  await user.type(box, value);
}

describe('ReportAdjustPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindMine.mockResolvedValue([]);
    mockSearchCatalog.failed = false;
    seedAdjustPanelMetadata();
  });

  test('given the panel then provisions are editable and recompute waits for a change', async () => {
    await renderPanel();

    expect(screen.getByLabelText(/new value for base amount/i)).toHaveValue(2500);
    // What it was reads beside the editor, with no Before and After labels.
    expect(screen.getByText('Baseline: $2,000')).toBeInTheDocument();
    expect(screen.queryByText('Before')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /recompute/i })).toBeDisabled();
  });

  test('given a state report from a later year then recompute runs there, that year', async () => {
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    await renderPanel({ region: 'state/va', year: '2027' });

    await setCreditInDetails(user, 2027, '3600');
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    const [, , , , year, options] = mockRun.mock.calls[0];
    expect(year).toBe(2027);
    expect(options).toEqual({
      region: 'state/va',
      reformPolicies: expect.objectContaining({ id: 'rf-new' }),
    });
  });

  test('given the report population arrives after the panel then the panel follows it', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const panel = (region?: string) => (
      <QueryClientProvider client={queryClient}>
        <ReportAdjustPanel
          title="CTC expansion"
          sourceNote=""
          provisions={PROVISIONS}
          region={region}
        />
      </QueryClientProvider>
    );
    const { rerender } = render(panel(undefined));
    await userEvent.setup().click(screen.getByRole('button', { name: /open adjust parameters/i }));
    expect(screen.getByRole('button', { name: 'Population: Nationwide' })).toBeInTheDocument();

    rerender(panel('state/de'));

    expect(screen.getByRole('button', { name: 'Population: Delaware' })).toBeInTheDocument();
    // Following the report is not a change to recompute.
    expect(screen.getByRole('button', { name: /recompute/i })).toBeDisabled();
  });

  test('given the provisions arrive after the panel then it shows them, with nothing to recompute', async () => {
    // Given: a shared link renders the results before the reform policy loads.
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const panel = (title: string, provisions: typeof PROVISIONS) => (
      <QueryClientProvider client={queryClient}>
        <ReportAdjustPanel title={title} sourceNote="" provisions={provisions} />
      </QueryClientProvider>
    );
    const { rerender } = render(panel('Impact report', []));

    // When
    rerender(panel('CTC expansion', [PROVISIONS[0]]));
    await userEvent.setup().click(screen.getByRole('button', { name: /open adjust parameters/i }));

    // Then
    expect(screen.getByLabelText(/new value for base amount/i)).toHaveValue(2500);
    expect(screen.getByRole('textbox', { name: 'Reform name' })).toHaveValue('CTC expansion');
    expect(screen.getByRole('button', { name: /recompute/i })).toBeDisabled();
  });

  test("given the report's changes still loading then the panel shows, waiting for them, with nothing to run", async () => {
    // Given: the results show before the reform policy is read.
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReportAdjustPanel title="Impact report" sourceNote="" provisions={[]} loading />
      </QueryClientProvider>
    );

    // When
    await userEvent.setup().click(screen.getByRole('button', { name: /open adjust parameters/i }));

    // Then
    expect(screen.getByRole('button', { name: /recompute/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /edit in build/i })).toBeDisabled();
  });

  test('given Edit in Build then the reform as adjusted opens there as the draft', async () => {
    clearDraftReform();
    const user = userEvent.setup();
    await renderPanel({ region: 'state/de', year: '2027' });

    await setCreditInDetails(user, 2027, '3600');
    await user.click(screen.getByRole('button', { name: /edit in build/i }));

    expect(mockPush).toHaveBeenCalledWith('/us/build');
    const draft = getDraftReform();
    expect(draft).toMatchObject({
      label: 'CTC expansion',
      year: 2027,
      population: { scope: 'national', region: 'state/de' },
    });
    expect(draft?.provisions.map((provision) => [provision.path, provision.value])).toEqual([
      [PROVISIONS[0].path, 3600],
      [PROVISIONS[1].path, 350],
    ]);
    clearDraftReform();
  });

  describe('given a report compared with a saved reform', () => {
    const PLAN_B: RunReportBaseline = { reformId: 'rf-plan-b', label: 'Plan B', policyId: 88 };

    test('then recompute compares with it too', async () => {
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
      const user = userEvent.setup();
      await renderPanel({ baseline: PLAN_B });

      const input = screen.getByLabelText(/new value for base amount/i);
      await user.clear(input);
      await user.type(input, '3600');
      await user.click(screen.getByRole('button', { name: /recompute/i }));

      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      expect(mockRun.mock.calls[0][5]).toEqual({
        region: undefined,
        baseline: PLAN_B,
        // The reform the recompute saved, whose policy the run reuses.
        reformPolicies: expect.objectContaining({ id: 'rf-new' }),
      });
    });

    test('then Edit in Build keeps the comparison in the draft', async () => {
      clearDraftReform();
      const user = userEvent.setup();
      await renderPanel({ baseline: PLAN_B });

      await user.click(screen.getByRole('button', { name: /edit in build/i }));

      expect(getDraftReform()?.baselineReformId).toBe('rf-plan-b');
      clearDraftReform();
    });
  });

  test('given a dated provision is edited then recompute runs the new value, not its dates', async () => {
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReportAdjustPanel
          title="CTC expansion"
          sourceNote=""
          provisions={[
            {
              ...PROVISIONS[0],
              intervals: [{ startDate: '2026-01-01', endDate: '2026-12-31', value: 2500 }],
            },
          ]}
        />
      </QueryClientProvider>
    );
    await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));

    // Its details open on its years; one value replaces them.
    await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
    await user.click(screen.getByRole('tab', { name: 'New value' }));
    const input = within(screen.getByLabelText(`${CTC_BASE_LABEL}, 2026`)).getByRole('spinbutton');
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(provisionPeriods(mockRun.mock.calls[0][2][0])).toEqual({
      '2026-01-01.2100-12-31': 3600,
    });
  });

  test('given the reform is renamed then recompute saves and titles it with the name', async () => {
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'Bigger CTC' });
    const user = userEvent.setup();
    await renderPanel();

    const name = screen.getByRole('textbox', { name: 'Reform name' });
    expect(name).toHaveValue('CTC expansion');
    await user.clear(name);
    await user.type(name, 'Bigger CTC');
    // A new name alone is a change to recompute.
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ label: 'Bigger CTC' }));
    expect(mockRun.mock.calls[0][0]).toBe('Bigger CTC');
  });

  test('given another population is chosen then recompute runs on it', async () => {
    seedAdjustPanelMetadata({ regions: US_REGIONS });
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    await renderPanel({ region: 'us', year: '2026' });

    // Nothing changed yet: no recompute to offer.
    expect(screen.getByRole('button', { name: /recompute/i })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
    await user.click(await screen.findByRole('option', { name: /California/ }));
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(mockRun.mock.calls[0][5]).toEqual({
      region: 'state/ca',
      reformPolicies: expect.objectContaining({ id: 'rf-new' }),
    });
    store.dispatch(clearMetadata());
  });

  test('given a recompute then one event says what kind of change, with no values', async () => {
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const gtag = vi.fn();
    window.gtag = gtag;
    const user = userEvent.setup();
    await renderPanel({ region: 'state/va', year: '2027' });

    await setCreditInDetails(user, 2027, '3612');
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(gtag.mock.calls).toEqual([
      [
        'event',
        'report_adjusted',
        {
          country_id: 'us',
          region_kind: 'state',
          values_changed: true,
          years_changed: false,
          region_changed: false,
          provisions_removed: 0,
          renamed: false,
        },
      ],
    ]);
    expect(JSON.stringify(gtag.mock.calls)).not.toContain('3612');
    delete window.gtag;
  });

  test('given a nationwide report then recompute stays nationwide', async () => {
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    await renderPanel({ region: 'us', year: '2026' });

    const input = screen.getByLabelText(/new value for base amount/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(mockRun.mock.calls[0][5]).toEqual({
      region: undefined,
      reformPolicies: expect.objectContaining({ id: 'rf-new' }),
    });
  });

  test('given no matching reform then recompute saves a new one and runs linked to it', async () => {
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    await renderPanel();

    const input = screen.getByLabelText(/new value for base amount/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'CTC expansion (adjusted)' })
    );
    expect(mockCreate.mock.calls[0][0]).not.toHaveProperty('userId');
    const [runTitle, , runProvisions, reformId] = mockRun.mock.calls[0];
    expect(runTitle).toBe('CTC expansion (adjusted)');
    expect(reformId).toBe('rf-new');
    expect(runProvisions).toEqual([
      expect.objectContaining({ path: PROVISIONS[0].path, value: 3600 }),
      expect.objectContaining({ path: PROVISIONS[1].path, value: 350 }),
    ]);
  });

  test('given no matching reform then the run reuses the policy the save created', async () => {
    mockCreate.mockResolvedValue({
      id: 'rf-new',
      label: 'CTC expansion (adjusted)',
      policyId: SAVED_REFORM_POLICY_ID,
      v2PolicyId: SAVED_REFORM_V2_POLICY_ID,
    });
    const user = userEvent.setup();
    await renderPanel();

    const input = screen.getByLabelText(/new value for base amount/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(mockRun.mock.calls[0][3]).toBe('rf-new');
    expect(mockRun.mock.calls[0][5].reformPolicies).toMatchObject({
      policyId: SAVED_REFORM_POLICY_ID,
      v2PolicyId: SAVED_REFORM_V2_POLICY_ID,
    });
  });

  test('given recompute then only this browser’s saved reforms are searched for a match', async () => {
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    await renderPanel();

    await user.click(screen.getByRole('button', { name: /remove maximum allotment/i }));
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(mockFindMine).toHaveBeenCalledWith('us');
  });

  test('given the adjusted set matches a saved reform then it is reused, not duplicated', async () => {
    mockFindMine.mockResolvedValue([
      {
        id: 'rf-existing',
        label: 'My CTC reform',
        parameters: [
          {
            name: PROVISIONS[0].path,
            values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 3600 }],
          },
          {
            name: PROVISIONS[1].path,
            values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 350 }],
          },
        ],
      },
    ]);
    const user = userEvent.setup();
    await renderPanel();

    const input = screen.getByLabelText(/new value for base amount/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(mockCreate).not.toHaveBeenCalled();
    const [runTitle, , , reformId] = mockRun.mock.calls[0];
    expect(runTitle).toBe('My CTC reform');
    expect(reformId).toBe('rf-existing');
  });

  // A reform saved before saves typed their values can hold a v1 policy
  // with values as text, which simulations cannot read. The run types the
  // values itself, so a reused reform's policy is not handed over.
  test('given the adjusted set matches a saved reform then the run is given no policy to reuse', async () => {
    mockFindMine.mockResolvedValue([
      {
        id: 'rf-existing',
        label: 'My CTC reform',
        policyId: MATCHING_REFORM_POLICY_ID,
        parameters: [
          {
            name: PROVISIONS[0].path,
            values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 3600 }],
          },
          {
            name: PROVISIONS[1].path,
            values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 350 }],
          },
        ],
      },
    ]);
    const user = userEvent.setup();
    await renderPanel();

    const input = screen.getByLabelText(/new value for base amount/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockRun.mock.calls[0][3]).toBe('rf-existing');
    expect(mockRun.mock.calls[0][5].reformPolicies).toBeUndefined();
  });

  test('given a saved reform whose changes could not load then it is skipped, not matched or fatal', async () => {
    mockFindMine.mockResolvedValue([
      { id: 'rf-unloaded', label: 'Unloaded', parameters: [], parametersUnavailable: true },
    ]);
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    await renderPanel();

    // Removing every provision but one leaves a set an empty reform must not match
    const input = screen.getByLabelText(/new value for base amount/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockRun.mock.calls[0][3]).toBe('rf-new');
  });

  test('given a provision is removed then recompute runs without it', async () => {
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    await renderPanel();

    await user.click(screen.getByRole('button', { name: /remove maximum allotment/i }));
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    const [, , runProvisions] = mockRun.mock.calls[0];
    expect(runProvisions).toHaveLength(1);
    expect(runProvisions[0].path).toBe(PROVISIONS[0].path);
  });

  test('given all provisions are removed then recompute stays disabled with a restore path', async () => {
    const user = userEvent.setup();
    await renderPanel();

    await user.click(screen.getByRole('button', { name: /remove base amount/i }));
    await user.click(screen.getByRole('button', { name: /remove maximum allotment/i }));

    expect(screen.getByText(/all provisions removed/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /recompute/i })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /restore 2 removed provisions/i }));
    expect(screen.getByLabelText(/new value for base amount/i)).toBeInTheDocument();
  });

  test('given every value is back at current law then recompute waits, and says why', async () => {
    // Given
    const user = userEvent.setup();
    await renderPanel();

    // When: one provision removed, the other set back to its current-law value
    await user.click(screen.getByRole('button', { name: /remove base amount/i }));
    const allotment = screen.getByLabelText(/new value for maximum allotment/i);
    await user.clear(allotment);
    await user.type(allotment, '300');

    // Then
    expect(screen.getByRole('button', { name: /recompute/i })).toBeDisabled();
    expect(screen.getByText(/nothing differs from current law/i)).toBeInTheDocument();
    expect(mockRun).not.toHaveBeenCalled();
  });

  test('given the baseline policy could not be loaded then recompute is off and says why', async () => {
    const user = userEvent.setup();
    await renderPanel({ baselineUnknown: true });

    await user.click(screen.getByRole('button', { name: /remove maximum allotment/i }));

    expect(screen.getByRole('button', { name: /recompute/i })).toBeDisabled();
    expect(
      screen.getByText(
        'The baseline policy could not be loaded, so a recompute cannot compare with it.'
      )
    ).toBeInTheDocument();
  });

  test('given collapse then the panel shrinks to the adjust tab and reopens', async () => {
    const user = userEvent.setup();
    await renderPanel();

    await user.click(screen.getByRole('button', { name: /collapse adjust parameters/i }));
    expect(screen.queryByRole('button', { name: /recompute/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));
    expect(screen.getByRole('button', { name: /recompute/i })).toBeInTheDocument();
  });

  describe("given the panel's sections", () => {
    test('given the panel then Modify reform holds the name, population and years, and Adjust parameters below it holds only the parameters', async () => {
      // When
      await renderPanel();

      // Then
      const modifyReform = screen.getByRole('region', { name: 'Modify reform' });
      expect(within(modifyReform).getByLabelText('Reform name')).toHaveValue('CTC expansion');
      expect(
        within(modifyReform).getByRole('button', { name: 'Population: Nationwide' })
      ).toBeInTheDocument();
      expect(within(modifyReform).getByRole('combobox', { name: 'Years' })).toBeInTheDocument();
      expect(
        within(modifyReform).queryByRole('button', { name: 'Open Base amount' })
      ).not.toBeInTheDocument();
      const adjustParameters = screen.getByRole('region', { name: 'Adjust parameters' });
      expect(
        within(adjustParameters).getByRole('button', { name: 'Open Base amount' })
      ).toBeInTheDocument();
      expect(
        within(adjustParameters).getByRole('button', { name: 'Open Maximum allotment' })
      ).toBeInTheDocument();
      expect(within(adjustParameters).queryByLabelText('Reform name')).not.toBeInTheDocument();
      expect(
        within(adjustParameters).queryByRole('combobox', { name: 'Years' })
      ).not.toBeInTheDocument();
      expect(
        modifyReform.compareDocumentPosition(adjustParameters) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      // On the v1 routes the panel offers no model assumptions.
      expect(screen.queryByRole('region', { name: 'Model assumptions' })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Add model assumptions' })
      ).not.toBeInTheDocument();
    });

    test('given Adjust parameters closed and opened again then its parameters hide and return with their edits, and the rest of the panel stays', async () => {
      // Given: the section open to start, with a value typed in it.
      const user = userEvent.setup();
      await renderPanel();
      const toggle = screen.getByRole('button', { name: 'Adjust parameters', expanded: true });
      const input = screen.getByLabelText(/new value for base amount/i);
      await user.clear(input);
      await user.type(input, '3600');

      // When
      await user.click(toggle);

      // Then
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('button', { name: 'Open Base amount' })).not.toBeInTheDocument();
      expect(screen.getByLabelText('Reform name')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /recompute/i })).toBeEnabled();

      // When
      await user.click(toggle);

      // Then
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByLabelText(/new value for base amount/i)).toHaveValue(3600);
    });
  });

  describe('given the report year and the provision’s dates', () => {
    function renderOne(provision: RunReportProvision, year: string) {
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      return render(
        <QueryClientProvider client={queryClient}>
          <ReportAdjustPanel
            title="CTC expansion"
            sourceNote=""
            provisions={[provision]}
            year={year}
          />
        </QueryClientProvider>
      );
    }

    async function editAndRecompute(value: string) {
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));
      await setCreditInDetails(user, PAST_REPORT_YEAR, value);
      await user.click(screen.getByRole('button', { name: /recompute/i }));
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
    }

    test('given a past-year report then an edited value runs from that year', async () => {
      // Given
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
      renderOne(FLAT_CTC_PROVISION, PAST_REPORT_YEAR);

      // When
      await editAndRecompute('3000');

      // Then
      const [, , provisions, , year] = mockRun.mock.calls[0];
      expect(year).toBe(Number(PAST_REPORT_YEAR));
      expect(provisionPeriods(provisions[0])).toEqual({ '2024-01-01.2100-12-31': 3000 });
    });

    test('given a past-year report then the saved reform sets the value from that year', async () => {
      // Given
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
      renderOne(FLAT_CTC_PROVISION, PAST_REPORT_YEAR);

      // When
      await editAndRecompute('3000');

      // Then
      expect(mockCreate.mock.calls[0][0].parameters[0].values).toEqual([
        { startDate: '2024-01-01', endDate: '2100-12-31', value: 3000 },
      ]);
    });

    test('given a phased provision then each period edits on its own dates', async () => {
      // Given
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
      const user = userEvent.setup();
      renderOne(PHASED_CTC_PROVISION, PHASED_REPORT_YEAR);
      await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));

      // When: its details open by year, from the report's year; each later year set.
      await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
      for (const year of [2027, 2028, 2029, 2030, 2031]) {
        const box = within(screen.getByLabelText(`${CTC_BASE_LABEL}, ${year}`)).getByRole(
          'spinbutton'
        );
        await user.clear(box);
        await user.type(box, '3600');
      }
      await user.click(screen.getByRole('button', { name: /recompute/i }));
      await waitFor(() => expect(mockRun).toHaveBeenCalled());

      // Then — the other period keeps its value
      expect(provisionPeriods(mockRun.mock.calls[0][2][0])).toEqual({
        '2026-01-01.2026-12-31': 2500,
        '2027-01-01.2100-12-31': 3600,
      });
    });

    test('given only more years then a recompute scores them, under the same name', async () => {
      // Given
      Element.prototype.scrollIntoView ??= vi.fn();
      Element.prototype.hasPointerCapture ??= vi.fn(() => false);
      mockFindMine.mockResolvedValue([]);
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion' });
      const user = userEvent.setup();
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={queryClient}>
          <ReportAdjustPanel
            title="CTC expansion"
            sourceNote=""
            provisions={[PHASED_CTC_PROVISION]}
            year="2026"
          />
        </QueryClientProvider>
      );
      await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));
      expect(screen.getByRole('combobox', { name: 'Years' })).toHaveTextContent('2026 only');
      expect(screen.getByRole('button', { name: /recompute/i })).toBeDisabled();

      // When
      await user.click(screen.getByRole('combobox', { name: 'Years' }));
      await user.click(await screen.findByRole('option', { name: '2026–2035 · 10 years' }));
      await user.click(screen.getByRole('button', { name: /recompute/i }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      expect(mockRun.mock.calls[0][0]).toBe('CTC expansion');
      expect(mockRun.mock.calls[0][5]).toMatchObject({ windowYears: 10 });
    });

    test('given a budget window then a recompute scores the same years', async () => {
      // Given
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
      const user = userEvent.setup();
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={queryClient}>
          <ReportAdjustPanel
            title="CTC expansion"
            sourceNote=""
            provisions={[PHASED_CTC_PROVISION]}
            year="2026"
            budgetWindow={{ startYear: 2026, windowSize: 3 }}
          />
        </QueryClientProvider>
      );
      await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));
      expect(screen.getByRole('combobox', { name: 'Years' })).toHaveTextContent(
        '2026–2028 · 3 years'
      );

      // When
      await setCreditInDetails(user, 2026, '2600');
      await user.click(screen.getByRole('button', { name: /recompute/i }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      expect(mockRun.mock.calls[0][5]).toMatchObject({ windowYears: 3 });
    });

    test('given only the population changes then a saved reform with other dates is not reused', async () => {
      // Given
      seedAdjustPanelMetadata({ regions: US_REGIONS });
      mockFindMine.mockResolvedValue([FLAT_3000_REFORM]);
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
      const user = userEvent.setup();
      renderOne(PHASED_CTC_PROVISION, PHASED_REPORT_YEAR);
      await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));

      // When
      await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
      await user.click(await screen.findByRole('option', { name: /California/ }));
      await user.click(screen.getByRole('button', { name: /recompute/i }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      const [runTitle, , , reformId] = mockRun.mock.calls[0];
      expect(reformId).toBe('rf-new');
      expect(runTitle).toBe('CTC expansion (adjusted)');
      store.dispatch(clearMetadata());
    });

    test('given no saved match then the saved reform has the dates that ran', async () => {
      // Given
      seedAdjustPanelMetadata({ regions: US_REGIONS });
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
      const user = userEvent.setup();
      renderOne(PHASED_CTC_PROVISION, PHASED_REPORT_YEAR);
      await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));

      // When
      await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
      await user.click(await screen.findByRole('option', { name: /California/ }));
      await user.click(screen.getByRole('button', { name: /recompute/i }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      expect(mockCreate.mock.calls[0][0].parameters[0].values).toEqual(PHASED_CTC_INTERVALS);
      expect(provisionPeriods(mockRun.mock.calls[0][2][0])).toEqual({
        '2026-01-01.2026-12-31': 2500,
        '2027-01-01.2100-12-31': 3000,
      });
      store.dispatch(clearMetadata());
    });

    test('given the same dated reform is saved then it is reused', async () => {
      // Given
      seedAdjustPanelMetadata({ regions: US_REGIONS });
      mockFindMine.mockResolvedValue([FLAT_3000_REFORM, PHASED_CTC_REFORM]);
      const user = userEvent.setup();
      renderOne(PHASED_CTC_PROVISION, PHASED_REPORT_YEAR);
      await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));

      // When
      await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
      await user.click(await screen.findByRole('option', { name: /California/ }));
      await user.click(screen.getByRole('button', { name: /recompute/i }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      expect(mockCreate).not.toHaveBeenCalled();
      expect(mockRun.mock.calls[0][3]).toBe(PHASED_CTC_REFORM.id);
      store.dispatch(clearMetadata());
    });
  });
  describe('given a UK report and the years the UK model covers', () => {
    beforeEach(() => {
      // Radix Select scrolls its options and captures the pointer, which jsdom lacks.
      Element.prototype.scrollIntoView ??= vi.fn();
      Element.prototype.hasPointerCapture ??= vi.fn(() => false);
      seedAdjustPanelMetadata({
        countryId: 'uk',
        firstYear: UK_FIRST_SUPPORTED_YEAR,
        lastYear: UK_LAST_SUPPORTED_YEAR,
        regions: UK_REGIONS,
      });
    });

    afterEach(() => {
      store.dispatch(clearMetadata());
    });

    async function renderUkPanel(budgetWindow?: { startYear: number; windowSize: number }) {
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={queryClient}>
          <ReportAdjustPanel
            title="Higher personal allowance"
            sourceNote=""
            provisions={[UK_PERSONAL_ALLOWANCE_PROVISION]}
            year={String(UK_REPORT_START_YEAR)}
            budgetWindow={budgetWindow}
          />
        </QueryClientProvider>,
        'uk'
      );
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));
      return user;
    }

    test('given the years choice then no window runs past the last year the model covers', async () => {
      // Given
      const user = await renderUkPanel();

      // When
      await user.click(screen.getByRole('combobox', { name: 'Years' }));

      // Then
      const offeredWindows = (await screen.findAllByRole('option')).map(
        (option) => option.textContent
      );
      expect(offeredWindows).toEqual(UK_WINDOW_CHOICES_TO_2032);
    });

    test('given a report window past the last year then the panel offers it ending on that year', async () => {
      // When
      await renderUkPanel(TEN_YEAR_WINDOW_FROM_2026);

      // Then
      expect(screen.getByRole('combobox', { name: 'Years' })).toHaveTextContent(
        '2026–2032 · 7 years'
      );
    });

    test('given a report window past the last year then a recompute scores only the years up to it', async () => {
      // Given
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'Higher personal allowance (adjusted)' });
      const user = await renderUkPanel(TEN_YEAR_WINDOW_FROM_2026);

      // When
      const input = screen.getByLabelText(/new value for/i);
      await user.clear(input);
      await user.type(input, '14000');
      await user.click(screen.getByRole('button', { name: /recompute/i }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      expect(mockRun.mock.calls[0][5]).toMatchObject({ windowYears: 7 });
    });
  });

  describe('given a US report and the years the US model covers', () => {
    afterEach(() => {
      store.dispatch(clearMetadata());
    });

    test('given a report from 2026 then the ten-year window is still offered', async () => {
      // Given: the US model's years run to 2035
      Element.prototype.scrollIntoView ??= vi.fn();
      Element.prototype.hasPointerCapture ??= vi.fn(() => false);
      seedAdjustPanelMetadata({
        firstYear: US_FIRST_SUPPORTED_YEAR,
        lastYear: US_LAST_SUPPORTED_YEAR,
        regions: US_REGIONS,
      });
      const user = userEvent.setup();
      await renderPanel({ year: '2026' });

      // When
      await user.click(screen.getByRole('combobox', { name: 'Years' }));

      // Then
      expect(
        await screen.findByRole('option', { name: '2026–2035 · 10 years' })
      ).toBeInTheDocument();
    });
  });

  describe("given Build's table in the panel", () => {
    test("given a value changed in the panel then Build's unsaved reform stays as it was", async () => {
      // Given: a reform left unsaved in Build.
      clearDraftReform();
      startDraftReform('us', 'manual');
      addDraftProvision('us', UNSAVED_STANDARD_DEDUCTION);
      const unsaved = structuredClone(getDraftReform());
      const user = userEvent.setup();
      await renderPanel();

      // When
      const input = screen.getByLabelText(/new value for base amount/i);
      await user.clear(input);
      await user.type(input, '3600');
      await user.click(screen.getByRole('button', { name: /remove maximum allotment/i }));

      // Then
      expect(getDraftReform()).toEqual(unsaved);
      clearDraftReform();
    });

    test("given a row opened then Build's details set another value for a later year", async () => {
      // Given
      clearDraftReform();
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
      const user = userEvent.setup();
      await renderPanel({ year: '2026' });

      // When
      await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
      await user.click(screen.getByRole('tab', { name: 'By year' }));
      const in2028 = within(screen.getByLabelText(`${CTC_BASE_LABEL}, 2028`)).getByRole(
        'spinbutton'
      );
      await user.clear(in2028);
      await user.type(in2028, '3000');
      await user.click(screen.getByRole('button', { name: /recompute/i }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      expect(provisionPeriods(mockRun.mock.calls[0][2][0])).toEqual({
        '2026-01-01.2027-12-31': 2500,
        '2028-01-01.2028-12-31': 3000,
        '2029-01-01.2100-12-31': 2500,
      });
      // The details wrote the panel's draft, not the browser's.
      expect(getDraftReform()).toBeNull();
    });

    test('given the panel then it offers no row for adding a parameter', async () => {
      // When
      await renderPanel();

      // Then
      expect(screen.queryByLabelText('Search parameters')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /edit in build/i })).toBeEnabled();
    });

    test('given a provision set back to current law in its details then a recompute leaves it out', async () => {
      // Given
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
      const user = userEvent.setup();
      await renderPanel();

      // When
      await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
      await user.click(screen.getByRole('button', { name: /reset to current law/i }));
      await user.click(screen.getByRole('button', { name: /recompute/i }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      const [, , runProvisions] = mockRun.mock.calls[0];
      expect(runProvisions.map((provision: RunReportProvision) => provision.path)).toEqual([
        SNAP_ALLOTMENT_PATH,
      ]);
      expect(
        mockCreate.mock.calls[0][0].parameters.map((parameter: { name: string }) => parameter.name)
      ).toEqual([SNAP_ALLOTMENT_PATH]);
    });

    test('given the parameter search catalog fails to load then the panel says so, offers to try again, and recompute is off', async () => {
      // Given
      mockSearchCatalog.failed = true;
      const user = userEvent.setup();
      await renderPanel();

      // When
      await user.click(screen.getByRole('button', { name: 'Try again' }));

      // Then
      expect(screen.getByRole('alert')).toHaveTextContent('Could not load the parameters');
      expect(mockSearchCatalog.retry).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: /recompute/i })).toBeDisabled();
    });

    test('given Adjust parameters closed and the parameters failed to load then the panel still says so, offering to try again', async () => {
      // Given
      mockSearchCatalog.failed = true;
      const user = userEvent.setup();
      await renderPanel();

      // When
      await user.click(screen.getByRole('button', { name: 'Adjust parameters', expanded: true }));

      // Then: why Recompute is off stays on screen.
      expect(screen.getByRole('alert')).toHaveTextContent('Could not load the parameters');
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(mockSearchCatalog.retry).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: /recompute/i })).toBeDisabled();
    });
  });

  describe('given what the report holds changes after the panel starts', () => {
    const panelFor = (
      queryClient: QueryClient,
      { year, provisions = PROVISIONS }: { year?: string; provisions?: RunReportProvision[] }
    ) => (
      <QueryClientProvider client={queryClient}>
        <ReportAdjustPanel
          title="CTC expansion"
          sourceNote="Federal · Introduced"
          provisions={provisions}
          year={year}
        />
      </QueryClientProvider>
    );

    test('given another of the report’s years shown then the panel stays open and keeps its edits', async () => {
      // Given: a value typed while the report shows 2026.
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
      const user = userEvent.setup();
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const { rerender } = render(panelFor(queryClient, { year: '2026' }));
      await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));
      const input = screen.getByLabelText(/new value for base amount/i);
      await user.clear(input);
      await user.type(input, '3600');

      // When: the report's year switcher shows 2027.
      rerender(panelFor(queryClient, { year: '2027' }));

      // Then
      expect(
        screen.getByRole('button', { name: /collapse adjust parameters/i })
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /recompute/i }));
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      const [, , runProvisions, , year] = mockRun.mock.calls[0];
      expect(year).toBe(2027);
      expect(provisionPeriods(runProvisions[0])).toEqual({ '2026-01-01.2100-12-31': 3600 });
    });

    test('given the parameters’ names and units arrive after the panel then its rows and Build get them', async () => {
      // Given: a bill's provisions before their metadata: the path for a name, no unit.
      clearDraftReform();
      const beforeMetadata = PROVISIONS.map((provision) => ({
        ...provision,
        breadcrumb: provision.path,
        unit: null,
        baselineValue: undefined,
      }));
      const user = userEvent.setup();
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const { rerender } = render(panelFor(queryClient, { provisions: beforeMetadata }));
      await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));

      // When
      rerender(panelFor(queryClient, { provisions: PROVISIONS }));
      await user.click(screen.getByRole('button', { name: /edit in build/i }));

      // Then
      expect(screen.getByRole('button', { name: 'Open Base amount' })).toBeInTheDocument();
      expect(getDraftReform()?.provisions[0]).toMatchObject({
        breadcrumb: PROVISIONS[0].breadcrumb,
        unit: 'currency-USD',
        baselineValue: 2000,
      });
      clearDraftReform();
    });
  });

  test('given a value typed and its provision removed then restoring it brings back the typed value', async () => {
    // Given
    const user = userEvent.setup();
    await renderPanel();
    const input = screen.getByLabelText(/new value for base amount/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: /remove base amount/i }));

    // When
    await user.click(screen.getByRole('button', { name: /restore 1 removed provision/i }));

    // Then
    expect(screen.getByLabelText(/new value for base amount/i)).toHaveValue(3600);
  });

  test('given a provision whose current law that year is left to a formula then its row offers the value box', async () => {
    // Given: no amount in current law for the report's year.
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReportAdjustPanel
          title="CTC expansion"
          sourceNote="Federal · Introduced"
          provisions={[{ ...PROVISIONS[0], baselineValue: null }]}
        />
      </QueryClientProvider>
    );

    // When
    await userEvent.setup().click(screen.getByRole('button', { name: /open adjust parameters/i }));

    // Then
    expect(screen.getByLabelText(/new value for base amount/i)).toHaveValue(2500);
    expect(screen.queryByText("Can't be changed here")).not.toBeInTheDocument();
  });

  test("given a bill's undated value equal to current law then a recompute still sends it", async () => {
    // Given: the bill holds SNAP's allotment at today's $300, with no dates.
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const heldAtCurrentLaw = { ...PROVISIONS[1], value: 300 };
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReportAdjustPanel
          title="CTC expansion"
          sourceNote="Federal · Introduced"
          provisions={[PROVISIONS[0], heldAtCurrentLaw]}
        />
      </QueryClientProvider>
    );
    await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));

    // When
    const input = screen.getByLabelText(/new value for base amount/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    const [, , runProvisions] = mockRun.mock.calls[0];
    expect(runProvisions.map((provision: RunReportProvision) => provision.path)).toEqual([
      PROVISIONS[0].path,
      SNAP_ALLOTMENT_PATH,
    ]);
    expect(
      mockCreate.mock.calls[0][0].parameters.map((parameter: { name: string }) => parameter.name)
    ).toEqual([PROVISIONS[0].path, SNAP_ALLOTMENT_PATH]);
  });
});
