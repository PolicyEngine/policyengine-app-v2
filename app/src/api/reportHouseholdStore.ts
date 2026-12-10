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
 * the saved household. Only the report's owner, in their account, saves
 * here; a shared link lists the households (SharedReportItem.households),
 * and nothing its reader changes is saved.
 */

/** A household on a saved report's tab, as every reader of the report lists it. */
export interface ReportHousehold {
  /** The link between the saved report and the saved household. */
  id: string;
  /** The tab's title for it: the saved household's name; null when it has none. */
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

/** A household on the owner's tab: the listed fields and the saved household it is. */
export interface OwnedReportHousehold extends ReportHousehold {
  /** The saved household (`/v2/user-households`). */
  savedHouseholdId: string;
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
   * Points the saved household at edited content, stored as `householdId`.
   * API v2 moves each of its links to the new content, or to its copy into
   * the link's year, creating each one's household report; answers this
   * link as moved.
   */
  saveEdit: (entry: OwnedReportHousehold, householdId: string) => Promise<OwnedReportHousehold>;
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
  name: string | null
): OwnedReportHousehold {
  return { ...reportHouseholdOf({ ...item, name }), savedHouseholdId: item.user_household_id };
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
    const names = new Map(savedHouseholds.map((saved) => [saved.id, saved.name]));
    return links.map((link) =>
      ownedReportHouseholdOf(link, names.get(link.user_household_id) ?? null)
    );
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
    return ownedReportHouseholdOf(result.item, name);
  }

  async rename(entry: OwnedReportHousehold, name: string): Promise<void> {
    const body: UserHouseholdPatchBody = { name: nameFor(name) };
    await this.savedHouseholds.patch(entry.savedHouseholdId, body);
  }

  async saveEdit(entry: OwnedReportHousehold, householdId: string): Promise<OwnedReportHousehold> {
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
      // An earlier edit moved it without the tab hearing (its answer, or
      // the read after it, was lost): it is pointed back at these inputs.
      // A link added as a copy into its year (copy_into_year) names the
      // copy, not the saved household's own household, and so do these
      // inputs, which the tab opened from the link: the two are compared
      // as for any link. API v2's user-household PATCH moves each link to
      // the household pointed at, or to its copy into the link's year
      // (policyengine_api/fastapi_routes/v2/user_households/routes.py in
      // PolicyEngine/policyengine-api), so pointing the saved household at
      // these inputs also sets it to the link's year.
      await point();
      link = await this.linkOf(entry);
    }
    return link;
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
    return ownedReportHouseholdOf(link, entry.name);
  }
}
