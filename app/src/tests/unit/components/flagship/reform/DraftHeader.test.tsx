import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { ReformNotFoundError } from '@/api/reformStore';
import { BrowserOnlyIdError } from '@/api/v2Associations';
import { V2ApiError } from '@/api/v2UserClient';
import { DraftRunBar } from '@/components/flagship/reform/DraftHeader';
import ReformPanel from '@/components/flagship/reform/ReformPanel';
import {
  addDraftProvision,
  clearDraftReform,
  getDraftReform,
  loadProvisionsIntoDraft,
  loadReformIntoDraft,
  setDraftBaseline,
  setDraftLabel,
  setDraftPopulation,
  setDraftWindowYears,
  setDraftYear,
  startDraftReform,
  updateDraftProvisionValue,
  useDraftReform,
} from '@/libs/draftReform';
import { loadReportIntoDraft } from '@/libs/flagship/reportToChange';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { FAMILY_HOUSEHOLD } from '@/tests/fixtures/api/savedHouseholdMocks';
import {
  seedDeductionMetadata,
  seedModelYears,
  UK_REGIONS,
  US_REGIONS,
} from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { UK_PERSONAL_ALLOWANCE_PROVISION } from '@/tests/fixtures/components/flagship/reportAdjustPanelMocks';
import { mockScreenWidth, SCREEN_WIDTHS } from '@/tests/fixtures/hooks/useMediaQueryMocks';
import {
  UK_FIRST_SUPPORTED_YEAR,
  UK_LAST_SUPPORTED_YEAR,
} from '@/tests/fixtures/libs/flagship/calculationErrorMocks';
import { REMOVED_US_PARAMETER } from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import {
  MATCHING_REFORM_POLICY_ID,
  SAVED_REFORM_POLICY_ID,
  SAVED_REFORM_V2_POLICY_ID,
  UPDATED_REFORM_POLICY_ID,
} from '@/tests/fixtures/libs/flagship/runReportMocks';
import { US_LAST_SUPPORTED_YEAR } from '@/tests/fixtures/libs/flagship/supportedYearsMocks';
import type { Reform } from '@/types/ingredients/Reform';
import { subscribeToEvents } from '@/utils/analytics';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const mockCreate = vi.fn();
const mockUpdate = vi.fn();
const mockFindMine = vi.fn();
const mockRun = vi.fn();
const mockSavingChange = vi.fn();

vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: mockRun, isRunning: false, error: null }),
}));

vi.mock('@/api/reformStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/reformStore')>();
  return {
    ...actual,
    getReformStore: () => ({ create: mockCreate, update: mockUpdate, findMine: mockFindMine }),
  };
});

const mockFindReports = vi.fn();
vi.mock('@/api/flagshipReportStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/flagshipReportStore')>()),
  getFlagshipReportStore: () => ({ findMine: mockFindReports }),
}));

function HeaderHarness() {
  const draft = useDraftReform();
  return draft ? (
    <>
      {/* Its table, tested on its own, still loads: here only its header matters. */}
      <ReformPanel draft={draft} loader={{ status: 'loading', retry: vi.fn() }} onPick={vi.fn()} />
      <DraftRunBar draft={draft} onSavingChange={mockSavingChange} />
    </>
  ) : null;
}

function renderHeader(countryId = 'us') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <HeaderHarness />
    </QueryClientProvider>,
    countryId
  );
}

/** A change to a parameter that `seedDeductionMetadata` gives the model. */
const SEEDED_CHANGE = {
  path: 'gov.irs.income.exemption.amount',
  breadcrumb: 'IRS → Income → Exemption → Amount',
  unit: 'currency-USD',
  baselineValue: 5000,
  value: 6000,
};

describe('DraftHeader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindMine.mockResolvedValue([]);
    mockFindReports.mockResolvedValue([]);
    mockCreate.mockResolvedValue({ id: 'rf-new' });
    // The store answers the reform as updated, as the real stores do.
    mockUpdate.mockImplementation(async (reformId: string, changes: Partial<Reform>) => ({
      id: reformId,
      ...changes,
    }));
    clearDraftReform();
    startDraftReform('us', 'chat', 'ask-keyword-v0');
    addDraftProvision('us', {
      path: 'gov.irs.credits.ctc.amount.base',
      breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
      unit: 'currency-USD',
      baselineValue: 2000,
      value: 2000,
    });
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  describe('given a draft opened from a report the person owns', () => {
    const REPORT = { id: 'lfr-family', link: '902', name: 'Family credit', reformId: 'rf-family' };
    const REPORT_REFORM = {
      id: REPORT.reformId,
      countryId: 'us',
      label: REPORT.name,
      parameters: [
        {
          name: SEEDED_CHANGE.path,
          values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: SEEDED_CHANGE.value }],
        },
      ],
      baseline: 'current-law',
      provenance: { source: 'manual' },
    } as Reform;

    beforeEach(() => {
      mockFindMine.mockResolvedValue([REPORT_REFORM]);
      mockFindReports.mockResolvedValue([{ id: REPORT.id, reformId: REPORT.reformId }]);
      // The hook waits for the report's own link, then for what follows its move.
      mockRun.mockImplementation(async (...run: unknown[]) => {
        const options = run[5] as { afterSavedReportMoved?: () => Promise<void> };
        await options.afterSavedReportMoved?.();
        return REPORT.link;
      });
      clearDraftReform();
      loadProvisionsIntoDraft('us', [SEEDED_CHANGE], {
        label: REPORT.name,
        year: 2026,
        reformId: REPORT.reformId,
        report: { ...REPORT, parameters: REPORT_REFORM.parameters },
      });
    });

    test('then Update existing report moves that report', async () => {
      // Given
      const user = userEvent.setup();
      updateDraftProvisionValue(SEEDED_CHANGE.path, 7000);
      renderHeader();

      // When
      await user.click(screen.getByRole('button', { name: 'Update existing report' }));

      // Then: the report's own association, and the reform only it uses
      await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
      expect(mockRun).toHaveBeenCalledTimes(1);
      const [title, , provisions, , year, options] = mockRun.mock.calls[0];
      expect({ title, year }).toEqual({ title: REPORT.name, year: 2026 });
      expect(provisions[0].value).toBe(7000);
      expect(options).toMatchObject({
        fromDraft: true,
        savedReportId: REPORT.id,
        savedReportChanges: { reformId: REPORT.reformId, baselineReformId: null },
      });
      expect(mockUpdate).toHaveBeenCalledWith(REPORT.reformId, {
        parameters: [
          expect.objectContaining({
            name: SEEDED_CHANGE.path,
            values: [expect.objectContaining({ value: 7000 })],
          }),
        ],
      });
      expect(mockCreate).not.toHaveBeenCalled();
    });

    test('then Create new report makes another one, and leaves the report and its reform as they are', async () => {
      // Given
      const user = userEvent.setup();
      updateDraftProvisionValue(SEEDED_CHANGE.path, 7000);
      renderHeader();

      // When
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      const [title, , , reformId, , options] = mockRun.mock.calls[0];
      expect({ title, reformId }).toEqual({
        title: `${REPORT.name} (adjusted)`,
        reformId: 'rf-new',
      });
      expect(options).not.toHaveProperty('savedReportId');
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    test.each(['Update existing report', 'Create new report'])(
      'then %s tells the run which draft it runs',
      async (buttonName) => {
        // Given
        const user = userEvent.setup();
        renderHeader();

        // When
        await user.click(screen.getByRole('button', { name: buttonName }));

        // Then: its report then clears that draft, and none started since
        await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
        expect(getDraftReform()?.startedAt).toEqual(expect.any(Number));
        expect(mockRun.mock.calls[0][5]).toMatchObject({
          fromDraft: true,
          draftStartedAt: getDraftReform()?.startedAt,
        });
      }
    );

    test('then only the year changed updates the report without writing a reform', async () => {
      // Given
      const user = userEvent.setup();
      setDraftYear(2027);
      renderHeader();

      // When
      await user.click(screen.getByRole('button', { name: 'Update existing report' }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockRun.mock.calls[0][4]).toBe(2027);
      expect(mockRun.mock.calls[0][5].savedReportChanges).toEqual({ baselineReformId: null });
      expect(mockUpdate).not.toHaveBeenCalled();
      expect(mockCreate).not.toHaveBeenCalled();
    });

    test('then a new report on another population alone is named as adjusted', async () => {
      // Given: no saved reform has the report's values any more
      mockFindMine.mockResolvedValue([]);
      const user = userEvent.setup();
      setDraftPopulation({ scope: 'national', region: 'state/ca' });
      renderHeader();

      // When
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockRun.mock.calls[0][0]).toBe(`${REPORT.name} (adjusted)`);
    });

    test('then a new report on the whole country, from a household report, is named as adjusted', async () => {
      // Given: the report ran on a household, and no saved reform has its values any more
      mockFindMine.mockResolvedValue([]);
      loadProvisionsIntoDraft('us', [SEEDED_CHANGE], {
        label: REPORT.name,
        year: 2026,
        report: {
          ...REPORT,
          parameters: REPORT_REFORM.parameters,
          household: FAMILY_HOUSEHOLD.toJSON(),
        },
      });
      const user = userEvent.setup();
      renderHeader();

      // When
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockRun.mock.calls[0][0]).toBe(`${REPORT.name} (adjusted)`);
    });

    describe("given the report's comparison is no longer a saved reform", () => {
      const COMPARISON = {
        reformId: 'rf-deleted',
        label: 'Plan B',
        policyId: 77,
        parameters: [
          {
            name: SEEDED_CHANGE.path,
            values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 5500 }],
          },
        ],
      };

      beforeEach(() => {
        clearDraftReform();
        loadProvisionsIntoDraft('us', [SEEDED_CHANGE], {
          label: REPORT.name,
          year: 2026,
          reformId: REPORT.reformId,
          comparison: COMPARISON,
          report: { ...REPORT, parameters: REPORT_REFORM.parameters },
        });
      });

      test('then Build shows it and an update keeps it', async () => {
        // Given
        const user = userEvent.setup();
        setDraftYear(2027);
        renderHeader();
        expect(
          await screen.findByRole('button', { name: 'Compared with: Plan B' })
        ).toBeInTheDocument();

        // When
        await user.click(screen.getByRole('button', { name: 'Update existing report' }));

        // Then: its policy, and nothing written about the comparison
        await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
        expect(mockRun.mock.calls[0][5]).toMatchObject({
          baseline: { label: 'Plan B', policyId: 77, reformId: null },
          savedReportChanges: {},
        });
        expect(mockRun.mock.calls[0][5].savedReportChanges).not.toHaveProperty('baselineReformId');
      });

      test('then choosing current law changes the comparison, and it can be chosen again', async () => {
        // Given
        const user = userEvent.setup();
        renderHeader();
        await user.click(await screen.findByRole('button', { name: 'Compared with: Plan B' }));
        await user.click(await screen.findByRole('option', { name: 'Current law' }));
        await user.click(screen.getByRole('button', { name: 'Compared with: Current law' }));
        expect(await screen.findByRole('option', { name: 'Plan B' })).toBeInTheDocument();
        await user.keyboard('{Escape}');

        // When
        await user.click(screen.getByRole('button', { name: 'Update existing report' }));

        // Then
        await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
        expect(mockRun.mock.calls[0][5].baseline).toBeUndefined();
        expect(mockRun.mock.calls[0][5].savedReportChanges).toEqual({ baselineReformId: null });
      });
    });

    describe("given the report's comparison was edited after the report ran", () => {
      const comparisonAt = (value: number) => [
        {
          name: SEEDED_CHANGE.path,
          values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value }],
        },
      ];
      const EDITED_COMPARISON = {
        id: 'rf-plan-b',
        countryId: 'us',
        label: 'Plan B',
        parameters: comparisonAt(5200),
        baseline: 'current-law',
        provenance: { source: 'manual' },
      } as Reform;

      beforeEach(() => {
        mockFindMine.mockResolvedValue([REPORT_REFORM, EDITED_COMPARISON]);
        clearDraftReform();
        loadProvisionsIntoDraft('us', [SEEDED_CHANGE], {
          label: REPORT.name,
          year: 2026,
          reformId: REPORT.reformId,
          baselineReformId: EDITED_COMPARISON.id,
          comparison: {
            reformId: EDITED_COMPARISON.id!,
            label: 'Plan B',
            policyId: 77,
            parameters: comparisonAt(5500),
          },
          report: { ...REPORT, parameters: REPORT_REFORM.parameters },
        });
      });

      test('then an update of the year keeps the values the report was compared with', async () => {
        // Given
        const user = userEvent.setup();
        setDraftYear(2027);
        renderHeader();
        await screen.findByRole('button', { name: 'Compared with: Plan B' });

        // When
        await user.click(screen.getByRole('button', { name: 'Update existing report' }));

        // Then
        await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
        const { baseline, savedReportChanges } = mockRun.mock.calls[0][5];
        expect(baseline).toEqual({
          reformId: EDITED_COMPARISON.id,
          label: 'Plan B',
          policyId: 77,
          parameters: comparisonAt(5500),
        });
        expect(savedReportChanges).not.toHaveProperty('baselineReformId');
      });

      test('then it is offered once, and choosing it takes its values as they are now', async () => {
        // Given
        const user = userEvent.setup();
        renderHeader();
        await user.click(await screen.findByRole('button', { name: 'Compared with: Plan B' }));
        expect(await screen.findAllByRole('option', { name: 'Plan B' })).toHaveLength(1);

        // When
        await user.click(screen.getByRole('option', { name: 'Plan B' }));
        await user.click(screen.getByRole('button', { name: 'Update existing report' }));

        // Then
        await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
        const { baseline, savedReportChanges } = mockRun.mock.calls[0][5];
        expect(baseline).toEqual({
          reformId: EDITED_COMPARISON.id,
          label: 'Plan B',
          parameters: comparisonAt(5200),
        });
        expect(savedReportChanges).toEqual({ baselineReformId: EDITED_COMPARISON.id });
      });
    });

    test('given Discard and a new draft then the bar offers Create new report', async () => {
      // Given
      const user = userEvent.setup();
      renderHeader();
      expect(screen.getByRole('button', { name: 'Update existing report' })).toBeInTheDocument();

      // When
      await user.click(screen.getByRole('button', { name: 'Discard' }));
      act(() => {
        startDraftReform('us', 'manual');
        addDraftProvision('us', SEEDED_CHANGE);
      });

      // Then
      expect(screen.getByRole('button', { name: 'Create new report' })).toBeEnabled();
      expect(
        screen.queryByRole('button', { name: 'Update existing report' })
      ).not.toBeInTheDocument();
    });
  });

  test('given a draft then its name leads, and the bar under it holds the year, the population and the verbs', () => {
    renderHeader();

    const header = screen.getByRole('region', { name: 'Reform' });
    // The name reads as a title until clicked: empty, it reads as the report would be called.
    expect(within(header).getByRole('button', { name: 'Rename the reform' })).toHaveTextContent(
      'Untitled reform'
    );
    expect(within(header).queryByRole('button', { name: /^Years?:/ })).not.toBeInTheDocument();
    expect(within(header).queryByRole('button', { name: 'Save reform' })).not.toBeInTheDocument();

    const bar = screen.getByRole('region', { name: 'Reform actions' });
    expect(within(bar).getByRole('button', { name: 'Year: 2026' })).toBeInTheDocument();
    expect(
      within(bar).getByRole('button', { name: /population: nationwide/i })
    ).toBeInTheDocument();
    // Discard and Save sit left of the run.
    const verbs = within(bar)
      .getAllByRole('button')
      .map((button) => button.textContent?.trim())
      .filter((text) => ['Discard', 'Save reform', 'Create new report'].includes(text ?? ''));
    expect(verbs).toEqual(['Discard', 'Save reform', 'Create new report']);
    // It stays in view at the bottom of the window while the reform is long,
    // stuck over the page's bottom padding so nothing shows under it.
    expect(bar).toHaveStyle({ position: 'sticky' });
    expect(bar).toHaveClass('tw:-bottom-lg', 'tw:sm:-bottom-2xl');
  });

  test('given nothing changed yet then the run waits for a change', () => {
    renderHeader();

    expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
    expect(screen.getByText(/adjust at least one value to create a report/i)).toBeInTheDocument();
  });

  test('given some parameters left unchanged then the run leaves them out', async () => {
    const user = userEvent.setup();
    addDraftProvision('us', {
      path: 'gov.irs.credits.eitc.max',
      breadcrumb: 'IRS → Credits → EITC → Maximum',
      unit: 'currency-USD',
      baselineValue: 600,
      value: 900,
    });
    mockCreate.mockResolvedValue({ id: 'rf-1' });
    renderHeader();

    // The run leaves the unchanged one out without saying so.
    expect(screen.queryByText(/left out of the report/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    const provisions = mockRun.mock.calls[0][2];
    expect(provisions.map((provision: { path: string }) => provision.path)).toEqual([
      'gov.irs.credits.eitc.max',
    ]);
    // The draft keeps the unchanged one, to change later.
    expect(getDraftReform()?.provisions).toHaveLength(2);
  });

  test('given a year is chosen then the draft and its run take it', async () => {
    // Radix Select scrolls its options and captures the pointer, which jsdom lacks.
    Element.prototype.scrollIntoView ??= vi.fn();
    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
    seedDeductionMetadata();
    const user = userEvent.setup();
    renderHeader();

    await user.click(screen.getByRole('button', { name: 'Year: 2026' }));
    await user.click(await screen.findByRole('combobox', { name: 'Report year' }));
    await user.click(await screen.findByRole('option', { name: '2027' }));

    expect(getDraftReform()?.year).toBe(2027);
    expect(screen.getByRole('button', { name: 'Year: 2027' })).toBeInTheDocument();
  });

  test("given a phone then the bar's controls are two to a row and the run takes the last row", () => {
    // Given
    addDraftProvision('us', SEEDED_CHANGE);

    // When
    renderHeader();

    // Then
    const bar = screen.getByRole('region', { name: 'Reform actions' });
    const settings = within(bar).getByRole('button', { name: 'Year: 2026' }).parentElement!;
    const run = within(bar).getByRole('button', { name: 'Create new report' });
    expect(settings).toHaveClass('tw:max-sm:grid', 'tw:max-sm:grid-cols-2');
    expect(run.parentElement).toHaveClass('tw:max-sm:grid', 'tw:max-sm:grid-cols-2');
    expect(run).toHaveClass('tw:max-sm:col-span-2');
  });

  test('given a phone then each picker has its caption, as on a computer (audit 16)', () => {
    // When
    renderHeader();

    // Then
    const bar = within(screen.getByRole('region', { name: 'Reform actions' }));
    for (const caption of ['Year', 'Population', 'Compared with']) {
      expect(bar.getByText(caption).className).not.toMatch(/hidden|sm:/);
    }
  });

  test('given the years are opened then the window of years is labelled as the budget it shows', async () => {
    // Given
    seedDeductionMetadata({ lastYear: US_LAST_SUPPORTED_YEAR });
    const user = userEvent.setup();
    renderHeader();

    // When
    await user.click(screen.getByRole('button', { name: 'Year: 2026' }));

    // Then
    expect(await screen.findByText('View budgetary impacts over:')).toBeInTheDocument();
    expect(screen.queryByText('Budget')).not.toBeInTheDocument();
  });

  test('given a budget window is chosen then the draft and its run take it', async () => {
    Element.prototype.scrollIntoView ??= vi.fn();
    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
    // The US model's years as its metadata lists them: a ten-year window from 2026 fits.
    seedDeductionMetadata({ lastYear: US_LAST_SUPPORTED_YEAR });
    const user = userEvent.setup();
    // A change to run, to a parameter the seeded model has.
    addDraftProvision('us', SEEDED_CHANGE);
    renderHeader();

    // One control: the year, and the years of budget from it.
    await user.click(screen.getByRole('button', { name: 'Year: 2026' }));
    await user.click(await screen.findByRole('tab', { name: '10 years' }));
    // With a window, the year is where it starts.
    expect(screen.getByRole('combobox', { name: 'Start year' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Years: 2026–2035' })).toBeInTheDocument();

    expect(getDraftReform()?.windowYears).toBe(10);
    await user.click(screen.getByRole('button', { name: 'Create new report' }));
    expect(mockRun.mock.calls[0][5]).toMatchObject({ fromDraft: true, windowYears: 10 });
  });

  test('given a change to a parameter the model no longer has then saving and running are off, and the notice names it', async () => {
    // Given: a draft kept from before the model dropped the parameter
    seedDeductionMetadata();
    addDraftProvision('us', SEEDED_CHANGE);
    addDraftProvision('us', {
      path: REMOVED_US_PARAMETER,
      breadcrumb: REMOVED_US_PARAMETER,
      unit: 'currency-USD',
      baselineValue: 0,
      value: 1000,
    });

    // When
    renderHeader();

    // Then
    const notice = await screen.findByRole('alert');
    expect(notice).toHaveTextContent(/this reform cannot be run/i);
    expect(
      within(notice)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual([REMOVED_US_PARAMETER]);
    expect(notice).toHaveTextContent(/remove it from the reform to save or run it/i);
    expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save reform' })).toBeDisabled();
  });

  test('given a parameter the model no longer has left at its earlier value then nothing is checked, and saving and running go ahead', () => {
    // Given: saving and running leave an unchanged parameter out, so they send nothing for it
    seedDeductionMetadata();
    addDraftProvision('us', SEEDED_CHANGE);
    addDraftProvision('us', {
      path: REMOVED_US_PARAMETER,
      breadcrumb: REMOVED_US_PARAMETER,
      unit: 'currency-USD',
      baselineValue: 1000,
      value: 1000,
    });

    // When
    renderHeader();

    // Then
    expect(screen.queryByText(/cannot be run/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create new report' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Save reform' })).toBeEnabled();
  });

  test("given the model's parameters have not loaded then a draft's changes are not checked", () => {
    // Given: no metadata yet
    addDraftProvision('us', SEEDED_CHANGE);

    // When
    renderHeader();

    // Then
    expect(screen.queryByText(/cannot be run/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create new report' })).toBeEnabled();
  });

  describe('given a run', () => {
    const CHANGED = {
      path: 'gov.irs.credits.eitc.max',
      breadcrumb: 'IRS → Credits → EITC → Maximum',
      unit: 'currency-USD',
      baselineValue: 600,
      value: 900,
    };

    test('given no name then the run bar says nothing of it, and the title reads Untitled reform until renamed', async () => {
      // Given
      const user = userEvent.setup();
      addDraftProvision('us', CHANGED);
      renderHeader();

      // Then: no note or quick name box in the run bar
      const bar = screen.getByRole('region', { name: 'Reform actions' });
      expect(within(bar).queryByText(/No name yet/)).not.toBeInTheDocument();
      expect(within(bar).queryByRole('button', { name: 'Name it' })).not.toBeInTheDocument();
      const title = screen.getByRole('button', { name: 'Rename the reform' });
      expect(title).toHaveTextContent('Untitled reform');

      // When: the title opens the name for typing
      await user.click(title);
      const box = screen.getByRole('textbox', { name: 'Reform name' });
      expect(box).toHaveAttribute('placeholder', 'Name your reform');
      await user.type(box, 'Bigger EITC{Enter}');

      // Then
      expect(getDraftReform()?.label).toBe('Bigger EITC');
      await user.click(screen.getByRole('button', { name: 'Create new report' }));
      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockRun.mock.calls[0][0]).toBe('Bigger EITC');
    });

    test('given no name and a run then the report is Untitled reform', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', CHANGED);
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockRun.mock.calls[0][0]).toBe('Untitled reform');
    });

    test('given an edit while the save is in flight then the run is what was saved', async () => {
      // Given: the save waits until released
      const user = userEvent.setup();
      addDraftProvision('us', CHANGED);
      let releaseSave!: (reform: Reform) => void;
      mockCreate.mockReturnValue(
        new Promise<Reform>((resolve) => {
          releaseSave = resolve;
        })
      );
      renderHeader();

      // When: the value and name change before the save answers
      await user.click(screen.getByRole('button', { name: 'Create new report' }));
      await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
      act(() => {
        updateDraftProvisionValue(CHANGED.path, 1200);
        setDraftLabel('Edited after pressing run');
      });
      await act(async () => releaseSave({ id: 'rf-new' } as Reform));

      // Then: the run matches the saved reform it links to
      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      const savedValues = JSON.stringify(mockCreate.mock.calls[0][0].parameters);
      expect(savedValues).toContain('900');
      expect(savedValues).not.toContain('1200');
      const ranProvision = mockRun.mock.calls[0][2].find(
        (provision: { path: string }) => provision.path === CHANGED.path
      );
      expect(ranProvision.value).toBe(900);
      expect(mockRun.mock.calls[0][0]).toBe('Untitled reform');
      expect(mockRun.mock.calls[0][3]).toBe('rf-new');
    });

    test('then the draft is saved to Your reforms and the report links to it', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', CHANGED);
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(mockRun.mock.calls[0][3]).toBe('rf-new');
    });

    // A saved reform holds what differs from current law: the changed value alone.
    const SAVED_PARAMETERS = [
      {
        name: CHANGED.path,
        values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: CHANGED.value }],
      },
    ];

    test('then a saved reform with the same values is reused, not copied', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', CHANGED);
      mockFindMine.mockResolvedValue([
        {
          id: 'rf-saved',
          countryId: 'us',
          label: 'Mine',
          parameters: SAVED_PARAMETERS,
          provenance: {},
        },
      ]);
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockCreate).not.toHaveBeenCalled();
      expect(mockRun.mock.calls[0][3]).toBe('rf-saved');
    });

    test('then an archived saved reform with the same values is not reused, and a new one is saved', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', CHANGED);
      mockFindMine.mockResolvedValue([
        {
          id: 'rf-archived',
          countryId: 'us',
          label: 'Put away',
          parameters: SAVED_PARAMETERS,
          provenance: {},
          archived: true,
        },
      ]);
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(mockRun.mock.calls[0][3]).toBe('rf-new');
    });

    test('then a saved reform with the same values keeps its own name', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', CHANGED);
      setDraftLabel('My idea');
      mockFindMine.mockResolvedValue([
        {
          id: 'rf-saved',
          countryId: 'us',
          label: 'Senate CTC plan',
          parameters: SAVED_PARAMETERS,
          provenance: {},
        },
      ]);
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockRun.mock.calls[0][3]).toBe('rf-saved');
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    test('then a second run of the same draft updates the reform the first one saved', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', CHANGED);
      renderHeader();
      await user.click(screen.getByRole('button', { name: 'Create new report' }));
      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));

      // The run did not open its report (it failed), so the draft stays: change it and run again.
      act(() => updateDraftProvisionValue(CHANGED.path, 1000));
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(2));
      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(mockUpdate).toHaveBeenCalledWith(
        'rf-new',
        expect.objectContaining({
          parameters: [
            {
              name: CHANGED.path,
              values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 1000 }],
            },
          ],
        })
      );
      expect(mockRun.mock.calls[1][3]).toBe('rf-new');
    });

    test('then the run reuses the v1 policy the save created', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', CHANGED);
      mockCreate.mockResolvedValue({
        id: 'rf-new',
        policyId: SAVED_REFORM_POLICY_ID,
        v2PolicyId: null,
      });
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockRun.mock.calls[0][3]).toBe('rf-new');
      expect(mockRun.mock.calls[0][5].reformPolicies).toMatchObject({
        policyId: SAVED_REFORM_POLICY_ID,
        v2PolicyId: null,
      });
    });

    test("given the model's parameters loaded before the click then the run reuses the save's policy", async () => {
      const user = userEvent.setup();
      seedDeductionMetadata();
      addDraftProvision('us', SEEDED_CHANGE);
      mockCreate.mockResolvedValue({
        id: 'rf-new',
        policyId: SAVED_REFORM_POLICY_ID,
        v2PolicyId: null,
      });
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockRun.mock.calls[0][5].reformPolicies).toMatchObject({
        policyId: SAVED_REFORM_POLICY_ID,
      });
    });

    // The save started without the model's parameters, so its policy keeps
    // values equal to current law (and leaves values untyped when they
    // arrive after its request), while the run describes the reform with
    // them: the run makes its own policy rather than simulate that one.
    test("given the model's parameters load during the save then the run does not reuse the save's policy", async () => {
      const user = userEvent.setup();
      addDraftProvision('us', SEEDED_CHANGE);
      mockCreate.mockImplementation(async () => {
        seedDeductionMetadata();
        return { id: 'rf-new', policyId: SAVED_REFORM_POLICY_ID, v2PolicyId: null };
      });
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(mockRun.mock.calls[0][3]).toBe('rf-new');
      expect(mockRun.mock.calls[0][5].reformPolicies).toBeUndefined();
    });

    test('then a reform saved only as a v2 policy hands the run its policies, with no v1 policy', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', CHANGED);
      mockCreate.mockResolvedValue({
        id: 'rf-new',
        policyId: null,
        v2PolicyId: SAVED_REFORM_V2_POLICY_ID,
      });
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockRun.mock.calls[0][5].reformPolicies).toMatchObject({
        policyId: null,
        v2PolicyId: SAVED_REFORM_V2_POLICY_ID,
      });
    });

    // A reform saved before saves typed their values can hold a v1 policy
    // with values as text, which simulations cannot read. The run types
    // the values itself, so a reused reform's policy is not handed over.
    test('then a reused saved reform gives the run no policy to reuse', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', CHANGED);
      mockFindMine.mockResolvedValue([
        {
          id: 'rf-saved',
          countryId: 'us',
          label: 'Mine',
          policyId: MATCHING_REFORM_POLICY_ID,
          parameters: SAVED_PARAMETERS,
          provenance: {},
        },
      ]);
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockCreate).not.toHaveBeenCalled();
      expect(mockRun.mock.calls[0][3]).toBe('rf-saved');
      expect(mockRun.mock.calls[0][5].reformPolicies).toBeUndefined();
    });

    test('then a second run reuses the policy the update moved the reform to', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', CHANGED);
      mockCreate.mockResolvedValue({ id: 'rf-new', policyId: SAVED_REFORM_POLICY_ID });
      mockUpdate.mockImplementation(async (reformId: string, changes: Partial<Reform>) => ({
        id: reformId,
        ...changes,
        policyId: UPDATED_REFORM_POLICY_ID,
      }));
      renderHeader();
      await user.click(screen.getByRole('button', { name: 'Create new report' }));
      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));

      act(() => updateDraftProvisionValue(CHANGED.path, 1000));
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(2));
      expect(mockRun.mock.calls[1][3]).toBe('rf-new');
      expect(mockRun.mock.calls[1][5].reformPolicies).toMatchObject({
        policyId: UPDATED_REFORM_POLICY_ID,
      });
    });

    test('then the saved reform holds only what the report models', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', CHANGED);
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
      // The child tax credit row was added but left at current law.
      expect(
        mockCreate.mock.calls[0][0].parameters.map((parameter: { name: string }) => parameter.name)
      ).toEqual([CHANGED.path]);
    });
  });

  describe('given what the report is compared with', () => {
    const CHANGED = {
      path: 'gov.irs.credits.eitc.max',
      breadcrumb: 'IRS → Credits → EITC → Maximum',
      unit: 'currency-USD',
      baselineValue: 600,
      value: 900,
    };
    const PLAN_B = {
      id: 'rf-plan-b',
      countryId: 'us',
      label: 'Plan B',
      parameters: [
        {
          name: 'gov.irs.credits.ctc.amount.base',
          values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 3000 }],
        },
      ],
      baseline: 'current-law',
      provenance: { source: 'manual' },
    };

    test('then it reads current law until a saved reform is chosen', async () => {
      const user = userEvent.setup();
      mockFindMine.mockResolvedValue([PLAN_B]);
      renderHeader();

      const bar = screen.getByRole('region', { name: 'Reform actions' });
      await user.click(within(bar).getByRole('button', { name: 'Compared with: Current law' }));

      // Current law first, then the reforms Your reforms lists.
      const options = (await screen.findAllByRole('option')).map((option) =>
        option.textContent?.trim()
      );
      expect(options).toEqual(['Current law', 'Plan B']);
    });

    test('then a chosen saved reform is the draft’s and the run’s', async () => {
      const user = userEvent.setup();
      mockFindMine.mockResolvedValue([PLAN_B]);
      addDraftProvision('us', CHANGED);
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Compared with: Current law' }));
      await user.click(await screen.findByRole('option', { name: 'Plan B' }));

      expect(getDraftReform()?.baselineReformId).toBe('rf-plan-b');
      expect(screen.getByRole('button', { name: 'Compared with: Plan B' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockRun.mock.calls[0][5].baseline).toEqual({
        reformId: 'rf-plan-b',
        label: 'Plan B',
        parameters: PLAN_B.parameters,
      });
      // The reform itself is still saved as its own, not as Plan B.
      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(mockRun.mock.calls[0][3]).toBe('rf-new');
    });

    test('then choosing current law again runs with no baseline', async () => {
      const user = userEvent.setup();
      mockFindMine.mockResolvedValue([PLAN_B]);
      addDraftProvision('us', CHANGED);
      setDraftBaseline('rf-plan-b');
      renderHeader();

      await user.click(await screen.findByRole('button', { name: 'Compared with: Plan B' }));
      await user.click(await screen.findByRole('option', { name: 'Current law' }));
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(getDraftReform()?.baselineReformId).toBeUndefined();
      expect(mockRun.mock.calls[0][5].baseline).toBeUndefined();
    });

    test('then the saved reform the draft edits is not offered against itself', async () => {
      const user = userEvent.setup();
      mockFindMine.mockResolvedValue([PLAN_B, { ...PLAN_B, id: 'rf-mine', label: 'Mine' }]);
      loadReformIntoDraft({ ...PLAN_B, id: 'rf-mine', label: 'Mine' } as Reform, (path) => ({
        breadcrumb: path,
        unit: 'currency-USD',
        baselineValue: 2000,
      }));
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Compared with: Current law' }));

      expect(await screen.findByRole('option', { name: 'Plan B' })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: 'Mine' })).not.toBeInTheDocument();
    });

    test('then a draft that sets just what its comparison sets waits for a change', async () => {
      mockFindMine.mockResolvedValue([PLAN_B]);
      updateDraftProvisionValue('gov.irs.credits.ctc.amount.base', 3000);
      setDraftBaseline('rf-plan-b');
      renderHeader();

      expect(
        await screen.findByText(/this reform matches plan b\. change a value/i)
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
    });

    test('then a draft that differs from its comparison only in unchanged values waits for a change', async () => {
      // Each side also sets a value at current law, which the run leaves out.
      seedDeductionMetadata();
      const atCurrentLaw = {
        name: 'gov.irs.credits.eitc.phase_in_rate[1].amount',
        values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 0.34 }],
      };
      mockFindMine.mockResolvedValue([
        { ...PLAN_B, parameters: [...PLAN_B.parameters, atCurrentLaw] },
      ]);
      updateDraftProvisionValue('gov.irs.credits.ctc.amount.base', 3000);
      addDraftProvision('us', { ...CHANGED, value: CHANGED.baselineValue });
      setDraftBaseline('rf-plan-b');
      renderHeader();

      expect(
        await screen.findByText(/this reform matches plan b\. change a value/i)
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
    });

    test('then a saved reform that sets nothing is not offered', async () => {
      const user = userEvent.setup();
      mockFindMine.mockResolvedValue([
        PLAN_B,
        { ...PLAN_B, id: 'rf-empty', label: 'Empty', parameters: [] },
      ]);
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Compared with: Current law' }));

      expect(await screen.findByRole('option', { name: 'Plan B' })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: 'Empty' })).not.toBeInTheDocument();
    });

    test('then a saved reform that sets parameters the model no longer has cannot be chosen, and says why', async () => {
      const user = userEvent.setup();
      mockFindMine.mockResolvedValue([
        PLAN_B,
        {
          ...PLAN_B,
          id: 'rf-removed',
          label: 'Old plan',
          missingParameters: [REMOVED_US_PARAMETER],
        },
      ]);
      addDraftProvision('us', CHANGED);
      renderHeader();

      await user.click(screen.getByRole('button', { name: 'Compared with: Current law' }));
      const option = await screen.findByRole('option', { name: /Old plan/ });
      expect(option).toHaveAttribute('aria-disabled', 'true');
      expect(option).toHaveTextContent(
        `Uses parameters the model no longer has: ${REMOVED_US_PARAMETER}`
      );
      await user.click(option);

      expect(getDraftReform()?.baselineReformId).toBeUndefined();
    });

    test('then a chosen comparison that sets parameters the model no longer has stops the run, and names them', async () => {
      mockFindMine.mockResolvedValue([{ ...PLAN_B, missingParameters: [REMOVED_US_PARAMETER] }]);
      addDraftProvision('us', CHANGED);
      setDraftBaseline('rf-plan-b');
      renderHeader();

      const notice = await screen.findByRole('alert');
      expect(notice).toHaveTextContent(/Plan B.*cannot be run/);
      expect(within(notice).getByText(REMOVED_US_PARAMETER)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
    });

    test('then a chosen comparison holds the run until the saved reforms load', async () => {
      mockFindMine.mockReturnValue(new Promise(() => {}));
      addDraftProvision('us', CHANGED);
      setDraftBaseline('rf-plan-b');
      renderHeader();

      expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
    });

    test('then current law runs while the saved reforms load', async () => {
      mockFindMine.mockReturnValue(new Promise(() => {}));
      addDraftProvision('us', CHANGED);
      renderHeader();

      expect(screen.getByRole('button', { name: 'Create new report' })).toBeEnabled();
    });

    test('then a comparison no longer saved reads, and runs, as current law', async () => {
      const user = userEvent.setup();
      mockFindMine.mockResolvedValue([]);
      addDraftProvision('us', CHANGED);
      setDraftBaseline('rf-deleted');
      renderHeader();

      expect(
        await screen.findByRole('button', { name: 'Compared with: Current law' })
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockRun.mock.calls[0][5].baseline).toBeUndefined();
    });
  });

  test("given API v1's routes, which have no household reports, then the population picker offers no household", async () => {
    // Given
    const user = userEvent.setup();
    renderHeader();

    // When
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));

    // Then
    expect(await screen.findByRole('option', { name: 'Nationwide' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /household/i })).not.toBeInTheDocument();
  });

  test('given the states are listed then each reads by its name alone, and its code still finds it', async () => {
    // Given
    const user = userEvent.setup();
    seedDeductionMetadata({ regions: US_REGIONS });
    renderHeader();

    // When
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));

    // Then
    expect(await screen.findByRole('option', { name: /California/ })).toHaveTextContent(
      /^California$/
    );
    // "NY" is in no part of "New York" but its code, so only the code can find it.
    await user.type(screen.getByPlaceholderText('Find a state or district…'), 'NY');
    expect(await screen.findByRole('option', { name: 'New York' })).toBeInTheDocument();
  });

  test('given a state is chosen then the draft and its run take it', async () => {
    const user = userEvent.setup();
    seedDeductionMetadata({ regions: US_REGIONS });
    addDraftProvision('us', SEEDED_CHANGE);
    renderHeader();

    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
    await user.click(await screen.findByRole('option', { name: /California/ }));

    expect(getDraftReform()?.population).toEqual({ scope: 'national', region: 'state/ca' });
    expect(screen.getByRole('button', { name: 'Population: California' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create new report' }));
    expect(mockRun.mock.calls[0][5]).toEqual({
      fromDraft: true,
      draftStartedAt: getDraftReform()?.startedAt,
      region: 'state/ca',
      // The reform the run saved, whose policy it reuses.
      reformPolicies: expect.objectContaining({ id: 'rf-new' }),
    });
  });

  test('given a search then congressional districts join the list', async () => {
    const user = userEvent.setup();
    seedDeductionMetadata({ regions: US_REGIONS });
    renderHeader();

    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
    // 436 districts would swamp the list; none show until something is typed.
    expect(screen.queryByRole('option', { name: /California's 1st/ })).not.toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('Find a state or district…'), 'CA-01');
    await user.click(await screen.findByRole('option', { name: /California's 1st/ }));

    expect(getDraftReform()?.population?.region).toBe('congressional_district/CA-01');
    expect(
      screen.getByRole('button', { name: "Population: California's 1st" })
    ).toBeInTheDocument();
  });

  test('given the name is clicked then it opens to typing, and Enter closes it', async () => {
    const user = userEvent.setup();
    renderHeader();

    await user.click(screen.getByRole('button', { name: 'Rename the reform' }));
    const input = screen.getByLabelText('Reform name');
    expect(input).toHaveFocus();
    await user.type(input, 'Bigger CTC{Enter}');

    expect(screen.queryByLabelText('Reform name')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rename the reform' })).toHaveTextContent(
      'Bigger CTC'
    );
  });

  test('given the name is typed then the draft takes it', async () => {
    const user = userEvent.setup();
    renderHeader();

    await user.click(screen.getByRole('button', { name: 'Rename the reform' }));
    await user.type(screen.getByLabelText('Reform name'), 'CTC expansion');

    expect(getDraftReform()?.label).toBe('CTC expansion');
  });

  test('given nothing differs from current law then a new reform has nothing to save', () => {
    renderHeader();

    // Saved, it would be a reform that sets nothing.
    expect(screen.getByRole('button', { name: 'Save reform' })).toBeDisabled();
  });

  test('given save then the reform is created with its provenance and the draft clears', async () => {
    const user = userEvent.setup();
    mockCreate.mockResolvedValue({ id: 'rf-1' });
    updateDraftProvisionValue('gov.irs.credits.ctc.amount.base', 2500);
    renderHeader();

    await user.click(screen.getByRole('button', { name: 'Save reform' }));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate.mock.calls[0][0].provenance).toEqual({
      source: 'chat',
      ref: 'ask-keyword-v0',
    });
    await waitFor(() => expect(getDraftReform()).toBeNull());
  });

  test.each([
    ['saved in the other sign-in state', () => new BrowserOnlyIdError()],
    ['deleted from this browser', () => new ReformNotFoundError()],
    ['deleted from the account', () => new V2ApiError(404, 'Reform not found.')],
  ])(
    'given the reform the draft edits was %s then saving saves it as a new reform',
    async (_, missingError) => {
      // Given
      const user = userEvent.setup();
      mockUpdate.mockRejectedValue(missingError());
      mockCreate.mockResolvedValue({ id: 'rf-new' });
      loadReformIntoDraft(
        {
          id: 'rf-gone',
          countryId: 'us',
          label: 'Saved elsewhere',
          parameters: [
            {
              name: 'gov.irs.credits.ctc.amount.base',
              values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 2500 }],
            },
          ],
          baseline: 'current-law',
          provenance: { source: 'manual' },
        },
        () => ({ breadcrumb: 'CTC', unit: 'currency-USD', baselineValue: 2000 })
      );
      renderHeader();

      // When
      await user.click(screen.getByRole('button', { name: 'Update reform' }));

      // Then
      await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
      expect(mockUpdate).toHaveBeenCalledWith('rf-gone', expect.anything());
      expect(mockCreate.mock.calls[0][0]).toMatchObject({ label: 'Saved elsewhere' });
      await waitFor(() => expect(getDraftReform()).toBeNull());
    }
  );

  test('given another failure then saving reports it and keeps the draft', async () => {
    // Given
    const user = userEvent.setup();
    mockUpdate.mockRejectedValue(new V2ApiError(503, 'Saved work is temporarily unavailable.'));
    loadReformIntoDraft(
      {
        id: 'rf-saved',
        countryId: 'us',
        label: 'Saved',
        parameters: [
          {
            name: 'gov.irs.credits.ctc.amount.base',
            values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 2500 }],
          },
        ],
        baseline: 'current-law',
        provenance: { source: 'manual' },
      },
      () => ({ breadcrumb: 'CTC', unit: 'currency-USD', baselineValue: 2000 })
    );
    renderHeader();

    // When
    await user.click(screen.getByRole('button', { name: 'Update reform' }));

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save the reform. Try again.'
    );
    expect(mockCreate).not.toHaveBeenCalled();
    expect(getDraftReform()?.editingReformId).toBe('rf-saved');
  });

  test.each([
    ['Save reform', 'Create new report'],
    ['Create new report', 'Save reform'],
  ])(
    'given %s failed then pressing %s takes the message away while it saves',
    async (failedButton, pressedButton) => {
      // Given
      const user = userEvent.setup();
      addDraftProvision('us', SEEDED_CHANGE);
      mockCreate.mockRejectedValueOnce(new Error('Could not reach the server'));
      mockCreate.mockReturnValue(new Promise(() => {}));
      renderHeader();
      await user.click(screen.getByRole('button', { name: failedButton }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Could not save the reform. Try again.'
      );

      // When
      await user.click(screen.getByRole('button', { name: pressedButton }));
      await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(2));

      // Then
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    }
  );

  test('given a save is pending then Create new report waits, so the reform is not saved twice', async () => {
    // Given
    const user = userEvent.setup();
    addDraftProvision('us', {
      path: 'gov.irs.credits.eitc.max',
      breadcrumb: 'IRS → Credits → EITC → Maximum',
      unit: 'currency-USD',
      baselineValue: 600,
      value: 900,
    });
    mockCreate.mockReturnValue(new Promise(() => {}));
    renderHeader();

    // When
    await user.click(screen.getByRole('button', { name: 'Save reform' }));

    // Then
    expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  test('given Create new report then one event says where and how much it runs, with no values', async () => {
    const user = userEvent.setup();
    const listener = vi.fn();
    onTestFinished(subscribeToEvents(listener));
    addDraftProvision('us', {
      path: 'gov.irs.credits.eitc.max',
      breadcrumb: 'IRS → Credits → EITC → Maximum',
      unit: 'currency-USD',
      baselineValue: 600,
      value: 913,
    });
    mockCreate.mockResolvedValue({ id: 'rf-1' });
    renderHeader();

    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(listener.mock.calls).toEqual([
      [
        'event',
        'report_run_started',
        {
          country_id: 'us',
          region_kind: 'national',
          years_in_window: 1,
          provision_count: 1,
          baseline: 'current_law',
        },
      ],
    ]);
    expect(JSON.stringify(listener.mock.calls)).not.toContain('913');
  });

  test('given Create new report then the reform is saved first and the report is linked to it', async () => {
    // Given
    const user = userEvent.setup();
    addDraftProvision('us', {
      path: 'gov.irs.credits.eitc.max',
      breadcrumb: 'IRS → Credits → EITC → Maximum',
      unit: 'currency-USD',
      baselineValue: 600,
      value: 900,
    });
    mockCreate.mockResolvedValue({ id: 'rf-1' });
    renderHeader();

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockCreate.mock.invocationCallOrder[0]).toBeLessThan(
      mockRun.mock.invocationCallOrder[0]
    );
    const [, , , reformId, year, options] = mockRun.mock.calls[0];
    expect({ reformId, year, fromDraft: options.fromDraft }).toEqual({
      reformId: 'rf-1',
      year: 2026,
      fromDraft: true,
    });
    // A second try changes this reform rather than saving another.
    expect(getDraftReform()?.editingReformId).toBe('rf-1');
  });

  test('given another draft started while Create new report saves the first then it does not take the first reform', async () => {
    // Given: the first draft's save held open, and its run to fail
    const user = userEvent.setup();
    let finishCreate: (saved: Pick<Reform, 'id'>) => void = () => {};
    mockCreate.mockReturnValue(
      new Promise((resolve) => {
        finishCreate = resolve;
      })
    );
    mockRun.mockResolvedValueOnce(null);
    addDraftProvision('us', SEEDED_CHANGE);
    renderHeader();
    await user.click(screen.getByRole('button', { name: 'Create new report' }));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));

    // When: the draft is discarded, another started a minute later, then the save ends
    const later = Date.now() + 60_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    act(() => {
      clearDraftReform();
      startDraftReform('us', 'manual');
      addDraftProvision('us', SEEDED_CHANGE);
    });
    clock.mockRestore();
    await act(async () => {
      finishCreate({ id: 'rf-first' });
    });

    // Then: the new draft's next save makes a reform of its own
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(getDraftReform()?.startedAt).toBe(later);
    expect(getDraftReform()?.editingReformId).toBeUndefined();
  });

  test('given another draft started while Save reform saves the first then the new draft stays', async () => {
    // Given: the first draft's save held open
    const user = userEvent.setup();
    let finishCreate: (saved: Pick<Reform, 'id'>) => void = () => {};
    mockCreate.mockReturnValue(
      new Promise((resolve) => {
        finishCreate = resolve;
      })
    );
    addDraftProvision('us', SEEDED_CHANGE);
    renderHeader();
    await user.click(screen.getByRole('button', { name: 'Save reform' }));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));

    // When: the draft is discarded, another started a minute later, then the save ends
    const later = Date.now() + 60_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    act(() => {
      clearDraftReform();
      startDraftReform('us', 'manual');
      addDraftProvision('us', SEEDED_CHANGE);
    });
    clock.mockRestore();
    await act(async () => {
      finishCreate({ id: 'rf-first' });
      await new Promise((done) => setTimeout(done, 0));
    });

    // Then
    expect(getDraftReform()?.startedAt).toBe(later);
    expect(getDraftReform()?.provisions).toHaveLength(1);
  });

  test('given the draft came from a saved reform then Create new report changes that reform', async () => {
    // Given
    const user = userEvent.setup();
    mockUpdate.mockResolvedValue({ id: 'rf-saved' });
    loadReformIntoDraft(
      {
        id: 'rf-saved',
        countryId: 'us',
        label: 'CTC to $3,000',
        parameters: [
          {
            name: 'gov.irs.credits.ctc.amount.base',
            values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 3000 }],
          },
        ],
        baseline: 'current-law',
        provenance: { source: 'manual' },
      },
      () => ({ breadcrumb: 'CTC', unit: 'currency-USD', baselineValue: 2000 })
    );
    renderHeader();

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockUpdate).toHaveBeenCalledWith('rf-saved', expect.anything());
    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockRun.mock.calls[0][3]).toBe('rf-saved');
  });

  describe('given the draft edits a reform that was archived', () => {
    const ARCHIVED_REFORM: Reform = {
      id: 'rf-archived',
      countryId: 'us',
      label: 'Put away',
      parameters: [
        {
          name: 'gov.irs.credits.ctc.amount.base',
          values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 3000 }],
        },
      ],
      baseline: 'current-law',
      provenance: { source: 'manual' },
      archived: true,
    };

    beforeEach(() => {
      mockFindMine.mockResolvedValue([ARCHIVED_REFORM]);
      mockCreate.mockResolvedValue({ id: 'rf-new' });
      loadReformIntoDraft(ARCHIVED_REFORM, () => ({
        breadcrumb: 'CTC',
        unit: 'currency-USD',
        baselineValue: 2000,
      }));
    });

    /** Named so once the saved reforms load, which can take over a second on a busy computer. */
    const saveReformButton = () =>
      screen.findByRole('button', { name: 'Save reform' }, { timeout: 4000 });

    test('then Save reform saves a new reform and leaves the archived one as it is', async () => {
      // Given
      const user = userEvent.setup();
      renderHeader();

      // When
      await user.click(await saveReformButton());

      // Then
      await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'Put away',
          parameters: [expect.objectContaining({ name: 'gov.irs.credits.ctc.amount.base' })],
        })
      );
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    test('then with every value back at current law there is nothing to save', async () => {
      // Given
      seedDeductionMetadata();
      loadReformIntoDraft(
        {
          ...ARCHIVED_REFORM,
          parameters: [
            {
              name: SEEDED_CHANGE.path,
              values: [
                { startDate: '2026-01-01', endDate: '2100-12-31', value: SEEDED_CHANGE.value },
              ],
            },
          ],
        },
        () => SEEDED_CHANGE
      );
      renderHeader();
      expect(await saveReformButton()).toBeEnabled();

      // When
      act(() => updateDraftProvisionValue(SEEDED_CHANGE.path, SEEDED_CHANGE.baselineValue));

      // Then
      expect(screen.getByRole('button', { name: 'Save reform' })).toBeDisabled();
    });

    test('then changes saved as it is archived elsewhere are kept as a new reform', async () => {
      // Given: listed when Save reads the saved reforms, archived by the time the change arrives
      const user = userEvent.setup();
      mockFindMine.mockResolvedValue([{ ...ARCHIVED_REFORM, archived: undefined }]);
      mockUpdate.mockResolvedValue(ARCHIVED_REFORM);
      renderHeader();

      // When
      await user.click(screen.getByRole('button', { name: 'Update reform' }));

      // Then
      await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
      expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ label: 'Put away' }));
    });

    test('then Create new report saves a new reform and runs from it', async () => {
      // Given
      const user = userEvent.setup();
      renderHeader();

      // When
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(mockUpdate).not.toHaveBeenCalled();
      expect(mockRun.mock.calls[0][3]).toBe('rf-new');
      expect(getDraftReform()?.editingReformId).toBe('rf-new');
    });

    test('then after a run that failed, Create new report again changes the new reform', async () => {
      // Given
      const user = userEvent.setup();
      mockRun.mockResolvedValueOnce(null);
      renderHeader();
      await user.click(screen.getByRole('button', { name: 'Create new report' }));
      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      mockFindMine.mockResolvedValue([{ ...ARCHIVED_REFORM, id: 'rf-new', archived: undefined }]);

      // When
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(2));
      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(mockUpdate).toHaveBeenCalledTimes(1);
      expect(mockUpdate).toHaveBeenCalledWith('rf-new', expect.anything());
    });
  });

  test('given the draft edits a reform that is not archived then saving sends no archived', async () => {
    // Given
    const user = userEvent.setup();
    loadReformIntoDraft(
      {
        id: 'rf-saved',
        countryId: 'us',
        label: 'Saved',
        parameters: [
          {
            name: 'gov.irs.credits.ctc.amount.base',
            values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 2500 }],
          },
        ],
        baseline: 'current-law',
        provenance: { source: 'manual' },
      },
      () => ({ breadcrumb: 'CTC', unit: 'currency-USD', baselineValue: 2000 })
    );
    renderHeader();

    // When
    await user.click(screen.getByRole('button', { name: 'Update reform' }));

    // Then
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    for (const [, changes] of mockUpdate.mock.calls) {
      expect(changes).not.toHaveProperty('archived');
    }
  });

  test('given the save fails then no report runs and the error shows', async () => {
    // Given
    const user = userEvent.setup();
    addDraftProvision('us', {
      path: 'gov.irs.credits.eitc.max',
      breadcrumb: 'IRS → Credits → EITC → Maximum',
      unit: 'currency-USD',
      baselineValue: 600,
      value: 900,
    });
    mockCreate.mockRejectedValue(new Error('Failed to create policy'));
    renderHeader();

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save the reform. Try again.'
    );
    expect(mockRun).not.toHaveBeenCalled();
  });

  test('given save then a parameter left at current law is not saved as a freeze', async () => {
    const user = userEvent.setup();
    addDraftProvision('us', {
      path: 'gov.irs.credits.eitc.max',
      breadcrumb: 'IRS → Credits → EITC → Maximum',
      unit: 'currency-USD',
      baselineValue: 600,
      value: 900,
    });
    renderHeader();

    await user.click(screen.getByRole('button', { name: 'Save reform' }));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate.mock.calls[0][0].parameters).toEqual([
      {
        name: 'gov.irs.credits.eitc.max',
        values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 900 }],
      },
    ]);
  });

  test('given discard then the draft clears without saving', async () => {
    const user = userEvent.setup();
    renderHeader();

    await user.click(screen.getByRole('button', { name: 'Discard' }));

    expect(getDraftReform()).toBeNull();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  test('given a wider screen than a phone then Discard is a text button', () => {
    // When
    renderHeader();

    // Then
    expect(screen.getByRole('button', { name: 'Discard' })).toHaveAttribute(
      'data-variant',
      'ghost'
    );
  });

  describe('on a phone', () => {
    // The test setup's matchMedia is already a mock, so spying on it changes
    // that mock, and restoring the spy would leave it answering nothing.
    // The tests after these need its own answer (no query matches) back.
    let setupMatchMedia: ((query: string) => MediaQueryList) | undefined;

    beforeEach(() => {
      setupMatchMedia = vi.mocked(window.matchMedia).getMockImplementation();
      mockScreenWidth(SCREEN_WIDTHS.PHONE);
    });

    afterEach(() => {
      vi.mocked(window.matchMedia).mockImplementation(setupMatchMedia!);
    });

    test('given a phone then Discard is the same outline button as Save beside it, white with a grey border (visual review)', () => {
      // When
      renderHeader();

      // Then
      const discard = screen.getByRole('button', { name: 'Discard' });
      const save = screen.getByRole('button', { name: 'Save reform' });
      expect(discard).toHaveAttribute('data-variant', 'outline');
      expect(discard.className).toBe(save.className);
    });
  });
  describe('given a UK draft and the years the UK model covers', () => {
    beforeEach(() => {
      // Radix Select scrolls its options and captures the pointer, which jsdom lacks.
      Element.prototype.scrollIntoView ??= vi.fn();
      Element.prototype.hasPointerCapture ??= vi.fn(() => false);
      clearDraftReform();
      startDraftReform('uk', 'manual');
      addDraftProvision('uk', UK_PERSONAL_ALLOWANCE_PROVISION);
      seedModelYears({
        countryId: 'uk',
        firstYear: UK_FIRST_SUPPORTED_YEAR,
        lastYear: UK_LAST_SUPPORTED_YEAR,
        regions: UK_REGIONS,
      });
    });

    test('given the budget choices then none runs past the last year the model covers', async () => {
      // Given
      const user = userEvent.setup();
      renderHeader('uk');

      // When
      await user.click(screen.getByRole('button', { name: 'Year: 2026' }));

      // Then
      const budgetChoices = (await screen.findAllByRole('tab')).map((tab) => tab.textContent);
      expect(budgetChoices).toEqual(['1 year', '3 years', '5 years', '7 years']);
    });

    test('given a ten-year window kept in the draft then the bar shows it ending on the last year', () => {
      // Given
      setDraftWindowYears(10);

      // When
      renderHeader('uk');

      // Then
      expect(screen.getByRole('button', { name: 'Years: 2026–2032' })).toBeInTheDocument();
    });

    test('given a ten-year window kept in the draft then the run scores only the years up to the last one', async () => {
      // Given
      setDraftWindowYears(10);
      const user = userEvent.setup();
      renderHeader('uk');

      // When
      await user.click(screen.getByRole('button', { name: 'Create new report' }));

      // Then
      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      expect(mockRun.mock.calls[0][5]).toMatchObject({ windowYears: 7 });
    });
  });

  test.each(['Update existing report', 'Create new report'])(
    'given an edited comparison then %s runs the new values with the original treatment',
    async (action) => {
      seedDeductionMetadata();
      const user = userEvent.setup();
      const at = (value: number) => [
        {
          name: SEEDED_CHANGE.path,
          values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value }],
        },
      ];
      const comparison = { label: 'Plan B', reformId: 'rf-b', policyId: 77, parameters: at(5500) };
      mockFindMine.mockResolvedValue([{ id: 'rf-b', label: 'Plan B', parameters: at(5600) }]);
      mockRun.mockResolvedValue('902');
      loadProvisionsIntoDraft('us', [{ ...SEEDED_CHANGE, value: 6200 }], {
        label: 'Plan A',
        year: 2026,
        comparison,
        report: { id: 'lfr-a', link: '902', name: 'Plan A', reformId: null, parameters: at(6200) },
      });
      renderHeader();
      await user.click(await screen.findByRole('button', { name: 'Edit comparison' }));
      const input = within(screen.getByRole('dialog')).getByLabelText(/new value for/i);
      expect(input).toHaveValue(5500);
      await user.clear(input);
      await user.type(input, '5200');
      await user.click(screen.getByRole('button', { name: 'Apply comparison' }));
      await user.click(screen.getByRole('button', { name: action }));

      await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
      const [, , provisions, , year, options] = mockRun.mock.calls[0];
      expect(year).toBe(2026);
      expect(provisions[0].value).toBe(6200);
      expect(options.baseline).toEqual({
        label: 'Plan B (edited)',
        reformId: null,
        parameters: at(5200),
      });
      if (action === 'Update existing report') {
        expect(options.savedReportChanges.baselineReformId).toBeNull();
      } else {
        expect(options).not.toHaveProperty('savedReportId');
      }
      expect(comparison.parameters).toEqual(at(5500));
      expect(mockUpdate).not.toHaveBeenCalled();
    }
  );

  test('given Edit comparison from a report then Cancel keeps its historical policy', async () => {
    seedDeductionMetadata();
    const user = userEvent.setup();
    loadReportIntoDraft(
      {
        countryId: 'us',
        title: 'Plan A',
        year: 2026,
        provisions: [{ ...SEEDED_CHANGE, value: 6200 }],
        baseline: { label: 'Plan B', v2PolicyId: 'original' },
        baselineProvisions: [{ path: SEEDED_CHANGE.path, value: 5500 }],
        baselineStatus: 'ready',
        ownRecord: null,
      },
      { name: 'Plan A', editComparison: true }
    );
    renderHeader();
    const dialog = await screen.findByRole('dialog', { name: 'Edit comparison' });
    const input = within(dialog).getByLabelText(/new value for/i);
    await user.clear(input);
    await user.type(input, '5200');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(getDraftReform()?.comparison?.v2PolicyId).toBe('original');
    expect(getDraftReform()?.comparison?.parameters?.[0].values[0].value).toBe(5500);
  });
});
