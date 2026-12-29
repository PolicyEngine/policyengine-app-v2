import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DraftRunBar } from '@/components/flagship/reform/DraftHeader';
import {
  addDraftProvision,
  clearDraftReform,
  getDraftReform,
  loadProvisionsIntoDraft,
  loadReformIntoDraft,
  setDraftBaseline,
  setDraftDynamicValue,
  setDraftHousehold,
  setDraftLabel,
  setDraftPopulation,
  setDraftWindowYears,
  setDraftYear,
  startDraftReform,
  updateDraftProvisionValue,
  useDraftReform,
} from '@/libs/draftReform';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  SAVED_DYNAMIC_ROW_ID,
  savedDynamic,
  V2_DYNAMIC_ID,
} from '@/tests/fixtures/api/savedDynamicMocks';
import { SAVED_HOUSEHOLD_YEAR } from '@/tests/fixtures/api/savedHouseholdMocks';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  ARCHIVED_REFORM,
  EXEMPTION_AT_CURRENT_LAW,
  EXEMPTION_CHANGE,
  REPORT_OF_CURRENT_LAW,
  SAVED_REFORM,
} from '@/tests/fixtures/components/flagship/reform/currentLawRunMocks';
import {
  loadedUsModelAssumptions,
  US_INCOME_ELASTICITY_SET,
} from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { PICKED_FAMILY } from '@/tests/fixtures/libs/draftReformHouseholdMocks';
import { CANONICAL_SPM_METADATA } from '@/tests/fixtures/spm/spmMocks';

/** App v3 on API v1's routes in one test, on API v2's in the others. */
const mockRoutes = vi.hoisted(() => ({ current: 'v2' as 'v1' | 'v2' }));
vi.mock('@/libs/flagship/v3ApiRoutes', () => ({
  get V3_API_ROUTES() {
    return mockRoutes.current;
  },
}));

vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () => loadedUsModelAssumptions(),
}));

vi.mock('@/hooks/useV3Parameters', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Parameters')>()),
  useEnsureV3Parameters: () => ({
    status: 'ready',
    message: null,
    waiting: false,
    retry: () => undefined,
  }),
}));

vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: 'ready', message: null, retry: vi.fn() }),
}));

const mockRun = vi.fn();
vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: mockRun, isRunning: false, error: null }),
}));

const mockRunHousehold = vi.fn();
vi.mock('@/hooks/useRunHouseholdReport', () => ({
  useRunHouseholdReport: () => ({ run: mockRunHousehold, isRunning: false, error: null }),
}));

const mockCreateReform = vi.fn();
const mockUpdateReform = vi.fn();
const mockFindReforms = vi.fn();
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({
    create: mockCreateReform,
    update: mockUpdateReform,
    findMine: mockFindReforms,
  }),
}));

const mockFindDynamics = vi.fn();
vi.mock('@/api/savedDynamicStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedDynamicStore')>()),
  getSavedDynamicStore: () => ({
    findMine: mockFindDynamics,
    create: async () =>
      savedDynamic({ id: SAVED_DYNAMIC_ROW_ID, dynamicId: V2_DYNAMIC_ID, label: null }),
    update: vi.fn(),
  }),
}));

const mockTrackRunStarted = vi.fn();
vi.mock('@/utils/analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/analytics')>()),
  trackReportRunStarted: (...args: unknown[]) => mockTrackRunStarted(...args),
}));

const CURRENT_LAW_RUN = { name: 'Create current-law report' };
const REFORM_RUN = { name: 'Create new report' };
const UPDATE_REPORT = { name: 'Update existing report' };
const NOTHING_CHANGED_NOTE = /No values differ from current law yet/;
const REPORT_YEAR = Number(SAVED_HOUSEHOLD_YEAR);

function RunBarHarness() {
  const draft = useDraftReform();
  return draft ? <DraftRunBar draft={draft} onSavingChange={vi.fn()} /> : null;
}

function renderRunBar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <RunBarHarness />
    </QueryClientProvider>
  );
}

/** What the bar asked the society-wide run for, by the names of its parameters. */
function societyWideRun() {
  const [title, sourceNote, provisions, reformId, year, options] = mockRun.mock.calls[0];
  return { title, sourceNote, provisions, reformId, year, options };
}

function expectNoReformSaved() {
  expect(mockCreateReform).not.toHaveBeenCalled();
  expect(mockUpdateReform).not.toHaveBeenCalled();
}

describe('DraftRunBar running current law alone', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRoutes.current = 'v2';
    localStorage.clear();
    clearDraftReform();
    seedDeductionMetadata({ spm: CANONICAL_SPM_METADATA });
    mockFindReforms.mockResolvedValue([]);
    mockFindDynamics.mockResolvedValue([]);
    mockCreateReform.mockResolvedValue({ id: 'rf-new', v2PolicyId: 'policy-new' });
    mockRun.mockResolvedValue('new-report');
    startDraftReform('us', 'manual');
    setDraftYear(REPORT_YEAR);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given a draft with no parameters then one press runs current law for its place and year, and saves no reform', async () => {
    // Given
    const user = userEvent.setup();
    setDraftPopulation({ scope: 'national', region: 'state/ca' });
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', CURRENT_LAW_RUN));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    const run = societyWideRun();
    expect(run).toMatchObject({
      title: 'Current law',
      provisions: [],
      reformId: null,
      year: REPORT_YEAR,
    });
    expect(run.options).toMatchObject({ fromDraft: true, region: 'state/ca' });
    expect(run.options.baseline).toBeUndefined();
    expect(run.options.dynamicId).toBeUndefined();
    expect(run.options.reformPolicies).toBeUndefined();
    expectNoReformSaved();
    expect(getDraftReform()?.editingReformId).toBeUndefined();
    expect(mockTrackRunStarted).toHaveBeenCalledWith(
      expect.objectContaining({ provisionCount: 0, yearsInWindow: 1, baseline: 'current_law' })
    );
  });

  test('given a parameter left at current law then the button reads the same, with no note under it', async () => {
    // Given
    const user = userEvent.setup();
    addDraftProvision('us', EXEMPTION_AT_CURRENT_LAW);

    // When
    renderRunBar();

    // Then
    expect(screen.queryByText(NOTHING_CHANGED_NOTE)).not.toBeInTheDocument();
    const button = screen.getByRole('button', CURRENT_LAW_RUN);
    expect(button).not.toHaveAttribute('title');
    await user.click(button);
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(societyWideRun().provisions).toEqual([]);
    expectNoReformSaved();
  });

  test('given a value that differs from current law then the button creates a report of the reform, as before', () => {
    // Given
    addDraftProvision('us', EXEMPTION_AT_CURRENT_LAW);
    renderRunBar();

    // When
    act(() => updateDraftProvisionValue(EXEMPTION_CHANGE.path, EXEMPTION_CHANGE.value));

    // Then
    expect(screen.getByRole('button', REFORM_RUN)).toBeEnabled();
    expect(screen.queryByRole('button', CURRENT_LAW_RUN)).not.toBeInTheDocument();
  });

  test('given the draft has a name then the report takes it', async () => {
    // Given
    const user = userEvent.setup();
    setDraftLabel('Utah today');
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', CURRENT_LAW_RUN));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(societyWideRun().title).toBe('Utah today');
  });

  test('given a ten-year window in the draft then the years offer one year, the run covers one, and the draft keeps its window', async () => {
    // Given
    const user = userEvent.setup();
    setDraftWindowYears(10);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: `Year: ${REPORT_YEAR}` }));

    // Then
    expect(await screen.findByLabelText('Report year')).toBeInTheDocument();
    expect(screen.queryByText('View budgetary impacts over:')).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', CURRENT_LAW_RUN));
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(societyWideRun().options.windowYears).toBeUndefined();
    expect(getDraftReform()?.windowYears).toBe(10);
  });

  test('given a dynamic then it is saved, and the run names it', async () => {
    // Given
    const user = userEvent.setup();
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', CURRENT_LAW_RUN));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(societyWideRun().options.dynamicId).toBe(V2_DYNAMIC_ID);
    expect(getDraftReform()?.savedDynamic?.id).toBe(SAVED_DYNAMIC_ROW_ID);
    expectNoReformSaved();
  });

  test('given a household then it runs a household report with no reform', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', PICKED_FAMILY);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', CURRENT_LAW_RUN));

    // Then
    await waitFor(() => expect(mockRunHousehold).toHaveBeenCalledTimes(1));
    expect(mockRun).not.toHaveBeenCalled();
    const request = mockRunHousehold.mock.calls[0][0];
    expect(request).toMatchObject({ title: 'Current law', provisions: [], reformId: null });
    expect(request.baseline).toBeUndefined();
    expect(request.reformV2PolicyId).toBeUndefined();
    expect(request.draft.population.savedHouseholdId).toBe(PICKED_FAMILY.savedHouseholdId);
    expectNoReformSaved();
  });

  test('given the draft edits a saved reform then current law alone is not offered', async () => {
    // Given
    mockFindReforms.mockResolvedValue([SAVED_REFORM]);
    loadReformIntoDraft(SAVED_REFORM, () => EXEMPTION_CHANGE);
    renderRunBar();
    expect(await screen.findByRole('button', { name: 'Update reform' })).toBeEnabled();

    // When
    act(() => updateDraftProvisionValue(EXEMPTION_CHANGE.path, EXEMPTION_CHANGE.baselineValue));

    // Then
    expect(screen.getByRole('button', REFORM_RUN)).toBeDisabled();
    expect(screen.getByText(NOTHING_CHANGED_NOTE)).toBeInTheDocument();
    expect(screen.queryByRole('button', CURRENT_LAW_RUN)).not.toBeInTheDocument();
  });

  test('given the reform the draft edits was archived then current law alone is offered', async () => {
    // Given
    mockFindReforms.mockResolvedValue([ARCHIVED_REFORM]);
    loadReformIntoDraft(ARCHIVED_REFORM, () => EXEMPTION_CHANGE);

    // When
    act(() => updateDraftProvisionValue(EXEMPTION_CHANGE.path, EXEMPTION_CHANGE.baselineValue));
    renderRunBar();

    // Then
    expect(await screen.findByRole('button', CURRENT_LAW_RUN, { timeout: 4000 })).toBeEnabled();
  });

  test('given a comparison with a saved reform then current law alone is not offered', async () => {
    // Given
    mockFindReforms.mockResolvedValue([SAVED_REFORM]);
    setDraftBaseline(SAVED_REFORM.id);

    // When
    renderRunBar();

    // Then
    expect(
      await screen.findByRole('button', { name: `Compared with: ${SAVED_REFORM.label}` })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', REFORM_RUN)).toBeDisabled();
    expect(screen.queryByRole('button', CURRENT_LAW_RUN)).not.toBeInTheDocument();
  });

  test('given a comparison whose saved reform is still being read then current law alone is not offered', () => {
    // Given
    mockFindReforms.mockReturnValue(new Promise(() => undefined));
    setDraftBaseline(SAVED_REFORM.id);

    // When
    renderRunBar();

    // Then
    expect(screen.getByRole('button', REFORM_RUN)).toBeDisabled();
    expect(screen.queryByRole('button', CURRENT_LAW_RUN)).not.toBeInTheDocument();
  });

  test('given a run that did not start then a second press runs current law alone again', async () => {
    // Given
    const user = userEvent.setup();
    mockRun.mockResolvedValueOnce(null);
    renderRunBar();
    await user.click(screen.getByRole('button', CURRENT_LAW_RUN));
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));

    // When
    await user.click(screen.getByRole('button', CURRENT_LAW_RUN));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(2));
    expect(mockRun.mock.calls[1]).toEqual(mockRun.mock.calls[0]);
    expectNoReformSaved();
  });

  test("given a value changed in a draft of the person's report of current law then its new report is not named after that one", async () => {
    // Given
    const user = userEvent.setup();
    loadProvisionsIntoDraft('us', [EXEMPTION_CHANGE], {
      year: REPORT_YEAR,
      report: REPORT_OF_CURRENT_LAW,
    });
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', REFORM_RUN));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(societyWideRun().title).toBe('Untitled reform');
  });

  test("given the person's own report of current law then Update existing report changes that report, under no saved reform", async () => {
    // Given
    const user = userEvent.setup();
    loadProvisionsIntoDraft('us', [], {
      label: REPORT_OF_CURRENT_LAW.name,
      year: REPORT_YEAR,
      report: REPORT_OF_CURRENT_LAW,
    });
    setDraftPopulation({ scope: 'national', region: 'state/ca' });
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', UPDATE_REPORT));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    const run = societyWideRun();
    expect(run).toMatchObject({ provisions: [], reformId: null });
    expect(run.options).toMatchObject({
      savedReportId: REPORT_OF_CURRENT_LAW.id,
      savedReportChanges: { reformId: null },
      region: 'state/ca',
    });
    expectNoReformSaved();
  });

  test("given API v1's routes then current law alone is not offered", () => {
    // Given
    mockRoutes.current = 'v1';

    // When
    renderRunBar();

    // Then
    expect(screen.getByRole('button', REFORM_RUN)).toBeDisabled();
    expect(screen.queryByRole('button', CURRENT_LAW_RUN)).not.toBeInTheDocument();
  });
});
