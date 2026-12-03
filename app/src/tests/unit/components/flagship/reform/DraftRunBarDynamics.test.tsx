import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DraftRunBar } from '@/components/flagship/reform/DraftHeader';
import {
  addDraftProvision,
  clearDraftReform,
  setDraftBaseline,
  setDraftDynamicValue,
  startDraftReform,
  useDraftReform,
} from '@/libs/draftReform';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { US_INCOME_ELASTICITY } from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  loadedUsModelAssumptions,
  loadingModelAssumptions,
  US_INCOME_ELASTICITY_SET,
} from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import type { Reform } from '@/types/ingredients/Reform';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** The dynamics category: loaded unless a test says otherwise. */
const mockModelAssumptions = vi.hoisted(() => ({ loading: false }));
vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () =>
    mockModelAssumptions.loading ? loadingModelAssumptions() : loadedUsModelAssumptions(),
}));

/** The comparison's parameters are in, as the seeded metadata holds them. */
vi.mock('@/hooks/useV3Parameters', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Parameters')>()),
  useEnsureV3Parameters: () => ({
    status: 'ready',
    message: null,
    waiting: false,
    retry: () => undefined,
  }),
}));

const mockCreate = vi.fn();
const mockFindMine = vi.fn();
const mockRun = vi.fn();

vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: mockRun, isRunning: false, error: null }),
}));

vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ create: mockCreate, update: vi.fn(), findMine: mockFindMine }),
}));

/** A change to a parameter the seeded metadata has. */
const EXEMPTION_CHANGE = {
  path: 'gov.irs.income.exemption.amount',
  breadcrumb: 'IRS → Income → Exemption → Amount',
  unit: 'currency-USD',
  baselineValue: 5000,
  value: 6000,
};

/** A reform saved in this browser before the dynamics had their own list: it sets one. */
const PLAN_WITH_DYNAMIC: Reform = {
  id: 'rf-plan-dynamic',
  countryId: 'us',
  label: 'Plan with an elasticity',
  parameters: [
    {
      name: EXEMPTION_CHANGE.path,
      values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 7000 }],
    },
    {
      name: US_INCOME_ELASTICITY,
      values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: -0.2 }],
    },
  ],
  baseline: 'current-law',
  provenance: { source: 'manual' },
  // The catalog lists a dynamic parameter as one the policy model lacks.
  missingParameters: [US_INCOME_ELASTICITY],
};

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

describe('DraftRunBar with v3 on the v2 routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockModelAssumptions.loading = false;
    localStorage.clear();
    clearDraftReform();
    seedDeductionMetadata();
    mockFindMine.mockResolvedValue([]);
    mockCreate.mockResolvedValue({ id: 'rf-new' });
    startDraftReform('us', 'manual');
    addDraftProvision('us', EXEMPTION_CHANGE);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given a draft then the bar offers the Model assumptions control beside the comparison', () => {
    renderRunBar();

    expect(screen.getByRole('button', { name: 'Model assumptions' })).toBeInTheDocument();
  });

  test('given dynamics set then Save and run passes them to the run apart from the reform', async () => {
    // Given
    const user = userEvent.setup();
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: /run 2026 report/i }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    const [, , provisions, , , options] = mockRun.mock.calls[0];
    expect(provisions.map((provision: { path: string }) => provision.path)).toEqual([
      EXEMPTION_CHANGE.path,
    ]);
    expect(options.dynamics).toEqual([
      expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.1 }),
    ]);
  });

  test('given a saved reform holding a dynamic parameter as the comparison then the run compares with its policy only', async () => {
    // Given
    const user = userEvent.setup();
    mockFindMine.mockResolvedValue([PLAN_WITH_DYNAMIC]);
    setDraftBaseline(PLAN_WITH_DYNAMIC.id!);
    renderRunBar();

    // When
    const run = await screen.findByRole('button', { name: /run 2026 report/i });
    await waitFor(() => expect(run).toBeEnabled());
    await user.click(run);

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockRun.mock.calls[0][5].baseline).toEqual({
      reformId: PLAN_WITH_DYNAMIC.id,
      label: PLAN_WITH_DYNAMIC.label,
      parameters: [PLAN_WITH_DYNAMIC.parameters[0]],
    });
  });

  test('given the dynamics category is still loading then the draft can be neither saved nor run', () => {
    // Given: a draft kept from before the switch may hold a dynamic
    // parameter among its changes, which a saved reform must not keep.
    mockModelAssumptions.loading = true;

    // When
    renderRunBar();

    // Then
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /run 2026 report/i })).toBeDisabled();
  });
});
