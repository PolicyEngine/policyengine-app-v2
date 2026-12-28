import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { modelAssumptionsFromResult } from '@/api/publicApi/catalogDynamicParameters';
import { DraftRunBar } from '@/components/flagship/reform/DraftHeader';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import type { V3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import {
  addDraftProvision,
  clearDraftReform,
  getDraftReform,
  loadProvisionsIntoDraft,
  setDraftBaseline,
  setDraftDynamicValue,
  setDraftProvisionIntervals,
  setDraftProvisionValueFrom,
  setDraftSavedDynamic,
  setDraftYear,
  startDraftReform,
  useDraftReform,
} from '@/libs/draftReform';
import { buildModelAssumptionCatalog } from '@/libs/flagship/modelAssumptionCatalog';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  catalogAssumption,
  US_DYNAMIC_PARAMETERS_RESULT,
  US_INCOME_ELASTICITY,
  US_MARGINAL_RATE_DELTA,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  REPLACEMENT_V2_DYNAMIC_ID,
  SAVED_DYNAMIC_ROW_ID,
  savedDynamic,
  V2_DYNAMIC_ID,
} from '@/tests/fixtures/api/savedDynamicMocks';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  loadedUsModelAssumptions,
  loadingModelAssumptions,
  US_INCOME_ELASTICITY_SET,
} from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import type { Reform } from '@/types/ingredients/Reform';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** The dynamics category: loaded unless a test says otherwise. */
const mockModelAssumptions = vi.hoisted(() => ({ loading: false, withList: false }));
vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () =>
    mockModelAssumptions.loading
      ? loadingModelAssumptions()
      : mockModelAssumptions.withList
        ? usAssumptionsWithAList()
        : loadedUsModelAssumptions(),
}));

/** A list of names among the model assumptions, made up for the test: a, b and c at current law. */
const LIST_ASSUMPTION = 'gov.simulation.example_names';

/** The US model assumptions with LIST_ASSUMPTION among them. */
function usAssumptionsWithAList(): V3ModelAssumptions {
  return {
    ...loadedUsModelAssumptions(),
    catalog: buildModelAssumptionCatalog(
      modelAssumptionsFromResult({
        ...US_DYNAMIC_PARAMETERS_RESULT,
        parameters: [
          ...US_DYNAMIC_PARAMETERS_RESULT.parameters,
          catalogAssumption('9f51bd73-6082-4ea4-8f57-d2b3e4f50195', LIST_ASSUMPTION, {
            data_type: 'list',
            unit: null,
            values: [{ start_date: '0001-01-01T00:00:00', end_date: null, value: ['a', 'b', 'c'] }],
          }),
        ],
      })
    ),
  };
}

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
const mockSavingChange = vi.fn();

vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: mockRun, isRunning: false, error: null }),
}));

vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ create: mockCreate, update: vi.fn(), findMine: mockFindMine }),
}));

const mockFindMineDynamics = vi.fn();
const mockCreateDynamic = vi.fn();
const mockUpdateDynamic = vi.fn();
vi.mock('@/api/savedDynamicStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedDynamicStore')>()),
  getSavedDynamicStore: () => ({
    findMine: mockFindMineDynamics,
    create: mockCreateDynamic,
    update: mockUpdateDynamic,
  }),
}));

/** The income elasticity at -0.1 from this year on: what a save of the set value holds. */
const INCOME_ELASTICITY_AT_MINUS_POINT_ONE = {
  name: US_INCOME_ELASTICITY,
  values: [{ startDate: `${CURRENT_YEAR}-01-01`, endDate: FOREVER, value: -0.1 }],
};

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

function RunBarHarness({ onAddAssumptions }: { onAddAssumptions?: () => void }) {
  const draft = useDraftReform();
  return draft ? (
    <DraftRunBar
      draft={draft}
      onAddAssumptions={onAddAssumptions}
      onSavingChange={mockSavingChange}
    />
  ) : null;
}

function renderRunBar({ onAddAssumptions }: { onAddAssumptions?: () => void } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <RunBarHarness onAddAssumptions={onAddAssumptions} />
    </QueryClientProvider>
  );
}

describe('DraftRunBar with v3 on the v2 routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockModelAssumptions.loading = false;
    mockModelAssumptions.withList = false;
    localStorage.clear();
    clearDraftReform();
    seedDeductionMetadata();
    mockFindMine.mockResolvedValue([]);
    mockCreate.mockResolvedValue({ id: 'rf-new' });
    mockFindMineDynamics.mockResolvedValue([]);
    mockCreateDynamic.mockResolvedValue(
      savedDynamic({
        id: 'dy-new',
        label: null,
        parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
      })
    );
    startDraftReform('us', 'manual');
    addDraftProvision('us', EXEMPTION_CHANGE);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given a parameter left at current law beside a model assumption then Save names the assumptions it saves', () => {
    // Given
    clearDraftReform();
    startDraftReform('us', 'manual');
    addDraftProvision('us', { ...EXEMPTION_CHANGE, value: EXEMPTION_CHANGE.baselineValue });
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);

    // When
    renderRunBar();

    // Then
    expect(screen.getByRole('button', { name: 'Save assumptions' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Save reform' })).not.toBeInTheDocument();
  });

  test('given a draft with no model assumptions then the bar offers to add them', async () => {
    // Given
    const user = userEvent.setup();
    const onAddAssumptions = vi.fn();
    renderRunBar({ onAddAssumptions });

    // When
    await user.click(screen.getByRole('button', { name: 'Add model assumptions' }));

    // Then
    expect(onAddAssumptions).toHaveBeenCalledTimes(1);
  });

  test('given the bar offers model assumptions then its button is boxed as Save reform is, with a plus sign (visual review)', () => {
    // When
    renderRunBar({ onAddAssumptions: vi.fn() });

    // Then
    const add = screen.getByRole('button', { name: 'Add model assumptions' });
    expect(add.querySelector('.tabler-icon-plus')).toBeInTheDocument();
    expect(add.parentElement).toHaveAttribute(
      'data-variant',
      screen.getByRole('button', { name: 'Save reform' }).dataset.variant
    );
  });

  test('given a draft with model assumptions then the bar offers none to add', () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);

    // When
    renderRunBar({ onAddAssumptions: vi.fn() });

    // Then
    expect(screen.queryByRole('button', { name: 'Add model assumptions' })).not.toBeInTheDocument();
  });

  test('given only model assumptions changed then Save saves them under their name, saves no reform and stays', async () => {
    // Given: a draft whose reform changes nothing yet.
    const user = userEvent.setup();
    clearDraftReform();
    startDraftReform('us', 'manual');
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    setDraftSavedDynamic({ label: 'Labour supply' });
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Save assumptions' }));

    // Then
    await waitFor(() =>
      expect(mockCreateDynamic).toHaveBeenCalledWith({
        countryId: 'us',
        label: 'Labour supply',
        parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
      })
    );
    expect(mockCreate).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(getDraftReform()?.savedDynamic).toEqual({ id: 'dy-new', label: 'Labour supply' })
    );
  });

  test('given a list among the model assumptions then saving them alone keeps the list they came in with', async () => {
    // Given: model assumptions that came in holding `extra` twice, then had it unticked.
    const user = userEvent.setup();
    mockModelAssumptions.withList = true;
    mockCreateDynamic.mockImplementation(async (input: SavedDynamic) =>
      savedDynamic({ ...input, id: 'dy-list' })
    );
    const names = {
      path: LIST_ASSUMPTION,
      breadcrumb: 'Example names',
      unit: null,
      baselineValue: ['a', 'b', 'c'],
    };
    const cameIn = ['a', 'b', 'extra', 'extra'];
    loadProvisionsIntoDraft('us', [], {
      year: Number(CURRENT_YEAR),
      dynamics: [{ ...names, value: cameIn }],
      savedDynamic: { label: 'Names' },
    });
    const origin = getDraftReform()!.dynamics![0].listOrigin;
    setDraftProvisionValueFrom(
      'us',
      getDraftReform()!.dynamics![0],
      Number(CURRENT_YEAR),
      ['a', 'b'],
      'dynamics'
    );
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Save assumptions' }));

    // Then: the saved values, dated, with the list they came in with.
    await waitFor(() => expect(getDraftReform()?.savedDynamic?.id).toBe('dy-list'));
    const [saved] = getDraftReform()!.dynamics!;
    expect(saved.intervals).toEqual([
      { startDate: `${CURRENT_YEAR}-01-01`, endDate: FOREVER, value: ['a', 'b'] },
    ]);
    expect(origin).toEqual([{ startDate: '0001-01-01', endDate: FOREVER, value: cameIn }]);
    expect(saved.listOrigin).toEqual(origin);
  });

  test.each([['Save reform'], ['Create new report']])(
    'given an indexed model assumption and a reform that cannot be saved then %s keeps its index in the draft',
    async (buttonName) => {
      // Given: $2,000 in 2026, indexed to CPI-U from 2027
      const user = userEvent.setup();
      mockCreate.mockRejectedValue(new Error('Service unavailable'));
      mockCreateDynamic.mockImplementation(async (input: SavedDynamic) =>
        savedDynamic({ ...input, id: 'dy-indexed' })
      );
      setDraftProvisionIntervals(
        'us',
        {
          path: US_MARGINAL_RATE_DELTA,
          breadcrumb: 'Marginal tax rate earnings increase',
          unit: 'currency-USD',
          baselineValue: 1000,
          value: 2000,
        },
        [
          { startDate: '2026-01-01', endDate: '2026-12-31', value: 2000 },
          { startDate: '2027-01-01', endDate: FOREVER, value: 2050 },
        ],
        'gov.bls.cpi.cpi_u',
        { start: 2027, base: 2026, roundTo: 50, round: 'down' },
        'dynamics'
      );
      renderRunBar();

      // When
      await user.click(screen.getByRole('button', { name: buttonName }));

      // Then
      expect(await screen.findByText('Could not save the reform. Try again.')).toBeInTheDocument();
      expect(getDraftReform()?.savedDynamic?.id).toBe('dy-indexed');
      expect(getDraftReform()?.dynamics?.[0]).toMatchObject({
        value: 2000,
        growth: 'gov.bls.cpi.cpi_u',
        growthStart: 2027,
        growthBase: 2026,
        growthRoundTo: 50,
        growthRound: 'down',
      });
    }
  );

  test('given a reform and model assumptions then Save saves both', async () => {
    // Given
    const user = userEvent.setup();
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Save reform' }));

    // Then
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreateDynamic).toHaveBeenCalledWith(
      expect.objectContaining({ parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE] })
    );
  });

  test('given model assumptions loaded from saved ones and changed then Save updates those', async () => {
    // Given: "Short-run elasticities" sets -0.05; the draft now sets -0.1.
    const user = userEvent.setup();
    mockFindMineDynamics.mockResolvedValue([savedDynamic()]);
    mockUpdateDynamic.mockResolvedValue(
      savedDynamic({ parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE] })
    );
    setDraftSavedDynamic({ id: SAVED_DYNAMIC_ROW_ID, label: 'Short-run elasticities' }, [
      { ...US_INCOME_ELASTICITY_SET, value: -0.05 },
    ]);
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Save reform' }));

    // Then
    await waitFor(() =>
      expect(mockUpdateDynamic).toHaveBeenCalledWith(SAVED_DYNAMIC_ROW_ID, {
        label: 'Short-run elasticities',
        parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
      })
    );
    expect(mockCreateDynamic).not.toHaveBeenCalled();
  });

  test('given the model assumptions cannot be saved then Save says so and keeps the draft', async () => {
    // Given
    const user = userEvent.setup();
    mockCreateDynamic.mockRejectedValue(new Error('Service unavailable'));
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Save reform' }));

    // Then
    expect(
      await screen.findByText('Could not save the model assumptions. Try again.')
    ).toBeInTheDocument();
    expect(mockCreate).not.toHaveBeenCalled();
    expect(getDraftReform()?.dynamics).toHaveLength(1);
  });

  test('given the reform cannot be saved after the model assumptions were then Save again keeps those assumptions rather than saving a copy', async () => {
    // Given: the first Save saves the assumptions, then fails on the reform.
    const user = userEvent.setup();
    mockCreate.mockRejectedValueOnce(new Error('Service unavailable'));
    mockFindMineDynamics.mockResolvedValue([
      savedDynamic({
        id: 'dy-new',
        label: null,
        parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
      }),
    ]);
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderRunBar();
    await user.click(screen.getByRole('button', { name: 'Save reform' }));
    expect(await screen.findByText('Could not save the reform. Try again.')).toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: 'Save reform' }));

    // Then
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(2));
    expect(mockCreateDynamic).toHaveBeenCalledTimes(1);
  });

  test('given the draft names an archived saved dynamic and the reform cannot be saved then Create new report again keeps the new one rather than saving a copy', async () => {
    // Given: the first run saves the assumptions as a new saved dynamic, then fails on the reform.
    const user = userEvent.setup();
    mockCreate.mockRejectedValueOnce(new Error('Service unavailable'));
    const archived = savedDynamic({
      archived: true,
      parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
    });
    const savedAsNew = savedDynamic({
      id: 'dy-new',
      parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
    });
    mockFindMineDynamics.mockResolvedValueOnce([archived]);
    mockFindMineDynamics.mockResolvedValue([savedAsNew, archived]);
    mockCreateDynamic.mockResolvedValue(savedAsNew);
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    setDraftSavedDynamic({ id: SAVED_DYNAMIC_ROW_ID, label: savedAsNew.label ?? '' });
    renderRunBar();
    await user.click(screen.getByRole('button', { name: 'Create new report' }));
    expect(await screen.findByText('Could not save the reform. Try again.')).toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockCreateDynamic).toHaveBeenCalledTimes(1);
    expect(getDraftReform()?.savedDynamic?.id).toBe('dy-new');
  });

  test('given the draft discarded and another started while Save stores the model assumptions then the new draft does not take the saved ones', async () => {
    // Given: a draft whose only change is its model assumptions, their save held open.
    const user = userEvent.setup();
    let finishCreate: (saved: SavedDynamic) => void = () => {};
    mockCreateDynamic.mockReturnValue(
      new Promise<SavedDynamic>((resolve) => {
        finishCreate = resolve;
      })
    );
    clearDraftReform();
    startDraftReform('us', 'manual');
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderRunBar();
    await user.click(screen.getByRole('button', { name: 'Save assumptions' }));
    await waitFor(() => expect(mockCreateDynamic).toHaveBeenCalledTimes(1));

    // When: the draft is discarded, another started a minute later, then the save ends.
    const later = Date.now() + 60_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    act(() => {
      clearDraftReform();
      startDraftReform('us', 'manual');
      setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    });
    clock.mockRestore();
    await act(async () => {
      finishCreate(
        savedDynamic({
          id: 'dy-new',
          label: null,
          parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
        })
      );
      await new Promise((done) => setTimeout(done, 0));
    });

    // Then
    expect(getDraftReform()?.savedDynamic).toBeUndefined();
  });

  test("given another draft started while a report's draft stores its model assumptions then the new draft does not take the saved ones", async () => {
    // Given: a draft opened from the person's own report, its assumptions' save held open
    const user = userEvent.setup();
    let finishCreate: (saved: SavedDynamic) => void = () => {};
    mockCreateDynamic.mockReturnValue(
      new Promise<SavedDynamic>((resolve) => {
        finishCreate = resolve;
      })
    );
    clearDraftReform();
    loadProvisionsIntoDraft('us', [EXEMPTION_CHANGE], {
      dynamics: [{ ...US_INCOME_ELASTICITY_SET, value: -0.1 }],
      report: {
        id: 'ur-family',
        link: 'ur-family',
        name: 'Family credit',
        reformId: null,
        parameters: [],
      },
    });
    renderRunBar();
    await user.click(screen.getByRole('button', { name: 'Create new report' }));
    await waitFor(() => expect(mockCreateDynamic).toHaveBeenCalledTimes(1));

    // When: the draft is discarded, another started a minute later, then the save ends
    const later = Date.now() + 60_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    act(() => {
      clearDraftReform();
      startDraftReform('us', 'manual');
      setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    });
    clock.mockRestore();
    await act(async () => {
      finishCreate(
        savedDynamic({ id: 'dy-new', parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE] })
      );
      await new Promise((done) => setTimeout(done, 0));
    });

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(getDraftReform()?.savedDynamic).toBeUndefined();
  });

  test('given dynamics set then Create new report passes them to the run apart from the reform', async () => {
    // Given
    const user = userEvent.setup();
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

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
    const run = await screen.findByRole('button', { name: 'Create new report' });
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

  test('given dynamics set and no saved dynamic with their values then Create new report saves them unnamed and runs with that dynamic', async () => {
    // Given
    const user = userEvent.setup();
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockCreateDynamic).toHaveBeenCalledWith({
      countryId: 'us',
      label: null,
      parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
    });
    expect(mockRun.mock.calls[0][5].dynamicId).toBe(V2_DYNAMIC_ID);
    // Trying again after a failed run saves to it rather than another.
    expect(getDraftReform()?.savedDynamic?.id).toBe('dy-new');
  });

  test("given a draft for an earlier year then Create new report saves the dynamics' values from 1 January of that year", async () => {
    // Given
    const user = userEvent.setup();
    setDraftYear(2025);
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockCreateDynamic).toHaveBeenCalledWith({
      countryId: 'us',
      label: null,
      parameters: [
        {
          name: US_INCOME_ELASTICITY,
          values: [{ startDate: '2025-01-01', endDate: FOREVER, value: -0.1 }],
        },
      ],
    });
  });

  test('given model assumptions saved with Save in an earlier year then after a change of year Create new report uses them as they are', async () => {
    // Given: "Short-run" saved in a 2025 draft holds -0.1 from 2025 on.
    const user = userEvent.setup();
    const shortRunFrom2025 = savedDynamic({
      id: 'dy-new',
      label: 'Short-run',
      parameters: [
        {
          name: US_INCOME_ELASTICITY,
          values: [{ startDate: '2025-01-01', endDate: FOREVER, value: -0.1 }],
        },
      ],
    });
    mockCreateDynamic.mockImplementation(async () => {
      mockFindMineDynamics.mockResolvedValue([shortRunFrom2025]);
      return shortRunFrom2025;
    });
    // A draft whose reform changes nothing yet, so Save saves the assumptions alone.
    clearDraftReform();
    startDraftReform('us', 'manual');
    setDraftYear(2025);
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    setDraftSavedDynamic({ label: 'Short-run' });
    renderRunBar();
    await user.click(screen.getByRole('button', { name: 'Save assumptions' }));
    await waitFor(() => expect(getDraftReform()?.savedDynamic?.id).toBe('dy-new'));

    // When
    act(() => {
      addDraftProvision('us', EXEMPTION_CHANGE);
      setDraftYear(2026);
    });
    await user.click(await screen.findByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockUpdateDynamic).not.toHaveBeenCalled();
    expect(mockCreateDynamic).toHaveBeenCalledTimes(1);
    expect(mockRun.mock.calls[0][5].dynamicId).toBe(shortRunFrom2025.dynamicId);
  });

  test('given a name for the dynamics then Create new report saves them under it', async () => {
    // Given
    const user = userEvent.setup();
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    setDraftSavedDynamic({ label: 'Short-run' });
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockCreateDynamic).toHaveBeenCalledWith(expect.objectContaining({ label: 'Short-run' }));
  });

  test('given a saved dynamic with the same values then Create new report uses it and saves none', async () => {
    // Given
    const user = userEvent.setup();
    mockFindMineDynamics.mockResolvedValue([
      savedDynamic({
        parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
        dynamicId: REPLACEMENT_V2_DYNAMIC_ID,
      }),
    ]);
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockCreateDynamic).not.toHaveBeenCalled();
    expect(mockRun.mock.calls[0][5].dynamicId).toBe(REPLACEMENT_V2_DYNAMIC_ID);
  });

  test('given every dynamic parameter at current law then Create new report saves no dynamic and runs with none', async () => {
    // Given
    const user = userEvent.setup();
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, 0);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockCreateDynamic).not.toHaveBeenCalled();
    expect(mockUpdateDynamic).not.toHaveBeenCalled();
    expect(mockRun.mock.calls[0][5].dynamicId).toBeUndefined();
  });

  test('given a chosen saved dynamic with a changed value then Create new report saves the change to it', async () => {
    // Given: "Short-run elasticities" sets -0.05; the draft now sets -0.1.
    const user = userEvent.setup();
    mockFindMineDynamics.mockResolvedValue([savedDynamic()]);
    mockUpdateDynamic.mockResolvedValue(
      savedDynamic({
        parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
        dynamicId: REPLACEMENT_V2_DYNAMIC_ID,
      })
    );
    setDraftSavedDynamic({ id: SAVED_DYNAMIC_ROW_ID, label: 'Short-run elasticities' }, [
      { ...US_INCOME_ELASTICITY_SET, value: -0.05 },
    ]);
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockUpdateDynamic).toHaveBeenCalledWith(SAVED_DYNAMIC_ROW_ID, {
      label: 'Short-run elasticities',
      parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
    });
    expect(mockCreateDynamic).not.toHaveBeenCalled();
    expect(mockRun.mock.calls[0][5].dynamicId).toBe(REPLACEMENT_V2_DYNAMIC_ID);
  });

  test('given the dynamic cannot be saved then nothing runs and the bar says so', async () => {
    // Given
    const user = userEvent.setup();
    mockCreateDynamic.mockRejectedValue(new Error('Service unavailable'));
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    expect(
      await screen.findByText('Could not save the model assumptions. Try again.')
    ).toBeInTheDocument();
    expect(mockRun).not.toHaveBeenCalled();
  });

  test('given the dynamics category is still loading then the draft can be neither saved nor run', () => {
    // Given: a draft kept from before the switch may hold a dynamic
    // parameter among its changes, which a saved reform must not keep.
    mockModelAssumptions.loading = true;

    // When
    renderRunBar();

    // Then
    expect(screen.getByRole('button', { name: 'Save reform' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
  });
});
