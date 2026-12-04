import { CURRENT_YEAR, FOREVER } from '@/constants';
import { CountryId } from '@/libs/countries';
import { trackerBillUrl, trackerPlace, withTrackerTitle } from '@/libs/flagship/billTracker';
import type { ValueInterval } from '@/types/subIngredients/valueInterval';

/**
 * The bill feed behind the Reforms surface.
 *
 * One interface, two sources: the state legislative tracker's Supabase
 * project (live, read-only via its public anon key) when the env vars
 * are set, and the in-repo sample bills otherwise. The UI never knows
 * which source it is on — this file is the seam that beat 2 of the
 * storage unification flips to the flagship project.
 */
export interface TrackedBillProvision {
  path: string;
  /** The value in effect when the bill's run year starts (see billRunYear). */
  value: any;
  /** Every dated value the bill sets, as scored; absent for an undated value. */
  intervals?: ValueInterval[];
  /**
   * The law the tracker compared the bill with, by the same dates
   * (reform_impacts.baseline_params), when it stored it. Once a bill is
   * law, today's values include it, so only this says what it changed.
   */
  baselineIntervals?: ValueInterval[];
  /** Used when the parameter is missing from loaded metadata. */
  fallbackBreadcrumb?: string;
}

/**
 * One change as the tracker described it when it scored the bill: what
 * the law was then and what the bill makes it. Once a bill is enacted,
 * today's parameter values already include it, so only these say what
 * it changed.
 */
export interface BillChange {
  label: string;
  /** The law before the bill, as the tracker wrote it, e.g. "5.09%". */
  before: string;
  /** The bill's value, e.g. "4.99%" or "Under 7 (2026) to Under 16 (2035)". */
  after: string;
  explanation?: string;
  /** Where in the bill, e.g. "Section 1, amending C.G.S. § 12-700". */
  section?: string;
  /**
   * The model parameter the change sets, when the tracker named it; it
   * can hold a placeholder ("main.{filing_status}.brackets[7].rate").
   */
  parameter?: string;
}

/** Shares of households by outcome, as fractions of 1. */
export interface WinnerShares {
  gainMore5Pct?: number;
  gainLess5Pct?: number;
  noChange?: number;
  loseLess5Pct?: number;
  loseMore5Pct?: number;
}

/** One third-party analysis of a bill (think tank, policy center). */
export interface BillExternalAnalysis {
  source?: string;
  url?: string;
  estimate?: number;
  notes?: string;
}

/**
 * External validation of the tracker's estimate, from the pipeline's
 * fiscal-finder pass: the official fiscal note, third-party analyses,
 * and whether PolicyEngine's estimate lands within the accepted range.
 */
export interface BillValidation {
  fiscalNoteSource?: string;
  fiscalNoteUrl?: string;
  fiscalNoteEstimate?: number;
  peEstimate?: number;
  targetRangeLow?: number;
  targetRangeHigh?: number;
  withinRange?: boolean;
  differencePct?: number;
  discrepancyExplanation?: string;
  externalAnalyses?: BillExternalAnalysis[];
  /**
   * Every estimate the review compared with, from 2027 on. When present it
   * replaces the fiscal note and external analyses as the list of estimates.
   */
  comparisons?: BillComparison[];
  /** Adversarial second-pass verification of the stored claims. */
  verification?: {
    overall: 'confirmed' | 'partially_confirmed' | 'refuted' | 'unverifiable';
    verifiedAt?: string;
  };
  /**
   * When the bill's current model run no longer matches what validation
   * checked, the comparison is historical and needs a re-run.
   */
  drift?: {
    stale: true;
    reasons: string[];
  };
}

/**
 * One estimate the bill review compared PolicyEngine's with: a row of
 * validation_metadata.comparisons (the tracker's
 * docs/APP_V3_BILL_CONTRACT.md, section 3).
 */
export interface BillComparison {
  source: string;
  /** official (fiscal or revenue office, JCT, CBO), think_tank, or approximation. */
  tier?: string;
  /** fiscal_note, revenue_estimate, third_party, or scorecard (a similar bill PolicyEngine scored). */
  kind?: string;
  estimate: number;
  /** The period the estimate covers ("FY2028"). */
  window?: string;
  /**
   * The PolicyEngine estimate the row compares with: the bill's own, or
   * for a scorecard row the similar bill's.
   */
  peEstimate?: number;
  url?: string;
  note?: string;
}

/**
 * An example household's four headline amounts under one policy, in
 * yearly dollars for the examples' year.
 */
export interface HouseholdExampleAmounts {
  householdNetIncome: number;
  stateIncomeTax?: number;
  /** The model's income_tax. */
  federalIncomeTax?: number;
  householdBenefits?: number;
}

/** One of the model's yearly amounts the bill changes for an example household. */
export interface HouseholdExampleChange {
  /** The model variable, e.g. "ga_ctc". */
  variable: string;
  /** The model's label, e.g. "Georgia child tax credit". */
  label: string;
  baseline: number;
  reform: number;
}

/** Who an example household is, as the tracker summarized it. */
export interface HouseholdExampleSummary {
  adults?: number;
  children?: number;
  childrenAges?: number[];
  earnings?: number;
  /** The filing status the model computed, e.g. "HEAD_OF_HOUSEHOLD". */
  filingStatus?: string;
  state?: string;
}

/**
 * The situation an example was computed for: inputs only, in the shape
 * and with the names the household builder uses ("you", "your tax unit"),
 * year-keyed. The builder checks the rest when it opens one.
 */
export type HouseholdExampleSituation = Record<string, unknown> & {
  people: Record<string, unknown>;
};

/** One example household, under current law and under the bill. */
export interface HouseholdExample {
  /** Kebab-case, unique within the bill. */
  id: string;
  /** Who the household is, in one sentence. */
  label: string;
  /** Why it shows the bill's effect, in one sentence. */
  reason?: string;
  /** Absent when the stored situation has no people to open. */
  household?: HouseholdExampleSituation;
  summary: HouseholdExampleSummary;
  baseline: HouseholdExampleAmounts;
  reform: HouseholdExampleAmounts;
  /** Reform minus baseline net income, from the rounded amounts. */
  netIncomeChange: number;
  /** The other amounts that change, largest change first. */
  changes: HouseholdExampleChange[];
}

/**
 * A bill's example households (reform_impacts.household_examples; the
 * tracker's docs/APP_V3_BILL_CONTRACT.md, section 5), reviewed with the
 * bill and shown as stored.
 */
export interface BillHouseholdExamples {
  /** The year the amounts are for. */
  year: number;
  /** The model the Public API ran, e.g. "policyengine-us 2.2.2". */
  modelVersion?: string;
  examples: HouseholdExample[];
}

/** A bill sponsor as the tracker's OpenStates import stores it. */
export interface BillSponsor {
  name: string;
  primary: boolean;
  party?: string;
  district?: string;
  /** OpenStates' entity type: "organization" for a committee sponsor. */
  entityType?: 'person' | 'organization';
}

export interface TrackedBill {
  id: string;
  countryId: CountryId;
  jurisdiction: string;
  /** Two-letter state code for state bills; absent for federal ones. */
  state?: string;
  title: string;
  /**
   * The bill's stage in the tracker's words ("In Committee"), or
   * "Analyzed" when the tracker follows no stage for it.
   */
  status: string;
  summary: string;
  provisions: TrackedBillProvision[];
  /** The changes as scored, before and after, when the tracker wrote them up. */
  changes?: BillChange[];
  /** Headline findings from the tracker's analysis, when available. */
  keyFindings?: string[];
  legiscanUrl?: string;
  /** The bill's source page (congress.gov / state legislature), when known. */
  sourceUrl?: string;
  /** The bill's page in the bill tracker. */
  trackerUrl?: string;
  /** Analysis date (ISO), for newest-first ordering. */
  date?: string;
  /**
   * Sponsors, primary first, from the tracker's OpenStates import (2027
   * sessions on). Absent for older analyses: the tracker's author field is
   * a post's author as often as a sponsor, so it is never read as one.
   */
  sponsors?: BillSponsor[];
  /** The date the bill was introduced (ISO), when the import recorded it. */
  introducedDate?: string;
  /** The bill's legislative session, when the tracker recorded it. */
  session?: { name?: string; year?: number };
  /** A link to the bill's text from the import; preferred over sourceUrl. */
  billTextUrl?: string;
  /** The saved App v3 report the review approved, when there is one. */
  appReportUrl?: string;
  /** When the bill-review PR merged (ISO). */
  approvedAt?: string;
  /** Model and data versions behind the stored analysis. */
  provenance?: {
    modelVersion?: string;
    dataset?: string;
    datasetVersion?: string;
    computedAt?: string;
  };
  /** Headline impact numbers from the tracker's stored microsim run. */
  impacts?: {
    /** Change in state revenue (negative = revenue loss). */
    revenue?: number;
    /** Poverty rate change in percent (negative = poverty falls). */
    povertyPercentChange?: number;
  };
  /** External validation of the stored estimate, when the tracker has it. */
  validation?: BillValidation;
  /** Example households under current law and under the bill, when the review stored them. */
  householdExamples?: BillHouseholdExamples;
  /** Full stored impact records, when the tracker has computed them. */
  impactData?: {
    budgetary?: { stateRevenueImpact?: number; netCost?: number; households?: number };
    poverty?: {
      baselineRate?: number;
      reformRate?: number;
      change?: number;
      percentChange?: number;
    };
    childPoverty?: {
      baselineRate?: number;
      reformRate?: number;
      change?: number;
      percentChange?: number;
    };
    winnersLosers?: WinnerShares & {
      /** Outcome shares within each income decile (1–10). */
      byDecile?: Record<string, WinnerShares>;
    };
    decile?: { relative?: Record<string, number>; average?: Record<string, number> };
  };
}

function trackerConfig(): { url: string; anonKey: string } | null {
  const url =
    (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_TRACKER_SUPABASE_URL) ||
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_TRACKER_SUPABASE_URL);
  const anonKey =
    (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_TRACKER_SUPABASE_ANON_KEY) ||
    (typeof import.meta !== 'undefined' &&
      (import.meta as any).env?.VITE_TRACKER_SUPABASE_ANON_KEY);
  return url && anonKey ? { url, anonKey } : null;
}

/**
 * The most rows the tracker's API returns for one request: Supabase caps
 * a read at 1,000 rows, and the bill-status table alone holds more.
 */
const TRACKER_PAGE_SIZE = 1000;

/** The table's row count from a Content-Range header ("0-999/1418"), when given. */
function totalRows(response: Response): number | undefined {
  const range = response.headers?.get?.('content-range');
  const total = range?.split('/')[1];
  return total && total !== '*' ? Number(total) : undefined;
}

async function trackerSelect(
  table: string,
  select: string,
  /**
   * A unique column that puts the rows in one fixed order ("bill_id").
   * With no order, the database can give each page its rows in another
   * order, so the pages repeat some rows and drop others, and different
   * ones on each load.
   */
  order: string,
  /** A PostgREST row filter, e.g. "id=eq.ks-hb2620". */
  filter?: string
): Promise<any[] | null> {
  const config = trackerConfig();
  if (!config) {
    return null;
  }
  // Read page by page: one request stops at the cap and drops the rest.
  const rows: any[] = [];
  for (;;) {
    const query = `select=${select}${filter ? `&${filter}` : ''}&order=${order}&limit=${TRACKER_PAGE_SIZE}&offset=${rows.length}`;
    const response = await fetch(`${config.url}/rest/v1/${table}?${query}`, {
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
        Prefer: 'count=exact',
      },
    });
    if (!response.ok) {
      throw new Error(`Tracker feed ${table} failed: ${response.status}`);
    }
    const page = await response.json();
    if (!Array.isArray(page)) {
      return page;
    }
    rows.push(...page);
    const total = totalRows(response);
    const more = total !== undefined ? rows.length < total : page.length === TRACKER_PAGE_SIZE;
    if (!more || page.length === 0) {
      return rows;
    }
  }
}

/** Full state names for two-letter state codes. */
export const STATE_NAMES: Record<string, string> = {
  AL: 'Alabama',
  AK: 'Alaska',
  AZ: 'Arizona',
  AR: 'Arkansas',
  CA: 'California',
  CO: 'Colorado',
  CT: 'Connecticut',
  DC: 'District of Columbia',
  DE: 'Delaware',
  FL: 'Florida',
  GA: 'Georgia',
  HI: 'Hawaii',
  IA: 'Iowa',
  ID: 'Idaho',
  IL: 'Illinois',
  IN: 'Indiana',
  KS: 'Kansas',
  KY: 'Kentucky',
  LA: 'Louisiana',
  MA: 'Massachusetts',
  MD: 'Maryland',
  ME: 'Maine',
  MI: 'Michigan',
  MN: 'Minnesota',
  MO: 'Missouri',
  MS: 'Mississippi',
  MT: 'Montana',
  NC: 'North Carolina',
  ND: 'North Dakota',
  NE: 'Nebraska',
  NH: 'New Hampshire',
  NJ: 'New Jersey',
  NM: 'New Mexico',
  NV: 'Nevada',
  NY: 'New York',
  OH: 'Ohio',
  OK: 'Oklahoma',
  OR: 'Oregon',
  PA: 'Pennsylvania',
  RI: 'Rhode Island',
  SC: 'South Carolina',
  SD: 'South Dakota',
  TN: 'Tennessee',
  TX: 'Texas',
  UT: 'Utah',
  VA: 'Virginia',
  VT: 'Vermont',
  WA: 'Washington',
  WI: 'Wisconsin',
  WV: 'West Virginia',
  WY: 'Wyoming',
};

/**
 * A tracker period key as dates: "2026-01-01.2026-12-31", a lone start
 * date, or a bare year ("2026", which the tracker reads as from Jan 1).
 */
function periodDates(key: string): { startDate: string; endDate: string } {
  const [start, endDate] = key.split('.');
  return {
    startDate: /^\d{4}$/.test(start) ? `${start}-01-01` : start,
    endDate: endDate || FOREVER,
  };
}

/** The value a set of dated values holds on a date, if any covers it. */
export function intervalValueAt(intervals: ValueInterval[], date: string): unknown {
  return intervals.find((interval) => interval.startDate <= date && date <= interval.endDate)
    ?.value;
}

/**
 * The year a bill's full run scores: this year, or the year the bill
 * first takes effect when that is later — a bill from 2027 changes
 * nothing in 2026.
 */
export function billRunYear(provisions: Array<Pick<TrackedBillProvision, 'intervals'>>): number {
  const starts = provisions.flatMap((provision) =>
    (provision.intervals ?? []).map((interval) => Number(interval.startDate.slice(0, 4)))
  );
  return Math.max(Number(CURRENT_YEAR), starts.length > 0 ? Math.min(...starts) : 0);
}

/** A parameter path as the model's metadata and the API name it. */
const modelPath = (path: string) => path.replace(/\.brackets\[/g, '[');

/** A tracker params value ({"date.date": value} or a bare value) as dated values. */
function datedValues(raw: unknown): ValueInterval[] | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  return Object.entries(raw)
    .map(([key, value]) => ({ ...periodDates(key), value: value as any }))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/**
 * Reform-params dict ({path: {"date.date": value}} or {path: value}) →
 * provisions, each with every dated value it sets. Keys starting with "_"
 * are the tracker's run settings ("_use_reform"), not parameters, and
 * scale paths lose the tracker's ".brackets" ("rates.brackets[0].rate"
 * is "rates[0].rate" in the model's metadata and the API). The baseline
 * params, in the same shape, are the law the tracker compared with.
 */
export function provisionsFromReformParams(
  reformParams: unknown,
  baselineParams?: unknown
): TrackedBillProvision[] {
  if (!reformParams || typeof reformParams !== 'object') {
    return [];
  }
  const params = reformParams as Record<string, any>;
  const baselines = new Map(
    baselineParams && typeof baselineParams === 'object'
      ? Object.entries(baselineParams as Record<string, unknown>).map(([path, raw]) => [
          modelPath(path),
          datedValues(raw) ?? [
            { startDate: `${CURRENT_YEAR}-01-01`, endDate: FOREVER, value: raw as any },
          ],
        ])
      : []
  );
  const parsed: TrackedBillProvision[] = Object.entries(params)
    .filter(([path]) => !path.startsWith('_'))
    .map(([path, raw]) => {
      const intervals = datedValues(raw);
      const baselineIntervals = baselines.get(modelPath(path));
      return {
        path: modelPath(path),
        value: intervals ? intervals[0]?.value : raw,
        ...(intervals ? { intervals } : {}),
        ...(baselineIntervals ? { baselineIntervals } : {}),
      };
    });
  // The tracker can turn a bill's model change on by name ("_use_reform":
  // "ut_hb210"); the API turns it on with its switch, so add the switch
  // when the reform leaves it out.
  const reformName = typeof params._use_reform === 'string' ? params._use_reform : '';
  const [, state, bill] = reformName.match(/^([a-z]{2})_([a-z0-9_]+)$/) ?? [];
  if (state && !parsed.some((provision) => provision.path.endsWith('.in_effect'))) {
    const starts = parsed.flatMap((provision) => provision.intervals ?? []);
    const startDate = starts.reduce(
      (earliest, interval) => (interval.startDate < earliest ? interval.startDate : earliest),
      `${CURRENT_YEAR}-01-01`
    );
    parsed.push({
      path: `gov.contrib.states.${state}.${bill}.in_effect`,
      value: true,
      intervals: [{ startDate, endDate: FOREVER, value: true }],
    });
  }
  const runStart = `${billRunYear(parsed)}-01-01`;
  return parsed.map((provision) => {
    if (!provision.intervals) {
      return provision;
    }
    const inRunYear = intervalValueAt(provision.intervals, runStart);
    return { ...provision, value: inRunYear === undefined ? provision.value : inRunYear };
  });
}

/**
 * The tracker's write-up of a bill's changes (reform_impacts.provisions:
 * [{label, baseline, reform, explanation, bill_section}], stored as a list or as its
 * JSON) → the changes it scored. Entries missing a label or a value drop.
 */
export function changesFromTrackerProvisions(raw: unknown): BillChange[] {
  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) {
    return [];
  }
  const text = (value: unknown) =>
    typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  return list.flatMap((entry): BillChange[] => {
    const label = text(entry?.label);
    const before = text(entry?.baseline);
    const after = text(entry?.reform);
    if (!label || !before || !after) {
      return [];
    }
    const explanation = text(entry?.explanation);
    const section = text(entry?.bill_section);
    const parameter = text(entry?.parameter);
    return [
      {
        label,
        before,
        after,
        ...(explanation ? { explanation } : {}),
        ...(section ? { section } : {}),
        ...(parameter ? { parameter: modelPath(parameter) } : {}),
      },
    ];
  });
}

/** Headline numbers from a reform_impacts row, when present and numeric. */
function extractImpacts(impact: any): TrackedBill['impacts'] {
  // As the tracker reads it: net cost stands in where no revenue change is stored.
  const revenue = impact?.budgetary_impact?.stateRevenueImpact ?? impact?.budgetary_impact?.netCost;
  const poverty = impact?.poverty_impact?.percentChange;
  const result: NonNullable<TrackedBill['impacts']> = {};
  if (typeof revenue === 'number' && Number.isFinite(revenue) && revenue !== 0) {
    result.revenue = revenue;
  }
  if (typeof poverty === 'number' && Number.isFinite(poverty) && poverty !== 0) {
    result.povertyPercentChange = poverty;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** The full stored impact records, when the tracker computed this bill. */
function extractImpactData(impact: any): TrackedBill['impactData'] {
  if (!impact?.computed) {
    return undefined;
  }
  const data: NonNullable<TrackedBill['impactData']> = {};
  if (impact.budgetary_impact) {
    data.budgetary = impact.budgetary_impact;
  }
  if (impact.poverty_impact) {
    data.poverty = impact.poverty_impact;
  }
  if (impact.child_poverty_impact) {
    data.childPoverty = impact.child_poverty_impact;
  }
  if (impact.winners_losers) {
    // The tracker stores the all-households shares under intraDecile.all;
    // flatten them so consumers can read the documented flat fields.
    const wl = impact.winners_losers;
    const all = wl.intraDecile?.all ?? {};
    data.winnersLosers = {
      gainMore5Pct: wl.gainMore5Pct ?? all.gainMore5Pct,
      gainLess5Pct: wl.gainLess5Pct ?? all.gainLess5Pct,
      noChange: wl.noChange ?? all.noChange,
      loseLess5Pct: wl.loseLess5Pct ?? all.loseLess5Pct,
      loseMore5Pct: wl.loseMore5Pct ?? all.loseMore5Pct,
      byDecile: wl.intraDecile?.deciles ?? undefined,
    };
  }
  if (impact.decile_impact) {
    data.decile = impact.decile_impact;
  }
  return Object.keys(data).length > 0 ? data : undefined;
}

/** One district's stored result, in the API's district-breakdown shape. */
export interface StoredDistrictImpact {
  /** "KS-01", as the API and the district map name it. */
  district: string;
  average_household_income_change: number;
  winner_percentage?: number;
  loser_percentage?: number;
}

/**
 * The tracker's stored congressional-district results for one bill
 * (reform_impacts.district_impacts: {"KS-1": {avgBenefit, winnersShare,
 * losersShare, ...}}). Fetched for a single bill, as its report opens:
 * every bill's districts would weigh down the whole feed. Null when the
 * feed is not configured or the bill has none.
 */
export async function fetchTrackerBillDistricts(
  billId: string
): Promise<StoredDistrictImpact[] | null> {
  const rows = await trackerSelect(
    'reform_impacts',
    'district_impacts',
    'id',
    `id=eq.${encodeURIComponent(billId)}`
  );
  const raw = rows?.[0]?.district_impacts;
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const districts = Object.entries(raw as Record<string, any>).flatMap(
    ([key, entry]): StoredDistrictImpact[] => {
      const [state, number] = key.split('-');
      if (!state || !/^\d+$/.test(number ?? '') || typeof entry?.avgBenefit !== 'number') {
        return [];
      }
      return [
        {
          district: `${state.toUpperCase()}-${number.padStart(2, '0')}`,
          average_household_income_change: entry.avgBenefit,
          ...(typeof entry.winnersShare === 'number'
            ? { winner_percentage: entry.winnersShare }
            : {}),
          ...(typeof entry.losersShare === 'number' ? { loser_percentage: entry.losersShare } : {}),
        },
      ];
    }
  );
  return districts.length > 0 ? districts : null;
}

/**
 * Whether a tracker research entry is a bill, as the tracker's own bill
 * lists read it (type "bill"), once it is published. The research
 * table also files dashboards and tools (the OBBBA Household Explorer,
 * MyFriendBen), which are apps, and blog posts, which are write-ups: a
 * post that carries a reform to score (UT SB 60) is about a bill, not
 * the bill, so it stays out too. Only a published analysis is listed:
 * merging its review PR publishes it (the tracker's
 * docs/APP_V3_BILL_CONTRACT.md), so one in review, or any other status,
 * waits. The type and status read without case or spacing; an entry with
 * no type is a bill, and one with no status is an older published one.
 */
function isBillRecord(record: any): boolean {
  const word = (value: unknown) => (typeof value === 'string' ? value.trim().toLowerCase() : '');
  const type = word(record?.type);
  const status = word(record?.status);
  return (type === '' || type === 'bill') && (status === '' || status === 'published');
}

/** A bill's status when the tracker follows none for it. */
export const UNTRACKED_BILL_STATUS = 'Analyzed';

/**
 * A bill number as the tracker compares them: no spaces, dashes or dots,
 * upper case, and no zeros before the number ("SB 0060" is "SB60").
 */
function normalizeBillNumber(value: string): string {
  return value
    .replace(/[\s.-]+/g, '')
    .toUpperCase()
    .replace(/^([A-Z]+)0+(\d)/, '$1$2');
}

const processedBillKey = (state: string, billNumber: string) =>
  `${state.toUpperCase()}:${normalizeBillNumber(billNumber)}`;

/** A status row's last action day ("2026-03-04"), or "" when it has none. */
const lastActionDay = (bill: any): string => {
  const day = typeof bill.last_action_date === 'string' ? bill.last_action_date.slice(0, 10) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '';
};

/**
 * Whether a status row came from LegiScan, read from its link: the
 * OpenStates and Congress monitors store their own sites' links in the
 * same column, and the row's source column defaults to "legiscan".
 */
const isLegiscanRow = (bill: any): boolean =>
  /^https?:\/\/(www\.)?legiscan\.com\//i.test(String(bill.legiscan_url ?? ''));

/** A status row's bill id as a number, lowest when it has none. */
const statusRowId = (bill: any): number => {
  const id = Number(bill.bill_id ?? NaN);
  return Number.isFinite(id) ? id : -Infinity;
};

const statusRowText = (bill: any) =>
  JSON.stringify([
    bill.bill_id,
    bill.state,
    bill.bill_number,
    bill.status,
    bill.legiscan_url,
    bill.last_action_date,
  ]);

const ascending = (a: number | string, b: number | string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Orders two status rows for one bill number, the preferred row last.
 * The tracker can hold a bill twice under two spellings of its number:
 * LegiScan's (NY "S04487") and OpenStates' ("S 4487"). The row with the
 * later last action wins. On the same day, or with no dates, the LegiScan
 * row wins: it names the stage more finely ("In Committee", where
 * OpenStates says "Introduced") and links to LegiScan. The bill id and
 * then the row's contents only fix the order of what is left. They do
 * not date a bill: OpenStates and Congress ids are hashes, all above
 * LegiScan's. The same row wins in any read order.
 */
function compareStatusRows(a: any, b: any): number {
  return (
    ascending(lastActionDay(a), lastActionDay(b)) ||
    ascending(Number(isLegiscanRow(a)), Number(isLegiscanRow(b))) ||
    ascending(statusRowId(a), statusRowId(b)) ||
    ascending(statusRowText(a), statusRowText(b))
  );
}

/**
 * The bill number a title names, as the tracker reads it: the first
 * letters-then-number ("SB3125", "H. 3492", "A 1185"), not a fiscal year.
 */
function titleBillNumber(title: unknown): string | undefined {
  return typeof title === 'string' ? title.match(/\b(?!FY)([A-Z]{1,3}\.?\s*\d+)/i)?.[1] : undefined;
}

/**
 * The tracker's status row (processed_bills) for a research entry. The
 * entry's LegiScan link (legiscan_bill_id) names the row when it is set.
 * Otherwise the entry's id names the bill: "ut-sb0060", "ny-s-4487", or
 * "ga-hb463-2026", where a trailing year names the session, not the bill.
 * An id with words after the number ("hi-sb3125-hd1", "ut-sb60-bill")
 * finds its row as the tracker does: by the bill number in the title,
 * then by the id's first part.
 */
function processedBillFor(
  record: any,
  byBillId: Map<string, any>,
  byKey: Map<string, any>
): any | undefined {
  if (record.legiscan_bill_id !== null && record.legiscan_bill_id !== undefined) {
    const linked = byBillId.get(String(record.legiscan_bill_id));
    if (linked) {
      return linked;
    }
  }
  const [state, ...parts] = String(record.id ?? '').split('-');
  if (!state || parts.length === 0) {
    return undefined;
  }
  const candidates = [parts.join('')];
  if (parts.length >= 2 && /^\d{4}$/.test(parts[parts.length - 1])) {
    candidates.push(parts.slice(0, -1).join(''));
  }
  const titled = titleBillNumber(record.title);
  if (titled) {
    candidates.push(titled);
  }
  if (parts.length >= 2 && /^[a-z]+\d+$/i.test(parts[0])) {
    candidates.push(parts[0]);
  }
  for (const billNumber of candidates) {
    const row = byKey.get(processedBillKey(state, billNumber));
    if (row) {
      return row;
    }
  }
  return undefined;
}

/**
 * Fetches analyzed bills from the tracker's Supabase project. Returns
 * null when the feed is not configured (callers fall back to samples).
 */
export async function fetchTrackerBills(): Promise<TrackedBill[] | null> {
  const [research, impacts, processed, validations, baselines, comparisons, householdExamples] =
    await Promise.all([
      // Titled as the tracker shows them: an entry with no title reads as its bill number.
      trackerSelect('research', '*', 'id').then((rows) => rows?.map(withTrackerTitle) ?? null),
      trackerSelect(
        'reform_impacts',
        'id,reform_params,provisions,computed,budgetary_impact,poverty_impact,child_poverty_impact,winners_losers,decile_impact,policyengine_us_version,dataset_name,dataset_version,computed_at',
        'id'
      ),
      trackerSelect(
        'processed_bills',
        'bill_id,state,bill_number,status,legiscan_url,last_action_date',
        'bill_id'
      ),
      trackerSelect(
        'validation_metadata',
        'id,fiscal_note_source,fiscal_note_url,fiscal_note_estimate,pe_estimate,target_range_low,target_range_high,within_range,difference_from_fiscal_note_pct,discrepancy_explanation,external_analyses,verification,verified_at,validated_against',
        'id'
      ),
      // The law each bill was compared with. Read on its own, so a tracker
      // without the column yet still serves the rest of the feed.
      trackerSelect('reform_impacts', 'id,baseline_params', 'id').catch(() => null),
      // The review's comparison rows (2027 on), read on their own for the same reason.
      trackerSelect('validation_metadata', 'id,comparisons', 'id').catch(() => null),
      // Example households (2027 on), on their own for the same reason, and
      // only the bills that have them: each holds three households' inputs.
      trackerSelect(
        'reform_impacts',
        'id,household_examples',
        'id',
        'household_examples=not.is.null'
      ).catch(() => null),
    ]);
  if (!research) {
    return null;
  }

  const impactsById = new Map((impacts ?? []).map((impact) => [impact.id, impact]));
  const baselineById = new Map((baselines ?? []).map((row) => [row.id, row.baseline_params]));
  const validationById = new Map((validations ?? []).map((row) => [row.id, row]));
  const comparisonsById = new Map((comparisons ?? []).map((row) => [row.id, row.comparisons]));
  const householdExamplesById = new Map(
    (householdExamples ?? []).map((row) => [row.id, row.household_examples])
  );
  const processedByBillId = new Map(
    (processed ?? []).flatMap((bill) =>
      bill.bill_id === null || bill.bill_id === undefined ? [] : [[String(bill.bill_id), bill]]
    )
  );
  // Two rows can share a bill number's key: the preferred one holds it.
  const processedByKey = new Map<string, any>();
  for (const bill of processed ?? []) {
    const key = processedBillKey(String(bill.state), String(bill.bill_number));
    const held = processedByKey.get(key);
    if (!held || compareStatusRows(held, bill) < 0) {
      processedByKey.set(key, bill);
    }
  }

  return research
    .filter((record) => isBillRecord(record))
    .map((record): TrackedBill => {
      const impact = impactsById.get(record.id);
      const processedBill = processedBillFor(record, processedByBillId, processedByKey);
      const examples = householdExamplesFrom(householdExamplesById.get(record.id));
      return {
        id: record.id,
        countryId: 'us',
        jurisdiction: trackerPlace(record.state, STATE_NAMES),
        // The tracker files federal bills under "US", which is not a state.
        state:
          /^[a-z]{2}$/i.test(record.state ?? '') && record.state.toUpperCase() !== 'US'
            ? record.state.toUpperCase()
            : undefined,
        title: record.title ?? record.id,
        status: processedBill?.status || UNTRACKED_BILL_STATUS,
        summary: record.description ?? '',
        provisions: provisionsFromReformParams(impact?.reform_params, baselineById.get(record.id)),
        changes: changesFromTrackerProvisions(impact?.provisions),
        keyFindings: Array.isArray(record.key_findings) ? record.key_findings : undefined,
        legiscanUrl: processedBill?.legiscan_url ?? undefined,
        sourceUrl: record.url ?? undefined,
        trackerUrl: trackerBillUrl(record),
        date: record.date ?? undefined,
        ...intakeFields(record),
        provenance: impact
          ? {
              modelVersion: impact.policyengine_us_version ?? undefined,
              dataset: impact.dataset_name ?? undefined,
              datasetVersion: impact.dataset_version ?? undefined,
              computedAt: impact.computed_at ?? undefined,
            }
          : undefined,
        validation: extractValidation(
          validationById.get(record.id),
          impact,
          comparisonsById.get(record.id)
        ),
        impacts: extractImpacts(impact),
        impactData: extractImpactData(impact),
        ...(examples ? { householdExamples: examples } : {}),
      };
    });
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/**
 * The 2027 intake fields on a research row (the tracker's
 * docs/APP_V3_BILL_CONTRACT.md). Each is left out when the row lacks it, so
 * older analyses read exactly as before.
 */
export function intakeFields(
  record: any
): Pick<
  TrackedBill,
  'sponsors' | 'introducedDate' | 'session' | 'billTextUrl' | 'appReportUrl' | 'approvedAt'
> {
  const sponsors: BillSponsor[] = (Array.isArray(record?.sponsors) ? record.sponsors : [])
    .filter((sponsor: any) => text(sponsor?.name))
    .map((sponsor: any) => ({
      name: text(sponsor.name)!,
      primary: sponsor.primary === true,
      ...(text(sponsor.party) ? { party: text(sponsor.party) } : {}),
      ...(text(sponsor.district) ? { district: text(sponsor.district) } : {}),
      ...(sponsor.entity_type === 'person' || sponsor.entity_type === 'organization'
        ? { entityType: sponsor.entity_type }
        : {}),
    }))
    .sort((a: BillSponsor, b: BillSponsor) => Number(b.primary) - Number(a.primary));
  const sessionName = text(record?.session_name);
  const sessionYear = Number.isInteger(record?.session_year) ? record.session_year : undefined;
  const fields: ReturnType<typeof intakeFields> = {};
  if (sponsors.length) {
    fields.sponsors = sponsors;
  }
  if (text(record?.introduced_date)) {
    fields.introducedDate = text(record.introduced_date);
  }
  if (sessionName || sessionYear) {
    fields.session = {
      ...(sessionName ? { name: sessionName } : {}),
      ...(sessionYear ? { year: sessionYear } : {}),
    };
  }
  if (text(record?.bill_text_url)) {
    fields.billTextUrl = text(record.bill_text_url);
  }
  if (text(record?.app_report_url)) {
    fields.appReportUrl = text(record.app_report_url);
  }
  if (text(record?.approved_at)) {
    fields.approvedAt = text(record.approved_at);
  }
  return fields;
}

/**
 * Compares the validation-time snapshot against the bill's current model
 * run. Any divergence means the stored comparison describes an estimate
 * that no longer exists, so the row must say so instead of implying the
 * check still holds.
 */
function detectValidationDrift(row: any, impact: any): BillValidation['drift'] {
  const snapshot = row?.validated_against;
  if (!snapshot || !impact) {
    return undefined;
  }
  const reasons: string[] = [];
  const snapEstimate = snapshot.pe_estimate;
  // The estimate the feed headlines (see extractImpacts).
  const currentEstimate =
    impact.budgetary_impact?.stateRevenueImpact ?? impact.budgetary_impact?.netCost;
  if (
    typeof snapEstimate === 'number' &&
    typeof currentEstimate === 'number' &&
    Math.abs(currentEstimate - snapEstimate) > Math.abs(snapEstimate) * 0.005
  ) {
    reasons.push('the model estimate has changed since validation');
  }
  if (
    snapshot.model_version &&
    impact.policyengine_us_version &&
    snapshot.model_version !== impact.policyengine_us_version
  ) {
    reasons.push(
      `the analysis was recomputed with policyengine-us ${impact.policyengine_us_version} (validated against ${snapshot.model_version})`
    );
  }
  return reasons.length > 0 ? { stale: true, reasons } : undefined;
}

/** The review's comparison rows with a source and a number; the rest are left out. */
export function comparisonsFrom(raw: unknown): BillComparison[] {
  const numberOr = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  return (Array.isArray(raw) ? raw : [])
    .filter((row: any) => text(row?.source) && numberOr(row?.estimate) !== undefined)
    .map((row: any) => {
      const comparison: BillComparison = { source: text(row.source)!, estimate: row.estimate };
      for (const [field, value] of [
        ['tier', text(row.tier)],
        ['kind', text(row.kind)],
        ['window', text(row.window)],
        ['url', text(row.url)],
        ['note', text(row.note)],
      ] as const) {
        if (value) {
          comparison[field] = value;
        }
      }
      if (numberOr(row.pe_estimate) !== undefined) {
        comparison.peEstimate = row.pe_estimate;
      }
      return comparison;
    });
}

/** The most example households a bill shows, and changed lines an example lists (section 5). */
const MAX_HOUSEHOLD_EXAMPLES = 3;
const MAX_HOUSEHOLD_EXAMPLE_CHANGES = 5;

const finiteNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

const isPlainObject = (value: unknown): value is Record<string, any> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/** One side's headline amounts; none without a net income to compare. */
function exampleAmounts(raw: unknown): HouseholdExampleAmounts | undefined {
  const householdNetIncome = isPlainObject(raw)
    ? finiteNumber(raw.household_net_income)
    : undefined;
  if (householdNetIncome === undefined) {
    return undefined;
  }
  const amounts: HouseholdExampleAmounts = { householdNetIncome };
  for (const [field, key] of [
    ['stateIncomeTax', 'state_income_tax'],
    ['federalIncomeTax', 'federal_income_tax'],
    ['householdBenefits', 'household_benefits'],
  ] as const) {
    const value = finiteNumber((raw as Record<string, unknown>)[key]);
    if (value !== undefined) {
      amounts[field] = value;
    }
  }
  return amounts;
}

function exampleSummary(raw: unknown): HouseholdExampleSummary {
  if (!isPlainObject(raw)) {
    return {};
  }
  const summary: HouseholdExampleSummary = {};
  for (const [field, key] of [
    ['adults', 'adults'],
    ['children', 'children'],
    ['earnings', 'earnings'],
  ] as const) {
    const value = finiteNumber(raw[key]);
    if (value !== undefined) {
      summary[field] = value;
    }
  }
  if (Array.isArray(raw.children_ages) && raw.children_ages.every(Number.isFinite)) {
    summary.childrenAges = raw.children_ages;
  }
  if (text(raw.filing_status)) {
    summary.filingStatus = text(raw.filing_status);
  }
  if (text(raw.state)) {
    summary.state = text(raw.state);
  }
  return summary;
}

/**
 * A bill's stored example households (reform_impacts.household_examples,
 * as JSON or its text). Read defensively: an example without an id, a
 * label or both net incomes is left out, as is a second one with the same
 * id, a change line without a name or both amounts, and anything past
 * three examples or five lines. None without a year or any example left.
 */
export function householdExamplesFrom(raw: unknown): BillHouseholdExamples | undefined {
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return undefined;
    }
  }
  if (!isPlainObject(value)) {
    return undefined;
  }
  const { year } = value;
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    return undefined;
  }
  const ids = new Set<string>();
  const examples = (Array.isArray(value.examples) ? value.examples : [])
    .flatMap((entry: any): HouseholdExample[] => {
      const id = text(entry?.id);
      const label = text(entry?.label);
      const baseline = exampleAmounts(entry?.baseline);
      const reform = exampleAmounts(entry?.reform);
      if (!id || !label || !baseline || !reform || ids.has(id)) {
        return [];
      }
      ids.add(id);
      const reason = text(entry.reason);
      const household =
        isPlainObject(entry.household) &&
        isPlainObject(entry.household.people) &&
        Object.keys(entry.household.people).length > 0
          ? (entry.household as HouseholdExampleSituation)
          : undefined;
      const changes = (Array.isArray(entry.changes) ? entry.changes : [])
        .flatMap((row: any): HouseholdExampleChange[] => {
          const variable = text(row?.variable);
          const changeLabel = text(row?.label);
          const before = finiteNumber(row?.baseline);
          const after = finiteNumber(row?.reform);
          return variable && changeLabel && before !== undefined && after !== undefined
            ? [{ variable, label: changeLabel, baseline: before, reform: after }]
            : [];
        })
        .slice(0, MAX_HOUSEHOLD_EXAMPLE_CHANGES);
      return [
        {
          id,
          label,
          ...(reason ? { reason } : {}),
          ...(household ? { household } : {}),
          summary: exampleSummary(entry.summary),
          baseline,
          reform,
          netIncomeChange:
            finiteNumber(entry.net_income_change) ??
            reform.householdNetIncome - baseline.householdNetIncome,
          changes,
        },
      ];
    })
    .slice(0, MAX_HOUSEHOLD_EXAMPLES);
  if (examples.length === 0) {
    return undefined;
  }
  const modelVersion = text(value.model_version);
  return { year, ...(modelVersion ? { modelVersion } : {}), examples };
}

function extractValidation(
  row: any,
  impact?: any,
  rawComparisons?: unknown
): BillValidation | undefined {
  if (!row) {
    return undefined;
  }
  const numberOr = (value: any) => (typeof value === 'number' ? value : undefined);
  const comparisons = comparisonsFrom(rawComparisons);
  // A review that wrote comparisons but no headline estimate compares
  // with the bill's own estimate, which its non-scorecard rows carry.
  const ownEstimate = comparisons.find(
    (comparison) => comparison.kind !== 'scorecard' && comparison.peEstimate !== undefined
  )?.peEstimate;
  const validation: BillValidation = {
    fiscalNoteSource: row.fiscal_note_source ?? undefined,
    fiscalNoteUrl: row.fiscal_note_url ?? undefined,
    fiscalNoteEstimate: numberOr(row.fiscal_note_estimate),
    peEstimate: numberOr(row.pe_estimate) ?? ownEstimate,
    targetRangeLow: numberOr(row.target_range_low),
    targetRangeHigh: numberOr(row.target_range_high),
    withinRange: typeof row.within_range === 'boolean' ? row.within_range : undefined,
    differencePct: numberOr(row.difference_from_fiscal_note_pct),
    discrepancyExplanation: row.discrepancy_explanation ?? undefined,
    verification: row.verification?.overall
      ? { overall: row.verification.overall, verifiedAt: row.verified_at ?? undefined }
      : undefined,
    drift: detectValidationDrift(row, impact),
    externalAnalyses: Array.isArray(row.external_analyses)
      ? row.external_analyses.map((analysis: any) => ({
          source: analysis?.source ?? undefined,
          url: analysis?.url ?? undefined,
          estimate: typeof analysis?.estimate === 'number' ? analysis.estimate : undefined,
          notes: analysis?.notes ?? undefined,
        }))
      : undefined,
    comparisons: comparisons.length > 0 ? comparisons : undefined,
  };
  // A row with no comparison content at all isn't worth a tab.
  const hasContent =
    validation.peEstimate !== undefined &&
    (validation.withinRange !== undefined ||
      validation.fiscalNoteEstimate !== undefined ||
      (validation.externalAnalyses?.length ?? 0) > 0 ||
      comparisons.length > 0);
  return hasContent ? validation : undefined;
}
