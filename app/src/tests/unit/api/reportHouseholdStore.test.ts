import { describe, expect, test } from 'vitest';
import {
  ApiReportHouseholdStore,
  ReportHouseholdChangedElsewhereError,
  ReportHouseholdCopyNotRemovedError,
  ReportHouseholdMissingError,
} from '@/api/reportHouseholdStore';
import { HOUSEHOLD_CHANGED_ELSEWHERE_MESSAGE } from '@/tests/fixtures/api/reportHouseholdStoreMocks';
import {
  FAMILY_LABEL,
  LATER_REPORT_YEAR,
  routeRequests,
  SAVED_HOUSEHOLD_IDS,
  SAVED_HOUSEHOLD_YEAR,
  userHouseholdItem,
  V2_HOUSEHOLD_IDS,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import {
  HOUSEHOLD_COPY_REFUSED_MESSAGE,
  unknownVariablesResponse,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  createTestApiContext,
  errorResponse,
  itemResponse,
  listResponse,
  noContentResponse,
  pageResponse,
} from '@/tests/fixtures/api/v2UserMocks';
import type { UserReportHouseholdItem } from '@/types/v2User';

/** The saved economy report: the ID in the report page's URL. */
const USER_REPORT_ID = '11111111-1111-4111-8111-111111111111';
/** Links between the saved report and a saved household. */
const LINK_IDS = {
  FAMILY: '33333333-3333-4333-8333-333333333333',
  RETIRED: '44444444-4444-4444-8444-444444444444',
  /** The family in the year after its own, as a copy moved into that year. */
  FAMILY_COPY: '66666666-6666-4666-8666-666666666666',
  /** The edited copy, saved as a new saved household. */
  EDITED_COPY: '77777777-7777-4777-8777-777777777777',
} as const;
/** The year the family's copy is linked in: the year after the family's own. */
const COPY_YEAR = Number(LATER_REPORT_YEAR);
/** The family's household copied into COPY_YEAR, which the copy's link calculates. */
const COPIED_FAMILY_HOUSEHOLD_ID = '12341234-1234-4234-8234-123412341234';
/** The edited family's household copied into COPY_YEAR: where an edit made elsewhere moves the copy's link. */
const COPIED_EDITED_FAMILY_HOUSEHOLD_ID = '56785678-5678-4678-8678-567856785678';
/** Household reports API v2 created for the links, and their runs. */
const HOUSEHOLD_REPORT_IDS = {
  FAMILY: '55555555-5555-4555-8555-555555555555',
  EDITED_FAMILY: '99999999-9999-4999-8999-999999999999',
} as const;
const RUN_IDS = {
  FAMILY: 'abababab-abab-4bab-8bab-abababababab',
  EDITED_FAMILY: 'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd',
} as const;
/** A new saved household the tab created for a household built on it. */
const NEW_SAVED_HOUSEHOLD_ID = 'efefefef-efef-4fef-8fef-efefefefefef';

const LINKS_PATH = `/v2/user-reports/${USER_REPORT_ID}/households`;
/** The owner's saved households, which hold the names the links do not. */
const SAVED_HOUSEHOLDS_ROUTE = 'GET /v2/user-households';
/** The family's saved household, read to tell whether its new link calculates a copy. */
const SAVED_FAMILY_ROUTE = `GET /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`;
const VARIABLES = ['household_net_income', 'employment_income'];
/** What saveEdit saves an edited copy with: the tab's title and its variables. */
const EDIT = { name: FAMILY_LABEL, variables: VARIABLES } as const;

function reportHouseholdLink(
  overrides: Partial<UserReportHouseholdItem> = {}
): UserReportHouseholdItem {
  return {
    id: LINK_IDS.FAMILY,
    user_report_id: USER_REPORT_ID,
    user_household_id: SAVED_HOUSEHOLD_IDS.FAMILY,
    year: 2026,
    report_id: HOUSEHOLD_REPORT_IDS.FAMILY,
    current_run_id: RUN_IDS.FAMILY,
    household_id: V2_HOUSEHOLD_IDS.FAMILY,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

function reportHouseholdStore() {
  const { fetchMock, context } = createTestApiContext('us');
  return { store: new ApiReportHouseholdStore(context, USER_REPORT_ID), fetchMock };
}

describe('ApiReportHouseholdStore', () => {
  test("given the saved report's households then they are listed in API v2's order, each with its saved household's name, from one request naming only the country", async () => {
    const { store, fetchMock } = reportHouseholdStore();
    const familyLink = reportHouseholdLink();
    const retiredLink = reportHouseholdLink({
      id: LINK_IDS.RETIRED,
      user_household_id: SAVED_HOUSEHOLD_IDS.RETIRED,
      created_at: '2026-11-30T10:00:00Z',
    });
    const requests = routeRequests(fetchMock, {
      [`GET ${LINKS_PATH}`]: () => listResponse([retiredLink, familyLink]),
      [SAVED_HOUSEHOLDS_ROUTE]: () =>
        pageResponse([
          userHouseholdItem(),
          userHouseholdItem({ id: SAVED_HOUSEHOLD_IDS.RETIRED, name: null }),
        ]),
    });

    const listed = await store.list();

    // The route refuses paging parameters: it answers every link at once.
    expect(requests.find((request) => request.path === LINKS_PATH)?.query).toEqual({
      country_id: 'us',
    });
    expect(listed.map((entry) => [entry.id, entry.name])).toEqual([
      [LINK_IDS.RETIRED, null],
      [LINK_IDS.FAMILY, FAMILY_LABEL],
    ]);
    expect(listed[1]).toEqual({
      id: LINK_IDS.FAMILY,
      savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
      name: FAMILY_LABEL,
      year: 2026,
      householdId: V2_HOUSEHOLD_IDS.FAMILY,
      reportId: HOUSEHOLD_REPORT_IDS.FAMILY,
      runId: RUN_IDS.FAMILY,
      isCopy: false,
    });
  });

  test("given a link that calculates a copy of its saved household then it is listed as a copy, and a link that calculates the saved household's own household is not", async () => {
    const { store, fetchMock } = reportHouseholdStore();
    routeRequests(fetchMock, {
      [`GET ${LINKS_PATH}`]: () => listResponse([reportHouseholdLink(), copyLink()]),
      [SAVED_HOUSEHOLDS_ROUTE]: () => pageResponse([userHouseholdItem()]),
    });

    const listed = await store.list();

    expect(listed.map((entry) => [entry.id, entry.isCopy])).toEqual([
      [LINK_IDS.FAMILY, false],
      [LINK_IDS.FAMILY_COPY, true],
    ]);
  });

  test("given a link whose saved household is not among the owner's then it is listed as a copy", async () => {
    const { store, fetchMock } = reportHouseholdStore();
    routeRequests(fetchMock, {
      [`GET ${LINKS_PATH}`]: () => listResponse([reportHouseholdLink()]),
      [SAVED_HOUSEHOLDS_ROUTE]: () => pageResponse([]),
    });

    const listed = await store.list();

    expect(listed.map((entry) => entry.isCopy)).toEqual([true]);
  });

  test('given a household built on the tab then a new saved household named with the tab title is added to the report', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      'POST /v2/user-households': () =>
        itemResponse(userHouseholdItem({ id: NEW_SAVED_HOUSEHOLD_ID, name: 'Household 1' }), 201),
      [`POST ${LINKS_PATH}`]: () =>
        itemResponse(reportHouseholdLink({ user_household_id: NEW_SAVED_HOUSEHOLD_ID }), 201),
    });

    const added = await store.addBuilt({
      householdId: V2_HOUSEHOLD_IDS.FAMILY,
      name: 'Household 1',
      year: 2026,
      variables: VARIABLES,
    });

    // Never an existing saved household: two built alike are two saved households.
    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'POST /v2/user-households',
      `POST ${LINKS_PATH}`,
    ]);
    expect(requests[0].body).toEqual({
      country_id: 'us',
      household_id: V2_HOUSEHOLD_IDS.FAMILY,
      name: 'Household 1',
    });
    expect(requests[1].query.country_id).toBe('us');
    expect(requests[1].body).toEqual({
      user_household_id: NEW_SAVED_HOUSEHOLD_ID,
      year: 2026,
      variables: VARIABLES,
    });
    expect(added.savedHouseholdId).toBe(NEW_SAVED_HOUSEHOLD_ID);
    expect(added.name).toBe('Household 1');
    expect(added.reportId).toBe(HOUSEHOLD_REPORT_IDS.FAMILY);
    expect(added.runId).toBe(RUN_IDS.FAMILY);
  });

  test('given a saved household added with no variables then the link names none, and the country goes only in the query', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      [`POST ${LINKS_PATH}`]: () => itemResponse(reportHouseholdLink(), 201),
    });

    const added = await store.addSaved({
      savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
      name: FAMILY_LABEL,
      year: 2027,
      variables: [],
    });

    expect(requests[0]?.query.country_id).toBe('us');
    expect(requests[0]?.body).toEqual({
      user_household_id: SAVED_HOUSEHOLD_IDS.FAMILY,
      year: 2027,
    });
    expect(added.name).toBe(FAMILY_LABEL);
  });

  test("given variables API v2's model no longer has then they are dropped and the household is linked with the rest", async () => {
    const { store, fetchMock } = reportHouseholdStore();
    let linkPosts = 0;
    const requests = routeRequests(fetchMock, {
      [`POST ${LINKS_PATH}`]: () => {
        linkPosts += 1;
        return linkPosts === 1
          ? unknownVariablesResponse(['employment_income'])
          : itemResponse(reportHouseholdLink(), 201);
      },
    });

    await expect(
      store.addSaved({
        savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
        name: FAMILY_LABEL,
        year: 2026,
        variables: VARIABLES,
      })
    ).resolves.toEqual(expect.objectContaining({ id: LINK_IDS.FAMILY }));

    expect(requests.map((request) => request.body)).toEqual([
      { user_household_id: SAVED_HOUSEHOLD_IDS.FAMILY, year: 2026, variables: VARIABLES },
      {
        user_household_id: SAVED_HOUSEHOLD_IDS.FAMILY,
        year: 2026,
        variables: ['household_net_income'],
      },
    ]);
  });

  test('given a copy into the year asked for then the link confirms the copy with copy_into_year', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      [`POST ${LINKS_PATH}`]: () => itemResponse(copyLink(), 201),
      [SAVED_FAMILY_ROUTE]: () => itemResponse(userHouseholdItem()),
    });

    await store.addSaved({
      savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
      name: FAMILY_LABEL,
      year: COPY_YEAR,
      variables: [],
      copyIntoYear: true,
    });

    expect(linkBodies(requests)).toEqual([
      { user_household_id: SAVED_HOUSEHOLD_IDS.FAMILY, year: COPY_YEAR, copy_into_year: true },
    ]);
  });

  test('given a copy into the year linked then the added household is a copy', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    routeRequests(fetchMock, {
      [`POST ${LINKS_PATH}`]: () => itemResponse(copyLink(), 201),
      [SAVED_FAMILY_ROUTE]: () => itemResponse(userHouseholdItem()),
    });

    const added = await store.addSaved({
      savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
      name: FAMILY_LABEL,
      year: COPY_YEAR,
      variables: [],
      copyIntoYear: true,
    });

    expect(added).toEqual(copiedEntry());
  });

  test("given a copy into the year asked for but API v2 links the saved household's own household then the added household is not a copy", async () => {
    // Given: the saved household was changed into the year after the picker read it
    const { store, fetchMock } = reportHouseholdStore();
    routeRequests(fetchMock, {
      [`POST ${LINKS_PATH}`]: () =>
        itemResponse(reportHouseholdLink({ id: LINK_IDS.FAMILY_COPY, year: COPY_YEAR }), 201),
      [SAVED_FAMILY_ROUTE]: () => itemResponse(userHouseholdItem()),
    });

    // When
    const added = await store.addSaved({
      savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
      name: FAMILY_LABEL,
      year: COPY_YEAR,
      variables: [],
      copyIntoYear: true,
    });

    // Then
    expect(added.isCopy).toBe(false);
  });

  test('given the saved household cannot be read after a copy into the year is linked then the added household is taken as a copy', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    routeRequests(fetchMock, {
      [`POST ${LINKS_PATH}`]: () => itemResponse(copyLink(), 201),
      [SAVED_FAMILY_ROUTE]: () => errorResponse(503, 'The database is unavailable.'),
    });

    const added = await store.addSaved({
      savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
      name: FAMILY_LABEL,
      year: COPY_YEAR,
      variables: [],
      copyIntoYear: true,
    });

    expect(added.isCopy).toBe(true);
  });

  test('given no copy into the year asked for then the link sends no copy_into_year', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      [`POST ${LINKS_PATH}`]: () => itemResponse(reportHouseholdLink(), 201),
    });

    const added = await store.addSaved({
      savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
      name: FAMILY_LABEL,
      year: Number(SAVED_HOUSEHOLD_YEAR),
      variables: [],
      copyIntoYear: false,
    });

    // Without copy_into_year API v2 links only the saved household's own
    // household, so nothing more is read.
    expect(requests.map((request) => request.body)).toEqual([
      { user_household_id: SAVED_HOUSEHOLD_IDS.FAMILY, year: Number(SAVED_HOUSEHOLD_YEAR) },
    ]);
    expect(added.isCopy).toBe(false);
  });

  test("given a copy into the year asked for and variables API v2's model no longer has then the link sent again confirms the copy too", async () => {
    const { store, fetchMock } = reportHouseholdStore();
    let linkPosts = 0;
    const requests = routeRequests(fetchMock, {
      [`POST ${LINKS_PATH}`]: () => {
        linkPosts += 1;
        return linkPosts === 1
          ? unknownVariablesResponse(['employment_income'])
          : itemResponse(copyLink(), 201);
      },
      [SAVED_FAMILY_ROUTE]: () => itemResponse(userHouseholdItem()),
    });

    await store.addSaved({
      savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
      name: FAMILY_LABEL,
      year: COPY_YEAR,
      variables: VARIABLES,
      copyIntoYear: true,
    });

    expect(linkBodies(requests)).toEqual([
      {
        user_household_id: SAVED_HOUSEHOLD_IDS.FAMILY,
        year: COPY_YEAR,
        variables: VARIABLES,
        copy_into_year: true,
      },
      {
        user_household_id: SAVED_HOUSEHOLD_IDS.FAMILY,
        year: COPY_YEAR,
        variables: ['household_net_income'],
        copy_into_year: true,
      },
    ]);
  });

  test('given API v2 refuses the copy into the year then its reason is passed on and the link is not sent again', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      [`POST ${LINKS_PATH}`]: () => errorResponse(422, HOUSEHOLD_COPY_REFUSED_MESSAGE),
    });

    await expect(
      store.addSaved({
        savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
        name: FAMILY_LABEL,
        year: COPY_YEAR,
        variables: VARIABLES,
        copyIntoYear: true,
      })
    ).rejects.toThrow(HOUSEHOLD_COPY_REFUSED_MESSAGE);

    expect(requests).toHaveLength(1);
  });

  test('given the link fails after a new saved household is created then that saved household is deleted and the failure is passed on', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      'POST /v2/user-households': () =>
        itemResponse(userHouseholdItem({ id: NEW_SAVED_HOUSEHOLD_ID, name: 'Household 1' }), 201),
      [`POST ${LINKS_PATH}`]: () => errorResponse(503, 'The simulation service is unavailable.'),
      [`DELETE /v2/user-households/${NEW_SAVED_HOUSEHOLD_ID}`]: () => noContentResponse(),
    });

    await expect(
      store.addBuilt({
        householdId: V2_HOUSEHOLD_IDS.FAMILY,
        name: 'Household 1',
        year: 2026,
        variables: VARIABLES,
      })
    ).rejects.toThrow('The simulation service is unavailable.');

    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'POST /v2/user-households',
      `POST ${LINKS_PATH}`,
      `DELETE /v2/user-households/${NEW_SAVED_HOUSEHOLD_ID}`,
    ]);
  });

  test("given a new run of the link's household report then the link shows that run", async () => {
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      [`PATCH ${LINKS_PATH}/${LINK_IDS.FAMILY}`]: () =>
        itemResponse(reportHouseholdLink({ current_run_id: RUN_IDS.EDITED_FAMILY })),
    });

    const shown = await store.setCurrentRun(ownedEntry(), RUN_IDS.EDITED_FAMILY);

    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      `PATCH ${LINKS_PATH}/${LINK_IDS.FAMILY}`,
    ]);
    expect(requests[0]?.body).toEqual({ current_run_id: RUN_IDS.EDITED_FAMILY });
    expect(shown).toEqual({ ...ownedEntry(), runId: RUN_IDS.EDITED_FAMILY });
  });

  test("given a new run of a copy's household report then the link shows that run and is still a copy", async () => {
    const { store, fetchMock } = reportHouseholdStore();
    routeRequests(fetchMock, {
      [`PATCH ${LINKS_PATH}/${LINK_IDS.FAMILY_COPY}`]: () =>
        itemResponse(copyLink({ current_run_id: RUN_IDS.EDITED_FAMILY })),
    });

    const shown = await store.setCurrentRun(copiedEntry(), RUN_IDS.EDITED_FAMILY);

    expect(shown).toEqual({ ...copiedEntry(), runId: RUN_IDS.EDITED_FAMILY });
  });

  test('given a rename then the saved household is renamed', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () =>
        itemResponse(userHouseholdItem({ name: 'The Smiths' })),
    });
    await store.rename(ownedEntry(), '  The Smiths  ');

    expect(requests.find((request) => request.method === 'PATCH')?.body).toEqual({
      name: 'The Smiths',
    });
  });

  test('given edited inputs then the saved household is pointed at them and the moved link is answered', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    const movedLink = reportHouseholdLink({
      household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
      report_id: HOUSEHOLD_REPORT_IDS.EDITED_FAMILY,
      current_run_id: RUN_IDS.EDITED_FAMILY,
    });
    const requests = routeRequests(fetchMock, {
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () =>
        itemResponse(userHouseholdItem({ household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY })),
      [`GET ${LINKS_PATH}`]: () => listResponse([movedLink]),
      [SAVED_HOUSEHOLDS_ROUTE]: () =>
        pageResponse([userHouseholdItem({ household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY })]),
    });

    const moved = await store.saveEdit(ownedEntry(), V2_HOUSEHOLD_IDS.EDITED_FAMILY, EDIT);

    expect(requests.find((request) => request.method === 'PATCH')?.body).toEqual({
      household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
    });
    expect(moved.householdId).toBe(V2_HOUSEHOLD_IDS.EDITED_FAMILY);
    expect(moved.reportId).toBe(HOUSEHOLD_REPORT_IDS.EDITED_FAMILY);
    expect(moved.runId).toBe(RUN_IDS.EDITED_FAMILY);
  });

  test('given the same inputs again then the saved household is not changed and its link is read again', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      [`GET ${LINKS_PATH}`]: () => listResponse([reportHouseholdLink()]),
      [SAVED_HOUSEHOLDS_ROUTE]: () => pageResponse([userHouseholdItem()]),
    });

    const read = await store.saveEdit(ownedEntry(), V2_HOUSEHOLD_IDS.FAMILY, EDIT);

    expect(requests.map((request) => request.method)).toEqual(['GET', 'GET']);
    expect(read.reportId).toBe(HOUSEHOLD_REPORT_IDS.FAMILY);
  });

  test('given an earlier edit moved the saved household without the tab hearing then asking for the earlier inputs points it back at them', async () => {
    // Given: the tab still holds the family's household, but the saved
    // household, and so its link, has moved to the edited one (the edit's
    // answer was lost)
    const { store, fetchMock } = reportHouseholdStore();
    let familyHouseholdId: string = V2_HOUSEHOLD_IDS.EDITED_FAMILY;
    const requests = routeRequests(fetchMock, {
      [`GET ${LINKS_PATH}`]: () =>
        listResponse([
          familyHouseholdId === V2_HOUSEHOLD_IDS.EDITED_FAMILY
            ? reportHouseholdLink({
                household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
                report_id: HOUSEHOLD_REPORT_IDS.EDITED_FAMILY,
                current_run_id: RUN_IDS.EDITED_FAMILY,
              })
            : reportHouseholdLink(),
        ]),
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: (request) => {
        familyHouseholdId = request.body.household_id;
        return itemResponse(userHouseholdItem({ household_id: familyHouseholdId }));
      },
      [SAVED_HOUSEHOLDS_ROUTE]: () =>
        pageResponse([userHouseholdItem({ household_id: familyHouseholdId })]),
    });

    // When
    const read = await store.saveEdit(ownedEntry(), V2_HOUSEHOLD_IDS.FAMILY, EDIT);

    // Then
    expect(requests.find((request) => request.method === 'PATCH')?.body).toEqual({
      household_id: V2_HOUSEHOLD_IDS.FAMILY,
    });
    expect(read.householdId).toBe(V2_HOUSEHOLD_IDS.FAMILY);
    expect(read.reportId).toBe(HOUSEHOLD_REPORT_IDS.FAMILY);
  });

  test("given an edited copy then a new saved household with the edited household and the copy's name is linked in the copy's year in its place, and the original saved household is not changed", async () => {
    // Given
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, editedCopyRoutes());

    // When
    const saved = await store.saveEdit(copiedEntry(), V2_HOUSEHOLD_IDS.EDITED_FAMILY, EDIT);

    // Then: nothing is sent to the original saved household
    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'POST /v2/user-households',
      `POST ${LINKS_PATH}`,
      `DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY_COPY}`,
    ]);
    expect(requests[0]?.body).toEqual({
      country_id: 'us',
      household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
      name: FAMILY_LABEL,
    });
    expect(requests[1]?.body).toEqual({
      user_household_id: NEW_SAVED_HOUSEHOLD_ID,
      year: COPY_YEAR,
      variables: VARIABLES,
    });
    expect(saved).toEqual(editedCopyEntry());
  });

  test("given an edited copy whose new link fails then the new saved household is deleted, the copy's link stays, and the failure is passed on", async () => {
    // Given
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      ...editedCopyRoutes(),
      [`POST ${LINKS_PATH}`]: () => errorResponse(503, 'The simulation service is unavailable.'),
      [`DELETE /v2/user-households/${NEW_SAVED_HOUSEHOLD_ID}`]: () => noContentResponse(),
    });

    // When
    await expect(
      store.saveEdit(copiedEntry(), V2_HOUSEHOLD_IDS.EDITED_FAMILY, EDIT)
    ).rejects.toThrow('The simulation service is unavailable.');

    // Then
    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'POST /v2/user-households',
      `POST ${LINKS_PATH}`,
      `DELETE /v2/user-households/${NEW_SAVED_HOUSEHOLD_ID}`,
    ]);
  });

  test('given an edited copy whose old link cannot be deleted then the new link is kept and handed back with the reason', async () => {
    // Given
    const { store, fetchMock } = reportHouseholdStore();
    routeRequests(fetchMock, {
      ...editedCopyRoutes(),
      [`DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY_COPY}`]: () =>
        errorResponse(503, 'The database is unavailable.'),
    });

    // When
    const failure = await store
      .saveEdit(copiedEntry(), V2_HOUSEHOLD_IDS.EDITED_FAMILY, EDIT)
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(ReportHouseholdCopyNotRemovedError);
    expect((failure as ReportHouseholdCopyNotRemovedError).entry).toEqual(editedCopyEntry());
    expect((failure as ReportHouseholdCopyNotRemovedError).message).toContain(
      'The database is unavailable.'
    );
  });

  test('given an edited copy whose old link is already gone then the edit is saved as the new link', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    routeRequests(fetchMock, {
      ...editedCopyRoutes(),
      [`DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY_COPY}`]: () =>
        errorResponse(404, 'Household on the report not found'),
    });

    await expect(
      store.saveEdit(copiedEntry(), V2_HOUSEHOLD_IDS.EDITED_FAMILY, EDIT)
    ).resolves.toEqual(editedCopyEntry());
  });

  test('given a copy calculated again with the same inputs then nothing is changed and its link is answered as read', async () => {
    // Given: the copy's link was moved elsewhere to a new household report
    // of the same household
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      [`GET ${LINKS_PATH}`]: () =>
        listResponse([
          copyLink({
            report_id: HOUSEHOLD_REPORT_IDS.EDITED_FAMILY,
            current_run_id: RUN_IDS.EDITED_FAMILY,
          }),
        ]),
      [SAVED_HOUSEHOLDS_ROUTE]: () => pageResponse([userHouseholdItem()]),
    });

    // When
    const saved = await store.saveEdit(copiedEntry(), COPIED_FAMILY_HOUSEHOLD_ID, EDIT);

    // Then
    expect(requests.map((request) => request.method)).toEqual(['GET', 'GET']);
    expect(saved).toEqual({
      ...copiedEntry(),
      reportId: HOUSEHOLD_REPORT_IDS.EDITED_FAMILY,
      runId: RUN_IDS.EDITED_FAMILY,
    });
  });

  test("given an edited copy then its new saved household takes the tab's title, not the copy's name", async () => {
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, editedCopyRoutes());

    await store.saveEdit(copiedEntry(), V2_HOUSEHOLD_IDS.EDITED_FAMILY, {
      name: 'The Smiths',
      variables: VARIABLES,
    });

    expect(requests[0]?.body).toEqual({
      country_id: 'us',
      household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
      name: 'The Smiths',
    });
  });

  test('given the same inputs again and the link became a copy elsewhere then it rejects with ReportHouseholdChangedElsewhereError, and the saved household is not pointed back', async () => {
    // Given: the saved household was moved into another year elsewhere, so
    // API v2 moved this link to its copy into the link's year
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      [`GET ${LINKS_PATH}`]: () =>
        listResponse([reportHouseholdLink({ household_id: COPIED_FAMILY_HOUSEHOLD_ID })]),
      [SAVED_HOUSEHOLDS_ROUTE]: () =>
        pageResponse([userHouseholdItem({ household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY })]),
    });

    // When
    const failure = await store
      .saveEdit(ownedEntry(), V2_HOUSEHOLD_IDS.FAMILY, EDIT)
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(ReportHouseholdChangedElsewhereError);
    expect((failure as Error).message).toBe(HOUSEHOLD_CHANGED_ELSEWHERE_MESSAGE);
    expect(requests.map((request) => request.method)).toEqual(['GET', 'GET']);
  });

  test('given a copy calculated again with the same inputs and its link moved elsewhere to another household then it rejects with ReportHouseholdChangedElsewhereError and sends nothing', async () => {
    // Given: the family was edited elsewhere, so API v2 moved the copy's
    // link to the edited household's copy into the link's year
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      [`GET ${LINKS_PATH}`]: () =>
        listResponse([
          copyLink({
            household_id: COPIED_EDITED_FAMILY_HOUSEHOLD_ID,
            report_id: HOUSEHOLD_REPORT_IDS.EDITED_FAMILY,
            current_run_id: RUN_IDS.EDITED_FAMILY,
          }),
        ]),
      [SAVED_HOUSEHOLDS_ROUTE]: () =>
        pageResponse([userHouseholdItem({ household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY })]),
    });

    // When
    const failure = await store
      .saveEdit(copiedEntry(), COPIED_FAMILY_HOUSEHOLD_ID, EDIT)
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(ReportHouseholdChangedElsewhereError);
    expect((failure as Error).message).toBe(HOUSEHOLD_CHANGED_ELSEWHERE_MESSAGE);
    expect(requests.map((request) => request.method)).toEqual(['GET', 'GET']);
  });

  test('given an edit whose link is no longer on the report then it rejects with ReportHouseholdMissingError', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    routeRequests(fetchMock, {
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () =>
        itemResponse(userHouseholdItem({ household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY })),
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      [SAVED_HOUSEHOLDS_ROUTE]: () =>
        pageResponse([userHouseholdItem({ household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY })]),
    });

    await expect(
      store.saveEdit(ownedEntry(), V2_HOUSEHOLD_IDS.EDITED_FAMILY, EDIT)
    ).rejects.toBeInstanceOf(ReportHouseholdMissingError);
  });

  test('given Remove then only the link is deleted and the saved household stays', async () => {
    const { store, fetchMock } = reportHouseholdStore();
    const requests = routeRequests(fetchMock, {
      [`DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY}`]: () => noContentResponse(),
    });

    await store.remove(ownedEntry());

    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      `DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY}`,
    ]);
  });
});

function ownedEntry() {
  return {
    id: LINK_IDS.FAMILY,
    savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
    name: FAMILY_LABEL,
    year: 2026,
    householdId: V2_HOUSEHOLD_IDS.FAMILY,
    reportId: HOUSEHOLD_REPORT_IDS.FAMILY,
    runId: RUN_IDS.FAMILY,
    isCopy: false,
  };
}

/** The family's link in COPY_YEAR, which calculates its household's copy into that year. */
function copyLink(overrides: Partial<UserReportHouseholdItem> = {}): UserReportHouseholdItem {
  return reportHouseholdLink({
    id: LINK_IDS.FAMILY_COPY,
    year: COPY_YEAR,
    household_id: COPIED_FAMILY_HOUSEHOLD_ID,
    ...overrides,
  });
}

/** The family's copy in COPY_YEAR, as the tab holds it. */
function copiedEntry() {
  return {
    ...ownedEntry(),
    id: LINK_IDS.FAMILY_COPY,
    year: COPY_YEAR,
    householdId: COPIED_FAMILY_HOUSEHOLD_ID,
    isCopy: true,
  };
}

/** The edited copy, saved as a new saved household, as the tab holds it. */
function editedCopyEntry() {
  return {
    id: LINK_IDS.EDITED_COPY,
    savedHouseholdId: NEW_SAVED_HOUSEHOLD_ID,
    name: FAMILY_LABEL,
    year: COPY_YEAR,
    householdId: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
    reportId: HOUSEHOLD_REPORT_IDS.EDITED_FAMILY,
    runId: RUN_IDS.EDITED_FAMILY,
    isCopy: false,
  };
}

/** API v2's answers to saving an edited copy as a new saved household. */
function editedCopyRoutes(): Parameters<typeof routeRequests>[1] {
  return {
    'POST /v2/user-households': () =>
      itemResponse(
        userHouseholdItem({
          id: NEW_SAVED_HOUSEHOLD_ID,
          household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
        }),
        201
      ),
    [`POST ${LINKS_PATH}`]: () =>
      itemResponse(
        reportHouseholdLink({
          id: LINK_IDS.EDITED_COPY,
          user_household_id: NEW_SAVED_HOUSEHOLD_ID,
          year: COPY_YEAR,
          household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
          report_id: HOUSEHOLD_REPORT_IDS.EDITED_FAMILY,
          current_run_id: RUN_IDS.EDITED_FAMILY,
        }),
        201
      ),
    [`DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY_COPY}`]: () => noContentResponse(),
  };
}

/** The bodies of the links sent, leaving out the saved household's read. */
function linkBodies(requests: { method: string; path: string; body?: unknown }[]) {
  return requests
    .filter((request) => request.method === 'POST' && request.path === LINKS_PATH)
    .map((request) => request.body);
}
