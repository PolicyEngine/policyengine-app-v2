import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import ReportAdjustPanel from '@/components/flagship/ReportAdjustPanel';
import { colors, typography } from '@/designTokens';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import type { ReportBaselineStatus } from '@/libs/flagship/reportBaseline';
import {
  provisionPeriods,
  type RunReportBaseline,
  type RunReportProvision,
} from '@/libs/flagship/runReport';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  seedDeductionMetadata,
  seedMetadata,
  seedModelYears,
  UK_REGIONS,
  US_REGIONS,
} from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  expectEachAfterThePrevious,
  FLAT_3000_REFORM,
  FLAT_CTC_PROVISION,
  OWN_REPORT_RECORD,
  OWN_REPORT_TITLE,
  PAST_REPORT_YEAR,
  PHASED_CTC_INTERVALS,
  PHASED_CTC_PROVISION,
  PHASED_CTC_REFORM,
  PHASED_REPORT_YEAR,
  RENAMED_REPORT_TITLE,
  SNAP_LIST_METADATA,
  SNAP_LIST_PROVISION_2029,
  TEN_YEAR_WINDOW_FROM_2026,
  UK_PERSONAL_ALLOWANCE_PROVISION,
  UK_WINDOW_CHOICES_TO_2032,
} from '@/tests/fixtures/components/flagship/reportAdjustPanelMocks';
import {
  UK_FIRST_SUPPORTED_YEAR,
  UK_LAST_SUPPORTED_YEAR,
  UK_REPORT_START_YEAR,
} from '@/tests/fixtures/libs/flagship/calculationErrorMocks';
import { REMOVED_US_PARAMETER } from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import {
  MATCHING_REFORM_POLICY_ID,
  SAVED_REFORM_POLICY_ID,
  SAVED_REFORM_V2_POLICY_ID,
} from '@/tests/fixtures/libs/flagship/runReportMocks';
import {
  US_FIRST_SUPPORTED_YEAR,
  US_LAST_SUPPORTED_YEAR,
} from '@/tests/fixtures/libs/flagship/supportedYearsMocks';
import { subscribeToEvents } from '@/utils/analytics';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const mockRun = vi.fn();
const mockFindMine = vi.fn();
const mockCreate = vi.fn();

/**
 * The run hook's state, as a test sets it: the error its last run left,
 * and whether a run keeps it running, as the real hook does after a run
 * it navigated for, expecting the page to go.
 */
const mockRunHook = vi.hoisted(() => ({ error: null as string | null, keepsRunning: false }));

vi.mock('@/hooks/useRunFlagshipReport', async () => {
  const { useState } = await import('react');
  return {
    // Its own state for each panel that uses it, as the real hook's.
    useRunFlagshipReport: () => {
      const [isRunning, setIsRunning] = useState(false);
      return {
        run: (...args: unknown[]) => {
          if (mockRunHook.keepsRunning) {
            setIsRunning(true);
          }
          return mockRun(...args);
        },
        isRunning,
        error: mockRunHook.error,
      };
    },
  };
});

vi.mock('@/api/reformStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/reformStore')>();
  return {
    ...actual,
    getReformStore: () => ({ findMine: mockFindMine, create: mockCreate }),
  };
});

/** The saved reports' store: its update renames or changes the reader's own record. */
const mockReportStore = vi.hoisted(() => ({ findMine: vi.fn(), update: vi.fn() }));

vi.mock('@/hooks/useFlagshipStores', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipStores')>()),
  useFlagshipReportStore: () => ({ store: mockReportStore, isAccount: true, scope: 'test' }),
}));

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
  baselineProvisions,
  baselineStatus,
  dynamicsUnknown,
  runsBlocked,
  ownRecord,
  ownRecordUnknown,
}: {
  region?: string;
  year?: string;
  baseline?: RunReportBaseline;
  baselineProvisions?: RunReportProvision[];
  baselineStatus?: ReportBaselineStatus;
  dynamicsUnknown?: boolean;
  runsBlocked?: boolean;
  /** The reader's own record of the report; none for someone else's link. */
  ownRecord?: FlagshipReportRecord | null;
  /** The read of the reader's own record hasn't answered, or failed. */
  ownRecordUnknown?: boolean;
} = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <ReportAdjustPanel
        title={OWN_REPORT_TITLE}
        sourceNote="Federal · Introduced"
        provisions={PROVISIONS}
        region={region}
        year={year}
        baseline={baseline}
        baselineProvisions={baselineProvisions}
        baselineStatus={baselineStatus}
        dynamicsUnknown={dynamicsUnknown}
        runsBlocked={runsBlocked}
        ownRecord={ownRecord}
        ownRecordUnknown={ownRecordUnknown}
      />
    </QueryClientProvider>
  );
  // Collapsed by default — expand via the edge tab before interacting.
  await userEvent.setup().click(screen.getByRole('button', { name: /open modify reform/i }));
  return result;
}

describe('ReportAdjustPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindMine.mockResolvedValue([]);
    mockReportStore.findMine.mockResolvedValue([]);
  });

  test('given the owner presses Create new report then a new association is made and the first one is not changed', async () => {
    // Given
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    await renderPanel({ ownRecord: OWN_REPORT_RECORD });
    const input = screen.getByLabelText(/new value for maximum credit per child/i);
    await user.clear(input);
    await user.type(input, '3600');

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then: a run that names no saved report makes a new association
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    const [title, , , reformId, , options] = mockRun.mock.calls[0];
    expect({ title, reformId }).toEqual({ title: 'CTC expansion (adjusted)', reformId: 'rf-new' });
    expect(options).not.toHaveProperty('savedReportId');
    expect(mockReportStore.update).not.toHaveBeenCalled();
  });

  test('given the owner presses Update existing report then the run moves their own association', async () => {
    // Given
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    await renderPanel({ ownRecord: OWN_REPORT_RECORD, region: 'state/va', year: '2027' });
    const input = screen.getByLabelText(/new value for maximum credit per child/i);
    await user.clear(input);
    await user.type(input, '3600');

    // When
    await user.click(screen.getByRole('button', { name: 'Update existing report' }));

    // Then: the same year and population, with the owner's record named
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    const [title, , provisions, , year, options] = mockRun.mock.calls[0];
    expect({ title, year }).toEqual({ title: OWN_REPORT_TITLE, year: 2027 });
    expect(provisions[0].value).toBe(3600);
    expect(options).toMatchObject({ region: 'state/va', savedReportId: OWN_REPORT_RECORD.id });
  });

  test('given the panel then provisions are editable and recompute waits for a change', async () => {
    await renderPanel();

    expect(screen.getByLabelText(/new value for maximum credit per child/i)).toHaveValue(2500);
    // What it was reads in its Current law column, with no Before and After labels.
    expect(screen.getByText('$2,000')).toBeInTheDocument();
    expect(screen.queryByText('Before')).not.toBeInTheDocument();
    // Nothing changed: the button saves, and has nothing to save.
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('given a state report from a later year then recompute runs there, that year', async () => {
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    await renderPanel({ region: 'state/va', year: '2027' });

    const input = screen.getByLabelText(/new value for maximum credit per child/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    const [, , , , year, options] = mockRun.mock.calls[0];
    expect(year).toBe(2027);
    expect(options).toEqual({
      region: 'state/va',
      reformPolicies: expect.objectContaining({ id: 'rf-new' }),
    });
  });

  test('given a 2029 report that changes a list then a name only the law before 2029 needs can be unticked, and recompute removes it', async () => {
    // Given
    seedMetadata(SNAP_LIST_METADATA);
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'SNAP list (adjusted)' });
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReportAdjustPanel
          title="SNAP list"
          sourceNote=""
          provisions={[SNAP_LIST_PROVISION_2029]}
          year="2029"
        />
      </QueryClientProvider>
    );
    await user.click(screen.getByRole('button', { name: /open modify reform/i }));
    const tanfNonCash = screen.getByRole('checkbox', {
      name: 'Eligibility for TANF non-cash benefit',
    });
    expect(tanfNonCash).toBeEnabled();

    // When
    await user.click(tanfNonCash);
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    const [, , adjusted] = mockRun.mock.calls[0];
    expect(adjusted).toHaveLength(1);
    expect(adjusted[0].value).toEqual(['ssi', 'tanf']);
    store.dispatch(clearMetadata());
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
    await userEvent.setup().click(screen.getByRole('button', { name: /open modify reform/i }));
    expect(screen.getByRole('button', { name: 'Population: Nationwide' })).toBeInTheDocument();

    rerender(panel('state/de'));

    expect(screen.getByRole('button', { name: 'Population: Delaware' })).toBeInTheDocument();
    // Following the report is not a change to recompute.
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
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
    await userEvent.setup().click(screen.getByRole('button', { name: /open modify reform/i }));

    // Then
    expect(screen.getByLabelText(/new value for maximum credit per child/i)).toHaveValue(2500);
    expect(screen.getByRole('textbox', { name: 'Reform name' })).toHaveValue('CTC expansion');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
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
    await userEvent.setup().click(screen.getByRole('button', { name: /open modify reform/i }));

    // Then
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /edit in build/i })).toBeDisabled();
  });

  test('given Edit in Build then the reform as adjusted opens there as the draft', async () => {
    clearDraftReform();
    const user = userEvent.setup();
    await renderPanel({ region: 'state/de', year: '2027' });

    const input = screen.getByLabelText(/new value for maximum credit per child/i);
    await user.clear(input);
    await user.type(input, '3600');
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

      const input = screen.getByLabelText(/new value for maximum credit per child/i);
      await user.clear(input);
      await user.type(input, '3600');
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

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

    test("then Edit in Build takes the comparison's policy and values too, for when no saved reform has them", async () => {
      clearDraftReform();
      const user = userEvent.setup();
      await renderPanel({
        baseline: { ...PLAN_B, reformId: null },
        baselineProvisions: [PROVISIONS[1]],
      });

      await user.click(screen.getByRole('button', { name: /edit in build/i }));

      expect(getDraftReform()?.comparison).toEqual({
        ...PLAN_B,
        reformId: null,
        parameters: [expect.objectContaining({ name: PROVISIONS[1].path })],
      });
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
    await user.click(screen.getByRole('button', { name: /open modify reform/i }));

    const input = screen.getByLabelText(/new value for maximum credit per child/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(provisionPeriods(mockRun.mock.calls[0][2][0])).toEqual({
      '2026-01-01.2100-12-31': 3600,
    });
  });

  test("given no record of the reader's and the reform renamed then Create new report saves and titles it with the name", async () => {
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'Bigger CTC' });
    const user = userEvent.setup();
    await renderPanel();

    const name = screen.getByRole('textbox', { name: 'Reform name' });
    expect(name).toHaveValue('CTC expansion');
    await user.clear(name);
    await user.type(name, 'Bigger CTC');
    // Without a record of the reader's to rename, a new name alone is a change to recompute.
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ label: 'Bigger CTC' }));
    expect(mockRun.mock.calls[0][0]).toBe('Bigger CTC');
  });

  describe('given only names changed, Save saves them without a run (finding 74)', () => {
    /** The icon a button draws, by the icon set's class for it. */
    const floppyDiskIcon = (button: HTMLElement) =>
      button.querySelector('svg.tabler-icon-device-floppy');
    const chartIcon = (button: HTMLElement) => button.querySelector('svg.tabler-icon-chart-bar');

    /** Types a new name in "Reform name", with a space after it that the save leaves out. */
    async function renameReport(user: ReturnType<typeof userEvent.setup>) {
      const field = screen.getByRole('textbox', { name: 'Reform name' });
      await user.clear(field);
      await user.type(field, `${RENAMED_REPORT_TITLE} `);
    }

    async function changeCreditValue(user: ReturnType<typeof userEvent.setup>, value: string) {
      const input = screen.getByLabelText(/new value for maximum credit per child/i);
      await user.clear(input);
      await user.type(input, value);
    }

    afterEach(() => {
      mockRunHook.error = null;
      mockRunHook.keepsRunning = false;
    });

    beforeEach(() => {
      mockReportStore.update.mockReset();
      mockReportStore.update.mockImplementation(async (id: string, updates: { title: string }) => ({
        ...OWN_REPORT_RECORD,
        id,
        title: updates.title,
      }));
    });

    test('given nothing changed then the button reads Save with the floppy disk icon and is disabled', async () => {
      // When
      await renderPanel({ ownRecord: OWN_REPORT_RECORD });

      // Then
      const save = screen.getByRole('button', { name: 'Save' });
      expect(save).toBeDisabled();
      expect(floppyDiskIcon(save)).not.toBeNull();
      expect(chartIcon(save)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Create new report' })).not.toBeInTheDocument();
    });

    test("given the reader's own record and only the reform name changed then the button reads Save, and Save renames that record and runs nothing", async () => {
      // Given
      const user = userEvent.setup();
      await renderPanel({ ownRecord: OWN_REPORT_RECORD });

      // When
      await renameReport(user);
      const save = screen.getByRole('button', { name: 'Save' });
      expect(save).toBeEnabled();
      expect(floppyDiskIcon(save)).not.toBeNull();
      await user.click(save);

      // Then: only the record's name, trimmed, is saved
      await waitFor(() => expect(mockReportStore.update).toHaveBeenCalledTimes(1));
      expect(mockReportStore.update).toHaveBeenCalledWith(OWN_REPORT_RECORD.id, {
        title: RENAMED_REPORT_TITLE,
      });
      expect(mockRun).not.toHaveBeenCalled();
      expect(mockFindMine).not.toHaveBeenCalled();
      expect(mockCreate).not.toHaveBeenCalled();
    });

    test("given the reader's own record and the name and a value changed then two buttons show in place of Save, each with the chart icon, and Create new report makes one under the new name", async () => {
      // Given
      mockCreate.mockResolvedValue({ id: 'rf-new', label: RENAMED_REPORT_TITLE });
      const user = userEvent.setup();
      await renderPanel({ ownRecord: OWN_REPORT_RECORD });

      // When
      await renameReport(user);
      await changeCreditValue(user, '3600');
      const update = screen.getByRole('button', { name: 'Update existing report' });
      expect(update).toBeEnabled();
      expect(chartIcon(update)).not.toBeNull();
      const create = screen.getByRole('button', { name: 'Create new report' });
      expect(chartIcon(create)).not.toBeNull();
      expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
      await user.click(create);

      // Then: a new report under the new name
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ label: RENAMED_REPORT_TITLE })
      );
      expect(mockRun.mock.calls[0][0]).toBe(RENAMED_REPORT_TITLE);
      expect(mockReportStore.update).not.toHaveBeenCalled();
    });

    test('given a value changed and then changed back then the button reads Save again', async () => {
      // Given
      const user = userEvent.setup();
      await renderPanel({ ownRecord: OWN_REPORT_RECORD });
      await renameReport(user);
      await changeCreditValue(user, '3600');
      expect(screen.getByRole('button', { name: 'Create new report' })).toBeEnabled();

      // When
      await changeCreditValue(user, '2500');

      // Then
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
      expect(screen.queryByRole('button', { name: 'Create new report' })).not.toBeInTheDocument();
    });

    test("given no record of the reader's and only the reform name changed then the button reads Create new report", async () => {
      // Given
      const user = userEvent.setup();
      await renderPanel();

      // When
      await renameReport(user);

      // Then: there is no saved report of the reader's to rename
      expect(screen.getByRole('button', { name: 'Create new report' })).toBeEnabled();
      expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    });

    test("given the read of the reader's own record not answered or failed and only the reform name changed then Save waits for it, and nothing runs", async () => {
      // Given: whose report this is isn't known yet
      const user = userEvent.setup();
      await renderPanel({ ownRecord: null, ownRecordUnknown: true });

      // When
      await renameReport(user);

      // Then: neither a rename nor a recompute under the new name
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Create new report' })).not.toBeInTheDocument();
    });

    test('given a run error from an earlier press then a name-only Save that succeeds no longer shows it', async () => {
      // Given: the last Create new report could not start its report
      mockRunHook.error = 'Could not start the report. Try again.';
      const user = userEvent.setup();
      await renderPanel({ ownRecord: OWN_REPORT_RECORD });
      expect(screen.getByText('Could not start the report. Try again.')).toBeInTheDocument();
      await renameReport(user);

      // When
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Then
      await waitFor(() => expect(mockReportStore.update).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(screen.queryByText('Could not start the report. Try again.')).not.toBeInTheDocument()
      );
    });

    test('given a run error a Save hid then a later Create new report shows it again only once its run starts', async () => {
      // Given: the last run could not start, and a Save since hid its error
      mockRunHook.error = 'Could not start the report. Try again.';
      const user = userEvent.setup();
      await renderPanel({ ownRecord: OWN_REPORT_RECORD });
      await renameReport(user);
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() =>
        expect(screen.queryByText('Could not start the report. Try again.')).not.toBeInTheDocument()
      );
      // The saved reforms are still being read when the run would start.
      mockFindMine.mockReturnValueOnce(new Promise(() => undefined));

      // When
      await changeCreditValue(user, '3600');
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      // Then: still saving, so the old run's error isn't this press's
      await waitFor(() => expect(mockFindMine).toHaveBeenCalled());
      expect(screen.getByRole('button', { name: 'Creating new report…' })).toBeDisabled();
      expect(screen.queryByText('Could not start the report. Try again.')).not.toBeInTheDocument();
      expect(mockRun).not.toHaveBeenCalled();
    });

    test('given a recompute that lands on the report already open then the panel starts over, not left busy', async () => {
      // Given: the run answers the link already open, so nothing navigates
      // and the run hook stays running, as it does after a run it navigated for
      mockRunHook.keepsRunning = true;
      mockRun.mockResolvedValueOnce(OWN_REPORT_RECORD.reportId);
      mockCreate.mockResolvedValue({ id: 'rf-new', label: RENAMED_REPORT_TITLE });
      const user = userEvent.setup();
      await renderPanel();
      await renameReport(user);

      // When
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      // Then: folded to its edge tab, as a new report's panel starts
      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      await user.click(await screen.findByRole('button', { name: /open modify reform/i }));
      expect(screen.getByRole('button', { name: /edit in build/i })).toBeEnabled();
      expect(screen.getByRole('textbox', { name: 'Reform name' })).toHaveValue(OWN_REPORT_TITLE);
    });

    test('given a name-only Save that fails then the panel says Could not save the name and nothing runs', async () => {
      // Given
      mockReportStore.update.mockRejectedValue(new Error('Service unavailable'));
      const user = userEvent.setup();
      await renderPanel({ ownRecord: OWN_REPORT_RECORD });
      await renameReport(user);

      // When
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Then
      expect(await screen.findByText('Could not save the name. Try again.')).toBeInTheDocument();
      expect(mockRun).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    });

    test('given a report whose runs are blocked then a name-only Save is still offered', async () => {
      // Given: its policies set parameters the model no longer has
      const user = userEvent.setup();
      await renderPanel({ ownRecord: OWN_REPORT_RECORD, runsBlocked: true });

      // When
      await renameReport(user);
      const save = screen.getByRole('button', { name: 'Save' });
      expect(save).toBeEnabled();
      await user.click(save);

      // Then
      await waitFor(() =>
        expect(mockReportStore.update).toHaveBeenCalledWith(OWN_REPORT_RECORD.id, {
          title: RENAMED_REPORT_TITLE,
        })
      );
      expect(mockRun).not.toHaveBeenCalled();
    });

    test('given a name-only Save then no report_adjusted event is sent', async () => {
      // Given
      const listener = vi.fn();
      onTestFinished(subscribeToEvents(listener));
      const user = userEvent.setup();
      await renderPanel({ ownRecord: OWN_REPORT_RECORD });
      await renameReport(user);

      // When
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Then
      await waitFor(() => expect(mockReportStore.update).toHaveBeenCalledTimes(1));
      expect(listener.mock.calls.filter((call) => call[1] === 'report_adjusted')).toEqual([]);
    });
  });

  test('given another population is chosen then recompute runs on it', async () => {
    seedDeductionMetadata({ regions: US_REGIONS });
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    await renderPanel({ region: 'us', year: '2026' });

    // Nothing changed yet: no recompute to offer.
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
    await user.click(await screen.findByRole('option', { name: /California/ }));
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(mockRun.mock.calls[0][5]).toEqual({
      region: 'state/ca',
      reformPolicies: expect.objectContaining({ id: 'rf-new' }),
    });
    store.dispatch(clearMetadata());
  });

  test('given a recompute then one event says what kind of change, with no values', async () => {
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const listener = vi.fn();
    onTestFinished(subscribeToEvents(listener));
    const user = userEvent.setup();
    await renderPanel({ region: 'state/va', year: '2027' });

    const input = screen.getByLabelText(/new value for maximum credit per child/i);
    await user.clear(input);
    await user.type(input, '3612');
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(listener.mock.calls).toEqual([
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
    expect(JSON.stringify(listener.mock.calls)).not.toContain('3612');
  });

  test('given a nationwide report then recompute stays nationwide', async () => {
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    await renderPanel({ region: 'us', year: '2026' });

    const input = screen.getByLabelText(/new value for maximum credit per child/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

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

    const input = screen.getByLabelText(/new value for maximum credit per child/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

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

    const input = screen.getByLabelText(/new value for maximum credit per child/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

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
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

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

    const input = screen.getByLabelText(/new value for maximum credit per child/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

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

    const input = screen.getByLabelText(/new value for maximum credit per child/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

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
    const input = screen.getByLabelText(/new value for maximum credit per child/i);
    await user.clear(input);
    await user.type(input, '3600');
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockRun.mock.calls[0][3]).toBe('rf-new');
  });

  test('given a provision is removed then recompute runs without it', async () => {
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    const user = userEvent.setup();
    await renderPanel();

    await user.click(screen.getByRole('button', { name: /remove maximum allotment/i }));
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    await waitFor(() => expect(mockRun).toHaveBeenCalled());
    const [, , runProvisions] = mockRun.mock.calls[0];
    expect(runProvisions).toHaveLength(1);
    expect(runProvisions[0].path).toBe(PROVISIONS[0].path);
  });

  test('given all provisions are removed then recompute stays disabled with a restore path', async () => {
    const user = userEvent.setup();
    await renderPanel();

    await user.click(screen.getByRole('button', { name: /remove maximum credit per child/i }));
    await user.click(screen.getByRole('button', { name: /remove maximum allotment/i }));

    expect(screen.getByText(/all provisions removed/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /restore 2 removed provisions/i }));
    expect(screen.getByLabelText(/new value for maximum credit per child/i)).toBeInTheDocument();
  });

  test('given every value is back at current law then recompute waits, and says why', async () => {
    // Given
    const user = userEvent.setup();
    await renderPanel();

    // When: one provision removed, the other set back to its current-law value
    await user.click(screen.getByRole('button', { name: /remove maximum credit per child/i }));
    const allotment = screen.getByLabelText(/new value for maximum allotment/i);
    await user.clear(allotment);
    await user.type(allotment, '300');

    // Then
    expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
    expect(
      screen.getByText('Nothing differs from current law. Change at least one value.')
    ).toBeInTheDocument();
    expect(mockRun).not.toHaveBeenCalled();
  });

  test('given the baseline policy could not be loaded then recompute is off and says why', async () => {
    const user = userEvent.setup();
    await renderPanel({ baselineStatus: 'error' });

    await user.click(screen.getByRole('button', { name: /remove maximum allotment/i }));

    expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
    expect(
      screen.getByText(
        'The baseline policy could not be loaded, so a recompute cannot compare with it.'
      )
    ).toBeInTheDocument();
  });

  test('given the baseline policy still loading then recompute and Build wait for it, with nothing said to have failed', async () => {
    const user = userEvent.setup();
    await renderPanel({ baselineStatus: 'loading' });

    await user.click(screen.getByRole('button', { name: /remove maximum allotment/i }));

    expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /edit in build/i })).toBeDisabled();
    expect(screen.queryByText(/could not be loaded/i)).not.toBeInTheDocument();
  });

  describe('given a baseline that sets a removed parameter', () => {
    const REMOVED_BY_BASELINE = [{ ...PROVISIONS[0], path: REMOVED_US_PARAMETER }];
    const CANNOT_COMPARE = `The baseline sets ${REMOVED_US_PARAMETER}, which the model no longer has, so a recompute cannot compare with it.`;

    beforeEach(() => {
      // The model holds the path only as a node, which no policy can set.
      seedMetadata({
        countryId: 'us',
        parameters: {
          [REMOVED_US_PARAMETER]: { type: 'parameterNode', parameter: REMOVED_US_PARAMETER },
        },
        regions: US_REGIONS,
        firstYear: US_FIRST_SUPPORTED_YEAR,
        lastYear: US_LAST_SUPPORTED_YEAR,
      });
    });

    afterEach(() => {
      store.dispatch(clearMetadata());
    });

    test('when Build can open the reform then the message points there', async () => {
      await renderPanel({ baselineProvisions: REMOVED_BY_BASELINE });

      expect(
        screen.getByText(`${CANNOT_COMPARE} Edit in Build to compare with something else.`)
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /edit in build/i })).toBeEnabled();
    });

    test('when the dynamics could not be loaded then the message does not point to Build', async () => {
      await renderPanel({ baselineProvisions: REMOVED_BY_BASELINE, dynamicsUnknown: true });

      expect(screen.getByText(CANNOT_COMPARE)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /edit in build/i })).toBeDisabled();
    });

    test('when every change is removed then the message does not point to Build', async () => {
      const user = userEvent.setup();
      await renderPanel({ baselineProvisions: REMOVED_BY_BASELINE });

      await user.click(screen.getByRole('button', { name: /remove maximum allotment/i }));
      await user.click(screen.getByRole('button', { name: /remove maximum credit per child/i }));

      expect(screen.getByText(CANNOT_COMPARE)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /edit in build/i })).toBeDisabled();
    });
  });

  test('given collapse then the panel shrinks to the adjust tab and reopens', async () => {
    const user = userEvent.setup();
    await renderPanel();

    await user.click(screen.getByRole('button', { name: /collapse modify reform/i }));
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /open modify reform/i }));
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  describe("given Modify reform laid out as Build's table (audit 74, layout A)", () => {
    test('given the open panel then it is 520px wide', async () => {
      // When
      await renderPanel({ year: '2026' });

      // Then
      expect(screen.getByLabelText('Modify reform')).toHaveStyle({ width: '520px' });
    });

    test("given the parameters then Build's column headings head them, and Adjust parameters only names their section", async () => {
      // When
      await renderPanel({ year: '2026' });

      // Then
      const adjustParameters = screen.getByRole('region', { name: 'Adjust parameters' });
      for (const heading of ['Parameter', 'Current law', 'New value', 'Effective']) {
        expect(within(adjustParameters).getByText(heading)).toBeInTheDocument();
      }
      expect(within(adjustParameters).getByText('Adjust parameters')).toHaveClass('tw:sr-only');
    });

    test('given a parameter with one value then its row holds its name, current law, its box, when it takes effect and its ×', async () => {
      // When
      await renderPanel({ year: '2026' });

      // Then
      const adjustParameters = screen.getByRole('region', { name: 'Adjust parameters' });
      const name = within(adjustParameters).getByText('Maximum credit per child');
      expect(name).toHaveStyle({ fontWeight: String(typography.fontWeight.normal) });
      const row = name.closest('[role="row"]') as HTMLElement;
      expect(within(row).getByText('$2,000')).toBeInTheDocument();
      expect(within(row).getByLabelText(/new value for maximum credit per child/i)).toHaveValue(
        2500
      );
      expect(within(row).getByText('2026 onward')).toBeInTheDocument();
      expect(
        within(row).getByRole('button', { name: /remove maximum credit per child/i })
      ).toBeInTheDocument();
    });
  });

  describe('given Modify reform with its subsection Adjust parameters', () => {
    test("given the report then its panel is titled Modify reform, and the parameters' rows are in its subsection Adjust parameters, under the name, population and years", async () => {
      // When
      await renderPanel();

      // Then
      expect(screen.getByRole('button', { name: 'Collapse Modify reform' })).toHaveAttribute(
        'aria-expanded',
        'true'
      );
      const adjustParameters = screen.getByRole('region', { name: 'Adjust parameters' });
      expect(screen.getByLabelText('Modify reform')).toContainElement(adjustParameters);
      expect(
        within(adjustParameters).getByLabelText(/new value for maximum credit per child/i)
      ).toHaveValue(2500);
      expect(within(adjustParameters).getByText('$2,000')).toBeInTheDocument();
      expect(
        within(adjustParameters).getByRole('button', { name: /remove maximum allotment/i })
      ).toBeInTheDocument();
      expect(within(adjustParameters).queryByLabelText('Reform name')).not.toBeInTheDocument();
      expect(
        within(adjustParameters).queryByRole('button', { name: /^Years?: / })
      ).not.toBeInTheDocument();
      expect(
        screen
          .getByRole('button', { name: 'Year: 2026' })
          .compareDocumentPosition(adjustParameters) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      // The count of provisions stays on Modify reform's header, as today.
      expect(screen.getByText('2 provisions')).toBeInTheDocument();
    });

    test('given the Adjust parameters subsection then nothing closes it, and its title names it for screen readers only', async () => {
      // When
      await renderPanel();

      // Then
      expect(screen.queryByRole('button', { name: /adjust parameters/i })).not.toBeInTheDocument();
      const heading = within(screen.getByRole('region', { name: 'Adjust parameters' })).getByText(
        'Adjust parameters'
      );
      expect(heading.closest('button')).toBeNull();
      expect(heading).toHaveClass('tw:sr-only');
    });

    test('given a row removed in Adjust parameters then its restore button there brings it back with its value', async () => {
      // Given
      const user = userEvent.setup();
      await renderPanel();
      const adjustParameters = screen.getByRole('region', { name: 'Adjust parameters' });

      // When
      await user.click(
        within(adjustParameters).getByRole('button', { name: /remove maximum allotment/i })
      );

      // Then
      expect(
        within(adjustParameters).queryByLabelText(/new value for maximum allotment/i)
      ).not.toBeInTheDocument();

      // When
      await user.click(
        within(adjustParameters).getByRole('button', { name: /^restore 1 removed provision$/i })
      );

      // Then
      expect(
        within(adjustParameters).getByLabelText(/new value for maximum allotment/i)
      ).toHaveValue(350);
    });

    test('given the API v1 routes then the order is Modify reform’s fields, its Adjust parameters subsection, then Save and Edit in Build last', async () => {
      // When
      await renderPanel();

      // Then
      const adjustParameters = screen.getByRole('region', { name: 'Adjust parameters' });
      const save = screen.getByRole('button', { name: 'Save' });
      const editInBuild = screen.getByRole('button', { name: /edit in build/i });
      expectEachAfterThePrevious([
        screen.getByLabelText(/reform name/i),
        screen.getByRole('button', { name: 'Year: 2026' }),
        within(adjustParameters).getByText('Adjust parameters'),
        within(adjustParameters).getByLabelText(/new value for maximum credit per child/i),
        save,
        editInBuild,
      ]);
      expect(adjustParameters).not.toContainElement(save);
      expect(adjustParameters).not.toContainElement(editInBuild);
      expect(screen.queryByRole('region', { name: 'Model assumptions' })).not.toBeInTheDocument();
    });

    test('given Adjust parameters ending in a row, its restore button or its text then the subsection draws the border under it', async () => {
      // Given: ending in a row
      const user = userEvent.setup();
      await renderPanel();
      const adjustParameters = screen.getByRole('region', { name: 'Adjust parameters' });
      const border = { borderBottom: `1px solid ${colors.border.light}` };
      expect(adjustParameters).toHaveStyle(border);

      // When
      await user.click(screen.getByRole('button', { name: /remove maximum credit per child/i }));

      // Then
      expect(adjustParameters).toHaveStyle(border);

      // When
      await user.click(screen.getByRole('button', { name: /remove maximum allotment/i }));

      // Then
      expect(within(adjustParameters).getByText(/all provisions removed/i)).toBeInTheDocument();
      expect(adjustParameters).toHaveStyle(border);
    });

    test("given the report's changes still loading then Adjust parameters draws the border under their placeholders", async () => {
      // Given
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={queryClient}>
          <ReportAdjustPanel title="Impact report" sourceNote="" provisions={PROVISIONS} loading />
        </QueryClientProvider>
      );

      // When
      await userEvent.setup().click(screen.getByRole('button', { name: /open modify reform/i }));

      // Then
      expect(screen.getByRole('region', { name: 'Adjust parameters' })).toHaveStyle({
        borderBottom: `1px solid ${colors.border.light}`,
      });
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
      await user.click(screen.getByRole('button', { name: /open modify reform/i }));
      const input = screen.getByLabelText(/new value for maximum credit per child/i);
      await user.clear(input);
      await user.type(input, value);
      await user.click(screen.getByRole('button', { name: 'Create new report' }));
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
      await user.click(screen.getByRole('button', { name: /open modify reform/i }));

      // Then — one box per period, named by its dates
      expect(screen.getByLabelText(/maximum credit per child, 2026 only/i)).toBeInTheDocument();
      const later = screen.getByLabelText(/maximum credit per child, 2027 onward/i);

      // When
      await user.clear(later);
      await user.type(later, '3600');
      await user.click(screen.getByRole('button', { name: 'Create new report' }));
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
      await user.click(screen.getByRole('button', { name: /open modify reform/i }));
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

      // When
      await user.click(screen.getByRole('button', { name: 'Year: 2026' }));
      await user.click(await screen.findByRole('tab', { name: '10 years' }));
      expect(screen.getByRole('button', { name: 'Years: 2026–2035' })).toBeInTheDocument();
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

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
      await user.click(screen.getByRole('button', { name: /open modify reform/i }));
      expect(screen.getByRole('button', { name: 'Years: 2026–2028' })).toBeInTheDocument();

      // When
      const input = screen.getByLabelText(/maximum credit per child, 2026 only/i);
      await user.clear(input);
      await user.type(input, '2600');
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      expect(mockRun.mock.calls[0][5]).toMatchObject({ windowYears: 3 });
    });

    /** A three-year report from 2026, opened on its 2028 results. */
    async function openOnALaterYear() {
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={queryClient}>
          <ReportAdjustPanel
            title="CTC expansion"
            sourceNote=""
            provisions={[FLAT_CTC_PROVISION]}
            year="2028"
            budgetWindow={{ startYear: 2026, windowSize: 3 }}
          />
        </QueryClientProvider>
      );
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: /open modify reform/i }));
      expect(screen.getByRole('button', { name: 'Years: 2026–2028' })).toBeInTheDocument();
      const input = screen.getByLabelText(/new value for maximum credit per child/i);
      await user.clear(input);
      await user.type(input, '3000');
      return user;
    }

    test("given a budget window shown on a later year then a recompute runs the window's own years", async () => {
      // Given
      const user = await openOnALaterYear();

      // When
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      // Then — from 2026, not the year on screen
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      const [, , provisions, , year, options] = mockRun.mock.calls[0];
      expect(year).toBe(2026);
      expect(options).toMatchObject({ windowYears: 3 });
      expect(provisionPeriods(provisions[0])).toEqual({ '2026-01-01.2100-12-31': 3000 });
    });

    test("given a budget window shown on a later year then Edit in Build opens the window's own years", async () => {
      // Given
      const user = await openOnALaterYear();

      // When
      await user.click(screen.getByRole('button', { name: /edit in build/i }));

      // Then
      expect(getDraftReform()).toMatchObject({ year: 2026, windowYears: 3 });
    });

    test('given only the population changes then a saved reform with other dates is not reused', async () => {
      // Given
      seedDeductionMetadata({ regions: US_REGIONS });
      mockFindMine.mockResolvedValue([FLAT_3000_REFORM]);
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
      const user = userEvent.setup();
      renderOne(PHASED_CTC_PROVISION, PHASED_REPORT_YEAR);
      await user.click(screen.getByRole('button', { name: /open modify reform/i }));

      // When
      await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
      await user.click(await screen.findByRole('option', { name: /California/ }));
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalled());
      const [runTitle, , , reformId] = mockRun.mock.calls[0];
      expect(reformId).toBe('rf-new');
      expect(runTitle).toBe('CTC expansion (adjusted)');
      store.dispatch(clearMetadata());
    });

    test('given no saved match then the saved reform has the dates that ran', async () => {
      // Given
      seedDeductionMetadata({ regions: US_REGIONS });
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
      const user = userEvent.setup();
      renderOne(PHASED_CTC_PROVISION, PHASED_REPORT_YEAR);
      await user.click(screen.getByRole('button', { name: /open modify reform/i }));

      // When
      await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
      await user.click(await screen.findByRole('option', { name: /California/ }));
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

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
      seedDeductionMetadata({ regions: US_REGIONS });
      mockFindMine.mockResolvedValue([FLAT_3000_REFORM, PHASED_CTC_REFORM]);
      const user = userEvent.setup();
      renderOne(PHASED_CTC_PROVISION, PHASED_REPORT_YEAR);
      await user.click(screen.getByRole('button', { name: /open modify reform/i }));

      // When
      await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
      await user.click(await screen.findByRole('option', { name: /California/ }));
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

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
      seedModelYears({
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
      await user.click(screen.getByRole('button', { name: /open modify reform/i }));
      return user;
    }

    test("given the years choice then it is Build's, with no start year to choose: a recompute keeps the report's", async () => {
      // Given
      const user = await renderUkPanel();

      // When
      await user.click(screen.getByRole('button', { name: 'Year: 2026' }));

      // Then
      expect(await screen.findByText('View budgetary impacts over:')).toBeInTheDocument();
      expect(screen.queryByText('Report year')).not.toBeInTheDocument();
      expect(screen.queryByRole('combobox', { name: /year/i })).not.toBeInTheDocument();
    });

    test('given the years choice then no window runs past the last year the model covers', async () => {
      // Given
      const user = await renderUkPanel();

      // When
      await user.click(screen.getByRole('button', { name: 'Year: 2026' }));

      // Then
      const offeredWindows = (await screen.findAllByRole('tab')).map((tab) => tab.textContent);
      expect(offeredWindows).toEqual(UK_WINDOW_CHOICES_TO_2032);
    });

    test('given a report window past the last year then the panel offers it ending on that year', async () => {
      // When
      await renderUkPanel(TEN_YEAR_WINDOW_FROM_2026);

      // Then
      expect(screen.getByRole('button', { name: 'Years: 2026–2032' })).toBeInTheDocument();
    });

    test('given a report window past the last year then a recompute scores only the years up to it', async () => {
      // Given
      mockCreate.mockResolvedValue({ id: 'rf-new', label: 'Higher personal allowance (adjusted)' });
      const user = await renderUkPanel(TEN_YEAR_WINDOW_FROM_2026);

      // When
      const input = screen.getByLabelText(/new value for/i);
      await user.clear(input);
      await user.type(input, '14000');
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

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
      seedModelYears({
        countryId: 'us',
        firstYear: US_FIRST_SUPPORTED_YEAR,
        lastYear: US_LAST_SUPPORTED_YEAR,
        regions: US_REGIONS,
      });
      const user = userEvent.setup();
      await renderPanel({ year: '2026' });

      // When
      await user.click(screen.getByRole('button', { name: 'Year: 2026' }));

      // Then
      expect(await screen.findByRole('tab', { name: '10 years' })).toBeInTheDocument();
    });
  });

  test('given Edit comparison then Build gets both policies and the report settings', async () => {
    const user = userEvent.setup();
    await renderPanel({
      year: '2027',
      region: 'state/de',
      baseline: { reformId: 'rf-plan-b', label: 'Plan B', policyId: 77 },
      baselineProvisions: [{ ...PROVISIONS[0], value: 5500 }],
    });
    const input = screen.getByLabelText(/new value for maximum credit per child/i);
    await user.clear(input);
    await user.type(input, '6200');
    await user.click(screen.getByRole('button', { name: 'Edit comparison' }));

    expect(mockPush).toHaveBeenCalledWith('/us/build');
    const draft = getDraftReform();
    expect(draft?.year).toBe(2027);
    expect(draft?.population?.region).toBe('state/de');
    expect(draft?.provisions[0].value).toBe(6200);
    expect(draft?.comparison?.parameters?.[0].values[0].value).toBe(5500);
    clearDraftReform();
  });
});
