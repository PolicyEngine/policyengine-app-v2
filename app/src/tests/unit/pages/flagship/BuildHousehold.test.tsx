import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  addDraftProvision,
  clearDraftReform,
  getDraftReform,
  setDraftHousehold,
  setDraftYear,
  startDraftReform,
} from '@/libs/draftReform';
import BuildPage from '@/pages/flagship/Build.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  dynamicParametersBody,
  US_DYNAMIC_PARAMETERS_RESULT,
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
import {
  FAMILY_LABEL,
  LATER_REPORT_YEAR,
  SAVED_FAMILY,
  SAVED_HOUSEHOLD_YEAR,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import { COPY_DIALOG_TEXT } from '@/tests/fixtures/components/flagship/household/copyHouseholdIntoYearDialogMocks';
import { PageWithCatalogVersion } from '@/tests/fixtures/contexts/pageCatalogVersionMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  CTC_DRAFT_PROVISION,
  PICKED_FAMILY,
} from '@/tests/fixtures/libs/draftReformHouseholdMocks';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** The model's variables: loaded unless a test says otherwise. */
const mockVariables = vi.hoisted(() => ({ status: 'ready' as 'ready' | 'loading' }));
vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: mockVariables.status, message: null, retry: vi.fn() }),
}));

const mockCreateReform = vi.fn();
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ findMine: vi.fn(async () => []), create: mockCreateReform }),
}));

/** The session's saved households: the family, set up for SAVED_HOUSEHOLD_YEAR. */
vi.mock('@/hooks/useSavedHouseholds', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useSavedHouseholds')>()),
  useSavedHouseholds: () => ({
    available: true,
    savedHouseholds: [SAVED_FAMILY],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

/** The builder, tested on its own. */
vi.mock('@/components/flagship/household/HouseholdBuilderPanel', () => ({
  default: ({ year }: { year: string }) => <p>Household builder for {year}</p>,
}));

/** A change to the single filer's standard deduction, $15,000 in current law. */
const SINGLE_DEDUCTION_CHANGE = {
  path: STANDARD_DEDUCTION_SINGLE,
  breadcrumb: 'IRS → Standard deduction → Single',
  unit: 'currency-USD',
  baselineValue: 15000,
  value: 20000,
};

type TestUser = ReturnType<typeof userEvent.setup>;

function renderPage() {
  const queryClient = testQueryClient();
  const page = () => (
    <QueryClientProvider client={queryClient}>
      <PageWithCatalogVersion>
        <BuildPage />
      </PageWithCatalogVersion>
    </QueryClientProvider>
  );
  const { rerender } = render(page());
  return { drawAgain: () => rerender(page()) };
}

/** A draft that changes a parameter the test's model has, so it can be saved. */
function startSavableDraft(year: string) {
  clearDraftReform();
  startDraftReform('us', 'manual');
  addDraftProvision('us', SINGLE_DEDUCTION_CHANGE);
  setDraftYear(Number(year));
}

async function chooseNewHousehold(user: TestUser) {
  await user.click(await screen.findByRole('button', { name: /^Population: / }));
  await user.click(screen.getByRole('option', { name: 'A new household' }));
}

async function chooseSavedFamily(user: TestUser) {
  await user.click(await screen.findByRole('button', { name: /^Population: / }));
  await user.click(screen.getByRole('option', { name: 'My saved households' }));
  await user.click(await screen.findByRole('option', { name: new RegExp(FAMILY_LABEL) }));
}

describe('BuildPage household section', () => {
  beforeEach(async () => {
    mockVariables.status = 'ready';
    localStorage.clear();
    clearDraftReform();
    stubPublicApiFetch({
      '/v2/parameters/search-file': () => jsonResponse(US_SEARCH_FILE),
      '/v2/model-catalog/dynamic-parameters': () =>
        jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
      '/v2/model-catalog/parameters': (url) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
    });
    await seedV2ModelCatalog();
    startDraftReform('us', 'manual');
    addDraftProvision('us', CTC_DRAFT_PROVISION);
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given a new household is chosen then its section opens, and a saved one chosen after it closes the section', async () => {
    // Given
    const user = userEvent.setup();
    renderPage();
    expect(screen.queryByRole('region', { name: 'Household' })).not.toBeInTheDocument();

    // When
    await chooseNewHousehold(user);

    // Then
    expect(await screen.findByRole('region', { name: 'Household' })).toBeInTheDocument();
    expect(screen.getByText(`Household builder for ${SAVED_HOUSEHOLD_YEAR}`)).toBeInTheDocument();

    // When
    await chooseSavedFamily(user);

    // Then
    expect(screen.getByRole('button', { name: 'Rename the household' })).toHaveTextContent(
      FAMILY_LABEL
    );
    expect(
      screen.queryByText(`Household builder for ${SAVED_HOUSEHOLD_YEAR}`)
    ).not.toBeInTheDocument();
  });

  test('given a save is under way then the household section is locked with the rest', async () => {
    // Given: a reform whose save is held open
    startSavableDraft(SAVED_HOUSEHOLD_YEAR);
    const user = userEvent.setup();
    mockCreateReform.mockReturnValue(new Promise(() => {}));
    renderPage();
    await chooseNewHousehold(user);
    const section = await screen.findByRole('region', { name: 'Household' });
    expect(section.closest('[inert]')).toBeNull();
    const saveReform = screen.getByRole('button', { name: 'Save reform' });
    await waitFor(() => expect(saveReform).toBeEnabled());

    // When
    await user.click(saveReform);

    // Then
    await waitFor(() => expect(mockCreateReform).toHaveBeenCalledTimes(1));
    expect(section.closest('[inert]')).toHaveClass('tw:opacity-50');
    expect(section).toHaveTextContent(`Household builder for ${SAVED_HOUSEHOLD_YEAR}`);
  });

  test("given a household of another year whose builder loads during a save then copying it into the report's year is asked about only once the save has failed", async () => {
    // Given
    const user = userEvent.setup();
    startSavableDraft(LATER_REPORT_YEAR);
    setDraftHousehold('us', PICKED_FAMILY);
    mockVariables.status = 'loading';
    let failSave: () => void = () => {};
    mockCreateReform.mockReturnValue(
      new Promise((_resolve, reject) => {
        failSave = () => reject(new Error('Could not reach the server'));
      })
    );
    const { drawAgain } = renderPage();
    const saveReform = await screen.findByRole('button', { name: 'Save reform' });
    await waitFor(() => expect(saveReform).toBeEnabled());
    await user.click(saveReform);
    await screen.findByRole('button', { name: 'Saving…' });

    // When: the model's variables, which the builder waits for, have loaded
    mockVariables.status = 'ready';
    drawAgain();

    // Then
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // When
    act(() => failSave());

    // Then
    expect(
      await screen.findByRole('dialog', { name: COPY_DIALOG_TEXT.TITLE(LATER_REPORT_YEAR) })
    ).toBeInTheDocument();
  });

  test('given a reform and an unnamed household then both headers read alike, each title before its name', async () => {
    // Given
    const user = userEvent.setup();
    renderPage();

    // When
    await chooseNewHousehold(user);

    // Then
    const reform = screen.getByRole('region', { name: 'Reform' });
    const household = await screen.findByRole('region', { name: 'Household' });
    expect(within(reform).getByRole('heading')).toHaveTextContent('Reform:');
    expect(within(household).getByRole('heading')).toHaveTextContent('Household:');
    const reformName = within(reform).getByRole('button', { name: 'Rename the reform' });
    const householdName = within(household).getByRole('button', { name: 'Rename the household' });
    expect(reformName).toHaveTextContent('Untitled reform');
    expect(householdName).toHaveTextContent('Untitled household');
    expect(householdName.getAttribute('style')).toBe(reformName.getAttribute('style'));
    // The titles are the size of the names.
    const { fontSize } = reformName.style;
    expect(screen.getByRole('button', { name: 'Collapse reform' })).toHaveStyle({ fontSize });
    expect(screen.getByRole('button', { name: 'Collapse household' })).toHaveStyle({ fontSize });
    expect(screen.queryByText(/no children/)).not.toBeInTheDocument();
  });

  test("given the reform's arrow is clicked then its parameters and search hide, its name stays, and a click shows them again", async () => {
    // Given
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByRole('combobox', { name: 'Search parameters' })).toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: 'Collapse reform' }));

    // Then
    expect(screen.queryByRole('combobox', { name: 'Search parameters' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rename the reform' })).toBeInTheDocument();
    expect(getDraftReform()?.provisions).toHaveLength(1);

    // When
    await user.click(screen.getByRole('button', { name: 'Expand reform' }));

    // Then
    expect(screen.getByRole('combobox', { name: 'Search parameters' })).toBeInTheDocument();
  });

  test('given the reform is hidden and another draft arrives then the new reform shows', async () => {
    // Given
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByRole('combobox', { name: 'Search parameters' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Collapse reform' }));
    const { startedAt } = getDraftReform()!;

    // When
    act(() => {
      vi.spyOn(Date, 'now').mockReturnValue(startedAt! + 1);
      clearDraftReform();
      startDraftReform('us', 'manual');
      addDraftProvision('us', CTC_DRAFT_PROVISION);
      vi.mocked(Date.now).mockRestore();
    });

    // Then
    expect(getDraftReform()?.startedAt).toBe(startedAt! + 1);
    expect(await screen.findByRole('combobox', { name: 'Search parameters' })).toBeInTheDocument();
  });

  test("given the copy into the report's year is cancelled then choosing the same saved household again asks again", async () => {
    // Given
    const user = userEvent.setup();
    setDraftYear(Number(LATER_REPORT_YEAR));
    renderPage();
    await chooseSavedFamily(user);
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // When
    await chooseSavedFamily(user);

    // Then
    expect(
      await screen.findByRole('dialog', { name: COPY_DIALOG_TEXT.TITLE(LATER_REPORT_YEAR) })
    ).toBeInTheDocument();
    expect(getDraftReform()?.population.household?.year).toBe(Number(SAVED_HOUSEHOLD_YEAR));
  });
});
