import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import AssumptionsPanel from '@/components/flagship/reform/AssumptionsPanel';
import {
  clearDraftReform,
  getDraftReform,
  setDraftDynamicValue,
  startDraftReform,
  useDraftReform,
} from '@/libs/draftReform';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  US_INCOME_ELASTICITY,
  US_SUBSTITUTION_ELASTICITY,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { US_SEARCH_FILE } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import {
  OTHER_SAVED_DYNAMIC_ROW_ID,
  SAVED_DYNAMIC_ROW_ID,
  savedDynamic,
  UNNAMED_SAVED_DYNAMIC,
} from '@/tests/fixtures/api/savedDynamicMocks';
import {
  failedModelAssumptions,
  loadedUsModelAssumptions,
  loadingModelAssumptions,
  US_INCOME_ELASTICITY_SET,
} from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** The model assumptions category: loaded unless a test says it failed or is loading. */
const mockModelAssumptions = vi.hoisted(() => ({ failed: false, loading: false }));
vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () =>
    mockModelAssumptions.failed
      ? failedModelAssumptions()
      : mockModelAssumptions.loading
        ? loadingModelAssumptions()
        : loadedUsModelAssumptions(),
}));

const mockFindMine = vi.fn();
vi.mock('@/api/savedDynamicStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedDynamicStore')>()),
  getSavedDynamicStore: () => ({ findMine: mockFindMine, create: vi.fn(), update: vi.fn() }),
}));

const INCOME_ELASTICITY_LABEL = 'Income elasticity of labor supply';

/** "Short-run elasticities" as the store lists it: the income elasticity at -0.05. */
const SHORT_RUN = savedDynamic();

/** The panel as Build shows it, on the draft in hand. */
function PanelHarness() {
  const draft = useDraftReform();
  return draft ? <AssumptionsPanel draft={draft} /> : null;
}

function renderPanel() {
  render(
    <QueryClientProvider client={testQueryClient()}>
      <PanelHarness />
    </QueryClientProvider>
  );
  return screen.getByRole('region', { name: 'Model assumptions' });
}

/** Opens "Load saved assumptions" and answers its list, once loaded. */
async function openSavedList(panel: HTMLElement) {
  const user = userEvent.setup();
  await user.click(within(panel).getByRole('button', { name: 'Load saved assumptions' }));
  const list = await screen.findByRole('list', { name: 'Saved assumptions' });
  return { user, list };
}

describe('AssumptionsPanel', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    mockModelAssumptions.failed = false;
    mockModelAssumptions.loading = false;
    localStorage.clear();
    clearDraftReform();
    // The model catalog, and the policy search the shared table reads beside the assumptions.
    stubPublicApiFetch({ '/v2/parameters/search-file': () => jsonResponse(US_SEARCH_FILE) });
    await seedV2ModelCatalog();
    mockFindMine.mockResolvedValue([SHORT_RUN, UNNAMED_SAVED_DYNAMIC]);
    startDraftReform('us', 'manual');
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given saved assumptions then Load saved lists them by name', async () => {
    // Given
    const panel = renderPanel();

    // When
    const { list } = await openSavedList(panel);

    // Then
    expect(
      within(list).getByRole('button', { name: 'Short-run elasticities' })
    ).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: 'Untitled assumptions' })).toBeInTheDocument();
    expect(mockFindMine).toHaveBeenCalledWith('us');
  });

  test('given archived saved assumptions then Load saved leaves them out', async () => {
    // Given
    mockFindMine.mockResolvedValue([
      SHORT_RUN,
      savedDynamic({
        id: OTHER_SAVED_DYNAMIC_ROW_ID,
        label: 'Put away elasticities',
        archived: true,
      }),
    ]);
    const panel = renderPanel();

    // When
    const { list } = await openSavedList(panel);

    // Then
    expect(
      within(list).getByRole('button', { name: 'Short-run elasticities' })
    ).toBeInTheDocument();
    expect(
      within(list).queryByRole('button', { name: 'Put away elasticities' })
    ).not.toBeInTheDocument();
  });

  test('given only archived saved assumptions then Load saved says none are saved yet, as if there were none', async () => {
    // Given
    mockFindMine.mockResolvedValue([savedDynamic({ archived: true })]);
    const panel = renderPanel();
    const user = userEvent.setup();

    // When
    await user.click(within(panel).getByRole('button', { name: 'Load saved assumptions' }));

    // Then
    expect(
      await screen.findByText(
        'No saved assumptions yet. Save saves the ones set here under their name.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/archived/i)).not.toBeInTheDocument();
  });

  test('given no values set then loading saved assumptions puts their values and name in the draft', async () => {
    // Given
    const panel = renderPanel();
    const { user, list } = await openSavedList(panel);

    // When
    await user.click(within(list).getByRole('button', { name: 'Short-run elasticities' }));

    // Then
    await waitFor(() =>
      expect(getDraftReform()?.dynamics).toEqual([
        expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.05 }),
      ])
    );
    expect(getDraftReform()?.savedDynamic).toEqual({
      id: SAVED_DYNAMIC_ROW_ID,
      label: 'Short-run elasticities',
    });
    expect(await within(panel).findByText(INCOME_ELASTICITY_LABEL)).toBeInTheDocument();
  });

  test('given values set that are not saved then loading saved assumptions asks first, and keeping them changes nothing', async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    const panel = renderPanel();
    const { user, list } = await openSavedList(panel);

    // When
    await user.click(within(list).getByRole('button', { name: 'Untitled assumptions' }));
    const question = await within(panel).findByRole('alert');
    await user.click(within(question).getByRole('button', { name: 'Keep these values' }));

    // Then
    expect(getDraftReform()?.dynamics).toEqual([
      expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.1 }),
    ]);
    expect(getDraftReform()?.savedDynamic).toBeUndefined();
    expect(within(panel).queryByRole('alert')).toBeNull();
  });

  test('given values set that only an archived saved dynamic holds then loading saved assumptions asks first', async () => {
    // Given: only the archived "Short-run elasticities" holds the income elasticity at -0.05
    mockFindMine.mockResolvedValue([{ ...SHORT_RUN, archived: true }, UNNAMED_SAVED_DYNAMIC]);
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.05);
    const panel = renderPanel();
    const { user, list } = await openSavedList(panel);

    // When
    await user.click(within(list).getByRole('button', { name: 'Untitled assumptions' }));

    // Then
    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'The values set here are not saved.'
    );
    expect(getDraftReform()?.dynamics).toEqual([
      expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.05 }),
    ]);
  });

  test('given values set that are not saved then replacing them with saved assumptions puts theirs in', async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    const panel = renderPanel();
    const { user, list } = await openSavedList(panel);

    // When
    await user.click(within(list).getByRole('button', { name: 'Untitled assumptions' }));
    const question = await within(panel).findByRole('alert');
    await user.click(within(question).getByRole('button', { name: 'Replace values' }));

    // Then: the unnamed saved assumptions set only the substitution elasticity.
    await waitFor(() =>
      expect(getDraftReform()?.dynamics).toEqual([
        expect.objectContaining({ path: US_SUBSTITUTION_ELASTICITY, value: 0.25 }),
      ])
    );
    expect(getDraftReform()?.savedDynamic).toEqual({ id: OTHER_SAVED_DYNAMIC_ROW_ID, label: '' });
  });

  test('given the panel then its Model assumptions heading has its resting background as a class, so its hover background shows (found by E9 · 3)', () => {
    // When
    const panel = renderPanel();

    // Then
    const heading = within(panel).getByRole('button', { name: /^Collapse model assumptions/ });
    // An inline background would override the hover class.
    expect(heading).toHaveClass('tw:bg-transparent', 'tw:hover:bg-gray-100');
    expect(heading.style.background).toBe('');
  });

  test('given the panel collapsed and values set that are not saved then loading saved assumptions still asks first', async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    const panel = renderPanel();
    await userEvent
      .setup()
      .click(within(panel).getByRole('button', { name: /^Collapse model assumptions/ }));
    const { user, list } = await openSavedList(panel);

    // When
    await user.click(within(list).getByRole('button', { name: 'Untitled assumptions' }));

    // Then
    const question = await within(panel).findByRole('alert');
    expect(within(question).getByRole('button', { name: 'Replace values' })).toBeInTheDocument();
    expect(getDraftReform()?.dynamics).toEqual([
      expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.1 }),
    ]);
  });

  test("given a name typed in the panel's header then the draft's assumptions take it", async () => {
    // Given
    const user = userEvent.setup();
    const panel = renderPanel();

    // When
    await user.click(within(panel).getByRole('button', { name: 'Rename the assumptions' }));
    await user.type(within(panel).getByRole('textbox', { name: 'Assumptions name' }), 'CBO');

    // Then
    expect(getDraftReform()?.savedDynamic).toEqual({ label: 'CBO' });
  });

  test("given model assumptions while the category loads then the placeholder table is headed as the assumptions' table", () => {
    // Given
    mockModelAssumptions.loading = true;
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);

    // When
    const panel = renderPanel();

    // Then
    const placeholder = within(panel).getByRole('status', { name: 'Loading parameters' });
    expect(within(placeholder).getByText('Assumption')).toBeInTheDocument();
    expect(within(placeholder).getByText('Default assumption')).toBeInTheDocument();
    expect(within(placeholder).queryByText('Current law')).not.toBeInTheDocument();
  });

  test('given the category failed to load then the panel says so', () => {
    // Given
    mockModelAssumptions.failed = true;

    // When
    const panel = renderPanel();

    // Then
    expect(within(panel).getByText('Could not load the model assumptions')).toBeInTheDocument();
  });
});
