import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, userEvent, within } from '@test-utils';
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
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { US_SEARCH_FILE } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { savedDynamic } from '@/tests/fixtures/api/savedDynamicMocks';
import { PageWithCatalogVersion } from '@/tests/fixtures/contexts/pageCatalogVersionMocks';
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

/** The panel as Build shows it, on the draft in hand. */
function PanelHarness() {
  const draft = useDraftReform();
  return draft ? <AssumptionsPanel draft={draft} /> : null;
}

function renderPanel() {
  render(
    <QueryClientProvider client={testQueryClient()}>
      <PageWithCatalogVersion>
        <PanelHarness />
      </PageWithCatalogVersion>
    </QueryClientProvider>
  );
  return screen.getByRole('region', { name: 'Model assumptions' });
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
    mockFindMine.mockResolvedValue([savedDynamic()]);
    startDraftReform('us', 'manual');
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given saved assumptions then the header holds only its arrow and its name, and they are not read', () => {
    // When
    const panel = renderPanel();

    // Then
    const header = within(panel).getByRole('heading').closest('header')!;
    expect(
      within(header)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label'))
    ).toEqual(['Collapse model assumptions', 'Rename the assumptions']);
    expect(mockFindMine).not.toHaveBeenCalled();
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
    expect(within(placeholder).getByText('Default value')).toBeInTheDocument();
    expect(within(placeholder).queryByText('Current law')).not.toBeInTheDocument();
  });

  test('given model assumptions that load then their placeholder has the frame and headings of their table, with the search under it', () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    const frameOf = (panel: HTMLElement) => {
      const rows = within(panel).getByRole('table');
      // The rows' own container, then the white box they sit in.
      const box = rows.parentElement!.parentElement!;
      const { border, borderRadius, background } = box.style;
      return {
        headings: within(rows).getAllByRole('row')[0].outerHTML,
        box: { border, borderRadius, background },
        searchUnderIt: box.nextElementSibling !== null,
      };
    };

    // When
    mockModelAssumptions.loading = true;
    const placeholder = frameOf(renderPanel());
    cleanup();
    mockModelAssumptions.loading = false;
    const table = frameOf(renderPanel());

    // Then
    expect(placeholder).toEqual(table);
    expect(table.box.border).not.toBe('');
    expect(table.searchUnderIt).toBe(true);
  });

  test("given the panel collapsed while the category loads then it says so, as the reform's does", async () => {
    // Given
    mockModelAssumptions.loading = true;
    const panel = renderPanel();

    // When
    await userEvent
      .setup()
      .click(within(panel).getByRole('button', { name: 'Collapse model assumptions' }));

    // Then
    expect(within(panel).getByRole('status', { name: 'Loading parameters' })).toBeInTheDocument();
  });

  test('given the category failed to load then the panel says so', () => {
    // Given
    mockModelAssumptions.failed = true;

    // When
    const panel = renderPanel();

    // Then
    expect(within(panel).getByText('Could not load the model assumptions')).toBeInTheDocument();
  });

  test('given the category failed to load and the panel collapsed then it still says so', async () => {
    // Given
    mockModelAssumptions.failed = true;
    const panel = renderPanel();

    // When
    await userEvent
      .setup()
      .click(within(panel).getByRole('button', { name: 'Collapse model assumptions' }));

    // Then
    expect(within(panel).getByText('Could not load the model assumptions')).toBeInTheDocument();
  });
});
