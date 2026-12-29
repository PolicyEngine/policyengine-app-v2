import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CountryProvider } from '@/contexts/CountryContext';
import {
  addDraftProvision,
  clearDraftReform,
  getDraftReform,
  setDraftBaseline,
  setDraftHousehold,
  startDraftReform,
} from '@/libs/draftReform';
import { growthIndexPaths } from '@/libs/flagship/uprating';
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
  catalogVariablesEnvelope,
  VARIABLES_PATH,
} from '@/tests/fixtures/api/publicApi/catalogVariablesMocks';
import {
  modelCatalogEnvelope,
  US_MODEL_CATALOG_WITH_SPM,
} from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  CTC_FIRST_BRACKET_AMOUNT,
  STANDARD_DEDUCTION_JOINT,
  STANDARD_DEDUCTION_SINGLE,
  US_SEARCH_FILE,
} from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { US_INCOME_ELASTICITY_SET } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { PICKED_FAMILY } from '@/tests/fixtures/libs/draftReformHouseholdMocks';
import type { Reform } from '@/types/ingredients/Reform';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** The saved reforms Build offers as the comparison; none unless a test names them. */
const mockFindMine = vi.fn(async (): Promise<Reform[]> => []);
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ findMine: mockFindMine }),
}));

const SEARCH_FILE_PATH = '/v2/parameters/search-file';
const PARAMETERS_PATH = '/v2/model-catalog/parameters';

const SINGLE_DEDUCTION = {
  path: STANDARD_DEDUCTION_SINGLE,
  breadcrumb: 'IRS → Standard deduction → Single',
  unit: 'currency-USD',
  baselineValue: 15000,
  value: 15000,
};

/** The empty page's second choice. */
const CURRENT_LAW_CHOICE = { name: 'Create a report of current law' };

function renderPage() {
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <BuildPage />
    </QueryClientProvider>
  );
}

function stubCatalog(
  searchFile: () => Response | Promise<Response> = () => jsonResponse(US_SEARCH_FILE),
  otherRoutes: Parameters<typeof stubPublicApiFetch>[0] = {}
) {
  return stubPublicApiFetch({
    ...otherRoutes,
    [SEARCH_FILE_PATH]: searchFile,
    [PARAMETERS_PATH]: (url) =>
      jsonResponse({
        status: 'ok',
        message: null,
        result: catalogParametersResult(url.searchParams.getAll('name')),
      }),
  });
}

describe('BuildPage with v3 on the v2 routes', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given a draft then it waits for its parameters: its own at once, its groups once the search file names them', async () => {
    // Given
    const fetchStub = stubCatalog();
    await seedV2ModelCatalog();
    startDraftReform('us', 'manual');
    addDraftProvision('us', SINGLE_DEDUCTION);

    // When
    renderPage();

    // Then
    expect(screen.getAllByRole('status', { name: 'Loading parameters' })).toHaveLength(1);
    await waitFor(() =>
      expect(screen.queryByRole('status', { name: 'Loading parameters' })).not.toBeInTheDocument()
    );
    const requestedNames = requestsTo(fetchStub, PARAMETERS_PATH).map((url) =>
      url.searchParams.getAll('name').sort()
    );
    // While the search file downloads, the draft's own parameters and the
    // growth indexes load; the breakdown's other member follows the file.
    expect(requestedNames).toEqual([
      [STANDARD_DEDUCTION_SINGLE, ...growthIndexPaths('us')].sort(),
      [STANDARD_DEDUCTION_JOINT],
    ]);
    expect(requestsTo(fetchStub, SEARCH_FILE_PATH)).toHaveLength(1);
    expect(screen.getByRole('combobox', { name: 'Search parameters' })).toBeInTheDocument();
  });

  test("given the draft's parameters still loading then its Save buttons wait for current law", async () => {
    // Given: a changed value, which saving compares with current law.
    let releaseParameters: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      releaseParameters = resolve;
    });
    stubPublicApiFetch({
      [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE),
      [PARAMETERS_PATH]: async (url) => {
        await held;
        return jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        });
      },
    });
    await seedV2ModelCatalog();
    startDraftReform('us', 'manual');
    addDraftProvision('us', { ...SINGLE_DEDUCTION, value: 20000 });
    const saveButtons = () => [
      screen.getByRole('button', { name: 'Save reform' }),
      screen.getByRole('button', { name: 'Create new report' }),
    ];

    // When
    renderPage();

    // Then
    expect(screen.getAllByRole('status', { name: 'Loading parameters' })).toHaveLength(1);
    for (const button of saveButtons()) {
      expect(button).toBeDisabled();
    }
    releaseParameters();
    await waitFor(() =>
      expect(screen.queryByRole('status', { name: 'Loading parameters' })).not.toBeInTheDocument()
    );
    for (const button of saveButtons()) {
      expect(button).toBeEnabled();
    }
  });

  test('given the empty page then "Create a report of current law" opens a draft on a new household, with no parameters, ready to run', async () => {
    // Given
    const user = userEvent.setup();
    stubCatalog(undefined, {
      // A new US household names SPM settings, which this catalog's model takes.
      '/v2/model-catalog': () => jsonResponse(modelCatalogEnvelope(US_MODEL_CATALOG_WITH_SPM)),
      [VARIABLES_PATH]: () => jsonResponse(catalogVariablesEnvelope()),
    });
    await seedV2ModelCatalog();
    renderPage();

    // When
    await user.click(await screen.findByRole('button', CURRENT_LAW_CHOICE));

    // Then
    expect(getDraftReform()).toMatchObject({
      countryId: 'us',
      source: 'manual',
      provisions: [],
      population: { scope: 'household', householdName: '' },
    });
    expect(screen.getByRole('button', { name: 'Population: A new household' })).toBeInTheDocument();
    expect(screen.queryByRole('button', CURRENT_LAW_CHOICE)).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Create current-law report' })).toBeEnabled()
    );
  });

  test('given the UK then the same choice opens a draft on a new household', async () => {
    // Given
    const user = userEvent.setup();
    stubCatalog();
    await seedV2ModelCatalog('uk');
    render(
      <QueryClientProvider client={testQueryClient()}>
        <CountryProvider value="uk">
          <BuildPage />
        </CountryProvider>
      </QueryClientProvider>
    );

    // When
    await user.click(await screen.findByRole('button', CURRENT_LAW_CHOICE));

    // Then
    expect(getDraftReform()).toMatchObject({
      countryId: 'uk',
      provisions: [],
      population: { scope: 'household', householdName: '' },
    });
  });

  test("given another tab set this country's draft aside then the choice brings that draft back as it was", async () => {
    // Given
    const user = userEvent.setup();
    stubCatalog();
    await seedV2ModelCatalog();
    addDraftProvision('us', { ...SINGLE_DEDUCTION, value: 20000 });
    setDraftHousehold('us', { ...PICKED_FAMILY, name: 'My family' });
    const waitingDraft = getDraftReform();
    renderPage();
    act(() => {
      addDraftProvision('uk', { ...SINGLE_DEDUCTION, path: 'gov.hmrc.child_benefit.amount' });
    });

    // When
    await user.click(await screen.findByRole('button', CURRENT_LAW_CHOICE));

    // Then
    expect(getDraftReform()).toEqual(waitingDraft);
  });

  test('given a parameter that could not load then the choice takes its message off the page', async () => {
    // Given
    const user = userEvent.setup();
    stubPublicApiFetch({
      [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE),
      [PARAMETERS_PATH]: () => jsonResponse({ status: 'error', message: 'Unavailable' }, 503),
    });
    await seedV2ModelCatalog();
    renderPage();
    await user.type(
      await screen.findByRole('combobox', { name: 'Search parameters' }),
      'standard deduction'
    );
    await user.click((await screen.findAllByRole('option'))[0]);
    expect(await screen.findByText(/Could not load that parameter/)).toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', CURRENT_LAW_CHOICE));

    // Then
    expect(getDraftReform()?.population.scope).toBe('household');
    expect(screen.queryByText(/Could not load that parameter/)).not.toBeInTheDocument();
  });

  test('given the search file has not arrived then the page keeps its loading state, with no time limit', async () => {
    stubCatalog(() => new Promise<Response>(() => {}));
    await seedV2ModelCatalog();
    startDraftReform('us', 'manual');
    addDraftProvision('us', SINGLE_DEDUCTION);

    renderPage();

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getAllByRole('status', { name: 'Loading parameters' })).toHaveLength(1);
  });

  test('given a picked parameter is still loading then the page says so until it joins the draft', async () => {
    // Given: the picked parameter's values arrive only once released
    const user = userEvent.setup();
    let releasePick: () => void = () => {};
    const pickAnswered = new Promise<void>((resolve) => {
      releasePick = resolve;
    });
    stubPublicApiFetch({
      [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE),
      [PARAMETERS_PATH]: async (url) => {
        await pickAnswered;
        return jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        });
      },
    });
    await seedV2ModelCatalog();
    renderPage();
    const search = await screen.findByRole('combobox', { name: 'Search parameters' });

    // When
    await user.type(search, 'standard deduction');
    const options = await screen.findAllByRole('option');
    await user.click(options[0]);

    // Then
    expect(
      await screen.findByRole('status', { name: 'Loading the parameter' })
    ).toBeInTheDocument();
    releasePick();
    await waitFor(() => expect(getDraftReform()?.provisions).toHaveLength(1));
    expect(screen.queryByRole('status', { name: 'Loading the parameter' })).not.toBeInTheDocument();
  });

  test('given the reform is hidden while a picked parameter loads then it shows again once the parameter joins it', async () => {
    // Given: only the picked parameter's values wait to be released.
    const user = userEvent.setup();
    let releasePick: () => void = () => {};
    const pickAnswered = new Promise<void>((resolve) => {
      releasePick = resolve;
    });
    stubPublicApiFetch({
      [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE),
      [PARAMETERS_PATH]: async (url) => {
        const names = url.searchParams.getAll('name');
        if (names.some((name) => name.startsWith('gov.irs.credits.ctc'))) {
          await pickAnswered;
        }
        return jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(names),
        });
      },
    });
    await seedV2ModelCatalog();
    startDraftReform('us', 'manual');
    addDraftProvision('us', SINGLE_DEDUCTION);
    renderPage();
    await user.type(
      await screen.findByRole('combobox', { name: 'Search parameters' }),
      'phase-out threshold'
    );
    await user.click((await screen.findAllByRole('option'))[0]);
    await screen.findByRole('status', { name: 'Loading the parameter' });

    // When
    await user.click(screen.getByRole('button', { name: 'Collapse reform' }));
    expect(screen.queryByRole('combobox', { name: 'Search parameters' })).not.toBeInTheDocument();
    releasePick();

    // Then
    await waitFor(() => expect(getDraftReform()?.provisions).toHaveLength(2));
    expect(screen.getByRole('combobox', { name: 'Search parameters' })).toBeInTheDocument();
  });

  test("given the draft's parameters still loading then hiding the reform keeps saying so", async () => {
    // Given
    const user = userEvent.setup();
    stubPublicApiFetch({
      [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE),
      [PARAMETERS_PATH]: () => new Promise<Response>(() => {}),
    });
    await seedV2ModelCatalog();
    startDraftReform('us', 'manual');
    addDraftProvision('us', SINGLE_DEDUCTION);
    renderPage();

    // When
    await user.click(screen.getByRole('button', { name: 'Collapse reform' }));

    // Then
    expect(screen.getByRole('button', { name: 'Expand reform' })).toBeInTheDocument();
    expect(screen.getAllByRole('status', { name: 'Loading parameters' })).toHaveLength(1);
  });

  test('given a hidden reform with no start time is discarded then the next reform shows', async () => {
    // Given: a draft stored before drafts kept when they were started.
    const user = userEvent.setup();
    stubCatalog();
    await seedV2ModelCatalog();
    startDraftReform('us', 'manual');
    addDraftProvision('us', SINGLE_DEDUCTION);
    const { startedAt: _startedAt, ...olderDraft } = getDraftReform()!;
    localStorage.setItem('pe-draft-reform', JSON.stringify(olderDraft));
    renderPage();
    await screen.findByRole('combobox', { name: 'Search parameters' });
    await user.click(screen.getByRole('button', { name: 'Collapse reform' }));

    // When
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    await screen.findByRole('heading', { name: 'Build a reform' });
    act(() => {
      startDraftReform('us', 'manual');
      addDraftProvision('us', SINGLE_DEDUCTION);
    });

    // Then
    expect(await screen.findByRole('button', { name: 'Collapse reform' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Search parameters' })).toBeInTheDocument();
  });

  test('given another tab replaces a hidden reform with no start time then the new reform shows', async () => {
    // Given: a draft stored before drafts kept when they were started.
    const user = userEvent.setup();
    stubCatalog();
    await seedV2ModelCatalog();
    startDraftReform('us', 'manual');
    addDraftProvision('us', SINGLE_DEDUCTION);
    const newDraft = JSON.stringify(getDraftReform());
    const { startedAt: _startedAt, ...olderDraft } = getDraftReform()!;
    localStorage.setItem('pe-draft-reform', JSON.stringify(olderDraft));
    renderPage();
    await screen.findByRole('combobox', { name: 'Search parameters' });
    await user.click(screen.getByRole('button', { name: 'Collapse reform' }));

    // When: the browser tells this tab of the other's change.
    act(() => {
      localStorage.setItem('pe-draft-reform', newDraft);
      window.dispatchEvent(new StorageEvent('storage', { key: 'pe-draft-reform' }));
    });

    // Then
    expect(await screen.findByRole('button', { name: 'Collapse reform' })).toBeInTheDocument();
  });

  test('given a pick failed then picking again clears the failure while the parameter loads', async () => {
    // Given: requests for parameters fail until just before the second pick
    // (the search results' current-law values, the first pick's, and the
    // results' again as the query is typed again); from then on answers are
    // held until released
    const user = userEvent.setup();
    let releaseSecondPick: () => void = () => {};
    const secondPickAnswered = new Promise<void>((resolve) => {
      releaseSecondPick = resolve;
    });
    let holdAnswers = false;
    stubPublicApiFetch({
      [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE),
      [PARAMETERS_PATH]: async (url) => {
        if (!holdAnswers) {
          return jsonResponse({ status: 'error', message: 'Unavailable' }, 503);
        }
        await secondPickAnswered;
        return jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        });
      },
    });
    await seedV2ModelCatalog();
    renderPage();
    const search = await screen.findByRole('combobox', { name: 'Search parameters' });
    await user.type(search, 'standard deduction');
    await user.click((await screen.findAllByRole('option'))[0]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load that parameter');

    // When
    await user.clear(search);
    await user.type(search, 'standard deduction');
    const options = await screen.findAllByRole('option');
    holdAnswers = true;
    await user.click(options[0]);

    // Then
    expect(
      await screen.findByRole('status', { name: 'Loading the parameter' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    releaseSecondPick();
    await waitFor(() => expect(getDraftReform()?.provisions).toHaveLength(1));
  });

  test('given a search result is picked then its parameter loads and joins the draft at current law', async () => {
    // Given
    const user = userEvent.setup();
    stubCatalog();
    await seedV2ModelCatalog();
    renderPage();
    const search = await screen.findByRole('combobox', { name: 'Search parameters' });

    // When
    await user.type(search, 'standard deduction');
    const options = await screen.findAllByRole('option');
    const single = options.find((option) => /single/i.test(option.textContent ?? ''));
    await user.click(single ?? options[0]);

    // Then
    await waitFor(() => expect(getDraftReform()?.provisions).toHaveLength(1));
    const provision = getDraftReform()!.provisions[0];
    expect([STANDARD_DEDUCTION_SINGLE, STANDARD_DEDUCTION_JOINT]).toContain(provision.path);
    expect(provision.baselineValue).toBe(
      provision.path === STANDARD_DEDUCTION_SINGLE ? 15000 : 30000
    );
  });

  test("given the comparison's parameters fail to load then the page says so and its run waits for them", async () => {
    // Given: a draft compared with a saved reform of the child tax credit.
    const user = userEvent.setup();
    const comparison: Reform = {
      id: 'rf-ctc',
      countryId: 'us',
      label: 'A larger child tax credit',
      parameters: [
        {
          name: CTC_FIRST_BRACKET_AMOUNT,
          values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 3000 }],
        },
      ],
      baseline: 'current-law',
      provenance: { source: 'manual' },
    };
    mockFindMine.mockResolvedValue([comparison]);
    let comparisonAttempts = 0;
    stubPublicApiFetch({
      [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE),
      [PARAMETERS_PATH]: (url) => {
        const names = url.searchParams.getAll('name');
        if (names.includes(CTC_FIRST_BRACKET_AMOUNT)) {
          comparisonAttempts += 1;
          if (comparisonAttempts === 1) {
            return jsonResponse({ status: 'error', message: 'Unavailable' }, 503);
          }
        }
        return jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(names),
        });
      },
    });
    await seedV2ModelCatalog();
    startDraftReform('us', 'manual');
    addDraftProvision('us', { ...SINGLE_DEDUCTION, value: 20000 });
    setDraftBaseline(comparison.id);
    renderPage();
    const run = () => screen.getByRole('button', { name: 'Create new report' });

    // Then
    expect(
      await screen.findByText('Could not load current law for the comparison')
    ).toBeInTheDocument();
    expect(run()).toBeDisabled();

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    await waitFor(() => expect(run()).toBeEnabled());
    expect(
      screen.queryByText('Could not load current law for the comparison')
    ).not.toBeInTheDocument();
    expect(comparisonAttempts).toBe(2);
  });

  test("given a stored draft setting a dynamic parameter as a change then, once the dynamics load, it moves into the draft's dynamics with its value", async () => {
    // Given: a draft from before dynamics had their own control
    stubPublicApiFetch({
      [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE),
      [PARAMETERS_PATH]: (url) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
      '/v2/model-catalog/dynamic-parameters': () =>
        jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
    });
    await seedV2ModelCatalog();
    startDraftReform('us', 'manual');
    addDraftProvision('us', SINGLE_DEDUCTION);
    addDraftProvision('us', US_INCOME_ELASTICITY_SET);

    // When
    renderPage();

    // Then
    await waitFor(() =>
      expect(getDraftReform()?.dynamics).toEqual([
        expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.1 }),
      ])
    );
    expect(getDraftReform()?.provisions.map((provision) => provision.path)).toEqual([
      STANDARD_DEDUCTION_SINGLE,
    ]);
  });
});
