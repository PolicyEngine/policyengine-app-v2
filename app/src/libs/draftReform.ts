import { useSyncExternalStore } from 'react';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import { CountryId } from '@/libs/countries';
import { nameListOrigin } from '@/libs/flagship/nameList';
import type { ReportToChange } from '@/libs/flagship/reportToChange';
import type { RunReportBaseline, RunReportProvision } from '@/libs/flagship/runReport';
import { Household, type HouseholdModelData } from '@/models/Household';
import { canonicalRegionCode } from '@/models/region';
import { Reform, ReformSource } from '@/types/ingredients/Reform';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import { ValueInterval, ValueIntervalCollection } from '@/types/subIngredients/valueInterval';
import { getCurrentValue, isEditableValue, isUnlimitedValue } from '@/utils/parameterValues';

/**
 * The draft reform being composed in the flagship shell.
 *
 * Ask and Build both add provisions here; Build's reform table edits
 * values inline; saving materializes it into the reform store. Persisted
 * in localStorage so it survives navigation between the flagship pages
 * (which are separate Next.js routes).
 */
export interface DraftProvision {
  path: string;
  breadcrumb: string;
  unit: string | null;
  baselineValue: any;
  /** The proposed new value; starts equal to baseline until edited */
  value: any;
  /**
   * Dated changes, when the reform varies over time: each interval sets
   * the parameter for its dates, and current law holds outside them.
   * When present they replace `value`, which then only mirrors the value
   * in effect for the draft's year so single-value readers stay right.
   */
  intervals?: ValueInterval[];
  /**
   * How a value set from one year on moves after it — 'fixed',
   * 'current_law', or an index's parameter path (see uprating). Set by
   * the one-value editor; a schedule set by year or dates has none.
   */
  growth?: string;
  /** With a growth: the first year the value moves (default: the year after it is set). */
  growthStart?: number;
  /** With a growth: the year whose index level it moves from (default: the year it is set). */
  growthBase?: number;
  /** With a growth: grown values round to a multiple of this… */
  growthRoundTo?: number;
  /** …up, down, or to the nearest. */
  growthRound?: 'nearest' | 'down' | 'up';
  /**
   * For a list of names: its dated lists as it came into the draft, from
   * wherever it came (a saved reform, a report, a bill, the Ask bridge, a
   * search). Each year's checklist rebuilds from that year's list, so
   * unticking a name and ticking it again gives back the year's entries in
   * their order and count, even after its row has closed; and it keeps
   * offering every name these lists held. The draft records it whenever it
   * is read or written, and keeps it while the provision is edited.
   */
  listOrigin?: ValueInterval[];
}

/**
 * The population component of the draft — who the reform applies to: the
 * whole country or a part of it (`national`, the default), or one household
 * (`household`), which Build describes in its household section and runs
 * as a household report.
 */
export interface DraftPopulation {
  scope: 'national' | 'household';
  /**
   * Part of the country, as the API names it: a state ("state/ca") or a
   * congressional district ("congressional_district/CA-01"). Absent for
   * the whole country.
   */
  region?: string;
  /**
   * The household a household report runs on, as `Household.toJSON()` gives
   * it. Kept while the scope is national, so choosing "A new household"
   * again finds the one described before.
   */
  household?: HouseholdModelData;
  /** The name typed for the household; empty or absent for none. */
  householdName?: string;
  /**
   * The saved household (`/v2/user-households` row) the household came from
   * or was last saved as. A run uses it as it is while the household still
   * holds its stored content, and saves a new one otherwise.
   */
  savedHouseholdId?: string;
  /**
   * The household was changed in Build since it was started, chosen or
   * saved, so nothing saved holds its values: Build asks before another
   * household replaces it.
   */
  householdEdited?: boolean;
}

/** The draft population's household fields, which a change of scope keeps. */
type DraftHouseholdFields = Pick<
  DraftPopulation,
  'household' | 'householdName' | 'savedHouseholdId' | 'householdEdited'
>;

function householdFieldsOf(population: DraftPopulation | undefined): DraftHouseholdFields {
  return {
    ...(population?.household ? { household: population.household } : {}),
    ...(population?.householdName !== undefined ? { householdName: population.householdName } : {}),
    ...(population?.savedHouseholdId ? { savedHouseholdId: population.savedHouseholdId } : {}),
    ...(population?.householdEdited ? { householdEdited: true } : {}),
  };
}

/**
 * The saved dynamic a draft's dynamics came from, or were last saved as
 * (`id`), and the name typed for them in the model assumptions panel's
 * header (or the Adjust panel's name box). Saving the dynamics changes that
 * saved dynamic; with no `id`, or one archived since, they are saved as a
 * new one, under `label` ("Untitled dynamic" when empty).
 */
export interface DraftSavedDynamic {
  id?: string;
  label: string;
}

export interface DraftReform {
  countryId: CountryId;
  label: string;
  provisions: DraftProvision[];
  population: DraftPopulation;
  source: ReformSource;
  sourceRef?: string;
  /** Set when editing an existing saved reform; save updates it, unless it was archived since. */
  editingReformId?: string;
  /**
   * When this draft began. Per-draft UI state (the panel's fold) keys on
   * it, so a new draft never inherits how the last one was left.
   * A save or a run also tells by it whether the draft it started from is
   * still the one open.
   */
  startedAt?: number;
  /** The year the report simulates; the current year when unset. */
  year?: number;
  /**
   * Years of budget the run scores from that year, e.g. 10 for 2026–2035;
   * one year (the report alone) when unset.
   */
  windowYears?: number;
  /** The saved reform the run compares with, or `comparison`'s ID; current law when unset. */
  baselineReformId?: string;
  /**
   * What the report the draft was opened from is compared with, by its
   * policy and with its values: a saved reform it names can have been
   * edited or deleted since, or be someone else's. It is what the run
   * compares with while `baselineReformId` is its ID (draftComparisonId).
   */
  comparison?: RunReportBaseline & { edited?: boolean };
  /**
   * The dynamic parameters set for the run (model assumptions such as
   * labour supply elasticities), kept apart from the reform's changes: a
   * saved reform holds only its policy. Set only on the API v2 routes,
   * where Build's model assumptions panel edits them; none when unset.
   */
  dynamics?: DraftProvision[];
  /** The saved dynamic the dynamics came from or were saved as, and their name. */
  savedDynamic?: DraftSavedDynamic;
  /**
   * The person's own report the draft was opened from, which Build can
   * update; none for a draft that came from anything else, a new draft, or
   * one started after Discard.
   */
  report?: ReportToChange;
}

/** The ID `baselineReformId` holds for a draft's `comparison`: its saved reform's, if it names one. */
export function draftComparisonId(comparison: RunReportBaseline): string {
  return comparison.reformId ?? 'report-comparison';
}

/** The year a draft's report simulates. */
export function draftYear(draft: Pick<DraftReform, 'year'> | null | undefined): number {
  return draft?.year ?? Number(CURRENT_YEAR);
}

/**
 * The provision as dated intervals — its own when it varies over time,
 * otherwise its single value from the current year onward (the shape
 * reports and saved reforms have always used).
 */
export function provisionIntervals(
  provision: Pick<DraftProvision, 'value' | 'intervals'>
): ValueInterval[] {
  if (provision.intervals && provision.intervals.length > 0) {
    return provision.intervals;
  }
  return [{ startDate: `${CURRENT_YEAR}-01-01`, endDate: FOREVER, value: provision.value }];
}

/**
 * Whether two parameter values are the same — by content, since list
 * values come back from storage as new arrays.
 */
export function sameParameterValue(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  return typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b);
}

/** True once the provision differs from current law. */
export function provisionChanged(
  provision: Pick<DraftProvision, 'value' | 'baselineValue' | 'intervals'>
): boolean {
  return (
    Boolean(provision.intervals?.length) ||
    !sameParameterValue(provision.value, provision.baselineValue)
  );
}

/** Same value, allowing for the float noise a percentage box leaves (7.65 / 100). */
function sameInEffect(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  }
  return sameParameterValue(a, b);
}

/**
 * Whether the provision changes anything a simulation would see: some
 * value it sets differs from current law on some day it covers. A value
 * typed back to current law changes nothing; one held where current law
 * moves on (a frozen amount) does. Without current law to compare, any
 * set value counts.
 */
export function provisionAdjusts(
  provision: Pick<DraftProvision, 'value' | 'baselineValue' | 'intervals'>,
  currentLaw: Record<string, unknown> | undefined
): boolean {
  if (!provisionChanged(provision)) {
    return false;
  }
  return intervalsDifferFromCurrentLaw(provisionIntervals(provision), currentLaw);
}

/**
 * Whether dated values differ from current law on some day they cover:
 * on each interval's first day, and on every day current law changes
 * inside it. An indexed value counts, whatever it starts at. Without current
 * law to compare, any value counts. Reforms' provisions and dynamics' values
 * both leave out what this finds equal.
 */
export function intervalsDifferFromCurrentLaw(
  intervals: ValueInterval[],
  currentLaw: Record<string, unknown> | undefined
): boolean {
  if (!currentLaw) {
    return intervals.length > 0;
  }
  const baseline = new ValueIntervalCollection(currentLaw as Record<string, any>);
  const changeDates = Object.keys(currentLaw);
  return intervals.some(
    (interval) =>
      !!interval.indexing ||
      [
        interval.startDate,
        // Every day current law changes inside the interval, too.
        ...changeDates.filter((date) => date > interval.startDate && date <= interval.endDate),
      ].some((date) => !sameInEffect(interval.value, baseline.getValueAtDate(date)))
  );
}

// Defined beside `isNameList`, so parameter search (which runs in a web
// worker) reads them without the draft's storage code.
export { isEditableValue, isUnlimitedValue };

/**
 * Whether a box can edit a parameter whose current law is `value`: a
 * number, a switch or a list of names, or an amount current law leaves to
 * a formula (null).
 */
export function isEditableCurrentLaw(value: unknown): boolean {
  return value === null || isEditableValue(value);
}

/**
 * Current law for a parameter in `year`, as Build and reports describe
 * it: its value on 1 January — or null when current law leaves the amount
 * to a formula on any day of the year. Metadata sends null for an amount
 * not legislated yet, so the last value set before it never stands in
 * for current law. Undefined without values, or before the first of them.
 */
export function currentLawForYear(
  values: Record<string, any> | undefined | null,
  year: number,
  countryId: string = 'us'
): any {
  if (!values) {
    return undefined;
  }
  const collection = new ValueIntervalCollection(values);
  const setByFormula = collection
    .getIntervals()
    .some(
      (interval) =>
        interval.value === null &&
        interval.startDate <= `${year}-12-31` &&
        interval.endDate >= `${year}-01-01`
    );
  return setByFormula ? null : collection.getValueAtDate(yearReadDate(year, countryId));
}

/** True when the provision's intervals amount to more than one value from one date. */
export function provisionVariesOverTime(provision: Pick<DraftProvision, 'intervals'>): boolean {
  const intervals = provision.intervals ?? [];
  return intervals.length > 1 || (intervals.length === 1 && intervals[0].endDate !== FOREVER);
}

/**
 * The day a year's law is read on. The US model reads a year on
 * 1 January. The UK model reads a fiscal year on 30 April, inside the
 * year that starts in April, so a rate uprated in April counts for the
 * year it starts in.
 */
export function yearReadDate(year: number | string, countryId: string = 'us'): string {
  return countryId === 'uk' ? `${year}-04-30` : `${year}-01-01`;
}

/** The proposed value in effect in `year`, or null where current law holds. */
export function provisionValueInYear(
  provision: Pick<DraftProvision, 'value' | 'intervals'>,
  year: number,
  countryId: string = 'us'
): any {
  const value = new ValueIntervalCollection(provisionIntervals(provision)).getValueAtDate(
    yearReadDate(year, countryId)
  );
  return value === undefined ? null : value;
}

const STORAGE_KEY = 'pe-draft-reform';
const CHANGE_EVENT = 'pe-draft-reform-change';

/**
 * Where another country's draft waits while this one is built: one per
 * country, so starting a UK draft never throws away the US one.
 */
const setAsideKey = (countryId: string) => `${STORAGE_KEY}:${countryId}`;

/**
 * A provision with its list's origin recorded (see DraftProvision.listOrigin),
 * once it differs from current law: a list that is current law's has
 * nothing to give back that current law doesn't.
 */
function withListOrigin(provision: DraftProvision): DraftProvision {
  if (provision.listOrigin || !provisionChanged(provision)) {
    return provision;
  }
  const listOrigin = nameListOrigin(provision);
  return listOrigin ? { ...provision, listOrigin } : provision;
}

/**
 * The draft with each list's origin recorded, however its changes came in:
 * a saved reform, a report, a bill, the Ask bridge, a model assumption, or
 * a draft saved before the draft kept them. It is itself when every list's
 * is already there.
 */
function withDraftListOrigins(draft: DraftReform): DraftReform {
  const provisions = draft.provisions.map(withListOrigin);
  const dynamics = draft.dynamics?.map(withListOrigin);
  const same =
    provisions.every((provision, index) => provision === draft.provisions[index]) &&
    (dynamics ?? []).every((dynamic, index) => dynamic === draft.dynamics?.[index]);
  return same ? draft : { ...draft, provisions, ...(dynamics ? { dynamics } : {}) };
}

function readDraft(key: string = STORAGE_KEY): DraftReform | null {
  try {
    const stored = localStorage.getItem(key);
    if (!stored) {
      return null;
    }
    const parsed = JSON.parse(stored);
    if (!parsed || !Array.isArray(parsed.provisions)) {
      return null;
    }
    // Drafts saved before the population component existed default to national.
    const draft: DraftReform = withDraftListOrigins({
      population: { scope: 'national' },
      ...parsed,
    });
    // A draft kept for "country/ni" runs on "country/northern_ireland".
    return draft.population?.region
      ? {
          ...draft,
          population: { ...draft.population, region: canonicalRegionCode(draft.population.region) },
        }
      : draft;
  } catch {
    return null;
  }
}

function writeDraft(next: DraftReform | null): void {
  const draft = next && withDraftListOrigins(next);
  try {
    if (draft) {
      // Another country's draft is set aside, not lost; this country's
      // own set-aside draft is the one written now, or one it replaces.
      const active = readDraft();
      if (
        active &&
        active.countryId !== draft.countryId &&
        (active.provisions.length > 0 || hasDraftSettings(active) || active.editingReformId)
      ) {
        localStorage.setItem(setAsideKey(active.countryId), JSON.stringify(active));
      }
      localStorage.removeItem(setAsideKey(draft.countryId));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
    cachedDraft = draft;
    cachedRaw = draft ? JSON.stringify(draft) : null;
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // localStorage unavailable — draft simply doesn't persist
  }
}

// Cache so getSnapshot returns a stable reference between changes
// (useSyncExternalStore requires referential stability).
let cachedDraft: DraftReform | null = null;
let cachedRaw: string | null = null;

function getSnapshot(): DraftReform | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedDraft = readDraft();
  }
  return cachedDraft;
}

function subscribe(callback: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

export function getDraftReform(): DraftReform | null {
  return getSnapshot();
}

export function clearDraftReform(): void {
  writeDraft(null);
}

/**
 * Clears the open draft if it is the one that began at `startedAt`, once
 * that one is saved or run. One started since stays, and so does one set
 * aside for another country.
 */
export function clearDraftStartedAt(startedAt: DraftReform['startedAt']): void {
  if (getSnapshot()?.startedAt === startedAt) {
    clearDraftReform();
  }
}

/**
 * Every draft this browser holds: the one in hand and any set aside for
 * another country. A signed-in session that ends takes them all, so the
 * next person on a shared browser inherits none.
 */
export function clearAllDraftReforms(): void {
  try {
    const setAsideKeys = Array.from({ length: localStorage.length }, (_, index) =>
      localStorage.key(index)
    ).filter((key): key is string => !!key?.startsWith(`${STORAGE_KEY}:`));
    setAsideKeys.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Storage unavailable: nothing was set aside either.
  }
  writeDraft(null);
}

/**
 * Drafts held out of sight for the account that had them, when a page
 * loads signed out and cannot tell whether that account's session ended or
 * only failed to restore (a timeout, a lost connection). They return if
 * that account signs in again, and go when another does, on sign-out, or
 * after a refresh token's idle lifetime.
 */
const HELD_KEY = `${STORAGE_KEY}-held`;
const HELD_DRAFT_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

interface HeldDrafts {
  /** The fingerprint of the account that had the drafts signed in. */
  owner: string;
  heldAt: number;
  /** Stored drafts by storage key: the one in hand and any set aside. */
  drafts: Record<string, string>;
}

/** Every stored draft key: the one in hand and any set aside for another country. */
function storedDraftKeys(): string[] {
  return Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(
    (key): key is string => key === STORAGE_KEY || !!key?.startsWith(`${STORAGE_KEY}:`)
  );
}

/** The held drafts, when there are any and they have not expired. */
function readHeldDrafts(): HeldDrafts | null {
  try {
    const held = JSON.parse(localStorage.getItem(HELD_KEY) ?? 'null') as HeldDrafts | null;
    if (!held || typeof held.owner !== 'string' || typeof held.heldAt !== 'number') {
      return null;
    }
    return Date.now() - held.heldAt > HELD_DRAFT_LIFETIME_MS ? null : held;
  } catch {
    return null;
  }
}

/**
 * Moves every draft out of sight, held for `owner`. Drafts already held for
 * the same account are kept alongside, the ones in hand winning.
 */
export function holdAllDraftReforms(owner: string): void {
  try {
    const earlier = readHeldDrafts();
    const drafts: Record<string, string> = earlier?.owner === owner ? { ...earlier.drafts } : {};
    for (const key of storedDraftKeys()) {
      drafts[key] = localStorage.getItem(key)!;
    }
    if (Object.keys(drafts).length > 0) {
      const held: HeldDrafts = { owner, heldAt: Date.now(), drafts };
      localStorage.setItem(HELD_KEY, JSON.stringify(held));
    }
  } catch {
    // Storage unavailable: nothing was stored to hold.
  }
  clearAllDraftReforms();
}

/**
 * Brings back the drafts held for `owner`, into any slot not taken since;
 * drafts held for another account are dropped. Either way none stay held.
 */
export function restoreHeldDraftReforms(owner: string): void {
  const held = readHeldDrafts();
  dropHeldDraftReforms();
  if (!held || held.owner !== owner) {
    return;
  }
  try {
    for (const [key, stored] of Object.entries(held.drafts)) {
      if (localStorage.getItem(key) === null) {
        localStorage.setItem(key, stored);
      }
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Storage unavailable: the drafts cannot come back.
  }
}

/** Drops the held drafts: on sign-out, or (`expiredOnly`) once they have waited too long. */
export function dropHeldDraftReforms({
  expiredOnly = false,
}: { expiredOnly?: boolean } = {}): void {
  try {
    if (expiredOnly && (readHeldDrafts() || localStorage.getItem(HELD_KEY) === null)) {
      return;
    }
    localStorage.removeItem(HELD_KEY);
  } catch {
    // Storage unavailable: nothing was held.
  }
}

/**
 * The report a run from the draft started, and when that draft began.
 * Running hands the draft over to its report: the report's page clears it
 * on opening — not the run itself, which would blank Build while the
 * report loads — so going back to Build starts fresh. A draft started
 * since the run stays.
 */
let draftRun: { userReportId: string; startedAt: DraftReform['startedAt'] } | null = null;

export function markDraftRun(userReportId: string, startedAt: DraftReform['startedAt']): void {
  draftRun = { userReportId, startedAt };
}

export function clearDraftAfterRun(userReportId: string): void {
  if (userReportId && draftRun?.userReportId === userReportId) {
    const { startedAt } = draftRun;
    draftRun = null;
    clearDraftStartedAt(startedAt);
  }
}

/**
 * A household for the draft to run on: its content, its name, and the
 * saved household it is, if any.
 */
export interface DraftHouseholdChoice {
  household: HouseholdModelData;
  name: string;
  savedHouseholdId?: string;
}

/** The population of a draft that runs on a household. */
function draftHouseholdPopulation({
  household,
  name,
  savedHouseholdId,
}: DraftHouseholdChoice): DraftPopulation {
  return {
    scope: 'household',
    household,
    householdName: name,
    ...(savedHouseholdId ? { savedHouseholdId } : {}),
  };
}

/** A report's change, or a draft's own. */
type LoadedProvision = DraftProvision & Pick<RunReportProvision, 'storedIntervals'>;

/** A change as a draft keeps it: its yearly values, which an edit rewrites, without the policy's stored ones. */
function draftedProvision({ storedIntervals: _stored, ...provision }: LoadedProvision) {
  return provision;
}

/**
 * A report's reform back in the draft, to edit and run again — or a
 * bill's, with the bill as its source. With the saved reform the report
 * was run from, saving changes that reform, or saves a new one if it was
 * archived; with the person's own report (`report`), Build can update it.
 */
export function loadProvisionsIntoDraft(
  countryId: CountryId,
  loaded: LoadedProvision[],
  options: {
    label?: string;
    year?: number;
    region?: string;
    reformId?: string | null;
    baselineReformId?: string | null;
    /** What a report is compared with, chosen unless `baselineReformId` is (DraftReform's `comparison`). */
    comparison?: RunReportBaseline;
    /** Years of budget to score with the run, e.g. 3. */
    windowYears?: number;
    /** Where the reform came from; hand-built when unset. */
    source?: ReformSource;
    sourceRef?: string;
    /** Dynamic parameters to set for the run, kept apart from the reform's changes. */
    dynamics?: DraftProvision[];
    /** The saved dynamic those dynamic parameters came from, and their name. */
    savedDynamic?: DraftSavedDynamic;
    /** The person's own report the changes came from; none for anyone else's, or for a bill. */
    report?: ReportToChange | null;
    /**
     * Whether a parameter is a dynamic parameter: those among `provisions`
     * (a report or reform from before dynamics had their own control) move
     * into the draft's dynamics, with their values.
     */
    isDynamic?: (path: string) => boolean;
    /**
     * A household for the run, in place of a place: the draft's population
     * becomes it, as setDraftHousehold writes one, and `region` is not used.
     */
    household?: DraftHouseholdChoice;
  } = {}
): void {
  const provisions = loaded.map(draftedProvision);
  const separated = options.isDynamic
    ? separateDynamics(provisions, options.isDynamic)
    : { policy: provisions, dynamics: [] };
  const dynamics = withDynamics((options.dynamics ?? []).map(draftedProvision), separated.dynamics);
  const { comparison } = options;
  const baselineReformId =
    options.baselineReformId || (comparison && draftComparisonId(comparison));
  writeDraft({
    countryId,
    label: options.label ?? '',
    provisions: separated.policy,
    ...(dynamics.length > 0 ? { dynamics } : {}),
    population: options.household
      ? draftHouseholdPopulation(options.household)
      : { scope: 'national', ...(options.region ? { region: options.region } : {}) },
    source: options.source ?? 'manual',
    ...(options.sourceRef ? { sourceRef: options.sourceRef } : {}),
    startedAt: Date.now(),
    ...(options.year ? { year: options.year } : {}),
    ...(options.reformId ? { editingReformId: options.reformId } : {}),
    ...(baselineReformId ? { baselineReformId } : {}),
    ...(comparison ? { comparison: { ...comparison } } : {}),
    ...(options.windowYears && options.windowYears > 1 ? { windowYears: options.windowYears } : {}),
    ...(options.savedDynamic ? { savedDynamic: { ...options.savedDynamic } } : {}),
    ...(options.report ? { report: { ...options.report } } : {}),
  });
}

export function startDraftReform(
  countryId: CountryId,
  source: ReformSource,
  sourceRef?: string
): DraftReform {
  const draft: DraftReform = {
    countryId,
    label: '',
    provisions: [],
    population: { scope: 'national' },
    source,
    sourceRef,
    startedAt: Date.now(),
  };
  writeDraft(draft);
  return draft;
}

/**
 * Brings this country's draft back when another country's is in hand —
 * the one set aside when the other was started — setting the other
 * aside in turn. The country's draft, or null when it has none.
 */
export function resumeDraftFor(countryId: CountryId): DraftReform | null {
  const active = getSnapshot();
  if (active?.countryId === countryId) {
    return active;
  }
  const setAside = readDraft(setAsideKey(countryId));
  if (!setAside) {
    return null;
  }
  writeDraft(setAside);
  return setAside;
}

/**
 * Which of a draft's lists an edit changes: the reform's changes
 * (`provisions`), or the model assumptions the run uses (`dynamics`),
 * which Build edits with the same table in a panel of their own.
 */
export type DraftList = 'provisions' | 'dynamics';

/** One empty list, so a draft with no model assumptions gives the same array each render. */
const NO_CHANGES: DraftProvision[] = [];

/** The draft's changes in `list`. */
export function draftListOf(
  draft: Pick<DraftReform, 'provisions' | 'dynamics'>,
  list: DraftList
): DraftProvision[] {
  return list === 'dynamics' ? (draft.dynamics ?? NO_CHANGES) : draft.provisions;
}

/** The draft with `list` holding `changes`; a draft with no model assumptions has no list for them. */
function withDraftList(
  draft: DraftReform,
  list: DraftList,
  changes: DraftProvision[]
): DraftReform {
  if (list === 'provisions') {
    return { ...draft, provisions: changes };
  }
  const { dynamics: _previous, ...rest } = draft;
  return changes.length > 0 ? { ...rest, dynamics: changes } : rest;
}

/** Adds a provision to `list` (no-op if the parameter is already there). */
export function addDraftProvision(
  countryId: CountryId,
  provision: DraftProvision,
  source: ReformSource = 'manual',
  sourceRef?: string,
  list: DraftList = 'provisions'
): void {
  const draft = resumeDraftFor(countryId) ?? startDraftReform(countryId, source, sourceRef);
  const changes = draftListOf(draft, list);
  if (changes.some((p) => p.path === provision.path)) {
    return;
  }
  writeDraft(withDraftList(draft, list, [...changes, provision]));
}

export function updateDraftProvisionValue(path: string, value: any): void {
  const draft = getSnapshot();
  if (!draft) {
    return;
  }
  writeDraft({
    ...draft,
    // A single value replaces any dated changes: one value, from now on.
    provisions: draft.provisions.map((p) =>
      p.path === path ? { ...p, value, intervals: undefined } : p
    ),
  });
}

/**
 * Sets a provision's dated changes, adding the provision first when it is
 * not in the draft yet (editing a sibling in a breakdown grid adds it).
 * An empty list resets the provision to current law.
 */
export function setDraftProvisionIntervals(
  countryId: CountryId,
  provision: Omit<DraftProvision, 'intervals'>,
  intervals: ValueInterval[],
  /** The growth the intervals follow; omitted, a hand-set schedule clears it. */
  growth?: string,
  /** When that growth applies, and how its values round, if it moves the value. */
  timing?: {
    start: number;
    base: number;
    roundTo?: number;
    round?: 'nearest' | 'down' | 'up';
  },
  list: DraftList = 'provisions'
): void {
  addDraftProvision(countryId, provision, 'manual', undefined, list);
  const draft = getSnapshot();
  if (!draft) {
    return;
  }
  const year = draftYear(draft);
  writeDraft(
    withDraftList(
      draft,
      list,
      draftListOf(draft, list).map((p) => {
        if (p.path !== provision.path) {
          return p;
        }
        if (intervals.length === 0) {
          return {
            ...p,
            value: p.baselineValue,
            intervals: undefined,
            growth: undefined,
            growthStart: undefined,
            growthBase: undefined,
            growthRoundTo: undefined,
            growthRound: undefined,
          };
        }
        const inYear = provisionValueInYear({ value: p.value, intervals }, year);
        return {
          ...p,
          intervals,
          value: inYear ?? p.baselineValue,
          growth,
          growthStart: timing?.start,
          growthBase: timing?.base,
          growthRoundTo: timing?.roundTo,
          growthRound: timing?.round,
        };
      })
    )
  );
}

/**
 * Sets one value from 1 January of `year` onward, over whatever dated
 * changes come before it — the inline edit and the grid's one-value mode.
 */
export function setDraftProvisionValueFrom(
  countryId: CountryId,
  provision: Omit<DraftProvision, 'intervals'> & { intervals?: ValueInterval[] },
  year: number,
  value: any,
  list: DraftList = 'provisions'
): void {
  const collection = new ValueIntervalCollection(
    provisionChanged(provision) ? provisionIntervals(provision) : []
  );
  collection.addInterval({ startDate: `${year}-01-01`, endDate: FOREVER, value });
  setDraftProvisionIntervals(
    countryId,
    provision,
    collection.getIntervals(),
    undefined,
    undefined,
    list
  );
}

/** How many years of budget the run scores, from the draft's year. */
export function setDraftWindowYears(windowYears: number): void {
  const draft = getSnapshot();
  if (!draft) {
    return;
  }
  writeDraft({ ...draft, windowYears: windowYears > 1 ? windowYears : undefined });
}

export function setDraftYear(year: number): void {
  const draft = getSnapshot();
  if (!draft) {
    return;
  }
  // Dated provisions and dynamics mirror the value in effect for the draft's year.
  const inYear = (p: DraftProvision): DraftProvision =>
    p.intervals?.length
      ? { ...p, value: provisionValueInYear(p, year, draft.countryId) ?? p.baselineValue }
      : p;
  writeDraft({
    ...draft,
    year,
    provisions: draft.provisions.map(inYear),
    ...(draft.dynamics ? { dynamics: draft.dynamics.map(inYear) } : {}),
  });
}

/**
 * What a report runs for a set of provisions in `year`: only those that
 * change the law, each as it stands in that year. Build and a saved
 * reform's run both use it, so a reform reports the same either way.
 */
export function provisionsToRun(
  provisions: DraftProvision[],
  year: number,
  parameters: ParameterMetadataCollection | null | undefined,
  countryId: string = 'us'
): DraftProvision[] {
  const currentLawAt = (path: string, at: number) =>
    currentLawForYear(parameters?.[path]?.values, at, countryId);
  return provisionsForYear(
    provisions.filter((provision) =>
      provisionAdjusts(provision, parameters?.[provision.path]?.values)
    ),
    year,
    currentLawAt,
    countryId
  );
}

/**
 * The provisions as they stand in one year — current law then, and the
 * reform's value then — so a report's "current law → new value" lines
 * describe the year it simulates, not the year a value was typed.
 *
 * Only the description moves with the year: a changed single value keeps
 * its own dates (from the current year on), so the policy sent still sets
 * the user's value even when the year described comes before it starts.
 */
export function provisionsForYear(
  provisions: DraftProvision[],
  year: number,
  currentLawAt: (path: string, year: number) => any,
  countryId: string = 'us'
): DraftProvision[] {
  return provisions.map((p) => {
    // Null is current law too: an amount it leaves to a formula.
    const law = currentLawAt(p.path, year);
    const baseline = law === undefined ? p.baselineValue : law;
    const changed = provisionChanged(p);
    return {
      ...p,
      ...(changed && !p.intervals?.length && { intervals: provisionIntervals(p) }),
      baselineValue: baseline,
      value: changed ? (provisionValueInYear(p, year, countryId) ?? baseline) : baseline,
    };
  });
}

/**
 * Whether the draft holds choices beyond its parameters: a name, years, a
 * population (a place or a household), a comparison, or a report to update.
 */
function hasDraftSettings(draft: DraftReform): boolean {
  return Boolean(
    draft.label?.trim() ||
    draft.year ||
    draft.windowYears ||
    draft.population?.region ||
    draft.population?.household ||
    draft.baselineReformId ||
    draft.dynamics?.length ||
    draft.savedDynamic?.id ||
    draft.savedDynamic?.label?.trim() ||
    draft.report
  );
}

/**
 * Removes a provision. Removing the last one clears a draft that is only
 * its parameters; one with settings of its own — or a saved reform being
 * edited — stays, empty, so the parameter can be swapped for another.
 */
export function removeDraftProvision(path: string, list: DraftList = 'provisions'): void {
  if (list === 'dynamics') {
    removeDraftDynamic(path);
    return;
  }
  const draft = getSnapshot();
  if (!draft) {
    return;
  }
  const provisions = draft.provisions.filter((p) => p.path !== path);
  if (provisions.length === 0 && !draft.editingReformId && !hasDraftSettings(draft)) {
    writeDraft(null);
    return;
  }
  writeDraft({ ...draft, provisions });
}

export function setDraftLabel(label: string): void {
  const draft = getSnapshot();
  if (!draft) {
    return;
  }
  writeDraft({ ...draft, label });
}

/**
 * The report a draft was opened from has changed since, in its Modify
 * reform panel: Build then tells what the draft changes from the report as
 * it is now, also when the country's draft is set aside for another's. A
 * draft of anything else stays as it is.
 */
export function setDraftReport(countryId: CountryId, report: ReportToChange): void {
  const follow = (draft: DraftReform): DraftReform => ({
    ...draft,
    // A draft still under the report's name takes its new one; a name
    // typed for the draft stays.
    label: draft.label === draft.report?.name ? report.name : draft.label,
    report: { ...report },
  });
  const draft = getSnapshot();
  if (draft?.report?.id === report.id) {
    writeDraft(follow(draft));
    return;
  }
  const setAside = readDraft(setAsideKey(countryId));
  if (setAside?.report?.id === report.id) {
    try {
      localStorage.setItem(setAsideKey(countryId), JSON.stringify(follow(setAside)));
    } catch {
      // localStorage unavailable — no draft persists
    }
  }
}

/**
 * What the run compares the reform with: a saved reform, or current law when
 * unset. A saved reform chosen (`asSaved`) is compared with as it is now,
 * also when the draft's report was compared with it as it was then.
 */
export function setDraftBaseline(
  reformId: string | undefined,
  { asSaved = false }: { asSaved?: boolean } = {}
): void {
  const draft = getSnapshot();
  if (!draft) {
    return;
  }
  const { comparison, ...rest } = draft;
  const replacesComparison = asSaved && !!comparison && draftComparisonId(comparison) === reformId;
  writeDraft({
    ...rest,
    ...(comparison && !replacesComparison && { comparison }),
    baselineReformId: reformId || undefined,
  });
}

/** Replace only the comparison, leaving the saved reform and its policy untouched. */
export function editDraftComparison(label: string, parameters: Reform['parameters']): void {
  const draft = getSnapshot();
  if (!draft) {
    return;
  }
  const comparison = { label, parameters, edited: true };
  writeDraft({ ...draft, comparison, baselineReformId: draftComparisonId(comparison) });
}

/**
 * Who the run is on. A change of scope keeps the draft's household, its name
 * and its saved household, so going back to the household finds it again;
 * fields given in `population` replace them.
 */
export function setDraftPopulation(population: DraftPopulation): void {
  const draft = getSnapshot();
  if (!draft) {
    return;
  }
  writeDraft({ ...draft, population: { ...householdFieldsOf(draft.population), ...population } });
}

/**
 * Sets the household a run from Build is on, in the country's draft (or a
 * new one when the country has none), and makes the run a household report.
 * It replaces any household already in the draft, without asking; the
 * draft's reform, comparison and dynamics stay as they were. Without
 * `savedHouseholdId`, the household came from no saved household; with
 * `edited`, it holds values nothing saved does (see `householdEdited`).
 */
export function setDraftHousehold(
  countryId: CountryId,
  {
    household,
    name,
    savedHouseholdId,
    edited = false,
  }: {
    household: HouseholdModelData;
    name: string;
    savedHouseholdId?: string;
    edited?: boolean;
  }
): void {
  const draft = resumeDraftFor(countryId) ?? startDraftReform(countryId, 'manual');
  // A household report has no place: the region goes.
  writeDraft({
    ...draft,
    population: {
      scope: 'household',
      household,
      householdName: name,
      ...(savedHouseholdId ? { savedHouseholdId } : {}),
      ...(edited ? { householdEdited: true } : {}),
    },
  });
}

/**
 * Records the saved household a run saved the draft's household as, or
 * found it to be unchanged from, so that trying again after a failed run
 * uses it rather than save another, and Build no longer calls it unsaved.
 * Only in the draft the run started from (its `startedAt`), and only while
 * that draft holds the household the run saved: a household changed or
 * replaced meanwhile, even by a saved one with the same content, keeps
 * what it has.
 */
export function setDraftSavedHousehold(
  savedHouseholdId: string,
  runDraft: Pick<DraftReform, 'startedAt' | 'population'>
): void {
  const draft = getSnapshot();
  if (
    !draft ||
    draft.startedAt !== runDraft.startedAt ||
    draft.population?.savedHouseholdId !== runDraft.population?.savedHouseholdId ||
    JSON.stringify(draft.population?.household) !== JSON.stringify(runDraft.population?.household)
  ) {
    return;
  }
  writeDraft({
    ...draft,
    population: { ...draft.population, savedHouseholdId, householdEdited: undefined },
  });
}

/** The household the draft holds for a household report; null when it holds none. */
export function draftHousehold(draft: DraftReform | null | undefined): Household | null {
  const household = draft?.population?.household;
  return household ? Household.fromAppInput(household) : null;
}

/** Display details and current law for a parameter path. */
export type ProvisionDetails = (path: string) => {
  breadcrumb: string;
  unit: string | null;
  baselineValue: any;
};

/** A saved reform's parameters as provisions: one value from this year on, or its dated changes. */
export function reformToProvisions(reform: Reform, resolve: ProvisionDetails): DraftProvision[] {
  return reform.parameters.map((parameter) => {
    const { breadcrumb, unit, baselineValue } = resolve(parameter.name);
    const single =
      parameter.values.length === 1 &&
      parameter.values[0].startDate === `${CURRENT_YEAR}-01-01` &&
      parameter.values[0].endDate === FOREVER &&
      !parameter.values[0].indexing;
    return {
      path: parameter.name,
      breadcrumb,
      unit,
      baselineValue,
      value: parameter.values[0]?.value ?? baselineValue,
      // Anything but one value from this year on keeps its dates, and its indexing.
      ...(!single && parameter.values.length > 0 && { intervals: parameter.values }),
    };
  });
}

/**
 * Marks the draft that began at `startedAt` as the saved reform `reformId`,
 * so its next save changes that reform. A draft started since keeps its own.
 */
export function setDraftEditingReform(reformId: string, startedAt: DraftReform['startedAt']): void {
  const draft = getSnapshot();
  if (!draft || draft.startedAt !== startedAt) {
    return;
  }
  writeDraft({ ...draft, editingReformId: reformId });
}

/** Loads a saved reform into the composer for editing. */
export function loadReformIntoDraft(reform: Reform, resolve: ProvisionDetails): void {
  writeDraft({
    countryId: reform.countryId,
    label: reform.label ?? '',
    population: { scope: 'national' },
    provisions: reformToProvisions(reform, resolve),
    source: reform.provenance.source,
    sourceRef: reform.provenance.ref,
    editingReformId: reform.id,
    startedAt: Date.now(),
  });
}

/** Builds a provision from a search entry plus the parameter's metadata values. */
export function provisionFromSearchEntry(
  entry: { path: string; breadcrumb: string; unit: string | null },
  values: Record<string, any> | undefined | null
): DraftProvision {
  const baselineValue = getCurrentValue(values);
  return {
    path: entry.path,
    breadcrumb: entry.breadcrumb,
    unit: entry.unit,
    baselineValue,
    value: baselineValue,
  };
}

/**
 * Converts the draft to the Reform shape for the store. Only what differs
 * from current law is kept, as a run models it: a parameter added but
 * left at current law, or reset to it, saves as nothing rather than as a
 * freeze at today's value.
 */
export function draftToReform(
  draft: DraftReform,
  /** Current law's values for a parameter; without them, any set value is kept. */
  currentLaw?: (path: string) => Record<string, unknown> | undefined
): Omit<Reform, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    countryId: draft.countryId,
    label: draft.label || null,
    parameters: draft.provisions
      .filter((provision) => provisionAdjusts(provision, currentLaw?.(provision.path)))
      .map((provision) => ({
        name: provision.path,
        values: provisionIntervals(provision),
      })),
    baseline: 'current-law',
    provenance: { source: draft.source, ref: draft.sourceRef },
  };
}

/** React hook: subscribe to the draft reform across flagship pages. */
export function useDraftReform(): DraftReform | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

/**
 * Splits changes into the reform's policy and its dynamic parameters,
 * each keeping its order.
 */
export function separateDynamics<Change extends Pick<DraftProvision, 'path'>>(
  changes: Change[],
  isDynamic: (path: string) => boolean
): { policy: Change[]; dynamics: Change[] } {
  return {
    policy: changes.filter((change) => !isDynamic(change.path)),
    dynamics: changes.filter((change) => isDynamic(change.path)),
  };
}

/** Dynamic parameters with others set over them: a parameter set again keeps its place. */
function withDynamics(current: DraftProvision[], set: DraftProvision[]): DraftProvision[] {
  const setByPath = new Map(set.map((dynamic) => [dynamic.path, dynamic]));
  return [
    ...current.map((dynamic) => ({ ...(setByPath.get(dynamic.path) ?? dynamic) })),
    ...set
      .filter((dynamic) => !current.some((existing) => existing.path === dynamic.path))
      .map((dynamic) => ({ ...dynamic })),
  ];
}

/** A stored draft with its dynamic parameters moved out of its changes; null when it has none there. */
function draftWithDynamicsSeparated(
  draft: DraftReform,
  isDynamic: (path: string) => boolean
): DraftReform | null {
  const { policy, dynamics } = separateDynamics(draft.provisions, isDynamic);
  if (dynamics.length === 0) {
    return null;
  }
  return { ...draft, provisions: policy, dynamics: withDynamics(draft.dynamics ?? [], dynamics) };
}

/**
 * Moves the dynamic parameters out of this browser's drafts for a country
 * (the one in hand, or one set aside) into their dynamics, with their
 * values. A draft from before dynamics had their own control holds them
 * as changes, which the policy editor and a saved reform no longer take.
 * `isDynamic` is that country's category, so another country's draft is
 * left until its own page reads it. Drafts without any are left as they are.
 */
export function separateDraftDynamics(
  isDynamic: (path: string) => boolean,
  countryId: string
): void {
  let keys: string[];
  try {
    keys = storedDraftKeys();
  } catch {
    return;
  }
  for (const key of keys) {
    const stored = readDraft(key);
    const separated =
      stored?.countryId === countryId && draftWithDynamicsSeparated(stored, isDynamic);
    if (!separated) {
      continue;
    }
    if (key === STORAGE_KEY) {
      writeDraft(separated);
    } else {
      try {
        localStorage.setItem(key, JSON.stringify(separated));
      } catch {
        // localStorage unavailable: the draft keeps them until it is read again.
      }
    }
  }
}

/**
 * Sets a dynamic parameter in the draft in hand: added with the value, or
 * given the value in place of any dated ones (one value, from now on).
 */
export function setDraftDynamicValue(dynamic: DraftProvision, value: unknown): void {
  const draft = getSnapshot();
  if (!draft) {
    return;
  }
  writeDraft({
    ...draft,
    dynamics: withDynamics(draft.dynamics ?? [], [{ ...dynamic, value, intervals: undefined }]),
  });
}

/**
 * Records the saved dynamic the draft's dynamics came from or were saved
 * as, and their name; given `dynamics` (the values just saved, with their
 * dates), they replace the draft's.
 */
export function setDraftSavedDynamic(
  savedDynamic: DraftSavedDynamic,
  dynamics?: DraftProvision[]
): void {
  const draft = getSnapshot();
  if (!draft) {
    return;
  }
  const { dynamics: current, ...rest } = draft;
  const next = dynamics ? dynamics.map((dynamic) => ({ ...dynamic })) : (current ?? []);
  writeDraft({
    ...rest,
    ...(next.length > 0 ? { dynamics: next } : {}),
    savedDynamic: {
      ...(savedDynamic.id ? { id: savedDynamic.id } : {}),
      label: savedDynamic.label,
    },
  });
}

/** Removes a dynamic parameter from the draft in hand. */
export function removeDraftDynamic(path: string): void {
  const draft = getSnapshot();
  if (!draft) {
    return;
  }
  const { dynamics: _removed, ...rest } = draft;
  const dynamics = (draft.dynamics ?? []).filter((dynamic) => dynamic.path !== path);
  writeDraft(dynamics.length > 0 ? { ...rest, dynamics } : rest);
}
