import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import { UNTITLED_HOUSEHOLD } from '@/libs/flagship/draftLabels';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';
import SavedHouseholdsPage, { NEW_HOUSEHOLD_ID } from '@/pages/flagship/SavedHouseholds.page';
import {
  clearV2CatalogVariables,
  seedV2CatalogVariables,
} from '@/tests/fixtures/api/publicApi/catalogVariablesStore';
import {
  FAMILY_HOUSEHOLD,
  FAMILY_LABEL,
  RETIRED_LABEL,
  routeRequests,
  SAVED_HOUSEHOLD_IDS,
  SAVED_HOUSEHOLD_YEAR,
  userHouseholdItem,
  V1_ONLY_LABEL,
  V2_HOUSEHOLD_IDS,
  v2HouseholdItem,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import {
  createTestApiContext,
  errorResponse,
  itemResponse,
  noContentResponse,
  pageResponse,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  CANNOT_OPEN_NOTICE,
  FAMILY_PAGE_PATH,
  FAMILY_PEOPLE,
  FAMILY_REPORT_IDS,
  FAMILY_REPORT_NAMES,
  FAMILY_SUMMARY,
  familyReportItems,
  HOUSEHOLD_INPUTS_TABLE,
  HOUSEHOLD_REPORTS_FAILED,
  HOUSEHOLD_REPORTS_HEADING,
  HOUSEHOLD_RUN_BOX,
  NEW_HOUSEHOLD_PATH,
  NOT_SAVED_NOTICE,
  UNKNOWN_SAVED_HOUSEHOLD_ID,
  US_HOUSEHOLDS_PATH,
} from '@/tests/fixtures/components/flagship/household/savedHouseholdsListMocks';
import type { UserReportItem } from '@/types/v2User';

const mockSavedWork = vi.fn();
vi.mock('@/hooks/useFlagshipStores', async (importOriginal) => {
  const { getFlagshipReportStore } = await import('@/api/flagshipReportStore');
  return {
    ...(await importOriginal<typeof import('@/hooks/useFlagshipStores')>()),
    useV3SavedWork: () => mockSavedWork(),
    // The saved reports are the same saved work's, as the app's own hook makes them.
    useFlagshipReportStore: () => {
      const { account, scope } = mockSavedWork();
      return { store: getFlagshipReportStore(account), isAccount: !!account, scope };
    },
    // A household's page offers its run under current law or a saved reform: none are saved.
    useReformStore: () => ({ findMine: async () => [] }),
  };
});

const mockRunHousehold = vi.fn();
vi.mock('@/hooks/useRunHouseholdReport', () => ({
  useRunHouseholdReport: () => ({ run: mockRunHousehold, isRunning: false, error: null }),
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => mockNavigate,
}));

const SAVED_WORK_UNAVAILABLE = 'Saved work is temporarily unavailable.';

const v1OnlyRow = userHouseholdItem({
  id: SAVED_HOUSEHOLD_IDS.V1_ONLY,
  household_id: null,
  legacy_household_id: 123,
  name: V1_ONLY_LABEL,
});

/**
 * The account holds these saved rows and the family's household; a rename
 * or delete changes what the list reads next, unless `failing` says that
 * request fails. `includedReports` are the user-report associations that
 * include a saved household, as `GET /v2/user-reports` with its
 * `user_household_id` answers them.
 */
function signedInWith(
  initialRows: ReturnType<typeof userHouseholdItem>[],
  failing: {
    rename?: boolean;
    remove?: boolean;
    /** Each rename is answered only once this settles. */
    renameWaitsFor?: Promise<unknown>;
    /** How many reads of the reports that include a household fail before one answers. */
    reportReads?: number;
    /** Every read of the reports that include a household after the first answered one fails. */
    laterReportReadsFail?: boolean;
    /** Each read of the reports that include a household is answered only once this settles. */
    reportReadsWaitFor?: Promise<unknown>;
  } = {},
  includedReports: UserReportItem[] = []
) {
  const { fetchMock, context } = createTestApiContext('us');
  mockSavedWork.mockReturnValue({ account: context, scope: 'account:test' });
  let rows = initialRows;
  const rowRoutes = Object.fromEntries(
    initialRows.flatMap((row) => [
      [
        `GET /v2/user-households/${row.id}`,
        () => {
          const current = rows.find((other) => other.id === row.id);
          return current ? itemResponse(current) : errorResponse(404, 'Not found');
        },
      ],
      [
        `PATCH /v2/user-households/${row.id}`,
        async (request: { body: { name: string } }) => {
          await failing.renameWaitsFor;
          if (failing.rename) {
            return errorResponse(503, SAVED_WORK_UNAVAILABLE);
          }
          rows = rows.map((other) =>
            other.id === row.id ? { ...other, name: request.body.name } : other
          );
          return itemResponse(rows.find((other) => other.id === row.id));
        },
      ],
      [
        `DELETE /v2/user-households/${row.id}`,
        () => {
          if (failing.remove) {
            return errorResponse(503, SAVED_WORK_UNAVAILABLE);
          }
          rows = rows.filter((other) => other.id !== row.id);
          return noContentResponse();
        },
      ],
    ])
  );
  let failedReportReads = 0;
  let answeredReportReads = 0;
  return routeRequests(fetchMock, {
    'GET /v2/user-households': () => pageResponse(rows),
    'GET /v2/user-reports': async () => {
      await failing.reportReadsWaitFor;
      if (
        failedReportReads < (failing.reportReads ?? 0) ||
        (failing.laterReportReadsFail && answeredReportReads > 0)
      ) {
        failedReportReads += 1;
        return errorResponse(503, SAVED_WORK_UNAVAILABLE);
      }
      answeredReportReads += 1;
      return pageResponse(includedReports);
    },
    [`GET /v2/user-households/${UNKNOWN_SAVED_HOUSEHOLD_ID}`]: () =>
      errorResponse(404, 'Not found'),
    [`GET /v2/households/${V2_HOUSEHOLD_IDS.FAMILY}`]: () =>
      itemResponse(v2HouseholdItem(FAMILY_HOUSEHOLD, V2_HOUSEHOLD_IDS.FAMILY)),
    ...rowRoutes,
  });
}

/**
 * The list, or with `savedHouseholdId` the page at that saved household's
 * address. `withAppRetries` keeps the app's own retries of failed reads.
 * Returns the query client the page reads through.
 */
function renderPage(savedHouseholdId?: string, { withAppRetries = false } = {}) {
  const queryClient = withAppRetries
    ? new QueryClient()
    : new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = (id?: string) => (
    <QueryClientProvider client={queryClient}>
      <SavedHouseholdsPage savedHouseholdId={id} />
    </QueryClientProvider>
  );
  const { rerender } = render(page(savedHouseholdId));
  /** The page at another address, with what it has read so far. */
  return { showAddress: (id?: string) => rerender(page(id)), queryClient };
}

/** The button in a household's row that opens its own page: its name and who it describes. */
const openButtonOf = (row: HTMLElement, label: string) =>
  within(row).queryByRole('button', { name: new RegExp(`^${label}`) });

/** The rows of the list of reports on a household's page, top to bottom. */
async function householdReportRows() {
  const list = await screen.findByRole('region', { name: HOUSEHOLD_REPORTS_HEADING });
  await within(list).findAllByRole('button', { name: /view results|open/i });
  return within(list)
    .getAllByRole('button', { name: /view results|open/i })
    .map((button) => button.closest('[data-report-row]') as HTMLElement);
}

/** Opens the saved family's own page from the list. */
async function openFamilyPage(user: ReturnType<typeof userEvent.setup>) {
  const row = await screen.findByRole('listitem', { name: FAMILY_LABEL });
  await user.click(openButtonOf(row, FAMILY_LABEL)!);
}

async function renameTo(row: HTMLElement, label: string) {
  const user = userEvent.setup();
  await user.click(within(row).getByRole('button', { name: 'Rename' }));
  const nameField = await screen.findByRole('textbox');
  await user.clear(nameField);
  await user.type(nameField, label);
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Rename' }));
}

describe('SavedHouseholdsPage', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    clearDraftReform();
    // The page waits for the model catalog, as every app v3 page does, and
    // the list describes each household with the model's variables.
    await seedV2CatalogVariables();
  });

  afterEach(() => {
    clearV2CatalogVariables();
  });

  test('given saved households then each is listed with who it describes', async () => {
    signedInWith([userHouseholdItem()]);
    renderPage();

    expect(screen.getByRole('heading', { name: 'Your households' })).toBeInTheDocument();
    const row = await screen.findByRole('listitem', { name: FAMILY_LABEL });
    expect(row).toHaveTextContent('Married · 2 children');
  });

  test('given Rename then the saved household takes the new label', async () => {
    const requests = signedInWith([userHouseholdItem()]);
    renderPage();

    await renameTo(await screen.findByRole('listitem', { name: FAMILY_LABEL }), RETIRED_LABEL);

    expect(await screen.findByRole('listitem', { name: RETIRED_LABEL })).toBeInTheDocument();
    expect(requests.find((request) => request.method === 'PATCH')?.body).toEqual({
      name: RETIRED_LABEL,
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  test('given a rename that fails then the dialog stays open and says why', async () => {
    signedInWith([userHouseholdItem()], { rename: true });
    renderPage();

    await renameTo(await screen.findByRole('listitem', { name: FAMILY_LABEL }), RETIRED_LABEL);

    expect(
      await within(screen.getByRole('dialog')).findByText(SAVED_WORK_UNAVAILABLE)
    ).toBeInTheDocument();
    // The open dialog hides the page behind it from assistive technology.
    expect(screen.getByRole('listitem', { name: FAMILY_LABEL, hidden: true })).toBeInTheDocument();
  });

  test('given Delete, once confirmed, then the saved household leaves the list', async () => {
    const user = userEvent.setup();
    const requests = signedInWith([userHouseholdItem()]);
    renderPage();
    const row = await screen.findByRole('listitem', { name: FAMILY_LABEL });

    await user.click(within(row).getByRole('button', { name: 'Delete' }));
    expect(requests.some((request) => request.method === 'DELETE')).toBe(false);
    await user.click(await screen.findByRole('button', { name: 'Delete household' }));

    await waitFor(() =>
      expect(screen.queryByRole('listitem', { name: FAMILY_LABEL })).not.toBeInTheDocument()
    );
    expect(screen.getByText('No saved households yet.')).toBeInTheDocument();
  });

  test('given Delete then the question names the household and says nothing more', async () => {
    // Given
    const user = userEvent.setup();
    signedInWith([userHouseholdItem()]);
    renderPage();
    const row = await screen.findByRole('listitem', { name: FAMILY_LABEL });

    // When
    await user.click(within(row).getByRole('button', { name: 'Delete' }));

    // Then
    expect(
      await screen.findByRole('alertdialog', { name: `Delete “${FAMILY_LABEL}”?` })
    ).toHaveAccessibleDescription(`Delete “${FAMILY_LABEL}”?`);
  });

  test('given the households page then New household sits beside its heading, as New reform does, and no sentence is under them', async () => {
    // Given
    signedInWith([userHouseholdItem()]);

    // When
    renderPage();

    // Then — the list follows the heading's row, as Reforms' tabs follow its heading's
    const heading = screen.getByRole('heading', { level: 1, name: 'Your households' });
    const headingRow = heading.parentElement!;
    expect(headingRow).toContainElement(screen.getByRole('button', { name: 'New household' }));
    const firstRow = await screen.findByRole('listitem', { name: FAMILY_LABEL });
    expect(headingRow.nextElementSibling).toContainElement(firstRow);
    expect(
      screen.queryByText(/Choose one when you run a household report/)
    ).not.toBeInTheDocument();
  });

  test("given a household pressed in the list then its own page's address opens, and Build is not opened", async () => {
    // Given
    const user = userEvent.setup();
    signedInWith([userHouseholdItem()]);
    renderPage();

    // When
    await openFamilyPage(user);

    // Then
    expect(mockNavigate).toHaveBeenCalledWith(FAMILY_PAGE_PATH);
    expect(getDraftReform()).toBeNull();
  });

  test("given New household then the new household's address opens", async () => {
    // Given
    const user = userEvent.setup();
    signedInWith([userHouseholdItem()]);
    renderPage();

    // When
    await user.click(screen.getByRole('button', { name: 'New household' }));

    // Then
    expect(mockNavigate).toHaveBeenCalledWith(NEW_HOUSEHOLD_PATH);
  });

  test("given the new household's address then Build's household section and bar show, and no saved household is looked for", async () => {
    // Given
    const requests = signedInWith([userHouseholdItem()]);

    // When
    renderPage(NEW_HOUSEHOLD_ID);

    // Then
    const bar = await screen.findByRole('region', { name: 'Household actions' });
    expect(screen.getByRole('button', { name: 'Rename the household' })).toHaveTextContent(
      UNTITLED_HOUSEHOLD
    );
    expect(within(bar).getByRole('button', { name: 'Save household' })).toBeInTheDocument();
    expect(screen.queryByText(NOT_SAVED_NOTICE)).not.toBeInTheDocument();
    expect(screen.queryByText(CANNOT_OPEN_NOTICE)).not.toBeInTheDocument();
    expect(
      requests.some((request) => request.path.endsWith(`/v2/user-households/${NEW_HOUSEHOLD_ID}`))
    ).toBe(false);
  });

  test("given a saved household's address then its own page shows its name, who it describes, when it was saved and its people's inputs", async () => {
    // Given
    signedInWith([userHouseholdItem()]);

    // When
    renderPage(SAVED_HOUSEHOLD_IDS.FAMILY);

    // Then
    expect(
      await screen.findByRole('heading', { level: 1, name: FAMILY_LABEL })
    ).toBeInTheDocument();
    expect(screen.getByText(FAMILY_SUMMARY)).toBeInTheDocument();
    const inputs = screen.getByRole('table', { name: HOUSEHOLD_INPUTS_TABLE });
    for (const person of FAMILY_PEOPLE) {
      expect(within(inputs).getAllByText(person).length).toBeGreaterThan(0);
    }
    expect(screen.getByRole('button', { name: 'Delete this household' })).toBeEnabled();
    expect(screen.queryByRole('heading', { name: 'Your households' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open' })).not.toBeInTheDocument();
  });

  test("given a saved household's page then it lists the reports that include it, newest first, each with its name", async () => {
    // Given
    const requests = signedInWith([userHouseholdItem()], {}, familyReportItems());

    // When
    renderPage(SAVED_HOUSEHOLD_IDS.FAMILY);

    // Then: the society-wide report, current law alone, then the reform's
    const rows = await householdReportRows();
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(new RegExp(`^${FAMILY_REPORT_NAMES.SOCIETY_WIDE} · `)),
      expect.stringMatching(new RegExp(`^${FAMILY_REPORT_NAMES.CURRENT_LAW} · `)),
      expect.stringMatching(new RegExp(`^${FAMILY_REPORT_NAMES.REFORM} · `)),
    ]);
    // One read, filtered by the household, and none of each report's households
    const reportReads = requests.filter((request) => request.path.startsWith('/v2/user-reports'));
    expect(reportReads).toEqual([
      expect.objectContaining({
        method: 'GET',
        path: '/v2/user-reports',
        query: expect.objectContaining({ user_household_id: SAVED_HOUSEHOLD_IDS.FAMILY }),
      }),
    ]);
    // Above "Delete this household"
    const deleteButton = screen.getByRole('button', { name: 'Delete this household' });
    expect(
      rows[2].compareDocumentPosition(deleteButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  test('given a household with no reports then its page says No reports yet and offers a run', async () => {
    // Given
    signedInWith([userHouseholdItem()]);

    // When
    renderPage(SAVED_HOUSEHOLD_IDS.FAMILY);

    // Then: the run box, then the list, then Delete
    const list = await screen.findByRole('region', { name: HOUSEHOLD_REPORTS_HEADING });
    expect(await within(list).findByText('No reports yet.')).toBeInTheDocument();
    const box = await screen.findByRole('region', { name: HOUSEHOLD_RUN_BOX });
    expect(box.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const deleteButton = screen.getByRole('button', { name: 'Delete this household' });
    expect(
      list.compareDocumentPosition(deleteButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  test('given a household with a report then its page still offers a run, above the list', async () => {
    // Given: only the society-wide report it is on
    signedInWith([userHouseholdItem()], {}, [familyReportItems()[2]]);

    // When
    renderPage(SAVED_HOUSEHOLD_IDS.FAMILY);

    // Then
    expect(await householdReportRows()).toHaveLength(1);
    const box = screen.getByRole('region', { name: HOUSEHOLD_RUN_BOX });
    const list = screen.getByRole('region', { name: HOUSEHOLD_REPORTS_HEADING });
    expect(box.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('given its reports still being read then its page already offers a run', async () => {
    // Given: the read of its reports is not answered
    signedInWith([userHouseholdItem()], { reportReadsWaitFor: new Promise(() => {}) }, [
      familyReportItems()[2],
    ]);

    // When
    renderPage(SAVED_HOUSEHOLD_IDS.FAMILY);

    // Then
    const list = await screen.findByRole('region', { name: HOUSEHOLD_REPORTS_HEADING });
    expect(within(list).getByRole('status', { name: 'Loading the reports' })).toBeInTheDocument();
    expect(
      within(list).queryByRole('button', { name: /view results|open/i })
    ).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: HOUSEHOLD_RUN_BOX })).toBeInTheDocument();
  });

  test('given a failed read of its reports then the page says so and can try again', async () => {
    // Given: the first read fails, the next answers
    const user = userEvent.setup();
    signedInWith([userHouseholdItem()], { reportReads: 1 }, [familyReportItems()[0]]);
    renderPage(SAVED_HOUSEHOLD_IDS.FAMILY);
    const list = await screen.findByRole('region', { name: HOUSEHOLD_REPORTS_HEADING });
    const failure = await within(list).findByRole('alert');
    expect(failure).toHaveTextContent(HOUSEHOLD_REPORTS_FAILED);
    expect(await screen.findByRole('region', { name: HOUSEHOLD_RUN_BOX })).toBeInTheDocument();

    // When
    await user.click(within(failure).getByRole('button', { name: 'Try again' }));

    // Then
    const rows = await householdReportRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent(new RegExp(`^${FAMILY_REPORT_NAMES.REFORM} · `));
    expect(within(list).queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: HOUSEHOLD_RUN_BOX })).toBeInTheDocument();
  });

  test('given a failed read of its reports after they were listed then the page keeps listing them', async () => {
    // Given: the first read answers, every later one fails
    const requests = signedInWith([userHouseholdItem()], { laterReportReadsFail: true }, [
      familyReportItems()[0],
    ]);
    const { queryClient } = renderPage(SAVED_HOUSEHOLD_IDS.FAMILY);
    expect(await householdReportRows()).toHaveLength(1);

    // When: the list is read again, as when the reader comes back to the page later
    await act(() =>
      queryClient.refetchQueries({ queryKey: flagshipReportQueryKeys.includingAnyHousehold })
    );

    // Then
    expect(requests.filter((request) => request.path === '/v2/user-reports')).toHaveLength(2);
    const rows = await householdReportRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent(new RegExp(`^${FAMILY_REPORT_NAMES.REFORM} · `));
    const list = screen.getByRole('region', { name: HOUSEHOLD_REPORTS_HEADING });
    expect(within(list).queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: HOUSEHOLD_RUN_BOX })).toBeInTheDocument();
  });

  test("given a report's row then it opens the report at its user-report association's address", async () => {
    // Given
    const user = userEvent.setup();
    signedInWith([userHouseholdItem()], {}, [familyReportItems()[2]]);
    renderPage(SAVED_HOUSEHOLD_IDS.FAMILY);
    const [row] = await householdReportRows();

    // When
    await user.click(within(row).getByRole('button', { name: /view results|open/i }));

    // Then
    expect(mockNavigate).toHaveBeenCalledWith(`/us/report/${FAMILY_REPORT_IDS.SOCIETY_WIDE}`);
  });

  test("given a saved household's page then it offers a run between its inputs and Delete", async () => {
    // Given
    signedInWith([userHouseholdItem()]);

    // When
    renderPage(SAVED_HOUSEHOLD_IDS.FAMILY);

    // Then: its own year, under current law, after its inputs and before Delete
    const box = await screen.findByRole('region', { name: 'Create a report for this household' });
    expect(
      within(box).getByRole('button', { name: `Year: ${SAVED_HOUSEHOLD_YEAR}` })
    ).toBeInTheDocument();
    expect(within(box).getByRole('button', { name: 'Reform: Current law' })).toBeInTheDocument();
    const inputs = screen.getByRole('table', { name: HOUSEHOLD_INPUTS_TABLE });
    const deleteButton = screen.getByRole('button', { name: 'Delete this household' });
    expect(inputs.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      box.compareDocumentPosition(deleteButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  test('given "All households" on a household\'s page then the list\'s address opens', async () => {
    // Given
    const user = userEvent.setup();
    signedInWith([userHouseholdItem()]);
    renderPage(SAVED_HOUSEHOLD_IDS.FAMILY);

    // When
    await user.click(await screen.findByRole('button', { name: 'All households' }));

    // Then
    expect(mockNavigate).toHaveBeenCalledWith(US_HOUSEHOLDS_PATH);
  });

  test('given "Delete this household" on its page, once confirmed, then it is deleted and the list\'s address takes the page\'s place', async () => {
    // Given
    const user = userEvent.setup();
    const requests = signedInWith([userHouseholdItem()]);
    renderPage(SAVED_HOUSEHOLD_IDS.FAMILY);

    // When
    await user.click(await screen.findByRole('button', { name: 'Delete this household' }));
    const question = await screen.findByRole('alertdialog', { name: `Delete “${FAMILY_LABEL}”?` });
    expect(question).toHaveAccessibleDescription(`Delete “${FAMILY_LABEL}”?`);
    await user.click(within(question).getByRole('button', { name: 'Delete household' }));

    // Then
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith(US_HOUSEHOLDS_PATH, { replace: true })
    );
    expect(requests.filter((request) => request.method === 'DELETE')).toHaveLength(1);
  });

  test('given a delete on its page that fails then the page says which household and why, and stays open', async () => {
    // Given
    const user = userEvent.setup();
    signedInWith([userHouseholdItem()], { remove: true });
    renderPage(SAVED_HOUSEHOLD_IDS.FAMILY);

    // When
    await user.click(await screen.findByRole('button', { name: 'Delete this household' }));
    await user.click(await screen.findByRole('button', { name: 'Delete household' }));

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(
      `“${FAMILY_LABEL}” could not be deleted. ${SAVED_WORK_UNAVAILABLE}`
    );
    expect(screen.getByRole('heading', { level: 1, name: FAMILY_LABEL })).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("given an address whose ID is not a saved household's ID then the page says it is not among the saved households, and asks for nothing", async () => {
    // Given
    const requests = signedInWith([userHouseholdItem()]);

    // When
    renderPage('not-a-saved-household');

    // Then
    expect(await screen.findByText(NOT_SAVED_NOTICE)).toBeInTheDocument();
    expect(requests.filter((request) => request.path.includes('not-a-saved-household'))).toEqual(
      []
    );
  });

  test("given the address of a household that cannot open here, with the app's retries, then the page says so at once", async () => {
    // Given
    signedInWith([userHouseholdItem(), v1OnlyRow]);

    // When
    renderPage(SAVED_HOUSEHOLD_IDS.V1_ONLY, { withAppRetries: true });

    // Then
    expect(await screen.findByText(CANNOT_OPEN_NOTICE)).toBeInTheDocument();
  });

  test('given a household deleted on its page then the list, shown again, no longer has it', async () => {
    // Given
    const user = userEvent.setup();
    signedInWith([userHouseholdItem(), v1OnlyRow]);
    const { showAddress } = renderPage();
    await screen.findByRole('listitem', { name: FAMILY_LABEL });
    showAddress(SAVED_HOUSEHOLD_IDS.FAMILY);

    // When
    await user.click(await screen.findByRole('button', { name: 'Delete this household' }));
    await user.click(await screen.findByRole('button', { name: 'Delete household' }));
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith(US_HOUSEHOLDS_PATH, { replace: true })
    );
    showAddress();

    // Then
    expect(screen.getByRole('listitem', { name: V1_ONLY_LABEL })).toBeInTheDocument();
    expect(screen.queryByRole('listitem', { name: FAMILY_LABEL })).not.toBeInTheDocument();
  });

  test("given a rename that finishes after another household's rename opened then that dialog stays open", async () => {
    // Given
    const user = userEvent.setup();
    let answerRename: () => void = () => {};
    signedInWith([userHouseholdItem(), v1OnlyRow], {
      renameWaitsFor: new Promise<void>((resolve) => {
        answerRename = resolve;
      }),
    });
    renderPage();
    const familyRow = await screen.findByRole('listitem', { name: FAMILY_LABEL });
    await user.click(within(familyRow).getByRole('button', { name: 'Rename' }));
    const familyDialog = await screen.findByRole('dialog', { name: 'Rename household' });
    const nameField = within(familyDialog).getByRole('textbox', { name: 'Household name' });
    await user.clear(nameField);
    await user.type(nameField, 'Our new family');
    await user.click(within(familyDialog).getByRole('button', { name: 'Rename' }));
    // Cancel waits for the rename; Escape closes the dialog meanwhile.
    await user.keyboard('{Escape}');

    // When
    const otherRow = screen.getByRole('listitem', { name: V1_ONLY_LABEL });
    await user.click(within(otherRow).getByRole('button', { name: 'Rename' }));
    const otherDialog = await screen.findByRole('dialog', { name: 'Rename household' });
    answerRename();

    // Then
    // The open dialog hides the list from the accessibility tree.
    await waitFor(() =>
      expect(
        screen.getByRole('listitem', { name: 'Our new family', hidden: true })
      ).toBeInTheDocument()
    );
    expect(otherDialog).toBeInTheDocument();
    expect(within(otherDialog).getByRole('textbox', { name: 'Household name' })).toHaveValue(
      V1_ONLY_LABEL
    );
  });

  test('given the address of a household that is not saved then the page says so, with the way back to the list', async () => {
    // Given
    signedInWith([userHouseholdItem()]);

    // When
    renderPage(UNKNOWN_SAVED_HOUSEHOLD_ID);

    // Then
    expect(await screen.findByText(NOT_SAVED_NOTICE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All households' })).toBeInTheDocument();
  });

  test('given the address of a household that cannot open here then the page says so', async () => {
    // Given
    signedInWith([userHouseholdItem(), v1OnlyRow]);

    // When
    renderPage(SAVED_HOUSEHOLD_IDS.V1_ONLY);

    // Then
    expect(await screen.findByText(CANNOT_OPEN_NOTICE)).toBeInTheDocument();
  });

  test('given Delete, then Cancel, then nothing is deleted', async () => {
    const user = userEvent.setup();
    const requests = signedInWith([userHouseholdItem()]);
    renderPage();
    const row = await screen.findByRole('listitem', { name: FAMILY_LABEL });

    await user.click(within(row).getByRole('button', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(requests.some((request) => request.method === 'DELETE')).toBe(false);
    expect(screen.getByRole('listitem', { name: FAMILY_LABEL })).toBeInTheDocument();
  });

  test('given a delete that fails then it says which household and why, and keeps it', async () => {
    const user = userEvent.setup();
    signedInWith([userHouseholdItem()], { remove: true });
    renderPage();
    const row = await screen.findByRole('listitem', { name: FAMILY_LABEL });

    await user.click(within(row).getByRole('button', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Delete household' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `“${FAMILY_LABEL}” could not be deleted. ${SAVED_WORK_UNAVAILABLE}`
    );
    expect(screen.getByRole('listitem', { name: FAMILY_LABEL })).toBeInTheDocument();
  });

  test('given a saved household that cannot open then it is listed, and can be renamed or deleted', async () => {
    signedInWith([userHouseholdItem(), v1OnlyRow]);
    renderPage();

    const row = await screen.findByRole('listitem', { name: V1_ONLY_LABEL });
    expect(row).toHaveTextContent('Cannot be opened here');
    // Its household cannot be read, so it has no page to open.
    expect(openButtonOf(row, V1_ONLY_LABEL)).not.toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Rename' })).toBeEnabled();
    expect(within(row).getByRole('button', { name: 'Delete' })).toBeEnabled();
  });

  test('given no accounts then it says saved households are not available', () => {
    mockSavedWork.mockReturnValue({ account: null, scope: 'browser' });
    renderPage();

    expect(screen.getByText('Saved households are not available here.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});
