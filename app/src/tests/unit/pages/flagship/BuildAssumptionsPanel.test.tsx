import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import {
  addDraftProvision,
  clearDraftReform,
  getDraftReform,
  loadProvisionsIntoDraft,
  setDraftDynamicValue,
  startDraftReform,
} from '@/libs/draftReform';
import { requestAssumptionsPanel } from '@/libs/flagship/assumptionsPanelRequest';
import { clearProvisionFocus, focusProvision } from '@/libs/flagship/draftEditorFocus';
import BuildPage from '@/pages/flagship/Build.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  dynamicParametersBody,
  US_DYNAMIC_PARAMETERS_RESULT,
  US_INCOME_ELASTICITY,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  STANDARD_DEDUCTION_SINGLE,
  US_SEARCH_FILE,
} from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { PageWithCatalogVersion } from '@/tests/fixtures/contexts/pageCatalogVersionMocks';
import { US_INCOME_ELASTICITY_SET } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import type { Reform } from '@/types/ingredients/Reform';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** The saved reforms Build offers as the comparison: none. */
const mockFindMine = vi.fn(async (): Promise<Reform[]> => []);
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ findMine: mockFindMine }),
}));

/** Saved assumptions: none. */
vi.mock('@/api/savedDynamicStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedDynamicStore')>()),
  getSavedDynamicStore: () => ({ findMine: async () => [], create: vi.fn(), update: vi.fn() }),
}));

const INCOME_ELASTICITY_LABEL = 'Income elasticity of labor supply';

/** A reform change at current law: the reform part of the draft, untouched by the panel. */
const SINGLE_DEDUCTION = {
  path: STANDARD_DEDUCTION_SINGLE,
  breadcrumb: 'IRS → Standard deduction → Single',
  unit: 'currency-USD',
  baselineValue: 15000,
  value: 15000,
};

function renderPage() {
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <PageWithCatalogVersion>
        <BuildPage />
      </PageWithCatalogVersion>
    </QueryClientProvider>
  );
}

function stubCatalog() {
  return stubPublicApiFetch({
    '/v2/parameters/search-file': () => jsonResponse(US_SEARCH_FILE),
    '/v2/model-catalog/parameters': (url) =>
      jsonResponse({
        status: 'ok',
        message: null,
        result: catalogParametersResult(url.searchParams.getAll('name')),
      }),
    '/v2/model-catalog/dynamic-parameters': () =>
      jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
  });
}

/** The run bar's button that opens the assumptions panel. */
const addAssumptionsButton = () => screen.queryByRole('button', { name: 'Add model assumptions' });

async function openPanel() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Add model assumptions' }));
  const panel = await screen.findByRole('region', { name: 'Model assumptions' });
  return { user, panel };
}

describe('BuildPage assumptions panel with v3 on the v2 routes', () => {
  beforeEach(async () => {
    localStorage.clear();
    clearDraftReform();
    // A pick in an earlier test asks the table to open its row: not here.
    clearProvisionFocus();
    stubCatalog();
    await seedV2ModelCatalog();
    startDraftReform('us', 'manual');
    addDraftProvision('us', SINGLE_DEDUCTION);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given a draft with no model assumptions then the bar offers to add them and no panel shows', async () => {
    // When
    renderPage();

    // Then
    expect(
      await screen.findByRole('button', { name: 'Add model assumptions' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Model assumptions' })).not.toBeInTheDocument();
  });

  test("given Add model assumptions pressed then the panel opens with the reform's table, its rows called assumptions, and the button leaves the bar", async () => {
    // Given
    renderPage();

    // When
    const { panel } = await openPanel();

    // Then
    expect(within(panel).getByText('Assumption')).toBeInTheDocument();
    expect(
      await within(panel).findByRole('combobox', { name: 'Search model assumptions' })
    ).toBeInTheDocument();
    expect(
      within(panel).getByRole('button', { name: 'Browse the model assumptions tree' })
    ).toBeInTheDocument();
    // A policy filter has nothing to filter among assumptions.
    expect(
      within(panel).queryByRole('checkbox', { name: 'Include contributed parameters' })
    ).not.toBeInTheDocument();
    expect(addAssumptionsButton()).not.toBeInTheDocument();
  });

  test("given an assumption picked in the panel's search then it joins the draft's model assumptions at current law, not the reform", async () => {
    // Given
    renderPage();
    const { user, panel } = await openPanel();

    // When
    await user.type(
      await within(panel).findByRole('combobox', { name: 'Search model assumptions' }),
      'income elasticity'
    );
    await user.click(await within(panel).findByRole('option', { name: /Income elasticity/ }));

    // Then
    await waitFor(() =>
      expect(getDraftReform()?.dynamics).toEqual([
        expect.objectContaining({ path: US_INCOME_ELASTICITY, value: 0 }),
      ])
    );
    expect(getDraftReform()?.provisions.map((provision) => provision.path)).toEqual([
      STANDARD_DEDUCTION_SINGLE,
    ]);
    expect(await within(panel).findByText(INCOME_ELASTICITY_LABEL)).toBeInTheDocument();
  });

  test("given a draft with model assumptions then the panel shows them on arrival and the bar's button does not", async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);

    // When
    renderPage();

    // Then
    const panel = await screen.findByRole('region', { name: 'Model assumptions' });
    expect(await within(panel).findByText(INCOME_ELASTICITY_LABEL)).toBeInTheDocument();
    expect(addAssumptionsButton()).not.toBeInTheDocument();
  });

  test("given a new value typed in an assumption's row then the draft's model assumption takes it from the report year", async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    const user = userEvent.setup();
    renderPage();
    const panel = await screen.findByRole('region', { name: 'Model assumptions' });
    const input = await within(panel).findByRole('spinbutton', {
      name: `New value for ${INCOME_ELASTICITY_LABEL}`,
    });

    // When
    await user.clear(input);
    await user.type(input, '-20');
    await user.tab();

    // Then: a rate typed as a percentage.
    await waitFor(() =>
      expect(getDraftReform()?.dynamics?.[0]?.intervals).toEqual([
        { startDate: `${CURRENT_YEAR}-01-01`, endDate: FOREVER, value: -0.2 },
      ])
    );
    expect(getDraftReform()?.provisions).toHaveLength(1);
  });

  test('given an assumption removed then it leaves the draft and the empty panel stays open', async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    const user = userEvent.setup();
    renderPage();
    const panel = await screen.findByRole('region', { name: 'Model assumptions' });

    // When
    await user.click(
      await within(panel).findByRole('button', { name: `Remove ${INCOME_ELASTICITY_LABEL}` })
    );

    // Then
    await waitFor(() => expect(getDraftReform()?.dynamics ?? []).toEqual([]));
    expect(screen.getByRole('region', { name: 'Model assumptions' })).toBeInTheDocument();
    expect(getDraftReform()?.provisions).toHaveLength(1);
  });

  test('given model assumptions then their section has the title, name and layout of the reform, in its own words', async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);

    // When
    renderPage();

    // Then
    const assumptions = await screen.findByRole('region', { name: 'Model assumptions' });
    const reform = screen.getByRole('region', { name: 'Reform' });
    /** The section's frame and its whole header, less the words in them. */
    const layoutOf = (section: HTMLElement) => {
      const header = within(section)
        .getByRole('heading')
        .closest('header')!
        .cloneNode(true) as HTMLElement;
      for (const element of [header, ...header.querySelectorAll('*')]) {
        element.removeAttribute('id');
        element.removeAttribute('aria-label');
        element.removeAttribute('title');
        for (const node of [...element.childNodes]) {
          if (node.nodeType === Node.TEXT_NODE) {
            node.remove();
          }
        }
      }
      return [section.tagName, section.className, section.getAttribute('style'), header.outerHTML];
    };
    expect(layoutOf(assumptions)).toEqual(layoutOf(reform));
    expect(within(assumptions).getByRole('heading')).toHaveTextContent(/^Model assumptions:$/);
    expect(
      within(assumptions).getByRole('button', { name: 'Rename the assumptions' })
    ).toHaveTextContent(/^Untitled assumptions$/);
    // As in the reform's header, nothing else describes what the section holds.
    expect(within(assumptions).queryByText(/changed/)).not.toBeInTheDocument();
  });

  test('given the reform and the assumptions hidden then a parameter that joins the reform shows only the reform', async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('combobox', { name: 'Search parameters' });
    await user.click(await screen.findByRole('button', { name: 'Collapse model assumptions' }));
    await user.click(screen.getByRole('button', { name: 'Collapse reform' }));

    // When: as a pick does, once its parameter has loaded.
    act(() => focusProvision(STANDARD_DEDUCTION_SINGLE));

    // Then
    expect(screen.getByRole('button', { name: 'Collapse reform' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expand model assumptions' })).toBeInTheDocument();
  });

  test('given the assumptions hidden and another draft holding some arrives then they show', async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Collapse model assumptions' }));
    expect(screen.queryByText(INCOME_ELASTICITY_LABEL)).not.toBeInTheDocument();

    // When: another tab writes a draft, started a minute later.
    const later = Date.now() + 60_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    act(() => {
      loadProvisionsIntoDraft('us', [SINGLE_DEDUCTION], {
        dynamics: [{ ...US_INCOME_ELASTICITY_SET, value: -0.2 }],
      });
    });
    clock.mockRestore();

    // Then
    expect(await screen.findByText(INCOME_ELASTICITY_LABEL)).toBeInTheDocument();
  });

  test('given the panel collapsed then its table hides and its name stays', async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    const user = userEvent.setup();
    renderPage();
    const panel = await screen.findByRole('region', { name: 'Model assumptions' });
    await within(panel).findByText(INCOME_ELASTICITY_LABEL);

    // When
    await user.click(within(panel).getByRole('button', { name: /^Collapse model assumptions/ }));

    // Then
    expect(within(panel).queryByText(INCOME_ELASTICITY_LABEL)).not.toBeInTheDocument();
    expect(
      within(panel).getByRole('button', { name: 'Rename the assumptions' })
    ).toBeInTheDocument();
    expect(
      within(panel).getByRole('button', { name: /^Expand model assumptions/ })
    ).toHaveAttribute('aria-expanded', 'false');
  });

  test("given the model assumptions tree opened then it shows the category's folders", async () => {
    // Given
    renderPage();
    const { user, panel } = await openPanel();

    // When
    await user.click(
      await within(panel).findByRole('button', { name: 'Browse the model assumptions tree' })
    );

    // Then
    const tree = await within(panel).findByRole('region', {
      name: 'Browse the model assumptions tree',
    });
    expect(within(tree).getAllByRole('button', { name: /Simulation/ }).length).toBeGreaterThan(0);
    // The button that opened the tree now closes it, as in Build's policy tree.
    expect(
      within(panel).getByRole('button', { name: 'Close the model assumptions tree' })
    ).toHaveAttribute('aria-expanded', 'true');
  });

  test('given a folder of the model assumptions tree then the X beside its breadcrumb closes the tree', async () => {
    // Given
    renderPage();
    const { user, panel } = await openPanel();
    await user.click(
      await within(panel).findByRole('button', { name: 'Browse the model assumptions tree' })
    );
    const tree = await within(panel).findByRole('region', {
      name: 'Browse the model assumptions tree',
    });
    await user.click(within(tree).getAllByRole('button', { name: /Simulation/ })[0]);

    // When
    await user.click(
      within(tree).getByRole('button', { name: 'Close the model assumptions tree' })
    );

    // Then
    expect(tree).not.toBeInTheDocument();
    expect(
      within(panel).getByRole('button', { name: 'Browse the model assumptions tree' })
    ).toHaveAttribute('aria-expanded', 'false');
  });

  test('given the panel opened and the draft discarded then the next draft starts with no panel', async () => {
    // Given
    renderPage();
    const { user } = await openPanel();
    await user.click(screen.getByRole('button', { name: 'Discard' }));

    // When: a new draft, started a minute later.
    const later = Date.now() + 60_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    act(() => {
      startDraftReform('us', 'manual');
      addDraftProvision('us', SINGLE_DEDUCTION);
    });
    clock.mockRestore();

    // Then
    expect(
      await screen.findByRole('button', { name: 'Add model assumptions' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Model assumptions' })).not.toBeInTheDocument();
  });

  test('given the panel shown and the draft replaced by one holding model assumptions then removing its last keeps the panel open', async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('region', { name: 'Model assumptions' });

    // When: another tab writes a draft, started a minute later, holding an assumption; it is removed.
    const later = Date.now() + 60_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    act(() => {
      loadProvisionsIntoDraft('us', [SINGLE_DEDUCTION], {
        dynamics: [{ ...US_INCOME_ELASTICITY_SET, value: -0.2 }],
      });
    });
    clock.mockRestore();
    const panel = screen.getByRole('region', { name: 'Model assumptions' });
    await user.click(
      await within(panel).findByRole('button', { name: `Remove ${INCOME_ELASTICITY_LABEL}` })
    );

    // Then
    await waitFor(() => expect(getDraftReform()?.dynamics ?? []).toEqual([]));
    expect(screen.getByRole('region', { name: 'Model assumptions' })).toBeInTheDocument();
  });

  test('given an assumption picked and the panel collapsed then expanding it leaves its row closed', async () => {
    // Given: the pick opens its row.
    renderPage();
    const { user, panel } = await openPanel();
    await user.type(
      await within(panel).findByRole('combobox', { name: 'Search model assumptions' }),
      'income elasticity'
    );
    await user.click(await within(panel).findByRole('option', { name: /Income elasticity/ }));
    await within(panel).findByRole('button', { name: `Close ${INCOME_ELASTICITY_LABEL}` });

    // When
    await user.click(within(panel).getByRole('button', { name: 'Collapse model assumptions' }));
    await user.click(within(panel).getByRole('button', { name: 'Expand model assumptions' }));

    // Then
    expect(
      await within(panel).findByRole('button', { name: `Open ${INCOME_ELASTICITY_LABEL}` })
    ).toBeInTheDocument();
    expect(
      within(panel).queryByRole('button', { name: `Close ${INCOME_ELASTICITY_LABEL}` })
    ).not.toBeInTheDocument();
  });

  test("given a report's request to add model assumptions then Build opens with the panel and its search focused", async () => {
    // Given
    requestAssumptionsPanel();

    // When
    renderPage();

    // Then
    const panel = await screen.findByRole('region', { name: 'Model assumptions' });
    await waitFor(() =>
      expect(
        within(panel).getByRole('combobox', { name: 'Search model assumptions' })
      ).toHaveFocus()
    );
    expect(addAssumptionsButton()).not.toBeInTheDocument();
  });

  test('given the panel opened with no model assumptions then its search asks for a first one, not another', async () => {
    // Given
    renderPage();

    // When
    const { panel } = await openPanel();

    // Then
    expect(
      await within(panel).findByRole('combobox', { name: 'Search model assumptions' })
    ).toHaveAttribute(
      'placeholder',
      'Add a model assumption — search by name, e.g. income elasticity'
    );
  });

  test("given an assumption's row opened then its chart calls the value the reader's assumption, not their reform", async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    const user = userEvent.setup();
    renderPage();
    const panel = await screen.findByRole('region', { name: 'Model assumptions' });

    // When
    await user.click(
      await within(panel).findByRole('button', { name: `Open ${INCOME_ELASTICITY_LABEL}` })
    );

    await user.click(
      await within(panel).findByRole('button', { name: 'Show assumptions over time' })
    );

    // Then
    const legend = within(panel).getByLabelText('Legend');
    expect(within(legend).getByText('Your assumption')).toBeInTheDocument();
    expect(within(panel).queryByText('Your reform')).not.toBeInTheDocument();
  });

  test("given model assumptions then the panel's table calls the model's own values the default value", async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);

    // When
    renderPage();

    // Then
    const panel = await screen.findByRole('region', { name: 'Model assumptions' });
    expect(await within(panel).findByText('Default value')).toBeInTheDocument();
    expect(within(panel).queryByText('Current law')).not.toBeInTheDocument();
  });

  test("given an assumption's row opened then its details call the model's own value the default value, and reset to it", async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    const user = userEvent.setup();
    renderPage();
    const panel = await screen.findByRole('region', { name: 'Model assumptions' });

    // When
    await user.click(
      await within(panel).findByRole('button', { name: `Open ${INCOME_ELASTICITY_LABEL}` })
    );

    // Then: the table's headings and the details' own.
    expect(
      await within(panel).findByRole('button', { name: /Reset to default value/ })
    ).toBeInTheDocument();
    expect(within(panel).getAllByRole('columnheader', { name: 'Default value' })).toHaveLength(2);
    expect(within(panel).queryByText(/current law/i)).not.toBeInTheDocument();
  });

  test("given an assumption's row opened then its chart is called assumptions over time, and its key names the default value", async () => {
    // Given
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    const user = userEvent.setup();
    renderPage();
    const panel = await screen.findByRole('region', { name: 'Model assumptions' });
    await user.click(
      await within(panel).findByRole('button', { name: `Open ${INCOME_ELASTICITY_LABEL}` })
    );

    // When
    await user.click(
      await within(panel).findByRole('button', { name: 'Show assumptions over time' })
    );

    // Then
    const legend = within(panel).getByLabelText('Legend');
    expect(within(legend).getByText('Default value')).toBeInTheDocument();
    expect(within(legend).queryByText('Current law')).not.toBeInTheDocument();
    expect(within(panel).queryByText(/historic values/i)).not.toBeInTheDocument();
  });

  test("given a parameter picked before the report then the report's request puts the cursor in the panel's search, not in that parameter's value", async () => {
    // Given: the pick, made in Build before the report ran, still asks the reform table to open its row.
    focusProvision(STANDARD_DEDUCTION_SINGLE);
    requestAssumptionsPanel();

    // When
    renderPage();

    // Then: once the reform's row is in, the search still has the cursor.
    const panel = await screen.findByRole('region', { name: 'Model assumptions' });
    expect(await screen.findByText('Standard deduction amount')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        within(panel).getByRole('combobox', { name: 'Search model assumptions' })
      ).toHaveFocus()
    );
  });
});
