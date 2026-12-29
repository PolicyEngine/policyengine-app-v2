import {
  AccountAssociationRoutes,
  isAccountId,
  isLegacyId,
  type ApiStoreContext,
} from '@/api/v2Associations';
import { CountryId } from '@/libs/countries';
import {
  hasReportGrowthSettings,
  reportGrowthSettingsFromWire,
  reportGrowthSettingsToWire,
  type ReportGrowthSettings,
} from '@/libs/flagship/reportGrowthSettings';
import {
  parseReportRecord,
  readableReports,
  stampReportRecord,
  unwrapReport,
  type ReportParseResult,
} from '@/libs/flagship/reportSchema';
import {
  ReportValidationSnapshot,
  validationFromWire,
  validationToWire,
} from '@/libs/flagship/reportValidation';
import { clampStoreText, MAX_STORE_NOTE_LENGTH } from '@/libs/flagship/storeText';
import { V3_API_ROUTES, type V3ApiRoutes } from '@/libs/flagship/v3ApiRoutes';
import type {
  SharedReportItem,
  UserReportCreateBody,
  UserReportItem,
  UserReportPatchBody,
} from '@/types/v2User';

/**
 * Store for flagship report records: a pointer to the computed output on
 * the PolicyEngine API plus the provenance for the report header. The
 * reform's changes are not kept: they are its policy's, which the report
 * names. Only the growth settings of its indexed changes are, for now
 * (`growthSettings`). Signed out (and outside the US and UK) records live in
 * localStorage; signed in, a record is the account's `/v2/user-reports`
 * row for the report, carrying the v3 fields.
 */
export interface FlagshipReportRecord {
  /** The account row's ID, which is the report's link (see reportLink); `lfr-…` in this browser. */
  id: string;
  countryId: CountryId;
  /**
   * The v1 report output's number on api.policyengine.org, the pointer to
   * its outputs: every record from before the switch, and since then a
   * saved report not yet migrated. Null for a report run on the v2 routes.
   */
  apiReportId: string | null;
  /**
   * API v2's economy report (`/v2/reports`), for a report run on
   * the v2 routes or migrated from v1. Absent on a v1 record.
   */
  reportId?: string | null;
  /**
   * The run of `reportId` the record shows: an account row's current run
   * (`current_run_id`), or the run a browser record's report calculated,
   * which its link names (see reportPath). Absent when it names none, such
   * as a row migrated from v1 before its first run here: its page then
   * shows no run's results.
   */
  reportRunId?: string | null;
  title: string | null;
  sourceNote: string | null;
  /** The simulated year; localStorage records only (the report itself carries it). */
  year?: string;
  /**
   * When the report ran: when it was saved, or when it last ran on the
   * same saved report (an account row's `last_run_at`).
   */
  createdAt: string;
  /** Saved reform this report came from, when known. */
  reformId?: string | null;
  /** What validation matched this report against, pinned at match time. */
  validation?: ReportValidationSnapshot | null;
  /** Years in the budget window run with the report, from its year; none for one year. */
  budgetWindowYears?: number | null;
  /**
   * The saved reform the report was compared with, when not current law.
   * Its name is the baseline's label, so no label is stored here.
   */
  baselineReformId?: string | null;
  /**
   * How Build indexed the reform's indexed changes, by parameter path: the
   * settings that worked out each one's yearly values (see
   * reportGrowthSettings). Absent when no change is indexed. An account
   * row keeps them in `provisions`.
   */
  growthSettings?: ReportGrowthSettings;
  /**
   * An account row whose current run changes only when its owner chooses
   * (`owner_chooses_run`): an author's or admin's user-report association,
   * a team report, or a reader's copy of one of those. Its page never runs
   * it again by itself, and a re-run leaves its current run alone until
   * the owner makes the new run current. Absent, or false, for every
   * other row and for a record kept in this browser.
   */
  ownerChoosesRun?: boolean;
  /**
   * Whether anyone holding an account row's link sees the report's
   * households (`show_households`), which its owner chooses on the report's
   * "Report settings" tab. Absent reads as off: a row from an API v2 without the
   * field, and a record kept in this browser, whose link lists none.
   */
  showHouseholds?: boolean;
  /**
   * Its owner took it off their lists (F3 · 1's `archived`): none of their
   * lists in app v3 shows it, and its link still opens, saying so. Only
   * true is kept; absent means not archived, as for a row from an API v2
   * without the field and a browser record stored before it.
   */
  archived?: boolean;
}

/**
 * A new record, never archived. API v2 decides `ownerChoosesRun`, and every
 * new report or copy starts with its households hidden from its link; a
 * reader's copy of a shared report names the user-report association it is
 * made from (`copiedFrom`, the shared link's ID), which an account row sends
 * as `copied_from_user_report_id` and a browser record does not keep.
 */
export type NewFlagshipReport = Omit<
  FlagshipReportRecord,
  'id' | 'createdAt' | 'validation' | 'ownerChoosesRun' | 'showHouseholds' | 'archived'
> & { copiedFrom?: string | null };

/**
 * What an update may change: the report a saved report points at (a v1
 * report, or a v2 report with the run of it the record shows), the year
 * that report ran, its title and source note, the saved reforms it was run
 * from and is compared with, and the growth settings of its run's indexed
 * changes (an empty set clears them). A field left out stays as it is; a
 * note or a saved reform given as null is cleared. The record keeps its ID,
 * which is its link. A new `apiReportId` or
 * `reportId` is a new run: the record is dated by it, and its validation
 * pin is dropped for the new run to be pinned. So is a `reportRunId`
 * given alone, another run of the same report (a re-run the saved report
 * now shows), which an account row is dated by when API v2 records the
 * re-run's request. Only a browser record keeps `year`; an account row
 * reads it from its report. `showHouseholds` changes whether the record's
 * link shows its households, and nothing else. `archived` sets whether the
 * record is archived, and changes nothing else; app v3 only ever archives.
 */
export type FlagshipReportUpdates = Partial<
  Pick<
    FlagshipReportRecord,
    | 'apiReportId'
    | 'reportId'
    | 'reportRunId'
    | 'year'
    | 'title'
    | 'sourceNote'
    | 'reformId'
    | 'baselineReformId'
    | 'budgetWindowYears'
    | 'growthSettings'
    | 'showHouseholds'
    | 'archived'
  >
>;

/** Newest first. */
function newestFirst(records: FlagshipReportRecord[]): FlagshipReportRecord[] {
  return [...records].sort((first, second) => second.createdAt.localeCompare(first.createdAt));
}

export interface FlagshipReportStore {
  create: (report: NewFlagshipReport) => Promise<FlagshipReportRecord>;
  /** This session's records, newest first. */
  findMine: (countryId?: string) => Promise<FlagshipReportRecord[]>;
  /**
   * This session's records of the reports that include one of its saved
   * households (`savedHouseholdId`, the user-household association's ID),
   * newest first: its household reports calculated for that household, and
   * the society-wide reports whose Household tab holds it. Archived ones are
   * listed, marked archived, as findMine lists them. Only the API v2 store
   * holds saved households; the others answer none.
   */
  findIncludingHousehold: (savedHouseholdId: string) => Promise<FlagshipReportRecord[]>;
  findById: (id: string) => Promise<FlagshipReportRecord | null>;
  /** The record pointing at an API report, when this session has one. */
  findByApiReportId: (apiReportId: string) => Promise<FlagshipReportRecord | null>;
  /**
   * The record pointing at a v2 report. This browser's store answers its
   * record of that report showing the run `runId` names when one does,
   * else its newest record of the report. The account stores answer none:
   * a saved report is found only by its own ID (findById), never by its
   * report.
   */
  findByReportId: (reportId: string, runId?: string | null) => Promise<FlagshipReportRecord | null>;
  /** Pins the validation snapshot to a record. */
  saveValidation: (id: string, snapshot: ReportValidationSnapshot) => Promise<FlagshipReportRecord>;
  /**
   * Changes only the supplied fields; a new `apiReportId` (a v1 report) or
   * `reportId` (a v2 report, with `reportRunId`, the run of it to show)
   * repoints the record to another run.
   */
  update: (id: string, updates: FlagshipReportUpdates) => Promise<FlagshipReportRecord>;
}

/** A row's v1 report output as a record carries it: its number as text, or null. */
const legacyNumber = (legacyReportId: number | null | undefined) =>
  legacyReportId === null || legacyReportId === undefined ? null : String(legacyReportId);

/**
 * Whether a row says its owner archived it, as a record keeps it: true,
 * or left out. A row without the field (from an API v1 release before
 * F3 · 1) reads as not archived.
 */
const archivedFromWire = (archived: boolean | undefined) => (archived === true ? true : undefined);

/**
 * An account row as a record, read through the report schema (see
 * reportSchema) like a browser record, so a damaged field is a typed
 * error instead of a crash in the UI.
 */
export function parseReportItem(item: UserReportItem): ReportParseResult<FlagshipReportRecord> {
  return parseReportRecord(
    stampReportRecord({
      id: item.id,
      countryId: item.country_id,
      apiReportId: legacyNumber(item.legacy_report_id),
      reportId: item.report_id,
      reportRunId: item.current_run_id ?? null,
      title: item.name,
      sourceNote: item.source_note,
      createdAt: item.last_run_at ?? item.created_at,
      reformId: item.user_policy_id,
      validation: validationFromWire(item.validation),
      budgetWindowYears: item.budget_window_years ?? null,
      baselineReformId: item.baseline_user_policy_id ?? null,
      growthSettings: reportGrowthSettingsFromWire(item.provisions),
      ownerChoosesRun: item.owner_chooses_run,
      showHouseholds: item.show_households,
      archived: archivedFromWire(item.archived),
    })
  );
}

/**
 * A shared report (`/v2/shared-reports`) as a record, read through the
 * report schema like an account row. It carries no links to its owner's
 * saved reforms: those stay private.
 */
export function parseSharedReportItem(
  item: SharedReportItem
): ReportParseResult<FlagshipReportRecord> {
  return parseReportRecord(
    stampReportRecord({
      id: item.id,
      countryId: item.country_id,
      apiReportId: legacyNumber(item.legacy_report_id),
      reportId: item.report_id,
      reportRunId: item.current_run_id ?? null,
      title: item.name,
      sourceNote: item.source_note,
      createdAt: item.last_run_at ?? item.created_at,
      reformId: null,
      validation: validationFromWire(item.validation),
      budgetWindowYears: item.budget_window_years ?? null,
      baselineReformId: null,
      growthSettings: reportGrowthSettingsFromWire(item.provisions),
      ownerChoosesRun: item.owner_chooses_run,
      archived: archivedFromWire(item.archived),
    })
  );
}

/**
 * Whether a record is read through its v2 report: on the v2 routes, a
 * record naming one. With V3_API_ROUTES at 'v1', every record is read
 * through its API v1 report.
 */
export function readsV2Report(
  record: Pick<FlagshipReportRecord, 'reportId'>,
  routes: V3ApiRoutes = V3_API_ROUTES
): record is FlagshipReportRecord & { reportId: string } {
  return routes === 'v2' && !!record.reportId;
}

/**
 * A report's link: the ID its page path names, and the key its provenance
 * and draft are kept under in this session. An account row's ID opens for
 * anyone, through `/v2/shared-reports`; a record kept only in this browser
 * has nothing to share, so its link is the report's own: the v2 report's
 * ID (which anyone can read) for a report run on the v2 routes, else the
 * v1 report's number.
 */
export function reportLink(record: FlagshipReportRecord): string {
  if (isAccountId(record.id)) {
    return record.id;
  }
  return record.reportId ?? record.apiReportId ?? record.id;
}

/** The query parameter of a report page's path that names the run it shows (`?run=`). */
export const REPORT_RUN_PARAM = 'run';

/**
 * The page path of a report link (`/{country}/report/{link}`), naming
 * `runId` as the run to show (`?run=`) when given.
 */
export function reportLinkPath(countryId: string, link: string, runId?: string | null): string {
  const path = `/${countryId}/report/${link}`;
  return runId ? `${path}?${new URLSearchParams({ [REPORT_RUN_PARAM]: runId })}` : path;
}

/**
 * A page path with its query string's `?run=` naming `runId`, or naming
 * none for none, keeping every other parameter (such as `?tab=`).
 */
export function pathWithReportRun(pathname: string, search: string, runId: string | null): string {
  const parameters = new URLSearchParams(search);
  if (runId) {
    parameters.set(REPORT_RUN_PARAM, runId);
  } else {
    parameters.delete(REPORT_RUN_PARAM);
  }
  const query = parameters.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/**
 * A record's page path: an account row's by its ID, as the row stores the
 * run it shows; a browser record of a v2 report by the report's ID with
 * the run it calculated (`?run=`), as nothing outside this browser stores
 * that run; a browser record of a v1 report by the v1 report's number.
 */
export function reportPath(countryId: string, record: FlagshipReportRecord): string {
  const linkRunId = !isAccountId(record.id) && record.reportId ? record.reportRunId : null;
  return reportLinkPath(countryId, reportLink(record), linkRunId);
}

/**
 * This session's record a report link names. A numbered link names a v1
 * report: the first record of it. A UUID link, with an account
 * (`isAccount`), is a saved report's ID, never a report's: the account's
 * row with that ID, or none; without an account it is a v2 report's own
 * ID: this browser's record of that report showing the run the link names
 * (`runId`, its `?run=`), else its first record of that report.
 */
export async function findReportRecordByLink(
  store: FlagshipReportStore,
  link: string,
  { isAccount, runId }: { isAccount: boolean; runId?: string | null }
): Promise<FlagshipReportRecord | null> {
  if (!isAccountId(link)) {
    return store.findByApiReportId(link);
  }
  return isAccount ? store.findById(link) : store.findByReportId(link, runId);
}

/** An account row as a record; throws ReportSchemaError when unreadable. */
export function recordFromItem(item: UserReportItem): FlagshipReportRecord {
  return unwrapReport(parseReportItem(item));
}

/** A link to a saved reform, when it is one of the account's rows. */
const accountLink = (reformId: string | null | undefined) =>
  isAccountId(reformId) ? reformId : null;

/** An update's saved reforms and source note as a row's: only those supplied, and null for one cleared. */
function savedLinksBody(
  updates: FlagshipReportUpdates
): Pick<UserReportPatchBody, 'user_policy_id' | 'baseline_user_policy_id' | 'source_note'> {
  return {
    ...(updates.reformId !== undefined && {
      user_policy_id: accountLink(updates.reformId) ?? null,
    }),
    ...(updates.baselineReformId !== undefined && {
      baseline_user_policy_id: accountLink(updates.baselineReformId) ?? null,
    }),
    ...(updates.sourceNote !== undefined && {
      source_note: clampStoreText(updates.sourceNote, MAX_STORE_NOTE_LENGTH) || null,
    }),
  };
}

/**
 * A reader's copy's source (`copied_from_user_report_id`): the user-report
 * association it is made from, whose `owner_chooses_run` API v2 copies to
 * it. Only an account row's ID is sent; a new row that is no copy, or one
 * copied from a record kept in a browser, names none.
 */
function copySourceBody(
  copiedFrom: string | null | undefined
): Pick<UserReportCreateBody, 'copied_from_user_report_id'> {
  return isAccountId(copiedFrom) ? { copied_from_user_report_id: copiedFrom } : {};
}

/**
 * A new row's growth settings (`provisions`): only when a change is
 * indexed, so a report with none sends what it always has.
 */
function growthSettingsBody(
  growthSettings: ReportGrowthSettings | undefined
): Pick<UserReportCreateBody, 'provisions'> {
  return hasReportGrowthSettings(growthSettings)
    ? { provisions: reportGrowthSettingsToWire(growthSettings) }
    : {};
}

/**
 * Flagship report records as the account's `/v2/user-reports` rows. Only
 * account IDs open: a record saved in this browser while signed out
 * (`lfr-…`) answers BrowserOnlyIdError.
 */
export class ApiFlagshipReportStore implements FlagshipReportStore {
  private readonly routes: AccountAssociationRoutes<UserReportItem>;

  constructor(private readonly context: ApiStoreContext) {
    this.routes = new AccountAssociationRoutes(context, 'user-reports', 'Report');
  }

  private creationBody(report: NewFlagshipReport): UserReportCreateBody {
    // Links must be the account's own rows; a reform saved in this
    // browser while signed out is not linked.
    const userPolicyId = accountLink(report.reformId);
    const baselineUserPolicyId = accountLink(report.baselineReformId);
    return {
      country_id: this.routes.writeCountry(report.countryId),
      legacy_report_id: Number(report.apiReportId),
      name: clampStoreText(report.title) || null,
      source_note: clampStoreText(report.sourceNote, MAX_STORE_NOTE_LENGTH) || null,
      ...(userPolicyId ? { user_policy_id: userPolicyId } : {}),
      ...(baselineUserPolicyId ? { baseline_user_policy_id: baselineUserPolicyId } : {}),
      ...(report.budgetWindowYears && report.budgetWindowYears > 1
        ? { budget_window_years: report.budgetWindowYears }
        : {}),
      ...growthSettingsBody(report.growthSettings),
      ...copySourceBody(report.copiedFrom),
      last_run_at: new Date().toISOString(),
    };
  }

  async create(report: NewFlagshipReport): Promise<FlagshipReportRecord> {
    return recordFromItem(onlyV1Report(await this.routes.create(this.creationBody(report))));
  }

  async findMine(countryId?: string): Promise<FlagshipReportRecord[]> {
    if (countryId && countryId !== this.context.countryId) {
      return [];
    }
    const items = await this.routes.list();
    // A row that can't be read is left out of the list, not fatal to it.
    return newestFirst(
      readableReports(
        items
          .filter((item) => isLegacyId(item.legacy_report_id))
          .map((item) => parseReportItem(onlyV1Report(item)))
      )
    );
  }

  /** Saved households are kept on API v2 only: none of these rows includes one. */
  async findIncludingHousehold(_savedHouseholdId: string): Promise<FlagshipReportRecord[]> {
    return [];
  }

  async findById(id: string): Promise<FlagshipReportRecord | null> {
    const item = await this.routes.get(id);
    return item && isLegacyId(item.legacy_report_id) ? recordFromItem(onlyV1Report(item)) : null;
  }

  async findByApiReportId(apiReportId: string): Promise<FlagshipReportRecord | null> {
    if (!isLegacyId(apiReportId)) {
      return null;
    }
    const item = await this.routes.findFirst({ legacy_report_id: apiReportId });
    return item ? recordFromItem(onlyV1Report(item)) : null;
  }

  /** A saved report is found only by its own ID, never by its report: none. */
  async findByReportId(
    _reportId: string,
    _runId?: string | null
  ): Promise<FlagshipReportRecord | null> {
    return null;
  }

  async saveValidation(
    id: string,
    snapshot: ReportValidationSnapshot
  ): Promise<FlagshipReportRecord> {
    return recordFromItem(
      onlyV1Report(await this.routes.patch(id, { validation: validationToWire(snapshot) }))
    );
  }

  /** The row keeps no year: the v1 report it points at carries it. */
  async update(id: string, updates: FlagshipReportUpdates): Promise<FlagshipReportRecord> {
    const body: UserReportPatchBody = {};
    if (updates.apiReportId !== undefined) {
      body.legacy_report_id = Number(updates.apiReportId);
      // Pointing at another v1 report is running the report again: the old
      // run's pin does not describe it.
      body.validation = null;
      body.last_run_at = new Date().toISOString();
    }
    if (updates.budgetWindowYears !== undefined) {
      body.budget_window_years = updates.budgetWindowYears;
    }
    if (updates.title !== undefined) {
      body.name = clampStoreText(updates.title) || null;
    }
    if (updates.growthSettings !== undefined) {
      body.provisions = reportGrowthSettingsToWire(updates.growthSettings);
    }
    Object.assign(body, savedLinksBody(updates));
    if (updates.archived !== undefined) {
      body.archived = updates.archived;
    }
    return recordFromItem(onlyV1Report(await this.routes.patch(id, body)));
  }
}

/**
 * A row as the API v1 store reads it: the API v1 report only. A row the
 * one-time migration linked to an API v2 report names both, and with
 * V3_API_ROUTES at 'v1' it opens, lists and runs again through its API v1
 * report.
 */
function onlyV1Report(item: UserReportItem): UserReportItem {
  return { ...item, report_id: null, current_run_id: null };
}

/**
 * Flagship report records as the account's `/v2/user-reports` rows on the
 * v2 routes (V3_API_ROUTES 'v2'): a run's row names its v2 report
 * (`report_id`): an economy report, or for a report with a budget window
 * the budget-window report, with the window's size (`budget_window_years`).
 * Rows saved before the switch that name only a v1 report
 * (`legacy_report_id`) are listed and open too, until the one-time
 * migration links them to v2 reports.
 */
export class ApiV2FlagshipReportStore implements FlagshipReportStore {
  private readonly routes: AccountAssociationRoutes<UserReportItem>;

  constructor(private readonly context: ApiStoreContext) {
    this.routes = new AccountAssociationRoutes(context, 'user-reports', 'Report');
  }

  private creationBody(report: NewFlagshipReport): UserReportCreateBody {
    const userPolicyId = accountLink(report.reformId);
    const baselineUserPolicyId = accountLink(report.baselineReformId);
    return {
      country_id: this.routes.writeCountry(report.countryId),
      ...(report.reportId ? { report_id: report.reportId } : {}),
      ...(report.reportId && report.reportRunId ? { current_run_id: report.reportRunId } : {}),
      ...(isLegacyId(report.apiReportId) ? { legacy_report_id: Number(report.apiReportId) } : {}),
      name: clampStoreText(report.title) || null,
      source_note: clampStoreText(report.sourceNote, MAX_STORE_NOTE_LENGTH) || null,
      ...(userPolicyId ? { user_policy_id: userPolicyId } : {}),
      ...(baselineUserPolicyId ? { baseline_user_policy_id: baselineUserPolicyId } : {}),
      ...(report.budgetWindowYears && report.budgetWindowYears > 1
        ? { budget_window_years: report.budgetWindowYears }
        : {}),
      ...growthSettingsBody(report.growthSettings),
      ...copySourceBody(report.copiedFrom),
      last_run_at: new Date().toISOString(),
    };
  }

  async create(report: NewFlagshipReport): Promise<FlagshipReportRecord> {
    return recordFromItem(await this.routes.create(this.creationBody(report)));
  }

  async findMine(countryId?: string): Promise<FlagshipReportRecord[]> {
    if (countryId && countryId !== this.context.countryId) {
      return [];
    }
    const items = await this.routes.list();
    return newestFirst(readableReports(items.filter(namesAReport).map(parseReportItem)));
  }

  /**
   * One filtered read of the rows (`user_household_id`, a request per page
   * of results), which API v2 answers with the rows of the household's
   * household reports and of the society-wide reports linked to it.
   */
  async findIncludingHousehold(savedHouseholdId: string): Promise<FlagshipReportRecord[]> {
    const items = await this.routes.list({ user_household_id: savedHouseholdId });
    return newestFirst(readableReports(items.filter(namesAReport).map(parseReportItem)));
  }

  async findById(id: string): Promise<FlagshipReportRecord | null> {
    const item = await this.routes.get(id);
    return item && namesAReport(item) ? recordFromItem(item) : null;
  }

  async findByApiReportId(apiReportId: string): Promise<FlagshipReportRecord | null> {
    if (!isLegacyId(apiReportId)) {
      return null;
    }
    const item = await this.routes.findFirst({ legacy_report_id: apiReportId });
    return item ? recordFromItem(item) : null;
  }

  /** A saved report is found only by its own ID, never by its report: none. */
  async findByReportId(
    _reportId: string,
    _runId?: string | null
  ): Promise<FlagshipReportRecord | null> {
    return null;
  }

  async saveValidation(
    id: string,
    snapshot: ReportValidationSnapshot
  ): Promise<FlagshipReportRecord> {
    return recordFromItem(await this.routes.patch(id, { validation: validationToWire(snapshot) }));
  }

  /**
   * The row keeps no year: the report it points at carries it. Pointing it
   * at a v2 report names the run of it the row shows: `reportRunId`, or
   * none when not given, as the old report's run is not the new one's. The
   * v1 report of a row that names both (the one-time migration writes those)
   * isn't sent: API v2 drops it itself, and refuses one sent as null.
   */
  async update(id: string, updates: FlagshipReportUpdates): Promise<FlagshipReportRecord> {
    const body: UserReportPatchBody = {};
    if (updates.reportId) {
      body.report_id = updates.reportId;
      body.current_run_id = updates.reportRunId ?? null;
    } else if (updates.apiReportId) {
      body.legacy_report_id = Number(updates.apiReportId);
    } else if (updates.reportRunId !== undefined) {
      // Another run of the same report: API v2 dated the row when the
      // re-run was asked for, and the old run's pin does not describe it.
      body.current_run_id = updates.reportRunId;
      body.validation = null;
    }
    if (updates.reportId || updates.apiReportId) {
      // Pointing at another report is running the report again: the old
      // run's pin does not describe it.
      body.validation = null;
      body.last_run_at = new Date().toISOString();
    }
    // API v2 refuses a row whose window size is not the named report's.
    if (updates.budgetWindowYears !== undefined) {
      body.budget_window_years = updates.budgetWindowYears;
    }
    if (updates.title !== undefined) {
      body.name = clampStoreText(updates.title) || null;
    }
    if (updates.growthSettings !== undefined) {
      body.provisions = reportGrowthSettingsToWire(updates.growthSettings);
    }
    if (updates.showHouseholds !== undefined) {
      body.show_households = updates.showHouseholds;
    }
    Object.assign(body, savedLinksBody(updates));
    if (updates.archived !== undefined) {
      body.archived = updates.archived;
    }
    return recordFromItem(await this.routes.patch(id, body));
  }
}

/** Whether a row names a report this app can open: a v2 report, or a v1 report output. */
function namesAReport(item: UserReportItem): boolean {
  return isAccountId(item.report_id) || isLegacyId(item.legacy_report_id);
}

export const FLAGSHIP_REPORTS_KEY = 'pe-flagship-reports';

/** This browser's storage no longer holds the saved report a write names. */
export class ReportNotFoundError extends Error {
  constructor() {
    super('Report not found');
    this.name = 'ReportNotFoundError';
  }
}

/**
 * Records saved in this browser (accounts off, or outside the US and UK).
 * On the v1 routes (`routes`, V3_API_ROUTES unless a caller says
 * otherwise) records of v2 reports are not listed: the v1 page cannot
 * open them.
 */
export class LocalStorageFlagshipReportStore implements FlagshipReportStore {
  constructor(private readonly routes: V3ApiRoutes = V3_API_ROUTES) {}

  /**
   * The entries as stored, of any schema version. Writes keep the ones
   * this version can't read, so a record a newer version saved survives.
   */
  private readStored(): unknown[] {
    try {
      const parsed = JSON.parse(localStorage.getItem(FLAGSHIP_REPORTS_KEY) ?? '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private write(entries: unknown[]): void {
    try {
      this.writeOrFail(entries);
    } catch {
      // Reports simply won't persist locally.
    }
  }

  /** Writes, failing when the browser refuses: an update must not report a change it did not make. */
  private writeOrFail(entries: unknown[]): void {
    localStorage.setItem(FLAGSHIP_REPORTS_KEY, JSON.stringify(entries));
  }

  /** The readable records, in the current shape; an unreadable entry is left out. */
  private read(): FlagshipReportRecord[] {
    return readableReports(this.readStored().map(parseReportRecord));
  }

  /**
   * The first entry whose fields have all these values, parsed; throws
   * ReportSchemaError when unreadable.
   */
  private findStored(
    fields: Partial<Record<'id' | 'apiReportId' | 'reportId' | 'reportRunId', string>>
  ): { entries: unknown[]; index: number; record: FlagshipReportRecord } | null {
    const entries = this.readStored();
    const index = entries.findIndex(
      (entry) =>
        !!entry &&
        typeof entry === 'object' &&
        Object.entries(fields).every(
          ([field, value]) => (entry as Record<string, unknown>)[field] === value
        )
    );
    if (index === -1) {
      return null;
    }
    return { entries, index, record: unwrapReport(parseReportRecord(entries[index])) };
  }

  async create(report: NewFlagshipReport): Promise<FlagshipReportRecord> {
    const record = unwrapReport(
      parseReportRecord({
        ...report,
        id: `lfr-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
        createdAt: new Date().toISOString(),
      })
    );
    this.write([stampReportRecord(record), ...this.readStored()]);
    return record;
  }

  async findMine(countryId?: string): Promise<FlagshipReportRecord[]> {
    return newestFirst(
      this.read().filter(
        (record) =>
          (!countryId || record.countryId === countryId) &&
          (this.routes === 'v2' || !!record.apiReportId)
      )
    );
  }

  /** Saved households are kept on API v2 only: none of this browser's records includes one. */
  async findIncludingHousehold(_savedHouseholdId: string): Promise<FlagshipReportRecord[]> {
    return [];
  }

  async findById(id: string): Promise<FlagshipReportRecord | null> {
    return this.findStored({ id })?.record ?? null;
  }

  async findByApiReportId(apiReportId: string): Promise<FlagshipReportRecord | null> {
    return this.findStored({ apiReportId })?.record ?? null;
  }

  /** This browser's record of the v2 report showing `runId`'s run when one does, else its newest. */
  async findByReportId(
    reportId: string,
    runId?: string | null
  ): Promise<FlagshipReportRecord | null> {
    const recordOfRun = runId ? this.findStored({ reportId, reportRunId: runId }) : null;
    return (recordOfRun ?? this.findStored({ reportId }))?.record ?? null;
  }

  async saveValidation(
    id: string,
    snapshot: ReportValidationSnapshot
  ): Promise<FlagshipReportRecord> {
    const found = this.findStored({ id });
    if (!found) {
      throw new ReportNotFoundError();
    }
    const updated = { ...found.record, validation: snapshot };
    found.entries[found.index] = stampReportRecord(updated);
    this.write(found.entries);
    return updated;
  }

  async update(id: string, updates: FlagshipReportUpdates): Promise<FlagshipReportRecord> {
    const found = this.findStored({ id });
    if (!found) {
      throw new ReportNotFoundError();
    }
    const updated: FlagshipReportRecord = {
      ...found.record,
      // Only the supplied fields, as the account store sends them.
      ...Object.fromEntries(Object.entries(updates).filter(([, value]) => value !== undefined)),
      // A run with no indexed change keeps no settings.
      ...(updates.growthSettings !== undefined && !hasReportGrowthSettings(updates.growthSettings)
        ? { growthSettings: undefined }
        : {}),
      // Another report's run is not the old report's: the record names none.
      ...(updates.reportId !== undefined && updates.reportRunId === undefined
        ? { reportRunId: undefined }
        : {}),
      // A new run, of another report or the same one, dated now, whose
      // validation is pinned afresh.
      ...(updates.apiReportId !== undefined ||
      updates.reportId !== undefined ||
      updates.reportRunId !== undefined
        ? { createdAt: new Date().toISOString(), validation: null }
        : {}),
    };
    found.entries[found.index] = stampReportRecord(updated);
    this.writeOrFail(found.entries);
    return updated;
  }
}

/**
 * The report store for a session: the account's when given one, else
 * localStorage. With an account, `routes` (V3_API_ROUTES unless a caller
 * says otherwise) picks rows of v1 reports or of v2 reports.
 */
export function getFlagshipReportStore(
  account?: ApiStoreContext | null,
  routes: V3ApiRoutes = V3_API_ROUTES
): FlagshipReportStore {
  if (!account) {
    return new LocalStorageFlagshipReportStore(routes);
  }
  return routes === 'v2'
    ? new ApiV2FlagshipReportStore(account)
    : new ApiFlagshipReportStore(account);
}
