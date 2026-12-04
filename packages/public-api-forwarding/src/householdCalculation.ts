// Calculates a household on API v2 without storing it. The household, in
// the situation shape API v1's POST /{country}/calculate takes, goes to
// POST /v2/household-calculations; the helper then reads
// GET /v2/household-calculations/{calculation_id} until the calculation
// succeeds or fails. API v2 keeps the calculation as a household job only,
// with no stored household, policy or user association.
//
// For server code: every request goes through the forwarder's
// fetchFromServer, which adds the server credential.

import {
  DEFAULT_SERVER_REQUEST_TIMEOUT_MILLISECONDS,
  PublicApiUnavailableError,
  type PublicApiForwarder,
  type PublicApiRequest,
  type PublicApiUnavailableReason,
} from "./forward";

/**
 * How long the helper waits between reads of a calculation once the first
 * HOUSEHOLD_CALCULATION_EARLY_POLL_PERIOD_MILLISECONDS have passed, and
 * before trying again after a retried answer or a failed request.
 */
export const HOUSEHOLD_CALCULATION_POLL_INTERVAL_MILLISECONDS = 2_000;
/**
 * How long the helper waits before each read during the first
 * HOUSEHOLD_CALCULATION_EARLY_POLL_PERIOD_MILLISECONDS after the
 * submission is accepted, when a warm calculation usually finishes.
 */
export const HOUSEHOLD_CALCULATION_EARLY_POLL_INTERVAL_MILLISECONDS = 1_000;
/**
 * How long after the submission is accepted the helper reads every
 * HOUSEHOLD_CALCULATION_EARLY_POLL_INTERVAL_MILLISECONDS.
 */
export const HOUSEHOLD_CALCULATION_EARLY_POLL_PERIOD_MILLISECONDS = 10_000;
/** How long after it starts the helper gives up on a calculation. */
export const HOUSEHOLD_CALCULATION_TIME_LIMIT_MILLISECONDS = 10 * 60_000;
/**
 * How long brief outages are retried without a good answer from API v2
 * before the helper gives up and throws the last failure.
 */
export const HOUSEHOLD_CALCULATION_OUTAGE_LIMIT_MILLISECONDS = 90_000;

const SUBMISSION_PATH = "/v2/household-calculations";
/** Read answers that a brief outage or a rate limit explains. */
const RETRIED_READ_STATUSES = new Set([429, 502, 503, 504]);
/**
 * The submission answer after which API v2 says no job will run, so
 * submitting again cannot create a second one. It counts only with API v2's
 * own error body: the Cloud Run service that runs `policyengine-api` also
 * answers 503 when its
 * connection to an instance fails mid-request, after which the job may
 * exist. A 502 is never retried: API v2 answers it when the job may exist.
 */
const RETRIED_SUBMISSION_STATUSES = new Set([503]);
/** Answers whose Retry-After the helper waits out. */
const RETRY_AFTER_STATUSES = new Set([429, 503]);
const OBSERVABILITY_ID_HEADER = "x-policyengine-observability-id";
const REQUEST_ID_HEADER = "x-policyengine-request-id";
/** setTimeout runs any longer delay at once, so no wait is longer. */
const LONGEST_TIMER_MILLISECONDS = 2 ** 31 - 1;
/** A calculation ID is a UUID; this also keeps it one path segment. */
const CALCULATION_ID_PATTERN = /^[0-9A-Fa-f-]{1,64}$/;

export type HouseholdCalculationCountry = "us" | "uk";
export type HouseholdCalculationStatus =
  | "pending"
  | "running"
  | "succeeded"
  | "failed";
/** The statuses of a calculation that has not finished yet. */
export type HouseholdCalculationUnfinishedStatus = "pending" | "running";

type JsonObject = Record<string, unknown>;

/** A household to calculate, as POST /{country}/calculate takes it. */
export interface InlineHouseholdCalculationRequest {
  readonly country: HouseholdCalculationCountry;
  /**
   * The household in the situation shape, with values keyed by period as
   * /calculate takes them. API v2 takes one `year` and plain values, so the
   * helper works out the year from the period keys and sends:
   * - a value keyed by one year ("2026") or by the eternity period
   *   ("ETERNITY") as the plain value;
   * - a value keyed by months ("2026-01") unchanged, which API v2 passes on;
   * - a plain value, or a list such as a group's `members`, unchanged.
   * Its `axes`, if any, are sent as the request's own `axes` field, which
   * is where API v2 takes them, each without its `period`; a year-valued
   * axis period names a year too. `axes: null` is sent as an empty list,
   * so that the household is calculated as one with axes, as /calculate
   * did, and comes back null.
   * The request's year is the one year the keys and axis periods name, or,
   * when none does, the current calendar year (UTC), as policyengine-core
   * assumes for a value with no period. API v2 takes 1900 to 2200. Values
   * naming several years, values keyed by any other period, a period whose
   * value is an object or a list, and axis periods that aren't such a year
   * throw HouseholdSituationError before anything is sent. The caller's
   * object is not changed.
   */
  readonly household: Readonly<Record<string, unknown>>;
  /**
   * Parameter changes keyed by parameter path, each mapping a period such as
   * "2026-01-01.2100-12-31" to a value. Current law when omitted.
   */
  readonly policy?: Readonly<Record<string, unknown>>;
  /** Adds every variable the household lacks, as /calculate-full does. */
  readonly addMissingVariables?: boolean;
  /** SPM settings for a US household. */
  readonly spm?: Readonly<Record<string, unknown>>;
}

export interface HouseholdCalculationOptions {
  /** Stops the requests in flight and any wait, rejecting with its reason. */
  readonly signal?: AbortSignal;
  /**
   * How long after the call starts to give up, 10 minutes by default. The
   * last read happens at the deadline, and an accepted calculation is read
   * at least once. So a call can end up to about 80 seconds after the
   * deadline: a submission started just before it takes at least 30
   * seconds, the read after it up to 30, and each may first wait up to 10
   * seconds for a new server token.
   */
  readonly timeLimitMilliseconds?: number;
}

/** A calculation that succeeded. */
export interface CalculatedHousehold {
  readonly calculationId: string;
  /**
   * The household with each calculated value filled in by period, in the
   * shape /calculate answered as `result`. Where sim keyed a value by the
   * request's year alone, a value the caller gave plain comes back exactly
   * as given, and one keyed by the eternity period comes back under that
   * key; `axes` are those sim kept, each with the caller's own period. As
   * /calculate answered them.
   */
  readonly household: Record<string, unknown>;
  /** Inputs the country model ignored. */
  readonly warnings: readonly string[];
  /** For a US household, the SPM selection the calculation applied. */
  readonly spmConfig: Record<string, unknown> | null;
  /** For a US household, the receipt of the SPM forecast it used. */
  readonly spmProvenance: Record<string, unknown> | null;
  readonly countryPackageVersion: string;
  readonly policyengineVersion: string;
}

export interface HouseholdCalculatorDependencies {
  readonly forwarder: Pick<PublicApiForwarder, "fetchFromServer">;
  /** The current time in milliseconds; Date.now by default. */
  readonly now?: () => number;
  /** Waits, rejecting with the signal's reason when it aborts; a timer by default. */
  readonly wait?: (milliseconds: number, signal?: AbortSignal) => Promise<void>;
}

export interface HouseholdCalculator {
  /**
   * Submits the household and reads the calculation until it finishes.
   * Resolves with the calculated household. Throws, before anything is
   * sent, RangeError for a time limit it can't use and
   * HouseholdSituationError for a household it can't send as one year and
   * plain values; then HouseholdCalculationFailedError when the calculation
   * fails,
   * HouseholdCalculationTimeoutError when the time limit passes,
   * HouseholdCalculationRefusedError when API v2 refuses a request or its
   * answer cannot be read, and PublicApiUnavailableError when API v2 cannot
   * be called.
   */
  calculateHousehold(
    request: InlineHouseholdCalculationRequest,
    options?: HouseholdCalculationOptions,
  ): Promise<CalculatedHousehold>;
}

/**
 * The household can't be sent as API v2's inline request, which takes one
 * year (1900 to 2200) and plain values. Thrown before anything is sent when
 * its values and axis periods name several years; when a value is keyed by
 * a period other than one year, months or the eternity period, by no period,
 * by periods of different kinds together, by the eternity period twice, or
 * by a year outside 1900 to 2200; when a period's value is an object or a
 * list rather than one plain value; or when an axis period isn't such a
 * year.
 */
export class HouseholdSituationError extends Error {
  override name = "HouseholdSituationError";

  constructor(
    message: string,
    /**
     * Where the fault is: a value as collection.record.variable (such as
     * "people.you.employment_income"), or an axis period as
     * axes[group][axis].period (such as "axes[0][0].period"); null for
     * several years, a fault of the household as a whole.
     */
    readonly path: string | null,
  ) {
    super(message);
  }
}

/** The calculation ran and failed. */
export class HouseholdCalculationFailedError extends Error {
  override name = "HouseholdCalculationFailedError";

  constructor(
    message: string,
    readonly calculationId: string,
    /**
     * The household function's error code, such as "invalid_inputs". Null
     * when the function raised or was cancelled; submitting again may then
     * succeed.
     */
    readonly code: string | null,
    /** For "invalid_inputs", each input the country model does not recognise. */
    readonly inputErrors: readonly Record<string, unknown>[],
    /** For "invalid_spm_selection", what is wrong with the SPM settings. */
    readonly spmError: Record<string, unknown> | null,
  ) {
    super(message);
  }
}

/**
 * The time limit passed before the calculation finished. API v2 may still
 * finish it; GET /v2/household-calculations/{calculationId} reads it.
 */
export class HouseholdCalculationTimeoutError extends Error {
  override name = "HouseholdCalculationTimeoutError";

  constructor(
    message: string,
    readonly calculationId: string,
    /**
     * The status the last successful read gave, or the submission's when no
     * read succeeded. It is "succeeded" or "failed" only when the
     * submission's answer said so and no read could get the outcome before
     * the deadline.
     */
    readonly lastStatus: HouseholdCalculationStatus,
  ) {
    super(message);
  }
}

export interface HouseholdCalculationRefusal {
  /** The HTTP status of API v2's answer. */
  readonly statusCode: number;
  /** The answer's parsed body, or null when it was empty or not JSON. */
  readonly body: unknown;
  /** API v2's error code, such as "missing_parameters", when it gave one. */
  readonly code: string | null;
  /** Seconds from the answer's Retry-After, when it had one. */
  readonly retryAfterSeconds: number | null;
  readonly observabilityId: string | null;
  readonly requestId: string | null;
  /** The calculation the answer concerns, or null before one was accepted. */
  readonly calculationId: string | null;
}

/**
 * API v2 refused a request, failed with an error status, or answered in a
 * shape the helper cannot read. The message is API v2's, when it gave one.
 */
export class HouseholdCalculationRefusedError
  extends Error
  implements HouseholdCalculationRefusal
{
  override name = "HouseholdCalculationRefusedError";
  readonly statusCode: number;
  readonly body: unknown;
  readonly code: string | null;
  readonly retryAfterSeconds: number | null;
  readonly observabilityId: string | null;
  readonly requestId: string | null;
  readonly calculationId: string | null;

  constructor(message: string, refusal: HouseholdCalculationRefusal) {
    super(message);
    this.statusCode = refusal.statusCode;
    this.body = refusal.body;
    this.code = refusal.code;
    this.retryAfterSeconds = refusal.retryAfterSeconds;
    this.observabilityId = refusal.observabilityId;
    this.requestId = refusal.requestId;
    this.calculationId = refusal.calculationId;
  }
}

interface ApiV2Answer {
  readonly response: Response;
  readonly body: unknown;
}

interface SubmittedCalculation {
  readonly calculationId: string;
  /**
   * Usually "pending". The simulation service answers with the job's
   * current status, so a fast job can already have finished.
   */
  readonly status: HouseholdCalculationStatus;
}

const CALCULATION_STATUSES: ReadonlySet<unknown> = new Set([
  "pending",
  "running",
  "succeeded",
  "failed",
]);

function isCalculationStatus(
  value: unknown,
): value is HouseholdCalculationStatus {
  return CALCULATION_STATUSES.has(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

/** A list of strings; an absent list is empty; anything else is undefined. */
function stringsOrUndefined(value: unknown): string[] | undefined {
  if (value === undefined || value === null) {
    return [];
  }
  return Array.isArray(value) && value.every(isString) ? value : undefined;
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function objectOrNull(value: unknown): JsonObject | null | undefined {
  if (value === undefined || value === null) {
    return null;
  }
  return isJsonObject(value) ? value : undefined;
}

function retryAfterSeconds(response: Response): number | null {
  const value = response.headers.get("retry-after");
  if (value === null) {
    return null;
  }
  // A delay is decimal digits only; a date, or anything else, is ignored.
  const digits = value.trim();
  return /^[0-9]+$/.test(digits) ? Number(digits) : null;
}

function waitWithTimer(
  milliseconds: number,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** A period key naming a whole year, such as "2026". */
const YEAR_KEY_PATTERN = /^[0-9]{4}$/;
/** A period key naming a month, such as "2026-01". */
const MONTH_KEY_PATTERN = /^([0-9]{4})-(0[1-9]|1[0-2])$/;
/** The eternity period's two spellings, the only ones policyengine-core takes. */
const ETERNITY_KEYS: ReadonlySet<string> = new Set(["ETERNITY", "eternity"]);
/** The years API v2 takes. */
const FIRST_YEAR = 1900;
const LAST_YEAR = 2200;

type PeriodKey =
  | { readonly kind: "year" | "month"; readonly year: number }
  | { readonly kind: "eternity" };

function periodKey(key: string): PeriodKey | undefined {
  if (YEAR_KEY_PATTERN.test(key)) {
    return { kind: "year", year: Number(key) };
  }
  const month = MONTH_KEY_PATTERN.exec(key);
  if (month !== null) {
    return { kind: "month", year: Number(month[1]) };
  }
  if (ETERNITY_KEYS.has(key)) {
    return { kind: "eternity" };
  }
  return undefined;
}

function isYearApiV2Takes(year: number): boolean {
  return Number.isInteger(year) && year >= FIRST_YEAR && year <= LAST_YEAR;
}

/**
 * One value as API v2 takes it (`sent`), adding the years it names to
 * `years`. When the caller gave the value plain, or keyed by the eternity
 * period, it also returns that form (`callerForm`), so that the result can
 * give the value back that way. A value that isn't an object is plain
 * already; a list such as `members` is sent as it is and given no form,
 * which keeps lists out of the forms the result looks up. An object is
 * keyed by period.
 */
/**
 * Whether a value is one plain value sim's household contract takes for an
 * input: a string, a finite number, a boolean or null.
 */
function isPlainInput(value: unknown): boolean {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  );
}

function valueForApiV2(
  value: unknown,
  path: string,
  years: Set<number>,
): { readonly sent: unknown; readonly callerForm: CallerForm | undefined } {
  if (!isJsonObject(value)) {
    // A list, such as a group's members, is sent as it is; undefined is
    // left out of the JSON, as if the variable were absent.
    if (Array.isArray(value) || value === undefined) {
      return { sent: value, callerForm: undefined };
    }
    if (!isPlainInput(value)) {
      throw new HouseholdSituationError(
        `${path} is ${typeof value === "number" ? String(value) : `a ${typeof value}`}, which API v2 can't take: give a string, a finite number, a boolean or null.`,
        path,
      );
    }
    return { sent: value, callerForm: { kind: "plain", value } };
  }
  const keys = Object.keys(value);
  if (keys.length === 0) {
    throw new HouseholdSituationError(
      `${path} has no period: give its value for a year ("2026"), for months ("2026-01") or for the eternity period ("ETERNITY").`,
      path,
    );
  }
  const periods = keys.map((key) => {
    const period = periodKey(key);
    if (period === undefined) {
      throw new HouseholdSituationError(
        `${path} is keyed by "${key}", a period API v2 can't take: use a year ("2026"), months ("2026-01") or the eternity period ("ETERNITY").`,
        path,
      );
    }
    if (period.kind !== "eternity" && !isYearApiV2Takes(period.year)) {
      throw new HouseholdSituationError(
        `${path} is keyed by "${key}", in a year API v2 doesn't take: use ${FIRST_YEAR} to ${LAST_YEAR}.`,
        path,
      );
    }
    return period;
  });
  const kinds = new Set(periods.map((period) => period.kind));
  if (kinds.size > 1) {
    throw new HouseholdSituationError(
      `${path} mixes periods of different kinds (${keys.join(", ")}): give it for one year, for months, or for the eternity period.`,
      path,
    );
  }
  for (const period of periods) {
    if (period.kind !== "eternity") {
      years.add(period.year);
    }
  }
  // Each period's value must be one plain value: API v2 takes nothing else,
  // and sim's household contract takes only a string, a number, a boolean
  // or null for an input.
  for (const key of keys) {
    if (!isPlainInput(value[key])) {
      throw new HouseholdSituationError(
        `${path} gives "${key}" a value that isn't one plain value (a string, a finite number, a boolean or null), which API v2 takes for each period.`,
        path,
      );
    }
  }
  const [kind] = kinds;
  if (kind === "month") {
    // API v2 passes values keyed by months on unchanged.
    return { sent: { ...value }, callerForm: undefined };
  }
  if (kind === "eternity") {
    if (keys.length > 1) {
      throw new HouseholdSituationError(
        `${path} gives the eternity period more than once (${keys.join(", ")}).`,
        path,
      );
    }
    return {
      sent: value[keys[0]],
      callerForm: { kind: "eternity", key: keys[0] },
    };
  }
  // One year: its value is the plain value, and sim gives it back keyed by
  // that year, as the caller gave it. Several years are refused once every
  // value has been read.
  return { sent: value[keys[0]], callerForm: undefined };
}

/**
 * One axis as sent, adding the year its `period` names to `years`. API v2
 * refuses an axis whose period isn't the request's year and takes one with
 * no period as varying a value in that year, so a year-valued period is
 * left out (the request's year is checked to be that year once every year
 * is known), a missing or null one is left out too, and any other is
 * refused.
 */
function axisForApiV2(
  axis: JsonObject,
  path: string,
  years: Set<number>,
): { readonly sent: JsonObject; readonly callerPeriod: CallerAxisPeriod } {
  const { period, ...axisWithoutPeriod } = axis;
  const callerPeriod = { given: "period" in axis, period };
  if (period === undefined || period === null) {
    return { sent: axisWithoutPeriod, callerPeriod };
  }
  const year =
    typeof period === "number"
      ? period
      : typeof period === "string" && YEAR_KEY_PATTERN.test(period)
        ? Number(period)
        : undefined;
  if (year === undefined || !isYearApiV2Takes(year)) {
    const shownPeriod =
      typeof period === "number" ? String(period) : JSON.stringify(period);
    throw new HouseholdSituationError(
      `${path} is ${shownPeriod}, a period API v2 can't take for an axis: an axis varies a value in the request's year (${FIRST_YEAR} to ${LAST_YEAR}).`,
      path,
    );
  }
  years.add(year);
  return { sent: axisWithoutPeriod, callerPeriod };
}

/** Whether the caller gave an axis a `period`, and which. */
interface CallerAxisPeriod {
  readonly given: boolean;
  readonly period: unknown;
}

/** Each axis's CallerAxisPeriod, by group and position. */
type CallerAxisPeriods = readonly (
  | readonly (CallerAxisPeriod | undefined)[]
  | undefined
)[];

/**
 * What the caller gave as `axes`, read once, with the request: none (no
 * `axes`, or undefined), null, or a list whose axes' periods are recorded
 * by position. A caller changing its axes during the calculation can't
 * change the result.
 */
type CallerAxes =
  | { readonly given: "none" }
  | { readonly given: "null" }
  | { readonly given: "axes"; readonly periods: CallerAxisPeriods };

/**
 * The axes as sent, in one pass: each axis through axisForApiV2, with each
 * axis's caller period recorded. Anything that isn't a list of lists of
 * axis objects is sent unchanged, for API v2 to refuse.
 */
function axesForApiV2(
  axes: unknown,
  years: Set<number>,
): { readonly sent: unknown; readonly periods: CallerAxisPeriods } {
  if (!Array.isArray(axes)) {
    return { sent: axes, periods: [] };
  }
  const periods: (readonly (CallerAxisPeriod | undefined)[] | undefined)[] = [];
  const sent = axes.map((group: unknown, groupIndex) => {
    if (!Array.isArray(group)) {
      periods.push(undefined);
      return group;
    }
    const groupPeriods: (CallerAxisPeriod | undefined)[] = [];
    periods.push(groupPeriods);
    return group.map((axis: unknown, axisIndex) => {
      if (!isJsonObject(axis)) {
        groupPeriods.push(undefined);
        return axis;
      }
      const sentAxis = axisForApiV2(
        axis,
        `axes[${groupIndex}][${axisIndex}].period`,
        years,
      );
      groupPeriods.push(sentAxis.callerPeriod);
      return sentAxis.sent;
    });
  });
  return { sent, periods };
}

/**
 * How the caller gave a value that the helper sent as a plain value, so
 * the result can give it back as API v1's /calculate did. /calculate
 * answered with the caller's own household (less inputs it dropped as
 * deprecated) and calculated only values keyed by a period, so:
 * - a plain value (null included) came back exactly as the caller gave it;
 * - a value keyed by the eternity period came back under that key, with
 *   its calculated value when /calculate calculated it (a list per axis
 *   point with axes).
 * Sim keys every plain value it is sent by the request's year, and with
 * axes calculates them all.
 */
type CallerForm =
  | { readonly kind: "plain"; readonly value: unknown }
  | { readonly kind: "eternity"; readonly key: string };

/** The key a value's caller form is filed under. */
function valuePathKey(
  collectionName: string,
  recordName: string,
  variableName: string,
): string {
  return JSON.stringify([collectionName, recordName, variableName]);
}

/**
 * A household with each value replaced by `mapValue`'s answer. Collections
 * and records that aren't objects are kept as they are. Each level is built
 * with Object.fromEntries, so a key such as "__proto__" is kept as a key.
 */
function mapHouseholdValues(
  household: Readonly<JsonObject>,
  mapValue: (
    value: unknown,
    collectionName: string,
    recordName: string,
    variableName: string,
  ) => unknown,
): JsonObject {
  return Object.fromEntries(
    Object.entries(household).map(([collectionName, collection]) => {
      if (!isJsonObject(collection)) {
        return [collectionName, collection];
      }
      const records = Object.fromEntries(
        Object.entries(collection).map(([recordName, record]) => {
          if (!isJsonObject(record)) {
            return [recordName, record];
          }
          const values = Object.fromEntries(
            Object.entries(record).map(([variableName, value]) => [
              variableName,
              mapValue(value, collectionName, recordName, variableName),
            ]),
          );
          return [recordName, values];
        }),
      );
      return [collectionName, records];
    }),
  );
}

/**
 * The situation as API v2's inline request takes it: one year, each value
 * plain or keyed by months, and the axes without their periods.
 * `currentYear` is used when neither a value nor an axis names a year.
 */
function situationForApiV2(
  situation: Readonly<JsonObject>,
  axes: unknown,
  currentYear: number,
): {
  readonly year: number;
  readonly household: JsonObject;
  readonly axes: unknown;
  readonly callerAxes: CallerAxes;
  readonly callerForms: ReadonlyMap<string, CallerForm>;
} {
  const years = new Set<number>();
  const callerForms = new Map<string, CallerForm>();
  const household = mapHouseholdValues(
    situation,
    (value, collectionName, recordName, variableName) => {
      const { sent, callerForm } = valueForApiV2(
        value,
        `${collectionName}.${recordName}.${variableName}`,
        years,
      );
      if (callerForm !== undefined) {
        callerForms.set(
          valuePathKey(collectionName, recordName, variableName),
          callerForm,
        );
      }
      return sent;
    },
  );
  const { sent: axesAsSent, periods: axisPeriods } = axesForApiV2(axes, years);
  const callerAxes: CallerAxes =
    axes === undefined
      ? { given: "none" }
      : axes === null
        ? { given: "null" }
        : { given: "axes", periods: axisPeriods };
  if (years.size > 1) {
    const namedYears = [...years].sort((first, second) => first - second);
    throw new HouseholdSituationError(
      `The household's values and axes name several years (${namedYears.join(", ")}); a calculation covers one year.`,
      null,
    );
  }
  const [onlyYear] = years;
  return {
    year: onlyYear ?? currentYear,
    household,
    axes: axesAsSent,
    callerAxes,
    callerForms,
  };
}

/**
 * The calculated household with each value the caller gave plain, or keyed
 * by the eternity period, given back as /calculate answered it (see
 * CallerForm). Only a value sim keyed by the request's year alone is
 * changed; any other is left as sim answered it.
 */
function householdInCallersForm(
  household: JsonObject,
  callerForms: ReadonlyMap<string, CallerForm>,
  year: number,
): JsonObject {
  if (callerForms.size === 0) {
    return household;
  }
  const yearKey = String(year);
  return mapHouseholdValues(
    household,
    (value, collectionName, recordName, variableName) => {
      const callerForm = callerForms.get(
        valuePathKey(collectionName, recordName, variableName),
      );
      if (
        callerForm === undefined ||
        !isJsonObject(value) ||
        Object.keys(value).length !== 1 ||
        !Object.hasOwn(value, yearKey)
      ) {
        return value;
      }
      return callerForm.kind === "plain"
        ? callerForm.value
        : Object.fromEntries([[callerForm.key, value[yearKey]]]);
    },
  );
}

/**
 * Whether sim's axis is the axis the helper sent, apart from its period.
 * Sim gives back the axes it was sent, perhaps with their keys in another
 * order, and writes the request's year into each as its `period`.
 */
function isSameAxisApartFromPeriod(
  answeredAxis: JsonObject,
  sentAxis: JsonObject,
): boolean {
  // API v2 reads a boolean bound or count as the number it stands for.
  const comparable = (fieldValue: unknown) =>
    JSON.stringify(
      typeof fieldValue === "boolean" ? Number(fieldValue) : fieldValue,
    );
  const answeredKeys = Object.keys(answeredAxis).filter(
    (key) => key !== "period",
  );
  const sentKeys = Object.keys(sentAxis).filter((key) => key !== "period");
  return (
    answeredKeys.length === sentKeys.length &&
    answeredKeys.every(
      (key) =>
        Object.hasOwn(sentAxis, key) &&
        comparable(answeredAxis[key]) === comparable(sentAxis[key]),
    )
  );
}

/**
 * A kept axis in the caller's form: the axis as sent (a JSON copy of the
 * caller's, without its period), with the caller's own period, if any.
 * Sim's copy isn't used: API v2 may have turned a boolean bound into a
 * number, and sim wrote its own period.
 */
function axisInCallersForm(
  sentAxis: JsonObject,
  callerPeriod: CallerAxisPeriod | undefined,
): JsonObject {
  if (callerPeriod?.given === true) {
    return { ...sentAxis, period: callerPeriod.period };
  }
  return { ...sentAxis };
}

/**
 * Sim's group of axes in the caller's form, if each of its axes is one of
 * the sent group's, in order (sim may have dropped some); otherwise
 * undefined.
 */
function axisGroupInCallersForm(
  answeredGroup: readonly unknown[],
  sentGroup: unknown,
  callerGroupPeriods: readonly (CallerAxisPeriod | undefined)[] | undefined,
): unknown[] | undefined {
  if (!Array.isArray(sentGroup) || callerGroupPeriods === undefined) {
    return undefined;
  }
  const axesInCallersForm: unknown[] = [];
  let nextSentIndex = 0;
  for (const answeredAxis of answeredGroup) {
    if (!isJsonObject(answeredAxis)) {
      return undefined;
    }
    let matchedIndex = -1;
    for (
      let sentIndex = nextSentIndex;
      sentIndex < sentGroup.length;
      sentIndex += 1
    ) {
      const sentAxis: unknown = sentGroup[sentIndex];
      if (
        isJsonObject(sentAxis) &&
        isSameAxisApartFromPeriod(answeredAxis, sentAxis)
      ) {
        matchedIndex = sentIndex;
        break;
      }
    }
    if (matchedIndex === -1) {
      return undefined;
    }
    nextSentIndex = matchedIndex + 1;
    axesInCallersForm.push(
      axisInCallersForm(
        sentGroup[matchedIndex] as JsonObject,
        callerGroupPeriods[matchedIndex],
      ),
    );
  }
  return axesInCallersForm;
}

/**
 * Sim's axes in the caller's form. Sim, like API v1's /calculate, drops an
 * axis that names a deprecated variable, and a group left empty; so each of
 * sim's groups is matched, in order, to the group of the sent axes it came
 * from, and each kept axis gets the caller's own period back. A group that
 * matches none is left as sim answered it, with the period sim wrote.
 */
function axesInCallersForm(
  answeredAxes: unknown,
  sentAxes: unknown,
  callerPeriods: CallerAxisPeriods,
): unknown {
  if (!Array.isArray(answeredAxes) || !Array.isArray(sentAxes)) {
    return answeredAxes;
  }
  let nextSentGroupIndex = 0;
  return answeredAxes.map((answeredGroup: unknown) => {
    if (!Array.isArray(answeredGroup)) {
      return answeredGroup;
    }
    for (
      let sentGroupIndex = nextSentGroupIndex;
      sentGroupIndex < sentAxes.length;
      sentGroupIndex += 1
    ) {
      const groupInCallersForm = axisGroupInCallersForm(
        answeredGroup,
        sentAxes[sentGroupIndex],
        callerPeriods[sentGroupIndex],
      );
      if (groupInCallersForm !== undefined) {
        nextSentGroupIndex = sentGroupIndex + 1;
        return groupInCallersForm;
      }
    }
    return answeredGroup;
  });
}

/**
 * The calculated household with `axes` as /calculate answered them:
 * - the caller gave no `axes` (or undefined): as sim answered;
 * - the caller's `axes` were null: null, as the caller gave them (they
 *   were sent as an empty list, so that the household was calculated as
 *   one with axes, as /calculate did);
 * - sim kept no axes (it drops axes naming deprecated variables): none;
 * - otherwise sim's axes, each with the caller's own period.
 * `sentAxes` are the axes as sent, after JSON serialisation, so they match
 * what sim was given. Nothing of the caller's is copied by reference.
 */
function householdWithAxesInCallersForm(
  household: JsonObject,
  callerAxes: CallerAxes,
  sentAxes: unknown,
): JsonObject {
  if (callerAxes.given === "none") {
    return household;
  }
  const householdWithoutAxes = Object.entries(household).filter(
    ([key]) => key !== "axes",
  );
  if (callerAxes.given === "null") {
    return Object.fromEntries([...householdWithoutAxes, ["axes", null]]);
  }
  if (!Object.hasOwn(household, "axes")) {
    return household;
  }
  return Object.fromEntries([
    ...householdWithoutAxes,
    ["axes", axesInCallersForm(household.axes, sentAxes, callerAxes.periods)],
  ]);
}

/**
 * API v2's inline request: one year, the situation's values plain or keyed
 * by months, and its axes in the request's own `axes` field.
 */
function submissionBody(
  request: InlineHouseholdCalculationRequest,
  currentYear: number,
): {
  readonly body: JsonObject;
  readonly year: number;
  readonly callerAxes: CallerAxes;
  readonly callerForms: ReadonlyMap<string, CallerForm>;
} {
  const { axes: situationAxes, ...householdWithoutAxes } = request.household;
  const { year, household, axes, callerAxes, callerForms } = situationForApiV2(
    householdWithoutAxes,
    situationAxes,
    currentYear,
  );
  const body: JsonObject = {
    country_id: request.country,
    year,
    household,
    ...(request.policy === undefined ? {} : { policy: request.policy }),
    // API v1's /calculate counted a household with an axes key, even null,
    // as one with axes. API v2 doesn't pass a null axes on, and sim drops
    // one, so null is sent as an empty list, which keeps the key.
    ...(axes === undefined ? {} : { axes: axes === null ? [] : axes }),
    ...(request.addMissingVariables === undefined
      ? {}
      : { add_missing_variables: request.addMissingVariables }),
    ...(request.spm === undefined ? {} : { spm: request.spm }),
  };
  return { body, year, callerAxes, callerForms };
}

function refusal(
  answer: ApiV2Answer,
  calculationId: string | null,
  fallbackMessage = `API v2 answered HTTP ${answer.response.status}.`,
): HouseholdCalculationRefusedError {
  const fields = isJsonObject(answer.body) ? answer.body : {};
  const message =
    typeof fields.message === "string" && fields.message.length > 0
      ? fields.message
      : fallbackMessage;
  return new HouseholdCalculationRefusedError(message, {
    statusCode: answer.response.status,
    body: answer.body,
    code: typeof fields.code === "string" ? fields.code : null,
    retryAfterSeconds: retryAfterSeconds(answer.response),
    observabilityId: answer.response.headers.get(OBSERVABILITY_ID_HEADER),
    requestId: answer.response.headers.get(REQUEST_ID_HEADER),
    calculationId,
  });
}

/**
 * An answer that came with a success status but cannot be read. Its own
 * message, if any, is not the reason, so `message` replaces it.
 */
function unreadable(
  answer: ApiV2Answer,
  calculationId: string | null,
  message: string,
): HouseholdCalculationRefusedError {
  return new HouseholdCalculationRefusedError(
    message,
    refusal(answer, calculationId),
  );
}

/** `result.item` of a success answer, when the answer has one. */
function resultItem(body: unknown): JsonObject | undefined {
  const result = isJsonObject(body) ? body.result : undefined;
  const item = isJsonObject(result) ? result.item : undefined;
  return isJsonObject(item) ? item : undefined;
}

/** Whether a body is API v2's own error answer: `{status: "error", message}`. */
function isApiV2ErrorBody(body: unknown): boolean {
  return (
    isJsonObject(body) &&
    body.status === "error" &&
    typeof body.message === "string"
  );
}

/** The accepted calculation in a submission's answer. */
function readSubmitted(answer: ApiV2Answer): SubmittedCalculation {
  const item = resultItem(answer.body);
  const calculationId = item?.calculation_id;
  const status = item?.status;
  if (
    typeof calculationId !== "string" ||
    !CALCULATION_ID_PATTERN.test(calculationId) ||
    !isCalculationStatus(status)
  ) {
    throw unreadable(
      answer,
      null,
      "API v2 accepted the household calculation, but its answer has no calculation ID the helper can read, so the calculation, if one started, cannot be read.",
    );
  }
  return { calculationId, status };
}

type CalculationRead =
  | { readonly status: HouseholdCalculationUnfinishedStatus }
  | { readonly status: "succeeded"; readonly calculated: CalculatedHousehold }
  | {
      readonly status: "failed";
      readonly failure: HouseholdCalculationFailedError;
    };

/** The calculation in a read's answer, or a refusal when it cannot be read. */
function readCalculation(
  answer: ApiV2Answer,
  calculationId: string,
): CalculationRead {
  const cannotRead = () =>
    unreadable(
      answer,
      calculationId,
      `API v2's answer for household calculation ${calculationId} cannot be read.`,
    );
  const item = resultItem(answer.body);
  if (item === undefined || item.calculation_id !== calculationId) {
    throw cannotRead();
  }

  if (item.status === "pending" || item.status === "running") {
    return { status: item.status };
  }

  if (item.status === "succeeded") {
    const result = item.result;
    if (!isJsonObject(result) || !isJsonObject(result.household)) {
      throw cannotRead();
    }
    const warnings = stringsOrUndefined(result.warnings);
    const spmConfig = objectOrNull(result.spm_config);
    const spmProvenance = objectOrNull(result.spm_provenance);
    if (
      warnings === undefined ||
      spmConfig === undefined ||
      spmProvenance === undefined ||
      typeof item.country_package_version !== "string" ||
      typeof item.policyengine_version !== "string"
    ) {
      throw cannotRead();
    }
    return {
      status: "succeeded",
      calculated: {
        calculationId,
        household: result.household,
        warnings,
        spmConfig,
        spmProvenance,
        countryPackageVersion: item.country_package_version,
        policyengineVersion: item.policyengine_version,
      },
    };
  }

  if (item.status === "failed") {
    const error = item.error;
    if (!isJsonObject(error) || typeof error.message !== "string") {
      throw cannotRead();
    }
    const code = error.code ?? null;
    const inputErrors = error.input_errors ?? [];
    const spmError = objectOrNull(error.spm_error);
    if (
      (code !== null && typeof code !== "string") ||
      !Array.isArray(inputErrors) ||
      !inputErrors.every(isJsonObject) ||
      spmError === undefined
    ) {
      throw cannotRead();
    }
    return {
      status: "failed",
      failure: new HouseholdCalculationFailedError(
        error.message,
        calculationId,
        code,
        inputErrors,
        spmError,
      ),
    };
  }

  throw cannotRead();
}

/**
 * A failure of fetchFromServer that sending again cannot repeat: the server
 * credential could not be obtained, so the request was never sent.
 */
function isUnsentCredentialFailure(error: unknown): boolean {
  return (
    error instanceof PublicApiUnavailableError &&
    error.reason === "credential_unavailable"
  );
}

/** Failures of fetchFromServer that a brief outage explains. */
const BRIEF_OUTAGE_REASONS: ReadonlySet<PublicApiUnavailableReason> = new Set([
  "credential_unavailable",
  "unreachable",
  "timed_out",
  "answer_lost",
]);

/**
 * A failure of fetchFromServer that a brief outage explains: the credential
 * could not be obtained, or API v2 could not be reached, did not answer in
 * time, or its answer was lost. An unknown route, or a deployment with no
 * API v1 URL configured (the forwarder's settings for the whole
 * `policyengine-api` service), is not one.
 */
function isBriefOutage(error: unknown): boolean {
  return (
    error instanceof PublicApiUnavailableError &&
    BRIEF_OUTAGE_REASONS.has(error.reason)
  );
}

export function createHouseholdCalculator(
  dependencies: HouseholdCalculatorDependencies,
): HouseholdCalculator {
  const { forwarder } = dependencies;
  const now = dependencies.now ?? Date.now;
  const wait = dependencies.wait ?? waitWithTimer;

  async function send(
    request: PublicApiRequest,
    signal: AbortSignal | undefined,
    timeoutMilliseconds: number,
  ): Promise<ApiV2Answer> {
    const response = await forwarder.fetchFromServer(request, {
      signal,
      timeoutMilliseconds,
    });
    let text: string;
    try {
      text = await response.text();
    } catch {
      if (signal?.aborted) {
        throw signal.reason;
      }
      // The answer was lost after the request arrived.
      throw new PublicApiUnavailableError(
        "API v2's answer was lost before it could be read.",
        502,
        "answer_lost",
      );
    }
    let body: unknown = null;
    try {
      body = text === "" ? null : JSON.parse(text);
    } catch {
      // Not JSON, such as a load balancer's error page; the status still tells.
    }
    return { response, body };
  }

  /**
   * How long to wait before trying again after a retried answer: its
   * Retry-After for a 429 or 503, but never less than
   * HOUSEHOLD_CALCULATION_POLL_INTERVAL_MILLISECONDS (2 seconds), so
   * that a Retry-After of 0 cannot make the helper send requests back to
   * back.
   */
  function retryWaitMilliseconds(response: Response): number {
    const seconds = RETRY_AFTER_STATUSES.has(response.status)
      ? retryAfterSeconds(response)
      : null;
    return seconds === null
      ? HOUSEHOLD_CALCULATION_POLL_INTERVAL_MILLISECONDS
      : Math.max(
          seconds * 1_000,
          HOUSEHOLD_CALCULATION_POLL_INTERVAL_MILLISECONDS,
        );
  }

  /**
   * Waits before submitting again, and true; or false, without waiting,
   * when the wait would reach the deadline, since a calculation submitted
   * then could not be read.
   */
  async function waitToResubmit(
    milliseconds: number,
    deadline: number,
    signal: AbortSignal | undefined,
  ): Promise<boolean> {
    if (now() + milliseconds >= deadline) {
      return false;
    }
    await wait(Math.min(milliseconds, LONGEST_TIMER_MILLISECONDS), signal);
    return true;
  }

  async function submit(
    body: string,
    deadline: number,
    signal: AbortSignal | undefined,
  ): Promise<SubmittedCalculation> {
    const startedAt = now();
    const canRetry = () =>
      now() - startedAt < HOUSEHOLD_CALCULATION_OUTAGE_LIMIT_MILLISECONDS;

    for (;;) {
      signal?.throwIfAborted();
      // A submission may wait for a `policyengine-api` instance to start,
      // which can take minutes, so its timeout is the time left before the
      // deadline (at least the forwarder's usual 30 seconds). Timing it out
      // sooner would leave a job that may exist, which the helper must not
      // submit again. Node's fetch and the Cloud Run service that runs
      // `policyengine-api` each end a request after 300 seconds anyway.
      // AbortSignal.timeout takes whole milliseconds only.
      const timeoutMilliseconds = Math.ceil(
        Math.min(
          Math.max(
            DEFAULT_SERVER_REQUEST_TIMEOUT_MILLISECONDS,
            deadline - now(),
          ),
          LONGEST_TIMER_MILLISECONDS,
        ),
      );
      let answer: ApiV2Answer;
      try {
        answer = await send(
          { method: "POST", path: SUBMISSION_PATH, body },
          signal,
          timeoutMilliseconds,
        );
      } catch (error) {
        if (
          !isUnsentCredentialFailure(error) ||
          !canRetry() ||
          !(await waitToResubmit(
            HOUSEHOLD_CALCULATION_POLL_INTERVAL_MILLISECONDS,
            deadline,
            signal,
          ))
        ) {
          throw error;
        }
        continue;
      }

      if (answer.response.ok) {
        return readSubmitted(answer);
      }
      const failure = refusal(answer, null);
      if (
        !RETRIED_SUBMISSION_STATUSES.has(answer.response.status) ||
        !isApiV2ErrorBody(answer.body) ||
        !canRetry() ||
        !(await waitToResubmit(
          retryWaitMilliseconds(answer.response),
          deadline,
          signal,
        ))
      ) {
        throw failure;
      }
    }
  }

  async function readUntilFinished(
    submitted: SubmittedCalculation,
    deadline: number,
    signal: AbortSignal | undefined,
  ): Promise<CalculatedHousehold> {
    const { calculationId } = submitted;
    const path = `${SUBMISSION_PATH}/${calculationId}`;
    let lastStatus: HouseholdCalculationStatus = submitted.status;
    const acceptedAt = now();
    let lastGoodAnswerAt = acceptedAt;
    // Reads come sooner while a warm calculation is likely to finish, so its
    // result isn't held for a whole interval.
    const readIntervalMilliseconds = () =>
      now() - acceptedAt < HOUSEHOLD_CALCULATION_EARLY_POLL_PERIOD_MILLISECONDS
        ? HOUSEHOLD_CALCULATION_EARLY_POLL_INTERVAL_MILLISECONDS
        : HOUSEHOLD_CALCULATION_POLL_INTERVAL_MILLISECONDS;
    // A calculation the submission's answer says has finished is read at
    // once, for its result or error.
    let nextWaitMilliseconds =
      submitted.status === "succeeded" || submitted.status === "failed"
        ? 0
        : readIntervalMilliseconds();
    const outageLimitReached = () =>
      now() - lastGoodAnswerAt >=
      HOUSEHOLD_CALCULATION_OUTAGE_LIMIT_MILLISECONDS;
    const timedOut = () =>
      new HouseholdCalculationTimeoutError(
        `Household calculation ${calculationId} did not finish in time.`,
        calculationId,
        lastStatus,
      );

    // Wait, read, then stop if the deadline has come: so the accepted
    // calculation is read at least once, and the last read happens at the
    // deadline.
    for (;;) {
      const waitMilliseconds = Math.min(
        nextWaitMilliseconds,
        Math.max(deadline - now(), 0),
        LONGEST_TIMER_MILLISECONDS,
      );
      if (waitMilliseconds > 0) {
        await wait(waitMilliseconds, signal);
      }
      signal?.throwIfAborted();
      // After a failed request, wait a whole interval before trying again.
      nextWaitMilliseconds = HOUSEHOLD_CALCULATION_POLL_INTERVAL_MILLISECONDS;

      let answer: ApiV2Answer;
      try {
        answer = await send(
          { method: "GET", path },
          signal,
          DEFAULT_SERVER_REQUEST_TIMEOUT_MILLISECONDS,
        );
      } catch (error) {
        if (!isBriefOutage(error) || outageLimitReached()) {
          throw error;
        }
        if (now() >= deadline) {
          throw timedOut();
        }
        continue;
      }

      if (!answer.response.ok) {
        if (
          !RETRIED_READ_STATUSES.has(answer.response.status) ||
          outageLimitReached()
        ) {
          throw refusal(answer, calculationId);
        }
        if (now() >= deadline) {
          throw timedOut();
        }
        nextWaitMilliseconds = retryWaitMilliseconds(answer.response);
        continue;
      }

      const calculation = readCalculation(answer, calculationId);
      lastGoodAnswerAt = now();
      if (calculation.status === "succeeded") {
        return calculation.calculated;
      }
      if (calculation.status === "failed") {
        throw calculation.failure;
      }
      lastStatus = calculation.status;
      if (now() >= deadline) {
        throw timedOut();
      }
      nextWaitMilliseconds = readIntervalMilliseconds();
    }
  }

  return {
    async calculateHousehold(request, options = {}) {
      const { signal } = options;
      const timeLimitMilliseconds =
        options.timeLimitMilliseconds ??
        HOUSEHOLD_CALCULATION_TIME_LIMIT_MILLISECONDS;
      // Anything else would make a deadline that never comes, or waits that
      // setTimeout runs at once.
      if (
        typeof timeLimitMilliseconds !== "number" ||
        Number.isNaN(timeLimitMilliseconds) ||
        timeLimitMilliseconds < 0
      ) {
        throw new RangeError(
          `timeLimitMilliseconds must be a number, 0 or more, or Infinity; got ${String(timeLimitMilliseconds)}.`,
        );
      }
      // Throws HouseholdSituationError before anything is sent.
      const { body, year, callerAxes, callerForms } = submissionBody(
        request,
        new Date(now()).getUTCFullYear(),
      );
      const deadline = now() + timeLimitMilliseconds;
      const bodyText = JSON.stringify(body);
      // The axes exactly as sent (after JSON serialisation), to match
      // against those sim gives back; axes JSON can't hold aren't sent.
      const serialisedAxes = JSON.stringify(body.axes);
      const sentAxes: unknown =
        serialisedAxes === undefined ? undefined : JSON.parse(serialisedAxes);
      const submitted = await submit(bodyText, deadline, signal);
      const calculated = await readUntilFinished(submitted, deadline, signal);
      return {
        ...calculated,
        household: householdWithAxesInCallersForm(
          householdInCallersForm(calculated.household, callerForms, year),
          callerAxes,
          sentAxes,
        ),
      };
    },
  };
}
