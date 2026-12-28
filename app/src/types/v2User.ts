import type { components, paths } from '@/api/publicApi/schema';

/**
 * Wire types for the PolicyEngine API's saved-work routes (`/v2/me*` and
 * `/v2/user-*`). Field names are snake_case, as on the wire. The server
 * derives the user from the session's bearer token, or signed out from
 * this browser's unauthenticated user, so request bodies never carry a
 * `user_id`; responses do.
 */

/** Countries with account storage. Every other country stays on localStorage. */
export const ASSOCIATION_COUNTRY_IDS = ['us', 'uk'] as const;
export type AssociationCountryId = (typeof ASSOCIATION_COUNTRY_IDS)[number];

export function isAssociationCountry(countryId: unknown): countryId is AssociationCountryId {
  return (
    typeof countryId === 'string' &&
    (ASSOCIATION_COUNTRY_IDS as readonly string[]).includes(countryId)
  );
}

/**
 * `{"status": "ok", "message": null, "result": <R>}` or
 * `{"status": "error", "message": "…"}`, where some errors add a `code`.
 */
export interface V2Envelope<R> {
  status: 'ok' | 'error';
  message: string | null;
  result?: R;
  code?: unknown;
  /** On a 422 `unknown_variables` refusal: the variables the model lacks. */
  unknown_variables?: unknown;
}

export interface V2ItemResult<T> {
  item: T;
}

/** A list a route answers whole, without pages. */
export interface V2ListResult<T> {
  items: T[];
}

export interface V2PageResult<T> {
  items: T[];
  offset: number;
  limit: number;
  has_more: boolean;
}

/**
 * Every user type, from fewest permissions to most: each type has every
 * permission of the types before it. An unauthenticated user is this
 * browser's; a signed-in user (Auth0) is standard, author or admin, as the
 * API stores it.
 */
export const USER_TYPES = ['unauthenticated', 'standard', 'author', 'admin'] as const;
export type UserType = (typeof USER_TYPES)[number];

export function isUserType(value: unknown): value is UserType {
  return typeof value === 'string' && (USER_TYPES as readonly string[]).includes(value);
}

/**
 * Whether `userType` has every permission of `minimum`: it is `minimum` or
 * comes after it in `USER_TYPES`. The Public API's
 * `user_type_meets_minimum` decides the same way. False when either is not
 * in `USER_TYPES`.
 */
export function userTypeMeetsMinimum(userType: UserType, minimum: UserType): boolean {
  const userTypeRank = USER_TYPES.indexOf(userType);
  const minimumRank = USER_TYPES.indexOf(minimum);
  return userTypeRank !== -1 && minimumRank !== -1 && userTypeRank >= minimumRank;
}

export interface MeItem {
  /** The PolicyEngine user ID that owns every association. */
  id: string;
  user_type: UserType;
  /** Null for an unauthenticated user. */
  primary_country: AssociationCountryId | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  created_at: string;
  /**
   * The signed-in user's latest type change until they dismiss it, else
   * null. `GET /v2/me` sends it beside the user, and `fetchMe` copies it
   * here; absent from other answers, and from an API that does not send it.
   */
  latest_type_change?: LatestUserTypeChange | null;
}

/** A signed-in user's type change, as `GET /v2/me` names it until the user dismisses it. */
export type LatestUserTypeChange = NonNullable<
  paths['/v2/me']['get']['responses'][200]['content']['application/json']['result']['latest_type_change']
>;

export interface ProvenanceWire {
  source: 'manual' | 'chat' | 'bill' | 'tool';
  ref: string | null;
  confidence: 'exact' | 'approximated' | 'partial' | null;
}

export type BaselineWire = 'current-law' | 'current-policy';

/**
 * Whether the owner archived a saved item, as API v2 task F3 · 1 adds it to
 * `/v2/user-reports`, `/v2/user-policies`, `/v2/user-households` and
 * `/v2/user-dynamics`, to `/v2/shared-reports` and to a published report's
 * `saved_report`: app v3 takes an archived item out of its owner's lists,
 * and an archived report's page says so to every reader. The row, its ID
 * and a report's link stay. `PATCH` sets it, and an API v2 without F3 · 1
 * leaves it out, which reads as not archived.
 */
type ArchivedWire = boolean;

interface AssociationItemBase {
  id: string;
  country_id: AssociationCountryId;
  user_id: string;
  name: string | null;
  description: string | null;
  /** Whether the owner archived it (see ArchivedWire). */
  archived: ArchivedWire;
  created_at: string;
  updated_at: string;
}

export interface UserPolicyItem extends AssociationItemBase {
  policy_id: string | null;
  legacy_policy_id: number | null;
  baseline: BaselineWire | null;
  provenance: ProvenanceWire | null;
}

/** A saved dynamic: a `/v2/user-dynamics` row, naming an API v2 dynamic. */
export interface UserDynamicItem extends AssociationItemBase {
  dynamic_id: string;
}

/**
 * The run of `report_id` that a saved report shows (its current run), as
 * API v2 task D1 · 0a adds it to `/v2/user-reports` and
 * `/v2/shared-reports`: the same kind of ID `GET /v2/reports/{id}` takes
 * in `run_id`, a report run of an economy report or a budget window's
 * budget-window run. Null when it names none, such as a report migrated
 * from API v1 before its first run here. Optional on create; a `PATCH`
 * that changes `report_id` clears it unless it sends a run of the new
 * report, and only the owner may change it. The checked-in `openapi.json`
 * has it, added by hand from D1 · 0a's contract, until API v2's
 * production document does; an API v2 without D1 · 0a leaves it out.
 */
type CurrentRunIdWire = string | null;

/**
 * The growth settings of one indexed change of a saved report's reform, as
 * API v2 task D1 · 10 has `/v2/user-reports` and `/v2/shared-reports`
 * return them in `provisions`, under the item keys saved reports always
 * used: the parameter's `path`, its `growth` ('current_law' or an index's
 * parameter path) and each `growth_*` key it sets. Only indexed changes
 * have an item, and no values are kept: the report's policy has them (see
 * libs/flagship/reportGrowthSettings). The checked-in `openapi.json` has
 * it, added by hand from D1 · 10's models, until API v2's production
 * document does; an API v2 without D1 · 10 leaves `provisions` out.
 */
export type ReportGrowthSettingsWire = components['schemas']['ReportGrowthSettingsItem'];

/**
 * Whether a saved report's current run changes only when its owner
 * chooses, as API v2 task D8 · 6 adds it to `/v2/user-reports` and
 * `/v2/shared-reports`: true for an author's or admin's user-report
 * association, a team report, or a reader's copy of one of those; false
 * for every other. Such a report never runs again by itself, and a re-run
 * leaves its current run alone until its owner makes the new run current.
 * An API v2 without D8 · 6 leaves it out, which reads as false.
 */
type OwnerChoosesRunWire = boolean;

/**
 * Whether anyone holding a saved report's link sees its households, as API
 * v2 task F7 · 1 adds it to `/v2/user-reports`: false until the owner sets
 * it with a `PATCH`. While it is true, `/v2/shared-reports` lists them. An
 * API v2 without F7 · 1 leaves it out, which reads as false.
 */
type ShowHouseholdsWire = boolean;

/**
 * One indexed change's growth settings as a save sends them in
 * `provisions`: API v2 takes a change of the reform (`ReportProvision`),
 * and keeps only an indexed change's `path` and growth keys, so the app
 * sends nothing else.
 */
export type ReportGrowthSettingsBody = Pick<
  components['schemas']['ReportProvision'],
  'path' | 'growth' | 'growth_start' | 'growth_base' | 'growth_round_to' | 'growth_round'
>;

export interface UserReportItem extends AssociationItemBase {
  report_id: string | null;
  /** The run of `report_id` the saved report shows (see CurrentRunIdWire). */
  current_run_id?: CurrentRunIdWire;
  legacy_report_id: number | null;
  user_policy_id: string | null;
  /** The saved reform the report was compared with, when not current law. */
  baseline_user_policy_id: string | null;
  source_note: string | null;
  /** ReportValidationWire on the wire; validated by validationFromWire. */
  validation: unknown | null;
  /** Years in the budget window run with the report, from its year (2–75). */
  budget_window_years: number | null;
  /** The growth settings of its reform's indexed changes (see ReportGrowthSettingsWire). */
  provisions?: ReportGrowthSettingsWire[] | null;
  last_run_at: string | null;
  /** Whether its current run changes only when its owner chooses (see OwnerChoosesRunWire). */
  owner_chooses_run?: OwnerChoosesRunWire;
  /** Whether its link shows its households (see ShowHouseholdsWire). */
  show_households?: ShowHouseholdsWire;
}

/** A household saved to the user: a v2 household, a v1 one, or both. */
export interface UserHouseholdItem extends AssociationItemBase {
  household_id: string | null;
  legacy_household_id: number | null;
}

/**
 * A saved report as anyone holding its link reads it (`/v2/shared-reports`):
 * the owner and the owner's saved-reform IDs are left out, and the reform it
 * was compared with is named instead.
 */
export interface SharedReportItem {
  id: string;
  country_id: AssociationCountryId;
  /** The v2 report it shows; absent from an API v2 older than its report routes. */
  report_id?: string | null;
  /** The run of `report_id` it shows (see CurrentRunIdWire). */
  current_run_id?: CurrentRunIdWire;
  legacy_report_id: number | null;
  name: string | null;
  source_note: string | null;
  /** ReportValidationWire on the wire; validated by validationFromWire. */
  validation: unknown | null;
  budget_window_years: number | null;
  /** The growth settings of its reform's indexed changes (see ReportGrowthSettingsWire). */
  provisions?: ReportGrowthSettingsWire[] | null;
  /** The owner's saved reform the report was compared with; null for current law. */
  baseline_reform: { name: string | null } | null;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
  /** Whether its current run changes only when its owner chooses (see OwnerChoosesRunWire). */
  owner_chooses_run?: OwnerChoosesRunWire;
  /** Whether its owner archived it (see ArchivedWire). */
  archived: ArchivedWire;
  /**
   * The households on the report's Household tab, in the order the owner
   * added them; empty unless the owner shows them to anyone with the link
   * (see ShowHouseholdsWire), and absent from an API v2 that predates them
   * (D2 · 3d).
   */
  households?: SharedReportHouseholdItem[];
}

/**
 * One household on a saved economy report's Household tab
 * (`/v2/user-reports/{id}/households`, D2 · 3d): one of the owner's saved
 * households (`/v2/user-households`) on the saved report in one of its
 * years, with that household's household report under the report's
 * policies and dynamic, and the run of it the tab shows. A saved household
 * may be on many saved reports, and on one budget window's report in
 * several years. The saved household's name is not part of the row.
 * `household_id` is the stored household the household report calculates:
 * the saved household's own, or its copy in `year`. API v2's
 * `UserReportHouseholdItem` and `SharedReportHouseholdItem` (D2 · 3d).
 */
export interface UserReportHouseholdItem {
  id: string;
  user_report_id: string;
  user_household_id: string;
  year: number;
  report_id: string;
  /** The run of the household report the tab shows: always set, from the first run on. */
  current_run_id: string;
  household_id: string;
  created_at: string;
  updated_at: string;
}

/** A household on a saved report's tab as anyone holding the report's link reads it. */
export interface SharedReportHouseholdItem extends Pick<
  UserReportHouseholdItem,
  'id' | 'year' | 'report_id' | 'current_run_id' | 'household_id'
> {
  /** The saved household's name: the tab's title for it. */
  name: string | null;
}

/* Create and patch bodies (strict on the server: unknown keys are a 400). */

/**
 * `POST /v2/user-reports/{id}/households` (the country goes in the query):
 * puts one of the owner's saved households on the saved report in `year`.
 * API v2 creates or joins its household report under the report's policies
 * and dynamic, calculating the variables listed (every one when none are).
 * The same saved household in the same year answers the row it already
 * has. A saved household set up for another year is refused (409) unless
 * the body also confirms a copy into the year (`copy_into_year`), which
 * app v3 sends only once the owner confirms it. One that can't be copied
 * (inputs for more than one year, or a value set by a period other than a
 * year or ETERNITY) is refused (422) with the reason, whether or not the
 * copy is confirmed.
 */
export interface UserReportHouseholdCreateBody {
  user_household_id: string;
  year: number;
  variables?: string[];
  /**
   * Links a copy of the household moved into `year` (each value by year
   * moved, nothing aged or uprated); the saved household keeps its own.
   */
  copy_into_year?: boolean;
}

/**
 * `PATCH /v2/user-reports/{id}/households/{link_id}`: the run of the link's
 * household report that the link shows, which must be one of that
 * report's runs (409 otherwise).
 */
export interface UserReportHouseholdPatchBody {
  current_run_id: string;
}

// The `/v2/user-policies` bodies are the generated UserPolicyCreateRequest
// and UserPolicyPatchRequest (see api/reformStore.ts).

/** Names a v2 report (`report_id`), a v1 report output (`legacy_report_id`), or both. */
export interface UserReportCreateBody {
  country_id: AssociationCountryId;
  report_id?: string;
  /** The run of `report_id` the saved report shows (see CurrentRunIdWire). */
  current_run_id?: CurrentRunIdWire;
  legacy_report_id?: number;
  name?: string | null;
  description?: string | null;
  user_policy_id?: string | null;
  baseline_user_policy_id?: string | null;
  source_note?: string | null;
  validation?: unknown | null;
  budget_window_years?: number | null;
  /** The growth settings of its reform's indexed changes (see ReportGrowthSettingsBody). */
  provisions?: ReportGrowthSettingsBody[] | null;
  last_run_at?: string | null;
  /**
   * The user-report association a reader's copy is made from (the shared
   * link's ID), as API v2 task D8 · 6 adds it: the copy takes its
   * `owner_chooses_run` from it. It must name the same report.
   */
  copied_from_user_report_id?: string;
}

/**
 * The fields a saved report's update may change, as API v2's document
 * declares them; `report_id` or `legacy_report_id` repoints it to another
 * run, and null clears either. `current_run_id` names the run of
 * `report_id` it shows (see CurrentRunIdWire), and `provisions` the growth
 * settings of its reform's indexed changes (see ReportGrowthSettingsBody).
 * `show_households` (see ShowHouseholdsWire) is declared here until the
 * checked-in document is refreshed from an API v2 that has it.
 */
export type UserReportPatchBody = components['schemas']['UserReportPatchRequest'] & {
  show_households?: ShowHouseholdsWire;
};

/* /v2/me/export */

/**
 * Everything saved to the account, in every country. The downloaded file
 * leaves out `user` and each record's `user_id` (see DownloadMyData).
 */
export interface MeExportResult {
  /** Null for a signed-out browser that has saved nothing yet. */
  user: MeItem | null;
  policies: UserPolicyItem[];
  reports: UserReportItem[];
  [otherRecords: string]: unknown;
}

/* /v2/me/upgrade */

/**
 * What signing in did with this browser's unauthenticated user: made it
 * the new account ("converted"), moved its work into an existing account
 * ("merged"), or found nothing to upgrade ("none").
 */
export type UpgradeOutcome = 'converted' | 'merged' | 'none';

export interface MeUpgradeResult {
  /** The signed-in account. */
  item: MeItem;
  outcome: UpgradeOutcome;
}
