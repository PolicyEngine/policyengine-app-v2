/**
 * The stored shape of a v3 report, in one place.
 *
 * A report run stores two things:
 *  - its provenance (`FlagshipReportMeta`): the header's title and
 *    source note, kept in this browser's localStorage under the API
 *    report id; and
 *  - its record (`FlagshipReportRecord`): the pointer to the API report
 *    plus the same provenance, kept by the report store — the
 *    `/v2/user-reports` row on API v2 (US and UK), or this browser's
 *    localStorage (accounts off, and the other countries).
 *
 * Neither keeps the reform's changes: they are its reform policy's, which
 * the report names, and the report page reads them from it. The record
 * keeps only how Build indexed its indexed changes (`growthSettings`, see
 * reportGrowthSettings), which the policy does not hold. Copies of the
 * changes that older writes stored (`provisions`) are dropped on read,
 * after a record's indexed changes' growth settings are read from its copy.
 *
 * Fields were added over time without a version, so every read goes
 * through a parser here. It upgrades an older shape to the current one,
 * fills safe defaults for fields older writes lacked, and answers a
 * typed error for anything else, instead of a bad field throwing deep
 * in the UI. Every write stamps `schemaVersion`.
 *
 * Versions:
 *  1 — unversioned: everything written before this module.
 *      Meta: title, sourceNote, provisions, createdAt; later provisions
 *      gained `intervals` and the `growth` settings, and the meta
 *      `budgetWindow` and `baseline`.
 *      Record: id, userId, countryId, apiReportId, title, sourceNote,
 *      provisions, year, createdAt; later `reformId` and `validation`,
 *      and then `userId` was dropped. `budgetWindowYears` and
 *      `baselineReformId` came with the account rows; a record without
 *      them reads as having no window and current law as its baseline.
 *  2 — the same fields, stamped, with defaults filled and no `userId`.
 *      Records of reports run on the v2 routes name the v2 report
 *      (`reportId`: an economy report, or a budget window's report for
 *      a report with a window) in place of the v1 report's number
 *      (`apiReportId`, then null). A record of either kind reads the same
 *      in every version; one naming no report at all is unreadable.
 *      Records written on the v2 routes before 2026-12 could also keep a
 *      budget window's report apart (`budgetWindowReportId`); it is
 *      dropped on read, as a field this version does not know.
 *      Since 2026-12 such a record also names the run of its v2 report
 *      it shows (`reportRunId`); a record without one names none. Also
 *      since 2026-12 neither the meta nor the record keeps `provisions`:
 *      the stored copy is dropped on read. The record keeps the growth
 *      settings of its indexed changes instead (`growthSettings`); a
 *      record that has none but kept a copy reads them from the copy, and
 *      a damaged setting is left out. Since 2026-12 an account row also
 *      says whether its current run changes only when its owner chooses
 *      (`ownerChoosesRun`, from API v2 task D8 · 6); a record without it
 *      reads as one whose current run follows its re-runs. Since 2026-12
 *      an account row says as well whether its link shows its households
 *      (`showHouseholds`, from API v2 task F7 · 1); a record without it
 *      reads as one whose link shows none. Since 2026-12 a record also says
 *      whether its owner archived it (`archived`, from API v2 task F3 · 1,
 *      kept in this browser too); a record without it reads as not archived.
 *
 * To add a field: add it to the type and give it a rule below (the rule
 * maps do not compile until every field has one). A missing field takes
 * the rule's default; when old records need more than a default, bump
 * REPORT_SCHEMA_VERSION and add the upgrade step. A field this version
 * does not know is dropped on read, so a field is only safe to write
 * once its rule is here.
 *
 * Account rows have no version column: the Public API's migrations
 * version their columns, and it always serves the current ones. The
 * store reads each row through the record rule, so its JSON field
 * (validation) follows the same rules as the browser's.
 */
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { CountryId, countryIds } from '@/libs/countries';
import type { CalibrationRing } from '@/libs/flagship/calibrationMatching';
import type {
  ProvisionGrowthSettings,
  ReportGrowthSettings,
} from '@/libs/flagship/reportGrowthSettings';
import type {
  ReportValidationMatch,
  ReportValidationSnapshot,
} from '@/libs/flagship/reportValidation';
import type { FlagshipReportMeta } from '@/libs/flagship/runReport';

export type { FlagshipReportMeta, FlagshipReportRecord };

/** The version every write stamps. */
export const REPORT_SCHEMA_VERSION = 2;

/** The version of anything stored without a `schemaVersion`. */
export const UNVERSIONED_REPORT_SCHEMA_VERSION = 1;

/**
 * What a report compared the reform with, when not current law: a saved
 * reform run as the baseline policy. Named here as well as on the meta
 * type, so the schema keeps it whether or not that type names it yet.
 */
export interface ReportMetaBaseline {
  /** The saved reform, when the run came from one. */
  reformId: string | null;
  /** The baseline policy on the API. */
  policyId: string;
  /** Its name, for the report's labels. */
  label: string;
}

/** The provenance with every field the schema reads. */
export type ReportMetaFields = FlagshipReportMeta & { baseline?: ReportMetaBaseline };

export type StoredReportMeta = ReportMetaFields & { schemaVersion: number };
export type StoredReportRecord = FlagshipReportRecord & { schemaVersion: number };

export type ReportSchemaErrorCode =
  /** Not a JSON object at all. */
  | 'not-an-object'
  /** A field is present with the wrong type, or a required one is missing. */
  | 'invalid-field'
  /** Stamped by a newer version of the app than this one. */
  | 'newer-version';

/** Why a stored report can't be read. */
export class ReportSchemaError extends Error {
  readonly code: ReportSchemaErrorCode;
  /** The offending field's path, e.g. "validation.matchedAt". */
  readonly field?: string;

  constructor(code: ReportSchemaErrorCode, message: string, field?: string) {
    super(message);
    this.name = 'ReportSchemaError';
    this.code = code;
    this.field = field;
  }
}

export type ReportParseResult<T> = { ok: true; value: T } | { ok: false; error: ReportSchemaError };

/** The parsed value; throws its ReportSchemaError when it could not be read. */
export function unwrapReport<T>(result: ReportParseResult<T>): T {
  if (!result.ok) {
    throw result.error;
  }
  return result.value;
}

/** The values that parsed, in order; the rest are left out. */
export function readableReports<T>(results: Array<ReportParseResult<T>>): T[] {
  return results.flatMap((result) => (result.ok ? [result.value] : []));
}

/* Field rules. A rule returns the field's value in the current shape, or
   throws FieldError; `undefined` leaves an optional field out. */

class FieldError extends Error {
  constructor(
    readonly field: string,
    message: string
  ) {
    super(message);
  }
}

type Rule<T> = (value: unknown, field: string) => T;

/** One rule per field, optional fields included. */
type FieldRules<T> = { [K in keyof T]-?: Rule<T[K]> };

function fail(field: string, expected: string): never {
  throw new FieldError(field, `${field} must be ${expected}`);
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isAbsent = (value: unknown): value is null | undefined =>
  value === undefined || value === null;

const requiredText: Rule<string> = (value, field) =>
  typeof value === 'string' && value.length > 0 ? value : fail(field, 'a non-empty string');

/** A string; absent, the fallback. */
function text(fallback: string): Rule<string> {
  return (value, field) =>
    isAbsent(value) ? fallback : typeof value === 'string' ? value : fail(field, 'a string');
}

const nullableText: Rule<string | null> = (value, field) =>
  isAbsent(value) ? null : typeof value === 'string' ? value : fail(field, 'a string or null');

const flag: Rule<boolean> = (value, field) =>
  typeof value === 'boolean' ? value : fail(field, 'true or false');

const integer: Rule<number> = (value, field) =>
  Number.isInteger(value) ? (value as number) : fail(field, 'an integer');

const finiteNumber: Rule<number> = (value, field) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fail(field, 'a number');

const country: Rule<CountryId> = (value, field) =>
  countryIds.includes(value as CountryId)
    ? (value as CountryId)
    : fail(field, `one of ${countryIds.join(', ')}`);

const ring: Rule<CalibrationRing> = (value, field) =>
  value === 'primary' || value === 'mechanism' || value === 'downstream'
    ? value
    : fail(field, 'primary, mechanism or downstream');

function optional<T>(rule: Rule<T>): Rule<T | undefined> {
  return (value, field) => (isAbsent(value) ? undefined : rule(value, field));
}

function nullable<T>(rule: Rule<T>): Rule<T | null> {
  return (value, field) => (isAbsent(value) ? null : rule(value, field));
}

function arrayOf<T>(rule: Rule<T>): Rule<T[]> {
  return (value, field) =>
    Array.isArray(value)
      ? value.map((item, index) => rule(item, `${field}[${index}]`))
      : fail(field, 'an array');
}

/** An object with exactly these fields; anything else on it is dropped. */
function shape<T>(rules: FieldRules<T>): Rule<T> {
  return (value, field) => {
    if (!isJsonObject(value)) {
      return fail(field || 'the record', 'an object');
    }
    const parsed: Record<string, unknown> = {};
    for (const [key, rule] of Object.entries(rules) as Array<[string, Rule<unknown>]>) {
      const fieldValue = rule(value[key], field ? `${field}.${key}` : key);
      if (fieldValue !== undefined) {
        parsed[key] = fieldValue;
      }
    }
    return parsed as T;
  };
}

/** A rule whose failure means "leave it out" rather than "unreadable". */
function orNull<T>(rule: Rule<T>): Rule<T | null> {
  return (value, field) => {
    try {
      return rule(value, field);
    } catch (error) {
      if (error instanceof FieldError) {
        return null;
      }
      throw error;
    }
  };
}

const budgetWindowRule = shape<NonNullable<FlagshipReportMeta['budgetWindow']>>({
  startYear: integer,
  windowSize: (value, field) =>
    Number.isInteger(value) && (value as number) >= 1
      ? (value as number)
      : fail(field, 'a whole number of years'),
});

const baselineRule = shape<ReportMetaBaseline>({
  reformId: nullableText,
  policyId: requiredText,
  label: text(''),
});

const validationMatchRule = shape<ReportValidationMatch>({
  variable: text(''),
  depth: finiteNumber,
  ring,
  targetCount: finiteNumber,
  meanAbsRelativeError: finiteNumber,
  worst: shape<ReportValidationMatch['worst']>({
    name: text(''),
    source: text(''),
    geography: text(''),
    relativeError: nullable(finiteNumber),
  }),
});

const validationRule = shape<ReportValidationSnapshot>({
  matchedAt: requiredText,
  mapModelVersion: text(''),
  calibration: nullable(
    shape<NonNullable<ReportValidationSnapshot['calibration']>>({
      releaseId: nullableText,
      geography: text(''),
      reachedCount: finiteNumber,
      matches: arrayOf(validationMatchRule),
    })
  ),
  scorecard: nullable(
    shape<NonNullable<ReportValidationSnapshot['scorecard']>>({
      programs: arrayOf(text('')),
    })
  ),
});

const growthRound: Rule<NonNullable<ProvisionGrowthSettings['growthRound']>> = (value, field) =>
  value === 'nearest' || value === 'down' || value === 'up'
    ? value
    : fail(field, 'nearest, down or up');

/** A rounding step: grown values round to a multiple of it, so it must be above zero. */
const roundingStep: Rule<number> = (value, field) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fail(field, 'a number above zero');

const provisionGrowthSettingsRule = shape<ProvisionGrowthSettings>({
  growth: requiredText,
  growthStart: optional(integer),
  growthBase: optional(integer),
  growthRoundTo: optional(roundingStep),
  growthRound: optional(growthRound),
});

/**
 * The growth settings of a record's indexed changes, by parameter path. A
 * damaged one is left out, as is a change held fixed, which is not
 * indexed: the report can still be read and edited without them. None
 * left, the field is absent.
 */
const growthSettingsRule: Rule<ReportGrowthSettings | undefined> = (value, field) => {
  if (!isJsonObject(value)) {
    return undefined;
  }
  const readSettings = orNull(provisionGrowthSettingsRule);
  const kept = Object.entries(value).flatMap(([parameterPath, settings]) => {
    const parsed = readSettings(settings, `${field}.${parameterPath}`);
    return parsed && parsed.growth !== 'fixed' ? [[parameterPath, parsed] as const] : [];
  });
  // fromEntries defines each path as the object's own field, whatever it is named.
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
};

/**
 * The growth settings in a copy of the reform's changes that a record or
 * a report's details kept before 2026-12 (`provisions`): each change's own
 * growth fields, by its path, read through the rule above.
 */
export function growthSettingsFromCopy(copy: unknown[]): ReportGrowthSettings | undefined {
  const settingsByPath = copy.flatMap((provision) =>
    isJsonObject(provision) && typeof provision.path === 'string'
      ? [
          [
            provision.path,
            {
              growth: provision.growth,
              growthStart: provision.growthStart,
              growthBase: provision.growthBase,
              growthRoundTo: provision.growthRoundTo,
              growthRound: provision.growthRound,
            },
          ] as const,
        ]
      : []
  );
  return growthSettingsRule(Object.fromEntries(settingsByPath), 'provisions');
}

const metaRule = shape<ReportMetaFields>({
  title: text(''),
  sourceNote: text(''),
  createdAt: text(''),
  budgetWindow: optional(budgetWindowRule),
  // Absent, the report compares with current law.
  baseline: optional(baselineRule),
});

const recordFields = shape<FlagshipReportRecord>({
  id: requiredText,
  countryId: country,
  // Absent on a record of a v2 report run since the switch (reportId).
  apiReportId: (value, field) => (isAbsent(value) ? null : requiredText(value, field)),
  reportId: optional(requiredText),
  // The run of the v2 report the record shows; absent, it names none.
  reportRunId: optional(requiredText),
  title: nullableText,
  sourceNote: nullableText,
  // Account rows leave the year to the API report itself.
  year: optional(requiredText),
  createdAt: text(''),
  reformId: nullableText,
  // The pin is a cache of what validation matched: a damaged one is
  // dropped, and the report pins again, rather than the record failing.
  validation: orNull(validationRule),
  // A damaged window is dropped, as the report can still be read without one.
  budgetWindowYears: optional(
    orNull((value, field) =>
      Number.isInteger(value) && (value as number) >= 2
        ? (value as number)
        : fail(field, 'a whole number of years, at least 2')
    )
  ),
  baselineReformId: nullableText,
  growthSettings: growthSettingsRule,
  // Whether an account row's current run changes only when its owner
  // chooses; absent, it doesn't.
  ownerChoosesRun: optional(flag),
  // Whether an account row's link shows its households; absent, it doesn't.
  showHouseholds: optional(flag),
  archived: optional(flag),
});

/**
 * A record names the report it points at: a v1 report output, a v2 report,
 * or both. One that kept a copy of the reform's changes, and has no growth
 * settings of its own, reads them from the copy.
 */
const recordRule: Rule<FlagshipReportRecord> = (value, field) => {
  const record = recordFields(value, field);
  if (!record.apiReportId && !record.reportId) {
    return fail('apiReportId', 'a non-empty string, unless reportId names a v2 report');
  }
  const copy = isJsonObject(value) ? value.provisions : undefined;
  if (record.growthSettings || !Array.isArray(copy)) {
    return record;
  }
  const growthSettings = growthSettingsFromCopy(copy);
  return growthSettings ? { ...record, growthSettings } : record;
};

/* Upgrades, keyed by the version they upgrade from. */

type Upgrade = (stored: Record<string, unknown>) => Record<string, unknown>;

const META_UPGRADES: Record<number, Upgrade> = {
  // Unversioned meta has today's fields; the rules fill what it lacks.
  1: (stored) => stored,
};

const RECORD_UPGRADES: Record<number, Upgrade> = {
  // Records saved before user ids were dropped from browser records carry one.
  1: ({ userId: _userId, ...stored }) => stored,
};

function parseVersioned<T>(
  stored: unknown,
  upgrades: Record<number, Upgrade>,
  rule: Rule<T>
): ReportParseResult<T> {
  if (!isJsonObject(stored)) {
    return {
      ok: false,
      error: new ReportSchemaError('not-an-object', 'The stored report is not an object'),
    };
  }
  const version = stored.schemaVersion ?? UNVERSIONED_REPORT_SCHEMA_VERSION;
  if (!Number.isInteger(version) || (version as number) < UNVERSIONED_REPORT_SCHEMA_VERSION) {
    return {
      ok: false,
      error: new ReportSchemaError(
        'invalid-field',
        'schemaVersion must be a positive integer',
        'schemaVersion'
      ),
    };
  }
  if ((version as number) > REPORT_SCHEMA_VERSION) {
    return {
      ok: false,
      error: new ReportSchemaError(
        'newer-version',
        `Saved with report schema ${version}; this version reads up to ${REPORT_SCHEMA_VERSION}`,
        'schemaVersion'
      ),
    };
  }
  let current = stored;
  for (let from = version as number; from < REPORT_SCHEMA_VERSION; from++) {
    current = upgrades[from](current);
  }
  try {
    return { ok: true, value: rule(current, '') };
  } catch (error) {
    if (error instanceof FieldError) {
      return {
        ok: false,
        error: new ReportSchemaError('invalid-field', error.message, error.field),
      };
    }
    throw error;
  }
}

/** Reads a report's stored provenance, of any version, in the current shape. */
export function parseReportMeta(stored: unknown): ReportParseResult<FlagshipReportMeta> {
  return parseVersioned(stored, META_UPGRADES, metaRule);
}

/** Reads a stored report record, of any version, in the current shape. */
export function parseReportRecord(stored: unknown): ReportParseResult<FlagshipReportRecord> {
  return parseVersioned(stored, RECORD_UPGRADES, recordRule);
}

/** Provenance as it is written: stamped with the current version. */
export function stampReportMeta(meta: FlagshipReportMeta): StoredReportMeta {
  return { ...meta, schemaVersion: REPORT_SCHEMA_VERSION };
}

/** A record as it is written: stamped with the current version. */
export function stampReportRecord(record: FlagshipReportRecord): StoredReportRecord {
  return { ...record, schemaVersion: REPORT_SCHEMA_VERSION };
}
