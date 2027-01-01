import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ReportNotFoundError } from '@/api/flagshipReportStore';
import { CURRENT_YEAR } from '@/constants';
import {
  addDraftProvision,
  clearDraftReform,
  getDraftReform,
  loadProvisionsIntoDraft,
  setDraftDynamicValue,
  startDraftReform,
} from '@/libs/draftReform';
import { SavedReportMoveError } from '@/libs/flagship/runReport';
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
  CTC_FIRST_BRACKET_AMOUNT,
  STANDARD_DEDUCTION_SINGLE,
  US_SEARCH_FILE,
} from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { savedDynamic } from '@/tests/fixtures/api/savedDynamicMocks';
import { PageWithCatalogVersion } from '@/tests/fixtures/contexts/pageCatalogVersionMocks';
import { US_INCOME_ELASTICITY_SET } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import type { Reform } from '@/types/ingredients/Reform';

/** App v3 on API v2: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const mockCreateReform = vi.fn();
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({
    findMine: async (): Promise<Reform[]> => [],
    create: mockCreateReform,
    update: vi.fn(),
  }),
}));

const mockCreateDynamic = vi.fn();
vi.mock('@/api/savedDynamicStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedDynamicStore')>()),
  getSavedDynamicStore: () => ({
    findMine: async () => [],
    create: mockCreateDynamic,
    update: vi.fn(),
  }),
}));

const mockRunFlagshipReport = vi.fn();
vi.mock('@/libs/flagship/runReport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/runReport')>()),
  runFlagshipReport: (...args: unknown[]) => mockRunFlagshipReport(...args),
}));

const PARAMETERS_PATH = '/v2/model-catalog/parameters';
/** The page's first render reads the whole catalog, which can take over a second. */
const SLOW_RENDER = { timeout: 5000 };
const SAVED_REFORM = { id: 'rf-new' };
const REPORT_LINK = 'report-new';

/** A change to the single filer's standard deduction, $15,000 in current law. */
const SINGLE_DEDUCTION_CHANGE = {
  path: STANDARD_DEDUCTION_SINGLE,
  breadcrumb: 'IRS → Standard deduction → Single',
  unit: 'currency-USD',
  baselineValue: 15000,
  value: 20000,
};

/** The person's own report, which Build was opened from. */
const OWN_REPORT = {
  id: 'report-own',
  link: 'report-own',
  name: 'Higher deduction',
  reformId: null,
  parameters: [
    {
      name: STANDARD_DEDUCTION_SINGLE,
      values: [{ startDate: `${CURRENT_YEAR}-01-01`, endDate: '2100-12-31', value: 18000 }],
    },
  ],
};

/** A draft opened from that report, with the deduction changed since. */
function startDraftFromReport() {
  clearDraftReform();
  loadProvisionsIntoDraft('us', [SINGLE_DEDUCTION_CHANGE], {
    label: OWN_REPORT.name,
    year: Number(CURRENT_YEAR),
    report: OWN_REPORT,
  });
}

/** An answer held back until the test gives it. */
function heldAnswer<Answer>() {
  let resolve: (answer: Answer) => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<Answer>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function stubCatalog(beforeParametersAnswer: (names: string[]) => Promise<void> = async () => {}) {
  stubPublicApiFetch({
    '/v2/parameters/search-file': () => jsonResponse(US_SEARCH_FILE),
    [PARAMETERS_PATH]: async (url) => {
      const names = url.searchParams.getAll('name');
      await beforeParametersAnswer(names);
      return jsonResponse({
        status: 'ok',
        message: null,
        result: catalogParametersResult(names),
      });
    },
    '/v2/model-catalog/dynamic-parameters': () =>
      jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
  });
}

function renderPage() {
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <PageWithCatalogVersion>
        <BuildPage />
      </PageWithCatalogVersion>
    </QueryClientProvider>
  );
}

/**
 * The part of the page that `inert` closes to clicks, typing and keyboard
 * focus and that holds this element; null when it can be used. jsdom keeps
 * the attribute but doesn't apply it, so the tests read it.
 */
const lockedPart = (element: HTMLElement) => element.closest('[inert]');

/** The element can't be used, and is drawn as the app's disabled buttons are. */
function expectLocked(element: HTMLElement) {
  expect(lockedPart(element)).not.toBeNull();
  expect(lockedPart(element)).toHaveClass('tw:opacity-50');
}

/** The new value's box, in the reform's one row once it is opened. */
async function openValueBox(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    await screen.findByRole('button', { name: 'Open Standard deduction amount' }, SLOW_RENDER)
  );
  return screen.getByRole('spinbutton', { name: `Single, ${CURRENT_YEAR}` });
}

/**
 * Lets the page take in an answer it was just given. TanStack Query tells
 * it a moment later, so a check made at once would still see the page as
 * it was before.
 */
const pageSettles = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));

const saveButton = () => screen.getByRole('button', { name: 'Save reform' });
const createReportButton = () => screen.getByRole('button', { name: 'Create new report' });

describe('BuildPage while it saves', { timeout: 30_000 }, () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    clearDraftReform();
    mockCreateDynamic.mockResolvedValue(savedDynamic({ id: 'dy-new', label: null }));
    stubCatalog();
    await seedV2ModelCatalog();
    startDraftReform('us', 'manual');
    addDraftProvision('us', SINGLE_DEDUCTION_CHANGE);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
  });

  test('given a save is under way then nothing above the bar can be changed', async () => {
    // Given: a reform with model assumptions, whose save is held open
    const user = userEvent.setup();
    const save = heldAnswer<typeof SAVED_REFORM>();
    mockCreateReform.mockReturnValue(save.promise);
    setDraftDynamicValue(US_INCOME_ELASTICITY_SET, -0.1);
    renderPage();
    const value = await openValueBox(user);
    const assumptions = await screen.findByRole('region', { name: 'Model assumptions' });
    const partsAboveTheBar = [
      screen.getByRole('button', { name: 'Rename the reform' }),
      value,
      screen.getByRole('combobox', { name: 'Search parameters' }),
      screen.getByRole('button', { name: 'Browse the policy tree' }),
      await within(assumptions).findByRole('spinbutton'),
      within(assumptions).getByRole('button', { name: 'Rename the assumptions' }),
    ];
    for (const part of partsAboveTheBar) {
      expect(lockedPart(part)).toBeNull();
    }

    // When
    await user.click(saveButton());
    await waitFor(() => expect(mockCreateReform).toHaveBeenCalledTimes(1));

    // Then: locked, at half strength, with its values
    for (const part of partsAboveTheBar) {
      expectLocked(part);
    }
    expect(value).toHaveValue(20000);

    // When: the save ends, which clears the draft, and another reform is started
    save.resolve(SAVED_REFORM);
    await waitFor(() => expect(getDraftReform()).toBeNull());
    act(() => {
      startDraftReform('us', 'manual');
      addDraftProvision('us', SINGLE_DEDUCTION_CHANGE);
    });

    // Then: it can be changed
    expect(lockedPart(await openValueBox(user))).toBeNull();
  });

  test("given a save is under way then the bar's choices and Discard wait, and Save reads Saving…", async () => {
    // Given
    const user = userEvent.setup();
    mockCreateReform.mockReturnValue(heldAnswer<typeof SAVED_REFORM>().promise);
    renderPage();
    await openValueBox(user);
    const choices = [
      screen.getByRole('button', { name: /^Years?:/ }),
      screen.getByRole('button', { name: /^Population:/ }),
      screen.getByRole('button', { name: /^Compared with:/ }),
      screen.getByRole('button', { name: 'Add model assumptions' }),
    ];
    for (const choice of choices) {
      expect(lockedPart(choice)).toBeNull();
    }

    // When
    await user.click(saveButton());

    // Then
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Discard' })).toBeDisabled();
    expect(createReportButton()).toBeDisabled();
    for (const choice of choices) {
      expectLocked(choice);
    }
  });

  test('given Create new report is starting its report then the page stays locked', async () => {
    // Given: the reform's save and the report's start are both held open
    const user = userEvent.setup();
    const save = heldAnswer<typeof SAVED_REFORM>();
    const reportStart = heldAnswer<string>();
    mockCreateReform.mockReturnValue(save.promise);
    mockRunFlagshipReport.mockReturnValue(reportStart.promise);
    renderPage();
    const value = await openValueBox(user);
    const expectPageLocked = () => {
      expectLocked(value);
      expectLocked(screen.getByRole('button', { name: /^Years?:/ }));
      expect(screen.getByRole('button', { name: 'Discard' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Creating new report…' })).toBeDisabled();
      // Only the button that was pressed says what is under way. The other
      // reads "Update reform" once the reform is saved.
      expect(screen.getByRole('button', { name: /^(Save|Update) reform$/ })).toBeDisabled();
    };

    // When: the reform saves
    await user.click(createReportButton());
    await waitFor(() => expect(mockCreateReform).toHaveBeenCalledTimes(1));

    // Then
    expectPageLocked();

    // When: the report starts
    save.resolve(SAVED_REFORM);
    await waitFor(() => expect(mockRunFlagshipReport).toHaveBeenCalledTimes(1));
    await pageSettles();

    // Then
    expectPageLocked();

    // When: the report has started, and its page is about to open
    reportStart.resolve(REPORT_LINK);
    await pageSettles();

    // Then
    expectPageLocked();
  });

  test.each([
    ['Update existing report', 'Updating report…', 'Create new report'],
    ['Create new report', 'Creating new report…', 'Update existing report'],
  ])(
    "given a draft from the person's own report then %s locks the page until the report opens",
    async (pressedButton, underWay, otherButton) => {
      // Given: the changed reform's save and the report's start are both held open
      const user = userEvent.setup();
      const save = heldAnswer<typeof SAVED_REFORM>();
      const reportStart = heldAnswer<string>();
      mockCreateReform.mockReturnValue(save.promise);
      mockRunFlagshipReport.mockReturnValue(reportStart.promise);
      startDraftFromReport();
      renderPage();
      const value = await openValueBox(user);
      const pressed = screen.getByRole('button', { name: pressedButton });
      await waitFor(() => expect(pressed).toBeEnabled());
      const expectPageLocked = () => {
        expectLocked(value);
        expectLocked(screen.getByRole('button', { name: /^Years?:/ }));
        expect(screen.getByRole('button', { name: 'Discard' })).toBeDisabled();
        expect(saveButton()).toBeDisabled();
        expect(screen.getByRole('button', { name: underWay })).toBeDisabled();
        expect(screen.getByRole('button', { name: otherButton })).toBeDisabled();
      };

      // When: the reform saves
      await user.click(pressed);
      await waitFor(() => expect(mockCreateReform).toHaveBeenCalledTimes(1));

      // Then
      expectPageLocked();

      // When: the report starts
      save.resolve(SAVED_REFORM);
      await waitFor(() => expect(mockRunFlagshipReport).toHaveBeenCalledTimes(1));
      await pageSettles();

      // Then
      expectPageLocked();

      // When: the report has started, and its page is about to open
      reportStart.resolve(REPORT_LINK);
      await pageSettles();

      // Then
      expectPageLocked();
    }
  );

  test('given Update existing report is refused then the page unlocks with its values', async () => {
    // Given
    const user = userEvent.setup();
    const reportMove = heldAnswer<string>();
    mockCreateReform.mockResolvedValue(SAVED_REFORM);
    mockRunFlagshipReport.mockReturnValue(reportMove.promise);
    startDraftFromReport();
    renderPage();
    const value = await openValueBox(user);
    const update = screen.getByRole('button', { name: 'Update existing report' });
    await waitFor(() => expect(update).toBeEnabled());
    await user.click(update);
    await waitFor(() => expect(mockRunFlagshipReport).toHaveBeenCalledTimes(1));
    expectLocked(value);

    // When: the report was deleted meanwhile
    reportMove.reject(new SavedReportMoveError(new ReportNotFoundError()));

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This report no longer exists. Create a new report instead.'
    );
    expect(lockedPart(value)).toBeNull();
    expect(lockedPart(screen.getByRole('button', { name: /^Years?:/ }))).toBeNull();
    expect(screen.getByRole('button', { name: 'Discard' })).toBeEnabled();
    expect(update).toBeEnabled();
    expect(value).toHaveValue(20000);
  });

  test('given a calendar is open then pressing Save reform closes it', async () => {
    // Given: the calendar is drawn outside the part of the page that locks
    const user = userEvent.setup();
    mockCreateReform.mockReturnValue(heldAnswer<typeof SAVED_REFORM>().promise);
    renderPage();
    await openValueBox(user);
    await user.click(screen.getByText('Custom dates'));
    const firstDate = (await screen.findAllByRole('button', { name: /^From/ }))[0];
    await user.click(firstDate);
    expect(await screen.findByRole('button', { name: 'Next month' })).toBeInTheDocument();

    // When
    await user.click(saveButton());

    // Then
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Next month' })).not.toBeInTheDocument()
    );
    expectLocked(firstDate);
  });

  test('given a save fails then the page unlocks with its values', async () => {
    // Given
    const user = userEvent.setup();
    const save = heldAnswer<typeof SAVED_REFORM>();
    mockCreateReform.mockReturnValue(save.promise);
    renderPage();
    const value = await openValueBox(user);
    await user.click(saveButton());
    await waitFor(() => expect(lockedPart(value)).not.toBeNull());

    // When
    save.reject(new Error('Could not reach the server'));

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save the reform. Try again.'
    );
    expect(lockedPart(value)).toBeNull();
    expect(lockedPart(screen.getByRole('button', { name: /^Years?:/ }))).toBeNull();
    expect(screen.getByRole('button', { name: 'Discard' })).toBeEnabled();
    expect(saveButton()).toBeEnabled();
    expect(value).toHaveValue(20000);

    // When: the value is changed again
    await user.clear(value);
    await user.type(value, '25000');

    // Then
    expect(value).toHaveValue(25000);
    expect(getDraftReform()?.provisions[0].intervals).toEqual([
      expect.objectContaining({ value: 25000 }),
    ]);
  });

  test.each([
    ['Save reform', saveButton],
    ['Create new report', createReportButton],
  ])(
    'given the browser counts itself offline then %s fails, not waits, and the page unlocks',
    async (_pressed, button) => {
      // Given
      const user = userEvent.setup();
      mockCreateReform.mockRejectedValue(new TypeError('Failed to fetch'));
      renderPage();
      const value = await openValueBox(user);
      act(() => onlineManager.setOnline(false));

      // When
      await user.click(button());

      // Then
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Could not save the reform. Try again.'
      );
      expect(lockedPart(value)).toBeNull();
      expect(screen.getByRole('button', { name: 'Discard' })).toBeEnabled();
      expect(button()).toBeEnabled();
    }
  );

  test('given a picked parameter is still loading then neither save can start', async () => {
    // Given: a reform ready to save, and a second parameter whose values are held back
    const user = userEvent.setup();
    const pickedParameter = heldAnswer<void>();
    stubCatalog(async (names) => {
      if (names.includes(CTC_FIRST_BRACKET_AMOUNT)) {
        await pickedParameter.promise;
      }
    });
    renderPage();
    await openValueBox(user);
    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(createReportButton()).toBeEnabled();

    // When
    await user.type(
      screen.getByRole('combobox', { name: 'Search parameters' }),
      'child tax credit'
    );
    await user.click((await screen.findAllByRole('option'))[0]);

    // Then
    expect(
      await screen.findByRole('status', { name: 'Loading the parameter' })
    ).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
    expect(createReportButton()).toBeDisabled();

    // When
    pickedParameter.resolve();

    // Then
    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(getDraftReform()?.provisions).toHaveLength(2);
  });
});
