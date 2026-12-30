import { AccountAssociationRoutes, type ApiStoreContext } from '@/api/v2Associations';
import { withoutUnknownVariables } from '@/api/v2HouseholdCalculations';
import { isV2ApiError } from '@/api/v2UserClient';
import { clampStoreText } from '@/libs/flagship/storeText';
import type {
  UserHouseholdCreateBody,
  UserHouseholdItem,
  UserHouseholdPatchBody,
} from '@/types/v2Households';
import type {
  SharedReportHouseholdItem,
  UserReportHouseholdCreateBody,
  UserReportHouseholdItem,
  UserReportHouseholdPatchBody,
  V2ItemResult,
  V2ListResult,
} from '@/types/v2User';

/**
 * The households on a saved economy report's Household tab, on API v2.
 * Each is a saved household (`/v2/user-households`) linked to the saved
 * report (`/v2/user-reports/{id}/households`) in a year: the link names
 * the household report API v2 created for it, under the economy report's
 * policies and dynamic, and the run of it the tab shows. The saved
 * household's name is the tab's title for it. A household built on the tab
 * is a saved household of its own, even when another holds the same
 * content: each stored household (`/v2/households`) has no name, and two
 * saved households can name one. Removing a household from the report keeps
 * the saved household. A saved household set up for another year is linked
 * as a copy moved into the year (`copy_into_year`): an edit of it on the tab
 * is saved as a new saved household, so the one it was copied from keeps its
 * year. Only the report's owner, in their account, saves here; a shared link
 * lists the households (SharedReportItem.households), and nothing its reader
 * changes is saved.
 */

/** A household on a saved report's tab, as every reader of the report lists it. */
export interface ReportHousehold {
  /** The link between the saved report and the saved household. */
  id: string;
  /**
   * The saved household's name; null when it has none. The tab's title
   * starts from it. On the owner's tab it is a snapshot from the last read,
   * not the tab's title: a rename on the tab does not change it, so a save
   * takes the title from the tab (HouseholdEdit.name).
   */
  name: string | null;
  /** The year the household report calculates: the economy report's, or the year a budget window shows. */
  year: number;
  /** The stored household the report calculates: the saved household's own, or its copy in `year`. */
  householdId: string;
  /** The household report. */
  reportId: string;
  /** The run of it the tab shows. */
  runId: string;
}

/** What a household without a name of its own is called: its place, from 1, among those of its year. */
export const defaultHouseholdName = (place: number) => `Household ${place}`;

/** A household on the owner's tab: the listed fields and the saved household it is. */
export interface OwnedReportHousehold extends ReportHousehold {
  /** The saved household (`/v2/user-households`). */
  savedHouseholdId: string;
  /**
   * The link calculates a copy of its saved household moved into `year`
   * (`householdId` is not the saved household's own household), so an
   * edit is saved as a new saved household rather than changing that one.
   * Also true when the saved household's own household isn't known.
   */
  isCopy: boolean;
}

/** What an edit of a copy is saved with, as a new saved household. */
export interface HouseholdEdit {
  /** The tab's title for the household: the new saved household's name. */
  name: string;
  /** The variables its new link calculates (none: every one). */
  variables: readonly string[];
}

export interface ReportHouseholdStore {
  /** The report's households, in the order they were added. */
  list: () => Promise<OwnedReportHousehold[]>;
  /**
   * Saves a household built on the tab, at its first calculation: a new
   * saved household named with the tab's title, for the stored household,
   * added to the report in `year`.
   */
  addBuilt: (args: {
    householdId: string;
    name: string;
    year: number;
    variables: readonly string[];
  }) => Promise<OwnedReportHousehold>;
  /**
   * Adds one of the owner's saved households to the report in `year`. One
   * set up for another year is added as a copy moved into `year`, which
   * the owner confirms first (`copyIntoYear`): without it, API v2 refuses
   * it (409). API v2 refuses one it can't copy (422), with the reason.
   */
  addSaved: (args: {
    savedHouseholdId: string;
    /** The saved household's name, as the caller read it: the link does not carry it. */
    name: string | null;
    year: number;
    variables: readonly string[];
    /** The owner confirmed adding a copy of the household moved into `year` (`copy_into_year`). */
    copyIntoYear?: boolean;
  }) => Promise<OwnedReportHousehold>;
  /** Renames the saved household: the tab's title for it. */
  rename: (entry: OwnedReportHousehold, name: string) => Promise<void>;
  /**
   * Saves edited content, stored as `householdId`. For a link that
   * calculates the saved household's own household, the saved household is
   * pointed at the content: API v2 moves each of its links to the new
   * content, or to its copy into the link's year, creating each one's
   * household report; answers this link as moved. For a copy (`isCopy`),
   * the content becomes a new saved household named `edit.name`, linked in
   * the copy's year with `edit.variables` in place of the copy's link; the
   * saved household the copy was made from is not changed. Rejects with
   * ReportHouseholdCopyNotRemovedError, carrying the new link, when the
   * copy's link can't be deleted. Unchanged content of a copy, or of a link
   * that has become one, sends nothing but reads: the link is answered as
   * read while it still calculates `householdId`; one moved elsewhere to
   * another household rejects with ReportHouseholdChangedElsewhereError.
   * Unchanged content of a link that is not a copy, moved within its year,
   * points the saved household back at the content.
   */
  saveEdit: (
    entry: OwnedReportHousehold,
    householdId: string,
    edit: HouseholdEdit
  ) => Promise<OwnedReportHousehold>;
  /** Removes the household from the report; the saved household stays. */
  remove: (entry: OwnedReportHousehold) => Promise<void>;
  /** Shows a new run of the household's report on the link: one this owner started. */
  setCurrentRun: (entry: OwnedReportHousehold, runId: string) => Promise<OwnedReportHousehold>;
}

/**
 * saveEdit's answer when the saved household, pointed at new inputs, has
 * no link in the household's year on the report any more: one removed
 * from the report meanwhile.
 */
export class ReportHouseholdMissingError extends Error {
  constructor() {
    super('This household is no longer on the report.');
    this.name = 'ReportHouseholdMissingError';
  }
}

/**
 * saveEdit's answer when the inputs on the tab are unchanged but the link,
 * read again, calculates another household, and either the tab's entry is
 * a copy or the link has become one: the saved household was edited, or
 * moved into another year, elsewhere after the tab read the list. The link
 * is not answered, so the tab never shows that household's results as
 * those of the inputs on screen, and nothing is sent. Reopening the report
 * shows the household as it is. A link that is not a copy, moved within
 * its year, is not refused: saveEdit points its saved household back at
 * the inputs on screen, as after this tab's own edit whose answer was
 * lost, which it can't tell apart. That undoes an edit made elsewhere in
 * the same year, on every report the saved household is on.
 */
export class ReportHouseholdChangedElsewhereError extends Error {
  constructor() {
    super(
      'This household was changed elsewhere after the report opened. Reopen the report to see it as it is now.'
    );
    this.name = 'ReportHouseholdChangedElsewhereError';
  }
}

/**
 * saveEdit's answer when an edited copy was saved as a new saved household
 * and linked in the copy's place, but the copy's link could not be deleted.
 * `entry` is the new link, which the tab keeps; the report lists both the
 * copy and the new link the next time it opens, until the copy is removed.
 */
export class ReportHouseholdCopyNotRemovedError extends Error {
  readonly entry: OwnedReportHousehold;

  constructor(entry: OwnedReportHousehold, cause: unknown) {
    super(
      `The edited household was saved, but the copy it replaces could not be taken off the report, so the report lists both when it next opens: ${
        cause instanceof Error ? cause.message : String(cause)
      }`
    );
    this.name = 'ReportHouseholdCopyNotRemovedError';
    this.entry = entry;
  }
}

/** The user's name for a household, as API v2 takes it: at most 255 characters, else none. */
function nameFor(label: string): string | null {
  return clampStoreText(label.trim()) || null;
}

/** A household on a report as a shared link lists it. */
export function reportHouseholdOf(item: SharedReportHouseholdItem): ReportHousehold {
  return {
    id: item.id,
    name: item.name,
    year: item.year,
    householdId: item.household_id,
    reportId: item.report_id,
    runId: item.current_run_id,
  };
}

function ownedReportHouseholdOf(
  item: UserReportHouseholdItem,
  name: string | null,
  isCopy: boolean
): OwnedReportHousehold {
  return {
    ...reportHouseholdOf({ ...item, name }),
    savedHouseholdId: item.user_household_id,
    isCopy,
  };
}

/**
 * Whether a link calculates a copy of its saved household: true unless the
 * saved household is known to name the link's household. An edit then
 * never changes a saved household that may be set up for another year.
 */
function calculatesACopy(item: UserReportHouseholdItem, saved: UserHouseholdItem | null): boolean {
  return saved?.household_id !== item.household_id;
}

export class ApiReportHouseholdStore implements ReportHouseholdStore {
  private readonly linksPath: string;
  private readonly links: AccountAssociationRoutes<UserReportHouseholdItem>;
  private readonly savedHouseholds: AccountAssociationRoutes<UserHouseholdItem>;

  constructor(
    private readonly context: ApiStoreContext,
    /** The saved report (`/v2/user-reports`): the ID in the report page's URL. */
    userReportId: string
  ) {
    this.linksPath = `user-reports/${encodeURIComponent(userReportId)}/households`;
    this.links = new AccountAssociationRoutes(context, this.linksPath, 'Household on the report');
    this.savedHouseholds = new AccountAssociationRoutes(
      context,
      'user-households',
      'Saved household'
    );
  }

  async list(): Promise<OwnedReportHousehold[]> {
    // A link holds no name: each is its saved household's.
    const [links, savedHouseholds] = await Promise.all([
      this.listLinks(),
      this.savedHouseholds.list(),
    ]);
    const savedById = new Map(savedHouseholds.map((saved) => [saved.id, saved]));
    return links.map((link) => {
      const saved = savedById.get(link.user_household_id) ?? null;
      return ownedReportHouseholdOf(link, saved?.name ?? null, calculatesACopy(link, saved));
    });
  }

  /**
   * The saved report's links, oldest first, in one request: the route
   * answers them whole and takes no paging parameters (it refuses any query
   * parameter but the country).
   */
  private async listLinks(): Promise<UserReportHouseholdItem[]> {
    const result = await this.context.client.request<V2ListResult<UserReportHouseholdItem>>(
      'GET',
      this.linksPath,
      { query: { country_id: this.context.countryId } }
    );
    return result.items;
  }

  async addBuilt({
    householdId,
    name,
    year,
    variables,
  }: {
    householdId: string;
    name: string;
    year: number;
    variables: readonly string[];
  }): Promise<OwnedReportHousehold> {
    // Always a new saved household: one the owner built again on the tab
    // is a household of its own, with the same stored household.
    const saved = await this.savedHouseholds.create<UserHouseholdCreateBody>({
      country_id: this.savedHouseholds.countryId,
      household_id: householdId,
      name: nameFor(name),
    });
    try {
      return await this.addSaved({ savedHouseholdId: saved.id, name: saved.name, year, variables });
    } catch (error) {
      // Not left saved without the report: asking again saves it anew. A
      // failed delete leaves it among the owner's saved households.
      await this.savedHouseholds.delete(saved.id).catch(() => undefined);
      throw error;
    }
  }

  async addSaved({
    savedHouseholdId,
    name,
    year,
    variables,
    copyIntoYear = false,
  }: {
    savedHouseholdId: string;
    name: string | null;
    year: number;
    variables: readonly string[];
    copyIntoYear?: boolean;
  }): Promise<OwnedReportHousehold> {
    const link = (listed: readonly string[]) => {
      const body: UserReportHouseholdCreateBody = {
        user_household_id: savedHouseholdId,
        year,
        // An empty list is not sent: API v2 refuses one.
        ...(listed.length ? { variables: [...listed] } : {}),
        // Sent only once the owner has confirmed the copy.
        ...(copyIntoYear ? { copy_into_year: true } : {}),
      };
      // The country goes only in the query: the body holds no `country_id`.
      return this.context.client.request<V2ItemResult<UserReportHouseholdItem>>(
        'POST',
        this.linksPath,
        { query: { country_id: this.context.countryId }, body }
      );
    };
    let result: V2ItemResult<UserReportHouseholdItem>;
    try {
      result = await link(variables);
    } catch (error) {
      // A page whose model catalog is older than the model API v2 runs may
      // list variables that model no longer has: API v2 refuses them (422
      // `unknown_variables`), so they are dropped and the link sent again,
      // as submitV2HouseholdReport does. A list of none but those keeps the
      // refusal, since a link without variables would calculate every one.
      const known =
        isV2ApiError(error, 422) && error.code === 'unknown_variables'
          ? withoutUnknownVariables(variables, error.unknownVariables)
          : null;
      if (!known) {
        throw error;
      }
      result = await link(known);
    }
    // Without copy_into_year, a new link calculates the saved household's own
    // household: API v2 refuses (409) one that would need a copy. A link
    // already stored for the saved household and year is answered (200)
    // before that check, and may be a copy; the tab keeps the entry it
    // lists for such a link, as list() marked it, so only one stored
    // elsewhere after the tab read the list is taken as no copy until the
    // report next opens.
    const isCopy = copyIntoYear && (await this.linksACopy(result.item));
    return ownedReportHouseholdOf(result.item, name, isCopy);
  }

  /**
   * Whether a link made with `copy_into_year` calculates a copy. Asking for
   * a copy is not enough to know: API v2 links the saved household's own
   * household when it needs none (as when it was changed into the year after
   * the caller read it), and answers a link already stored as it is. Taken
   * as a copy when the saved household can't be read.
   */
  private async linksACopy(item: UserReportHouseholdItem): Promise<boolean> {
    try {
      return calculatesACopy(item, await this.savedHouseholds.get(item.user_household_id));
    } catch {
      return true;
    }
  }

  async rename(entry: OwnedReportHousehold, name: string): Promise<void> {
    const body: UserHouseholdPatchBody = { name: nameFor(name) };
    await this.savedHouseholds.patch(entry.savedHouseholdId, body);
  }

  async saveEdit(
    entry: OwnedReportHousehold,
    householdId: string,
    { name, variables }: HouseholdEdit
  ): Promise<OwnedReportHousehold> {
    if (entry.isCopy) {
      if (householdId === entry.householdId) {
        // The inputs the tab opened from the copy's link, unchanged. Its
        // saved household is never pointed at them, as the branch below
        // does for a link that moved without the tab hearing: API v2's
        // user-household PATCH moves every link of the saved household
        // (policyengine_api/fastapi_routes/v2/user_households/routes.py in
        // PolicyEngine/policyengine-api), so it would move the household
        // the copy was made from into this year. The link is read again and
        // answered as read, so a re-run runs the household report it names
        // now, while it still calculates these inputs.
        const link = await this.linkOf(entry);
        if (link.householdId !== householdId) {
          // An edit made elsewhere moved it to another household.
          throw new ReportHouseholdChangedElsewhereError();
        }
        return link;
      }
      return this.saveCopyEdit(entry, householdId, { name, variables });
    }
    const point = async () => {
      const body: UserHouseholdPatchBody = { household_id: householdId };
      await this.savedHouseholds.patch(entry.savedHouseholdId, body);
    };
    const pointed = householdId !== entry.householdId;
    if (pointed) {
      await point();
    }
    let link = await this.linkOf(entry);
    if (!pointed && link.householdId !== householdId) {
      if (link.isCopy) {
        // The saved household was moved into another year elsewhere, and
        // API v2 moved this link to its copy into the link's year. Pointing
        // it back at these inputs would move it into this year again,
        // undoing that change, and the copy is not these inputs.
        throw new ReportHouseholdChangedElsewhereError();
      }
      // An earlier edit moved it without the tab hearing (its answer, or
      // the read after it, was lost): it is pointed back at these inputs,
      // which are in the link's year, as the saved household still is. An
      // edit made elsewhere in the same year can't be told apart from that
      // here, so it is undone too.
      await point();
      link = await this.linkOf(entry);
    }
    return link;
  }

  /**
   * Saves an edit of a copy as a new saved household named `edit.name`,
   * linked in the copy's year, then deletes the copy's link; the saved
   * household the copy was made from is not changed. If the new link fails,
   * addBuilt deletes the new saved household and the copy's link stays.
   */
  private async saveCopyEdit(
    entry: OwnedReportHousehold,
    householdId: string,
    { name, variables }: HouseholdEdit
  ): Promise<OwnedReportHousehold> {
    const edited = await this.addBuilt({ householdId, name, year: entry.year, variables });
    try {
      await this.links.delete(entry.id);
    } catch (error) {
      // A copy's link already deleted (removed meanwhile) is gone, as asked.
      if (!isV2ApiError(error, 404)) {
        throw new ReportHouseholdCopyNotRemovedError(edited, error);
      }
    }
    return edited;
  }

  /** The saved household's link in the entry's year: a saved household is on a report once in each year. */
  private async linkOf(entry: OwnedReportHousehold): Promise<OwnedReportHousehold> {
    const link = (await this.list()).find(
      (listed) => listed.savedHouseholdId === entry.savedHouseholdId && listed.year === entry.year
    );
    if (!link) {
      throw new ReportHouseholdMissingError();
    }
    return link;
  }

  remove(entry: OwnedReportHousehold): Promise<void> {
    return this.links.delete(entry.id);
  }

  async setCurrentRun(entry: OwnedReportHousehold, runId: string): Promise<OwnedReportHousehold> {
    const body: UserReportHouseholdPatchBody = { current_run_id: runId };
    const link = await this.links.patch(entry.id, body);
    // A new run of the same household report: the link calculates the same household.
    return ownedReportHouseholdOf(link, entry.name, entry.isCopy);
  }
}
