import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DraftRunBar } from '@/components/flagship/reform/DraftHeader';
import {
  addDraftProvision,
  clearDraftReform,
  getDraftReform,
  setDraftHousehold,
  setDraftYear,
  startDraftReform,
  useDraftReform,
} from '@/libs/draftReform';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { LATER_REPORT_YEAR, SAVED_HOUSEHOLD_YEAR } from '@/tests/fixtures/api/savedHouseholdMocks';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { PICKED_FAMILY } from '@/tests/fixtures/libs/draftReformHouseholdMocks';
import { CANONICAL_SPM_METADATA } from '@/tests/fixtures/spm/spmMocks';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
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

/** The model's variables: loaded unless a test says otherwise. */
const mockVariables = vi.hoisted(() => ({ status: 'ready' as 'ready' | 'loading' }));
vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: mockVariables.status, message: null, retry: vi.fn() }),
}));

/** What each run's hook says went wrong: nothing unless a test says otherwise. */
const mockRunErrors = vi.hoisted(() => ({
  societyWide: null as string | null,
  household: null as string | null,
}));

const mockRun = vi.fn();
vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({
    run: mockRun,
    isRunning: false,
    error: mockRunErrors.societyWide,
  }),
}));

const mockRunHousehold = vi.fn();
vi.mock('@/hooks/useRunHouseholdReport', () => ({
  useRunHouseholdReport: () => ({
    run: mockRunHousehold,
    isRunning: false,
    error: mockRunErrors.household,
  }),
}));

const mockCreate = vi.fn();
const mockFindMine = vi.fn();
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ create: mockCreate, update: vi.fn(), findMine: mockFindMine }),
}));

vi.mock('@/api/savedDynamicStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedDynamicStore')>()),
  getSavedDynamicStore: () => ({ findMine: vi.fn(), create: vi.fn(), update: vi.fn() }),
}));

const mockTrackRunStarted = vi.fn();
vi.mock('@/utils/analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/analytics')>()),
  trackReportRunStarted: (...args: unknown[]) => mockTrackRunStarted(...args),
}));

/** A change to a parameter the seeded metadata has. */
const EXEMPTION_CHANGE = {
  path: 'gov.irs.income.exemption.amount',
  breadcrumb: 'IRS → Income → Exemption → Amount',
  unit: 'currency-USD',
  baselineValue: 5000,
  value: 6000,
};

const RUN_BUTTON = (year: string) => ({ name: `Save and run ${year} report` });

function RunBarHarness() {
  const draft = useDraftReform();
  return draft ? <DraftRunBar draft={draft} /> : null;
}

function renderRunBar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <RunBarHarness />
    </QueryClientProvider>
  );
}

describe('DraftRunBar with a household', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockVariables.status = 'ready';
    mockRunErrors.societyWide = null;
    mockRunErrors.household = null;
    localStorage.clear();
    clearDraftReform();
    // A model with SPM thresholds, which the family's household uses.
    seedDeductionMetadata({ spm: CANONICAL_SPM_METADATA });
    mockFindMine.mockResolvedValue([]);
    mockCreate.mockResolvedValue({ id: 'rf-new', v2PolicyId: 'policy-new' });
    startDraftReform('us', 'manual');
    addDraftProvision('us', EXEMPTION_CHANGE);
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given "A household" is chosen then the draft runs on a new household of one adult', async () => {
    // Given
    const user = userEvent.setup();
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
    await user.click(screen.getByRole('option', { name: 'A household' }));

    // Then
    const population = getDraftReform()?.population;
    expect(population?.scope).toBe('household');
    expect(Object.keys(population?.household?.householdData.people ?? {})).toEqual(['you']);
    expect(
      await screen.findByRole('button', { name: 'Population: A household' })
    ).toBeInTheDocument();
  });

  test('given a household then the years offer one year, without a budget window', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', PICKED_FAMILY);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: `Year: ${SAVED_HOUSEHOLD_YEAR}` }));

    // Then
    expect(await screen.findByLabelText('Report year')).toBeInTheDocument();
    expect(screen.queryByText('View budgetary impacts over:')).not.toBeInTheDocument();
  });

  test("given a household set up for another year than the report's then Save and run is off", () => {
    // Given
    setDraftHousehold('us', PICKED_FAMILY);
    setDraftYear(Number(LATER_REPORT_YEAR));

    // When
    renderRunBar();

    // Then
    expect(screen.getByRole('button', RUN_BUTTON(LATER_REPORT_YEAR))).toBeDisabled();
  });

  test("given the model's variables are still loading then Save and run is off for a household", () => {
    // Given
    mockVariables.status = 'loading';
    setDraftHousehold('us', PICKED_FAMILY);

    // When
    renderRunBar();

    // Then
    expect(screen.getByRole('button', RUN_BUTTON(SAVED_HOUSEHOLD_YEAR))).toBeDisabled();
  });

  test('given a household the household builder would not calculate then Save and run is off, and says why', () => {
    // Given
    seedDeductionMetadata();
    setDraftHousehold('us', PICKED_FAMILY);

    // When
    renderRunBar();

    // Then
    expect(screen.getByRole('button', RUN_BUTTON(SAVED_HOUSEHOLD_YEAR))).toBeDisabled();
    expect(
      screen.getByText("This version of the model can't use these thresholds.")
    ).toBeInTheDocument();
  });

  test("given a household in the report's year then Save and run saves the reform and runs a household report, not a society-wide one", async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', PICKED_FAMILY);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', RUN_BUTTON(SAVED_HOUSEHOLD_YEAR)));

    // Then
    await waitFor(() => expect(mockRunHousehold).toHaveBeenCalledTimes(1));
    expect(mockRun).not.toHaveBeenCalled();
    const request = mockRunHousehold.mock.calls[0][0];
    expect(request.draft.population.savedHouseholdId).toBe(PICKED_FAMILY.savedHouseholdId);
    expect(request.reformId).toBe('rf-new');
    expect(mockTrackRunStarted).toHaveBeenCalledWith(
      expect.objectContaining({ regionKind: 'household', yearsInWindow: 1 })
    );
  });

  test('given a society-wide run failed earlier then its error does not show while a household report runs', async () => {
    // Given
    const user = userEvent.setup();
    mockRunErrors.societyWide = 'The society-wide report could not start.';
    setDraftHousehold('us', PICKED_FAMILY);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', RUN_BUTTON(SAVED_HOUSEHOLD_YEAR)));

    // Then
    await waitFor(() => expect(mockRunHousehold).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('The society-wide report could not start.')).not.toBeInTheDocument();
  });
});
