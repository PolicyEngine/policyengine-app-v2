import type { ApiStoreContext } from '@/api/v2Associations';
import type { SharedReportHouseholdItem } from '@/types/v2User';

/**
 * The households on a saved economy report's Household tab, on API v2.
 * Each is a saved household (`/v2/user-households`) linked to the saved
 * report (`/v2/user-reports/{id}/households`) in a year: the link names
 * the household report API v1 created for it, under the economy report's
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
   * Adds one of the owner's saved households to the report in `year`. It
   * must be set up for `year`: API v2 refuses one set up for another year
   * until app v3 asks the user to confirm a copy into the year (D2 · 4c).
   */
  addSaved: (args: {
    savedHouseholdId: string;
    /** The saved household's name, as the caller read it: the link does not carry it. */
    name: string | null;
    year: number;
    variables: readonly string[];
  }) => Promise<OwnedReportHousehold>;
  /** Renames the saved household: the tab's title for it. */
  rename: (entry: OwnedReportHousehold, name: string) => Promise<void>;
  /**
   * Points the saved household at edited content, stored as `householdId`.
   * API v1 moves each of its links to the new content, creating each
   * one's household report; answers this link as moved.
   */
  saveEdit: (entry: OwnedReportHousehold, householdId: string) => Promise<OwnedReportHousehold>;
  /** Removes the household from the report; the saved household stays. */
  remove: (entry: OwnedReportHousehold) => Promise<void>;
}

/** The household on the report that a moved link is, once API v1 has moved it. */
export class ReportHouseholdMissingError extends Error {
  constructor() {
    super('This household is no longer on the report.');
    this.name = 'ReportHouseholdMissingError';
  }
}

/** Not built yet: the tests that follow describe it. */
export function reportHouseholdOf(item: SharedReportHouseholdItem): ReportHousehold {
  return { id: item.id, name: null, year: 0, householdId: '', reportId: '', runId: '' };
}

const PLACEHOLDER: OwnedReportHousehold = {
  id: '',
  savedHouseholdId: '',
  name: null,
  year: 0,
  householdId: '',
  reportId: '',
  runId: '',
};

/** Not built yet: sends nothing, so the tests that describe it fail. */
export class ApiReportHouseholdStore implements ReportHouseholdStore {
  constructor(_context: ApiStoreContext, _userReportId: string) {}

  async list(): Promise<OwnedReportHousehold[]> {
    return [];
  }

  async addBuilt(): Promise<OwnedReportHousehold> {
    return PLACEHOLDER;
  }

  async addSaved(): Promise<OwnedReportHousehold> {
    return PLACEHOLDER;
  }

  async rename(): Promise<void> {}

  async saveEdit(entry: OwnedReportHousehold): Promise<OwnedReportHousehold> {
    return entry;
  }

  async remove(): Promise<void> {}
}
