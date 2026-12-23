// The dashboard API's operations, each checked and turned into what it asks
// of the back end: the one API v1 request it stands for, or for a household
// calculation, the household the website's server calculates through API v2's
// /v2/household-calculations. Dashboards see only these shapes, never the
// back end's paths, so its routes can change without a change to any
// dashboard. The catalog reads are the exception: they keep API v2's own
// paths, query parameters and answers.

import type {
  InlineHouseholdCalculationRequest,
  PublicApiRequest,
} from "@policyengine/public-api-forwarding";

/** The countries the Public API serves. */
export const DASHBOARD_API_COUNTRIES = ["us", "uk"] as const;
export type DashboardApiCountry = (typeof DASHBOARD_API_COUNTRIES)[number];

export type OperationResult<Requested = PublicApiRequest> =
  | { readonly ok: true; readonly request: Requested }
  | { readonly ok: false; readonly message: string };

const POLICY_ID_PATTERN = /^[0-9]{1,10}$/;
const YEAR_PATTERN = /^[0-9]{4}$/;
const MAXIMUM_REGION_LENGTH = 200;

function isCountry(value: unknown): value is DashboardApiCountry {
  return (
    typeof value === "string" &&
    (DASHBOARD_API_COUNTRIES as readonly string[]).includes(value)
  );
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function refused(message: string): { ok: false; message: string } {
  return { ok: false, message };
}

function unknownFields(
  fields: Record<string, unknown> | URLSearchParams,
  knownFields: readonly string[],
): string[] {
  const names =
    fields instanceof URLSearchParams
      ? [...fields.keys()]
      : Object.keys(fields);
  return [...new Set(names)].filter((name) => !knownFields.includes(name));
}

function countryMessage(fieldName = "country"): string {
  return `${fieldName} must be one of: ${DASHBOARD_API_COUNTRIES.join(", ")}.`;
}

/**
 * POST /api/household/calculate {country, household, policy?}: the household
 * to calculate, under the policy's parameter values, or under current law
 * when the policy is absent or empty.
 */
export function householdCalculation(
  body: unknown,
): OperationResult<InlineHouseholdCalculationRequest> {
  if (!isJsonObject(body)) {
    return refused("The request body must be a JSON object.");
  }
  const unknown = unknownFields(body, ["country", "household", "policy"]);
  if (unknown.length > 0) {
    return refused(`Unknown fields: ${unknown.join(", ")}.`);
  }
  if (!isCountry(body.country)) {
    return refused(countryMessage());
  }
  if (!isJsonObject(body.household)) {
    return refused("household must be a JSON object.");
  }
  const policy = body.policy ?? {};
  if (!isJsonObject(policy)) {
    return refused("policy must be a JSON object.");
  }
  return {
    ok: true,
    request: {
      country: body.country,
      household: body.household,
      ...(Object.keys(policy).length === 0 ? {} : { policy }),
    },
  };
}

/** POST /api/policies {country, parameters} */
export function policyCreation(body: unknown): OperationResult {
  if (!isJsonObject(body)) {
    return refused("The request body must be a JSON object.");
  }
  const unknown = unknownFields(body, ["country", "parameters"]);
  if (unknown.length > 0) {
    return refused(`Unknown fields: ${unknown.join(", ")}.`);
  }
  if (!isCountry(body.country)) {
    return refused(countryMessage());
  }
  if (!isJsonObject(body.parameters)) {
    return refused("parameters must be a JSON object.");
  }
  return {
    ok: true,
    request: {
      method: "POST",
      path: `/${body.country}/policy`,
      body: JSON.stringify({ data: body.parameters }),
    },
  };
}

const ECONOMY_COMPARISON_PARAMETERS = [
  "country",
  "policy",
  "baseline",
  "region",
  "year",
] as const;

/**
 * GET /api/economy/compare?country=&policy=&baseline=&region=&year=: an
 * API v1 comparison of two API v1 policies, for the client's version 0.1.
 */
export function economyComparison(query: URLSearchParams): OperationResult {
  const unknown = unknownFields(query, ECONOMY_COMPARISON_PARAMETERS);
  if (unknown.length > 0) {
    return refused(`Unknown query parameters: ${unknown.join(", ")}.`);
  }
  for (const name of ECONOMY_COMPARISON_PARAMETERS) {
    const values = query.getAll(name);
    if (values.length !== 1 || values[0] === "") {
      return refused(`Give the query parameter ${name} exactly once.`);
    }
  }
  const country = query.get("country");
  const policyId = query.get("policy") as string;
  const baselineId = query.get("baseline") as string;
  const region = query.get("region") as string;
  const year = query.get("year") as string;

  if (!isCountry(country)) {
    return refused(countryMessage());
  }
  if (
    !POLICY_ID_PATTERN.test(policyId) ||
    !POLICY_ID_PATTERN.test(baselineId)
  ) {
    return refused("policy and baseline must be policy IDs (whole numbers).");
  }
  if (region.length > MAXIMUM_REGION_LENGTH) {
    return refused(
      `region must be at most ${MAXIMUM_REGION_LENGTH} characters.`,
    );
  }
  if (!YEAR_PATTERN.test(year)) {
    return refused("year must be a four-digit year.");
  }
  return {
    ok: true,
    request: {
      method: "GET",
      path: `/${country}/economy/${policyId}/over/${baselineId}`,
      query: new URLSearchParams({ region, time_period: year }),
    },
  };
}

/**
 * A policy's parameter values, as POST /api/economy/compare takes them:
 * each parameter's path maps each period, a start and an end date joined by
 * a dot, to its value, which may be any JSON value.
 */
export type PolicyParameterValues = Readonly<
  Record<string, Readonly<Record<string, unknown>>>
>;

/** A comparison of a reform with a baseline, which the website starts. */
export interface EconomyComparisonStart {
  readonly country: DashboardApiCountry;
  /** API v2's region code, such as "us" or "state/mo". */
  readonly region: string;
  readonly year: number;
  readonly reform: PolicyParameterValues;
  /** Empty for current law. */
  readonly baseline: PolicyParameterValues;
}

/** One run of a comparison's report, which the website reads. */
export interface EconomyComparisonRead {
  readonly country: DashboardApiCountry;
  /** The API v2 report's ID. */
  readonly report: string;
  /** The ID of the report's run to read. */
  readonly run: string;
}

/** An ID of API v2's, such as a report's or a run's. */
export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The longest parameter name API v2's catalog looks up. */
const MAXIMUM_PARAMETER_NAME_LENGTH = 512;
/**
 * The most parameters a comparison's reform and baseline name together:
 * five reads of API v2's catalog, so that a start fits in its time.
 */
export const MAXIMUM_PARAMETERS_PER_COMPARISON = 500;
const PERIOD_PATTERN =
  /^([0-9]{4}-[0-9]{2}-[0-9]{2})\.([0-9]{4}-[0-9]{2}-[0-9]{2})$/;

/** Whether `date`, such as "2027-01-01", is a day of the calendar. */
function isCalendarDate(date: string): boolean {
  const parsed = new Date(`${date}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
  );
}

/**
 * Why `period`, such as "2027-01-01.2100-12-31", isn't a policy period: two
 * days of the calendar joined by a dot, the first no later than the second;
 * or null when it is one.
 */
function periodProblem(period: string): string | null {
  const dates = PERIOD_PATTERN.exec(period);
  if (dates === null) {
    return "isn't two dates joined by a dot, such as 2027-01-01.2100-12-31";
  }
  const [, startDate, endDate] = dates;
  if (!isCalendarDate(startDate) || !isCalendarDate(endDate)) {
    return "names a day that isn't in the calendar";
  }
  if (endDate < startDate) {
    return "ends before it starts";
  }
  return null;
}

/**
 * Checks a policy's parameter values: an object whose every entry is a
 * non-empty object keyed by policy periods. Each value may be any JSON
 * value: API v2 checks only that it is finite JSON, and accepts the text
 * "Infinity" and "-Infinity" for an infinite value.
 */
function parameterValuesProblem(
  fieldName: string,
  value: unknown,
): string | null {
  if (!isJsonObject(value)) {
    return `${fieldName} must be a JSON object mapping each parameter to its values.`;
  }
  for (const [parameterName, valuesByPeriod] of Object.entries(value)) {
    if (parameterName.length === 0) {
      return `${fieldName} names a parameter with no name.`;
    }
    if (parameterName.length > MAXIMUM_PARAMETER_NAME_LENGTH) {
      return `${fieldName} names a parameter whose name is longer than ${MAXIMUM_PARAMETER_NAME_LENGTH} characters: "${parameterName.slice(0, 60)}…".`;
    }
    if (
      !isJsonObject(valuesByPeriod) ||
      Object.keys(valuesByPeriod).length === 0
    ) {
      return `${fieldName}["${parameterName}"] must be a JSON object mapping at least one period, such as "2027-01-01.2100-12-31", to a value.`;
    }
    for (const period of Object.keys(valuesByPeriod)) {
      const problem = periodProblem(period);
      if (problem !== null) {
        return `The period "${period}" of ${fieldName}["${parameterName}"] ${problem}.`;
      }
    }
  }
  return null;
}

const COMPARISON_START_FIELDS = [
  "country",
  "region",
  "year",
  "reform",
  "baseline",
] as const;

/**
 * POST /api/economy/compare {country, region, year, reform, baseline?}: a
 * comparison of the reform with the baseline, or with current law when the
 * baseline is absent or empty.
 */
export function comparisonStart(
  body: unknown,
): OperationResult<EconomyComparisonStart> {
  if (!isJsonObject(body)) {
    return refused("The request body must be a JSON object.");
  }
  const unknown = unknownFields(body, COMPARISON_START_FIELDS);
  if (unknown.length > 0) {
    return refused(`Unknown fields: ${unknown.join(", ")}.`);
  }
  if (!isCountry(body.country)) {
    return refused(countryMessage());
  }
  if (
    typeof body.region !== "string" ||
    body.region.length < 1 ||
    body.region.length > MAXIMUM_REGION_LENGTH
  ) {
    return refused(
      `region must be text of 1 to ${MAXIMUM_REGION_LENGTH} characters, such as "us" or "state/mo".`,
    );
  }
  if (
    (typeof body.year !== "number" && typeof body.year !== "string") ||
    !YEAR_PATTERN.test(String(body.year))
  ) {
    return refused("year must be a four-digit year.");
  }
  const reformProblem = parameterValuesProblem("reform", body.reform);
  if (reformProblem !== null) {
    return refused(reformProblem);
  }
  if (Object.keys(body.reform as object).length === 0) {
    return refused("reform must change at least one parameter.");
  }
  const baseline = body.baseline ?? {};
  const baselineProblem = parameterValuesProblem("baseline", baseline);
  if (baselineProblem !== null) {
    return refused(baselineProblem);
  }
  const parameterCount = new Set([
    ...Object.keys(body.reform as object),
    ...Object.keys(baseline as object),
  ]).size;
  if (parameterCount > MAXIMUM_PARAMETERS_PER_COMPARISON) {
    return refused(
      `A comparison can name at most ${MAXIMUM_PARAMETERS_PER_COMPARISON} parameters, in its reform and baseline together; this one names ${parameterCount}.`,
    );
  }
  return {
    ok: true,
    request: {
      country: body.country,
      region: body.region,
      year: Number(body.year),
      reform: body.reform as PolicyParameterValues,
      baseline: baseline as PolicyParameterValues,
    },
  };
}

const COMPARISON_READ_PARAMETERS = ["country", "report", "run"] as const;

/** GET /api/economy/compare?country=&report=&run= */
export function comparisonRead(
  query: URLSearchParams,
): OperationResult<EconomyComparisonRead> {
  const unknown = unknownFields(query, COMPARISON_READ_PARAMETERS);
  if (unknown.length > 0) {
    return refused(`Unknown query parameters: ${unknown.join(", ")}.`);
  }
  for (const name of COMPARISON_READ_PARAMETERS) {
    const values = query.getAll(name);
    if (values.length !== 1 || values[0] === "") {
      return refused(`Give the query parameter ${name} exactly once.`);
    }
  }
  const country = query.get("country");
  const report = query.get("report") as string;
  const run = query.get("run") as string;
  if (!isCountry(country)) {
    return refused(countryMessage());
  }
  if (!UUID_PATTERN.test(report) || !UUID_PATTERN.test(run)) {
    return refused(
      "report and run must be the IDs that starting the comparison gave.",
    );
  }
  return { ok: true, request: { country, report, run } };
}

/** Browsers keep country metadata for an hour; Vercel's CDN does not. */
export const METADATA_CACHE_CONTROL = "max-age=3600";

/** GET /api/metadata/{country} */
export function countryMetadata(country: string): OperationResult {
  if (!isCountry(country)) {
    return refused(countryMessage());
  }
  return { ok: true, request: { method: "GET", path: `/${country}/metadata` } };
}

/**
 * Browsers and Vercel's CDN keep a catalog read for an hour. The CDN passes
 * on answers too large for it without keeping them, such as the US search
 * file (about 24 MB before compression); browsers keep those too.
 */
export const CATALOG_CACHE_CONTROL = "max-age=3600, s-maxage=3600";

/**
 * API v2's reads of variables and parameters that the website passes on, by
 * their path after /v2/, each with the query parameters it may have. None
 * takes policyengine_version, so every answer is for the version that API v1
 * is deployed with.
 */
export const CATALOG_READS: ReadonlyMap<string, readonly string[]> = new Map([
  ["model-catalog/variables", ["country_id"]],
  ["model-catalog/dynamic-parameters", ["country_id"]],
  ["model-catalog/parameters", ["country_id", "name"]],
  ["parameters/children", ["country_id", "parent_path", "offset", "limit"]],
  ["parameters/search-file", ["country_id"]],
]);

/** The most parameters that one read of model-catalog/parameters may name. */
const MAXIMUM_PARAMETER_NAMES = 100;

export type CatalogReadResult =
  | { readonly ok: true; readonly request: PublicApiRequest }
  | {
      readonly ok: false;
      /** 404 for a path that is not a catalog read, 400 for its query. */
      readonly statusCode: 404 | 400;
      readonly message: string;
    };

/**
 * GET /api/metadata/v2/{path}: API v2's GET /v2/{path} with the same query.
 * Checks the path, the query parameters' names, the country and how many
 * parameters are named; API v2 answers any other mistake with its own 422.
 */
export function catalogRead(
  path: string,
  query: URLSearchParams,
): CatalogReadResult {
  const knownParameters = CATALOG_READS.get(path);
  if (knownParameters === undefined) {
    return {
      ok: false,
      statusCode: 404,
      message: `The catalog reads are: ${[...CATALOG_READS.keys()].join(", ")}.`,
    };
  }
  const refusedQuery = (message: string): CatalogReadResult => ({
    ok: false,
    statusCode: 400,
    message,
  });

  const unknown = unknownFields(query, knownParameters);
  if (unknown.length > 0) {
    return refusedQuery(`Unknown query parameters: ${unknown.join(", ")}.`);
  }
  const countries = query.getAll("country_id");
  if (countries.length !== 1 || !isCountry(countries[0])) {
    return refusedQuery(countryMessage("country_id"));
  }
  if (knownParameters.includes("name")) {
    const nameCount = query.getAll("name").length;
    if (nameCount < 1 || nameCount > MAXIMUM_PARAMETER_NAMES) {
      return refusedQuery(
        `Give the query parameter name 1 to ${MAXIMUM_PARAMETER_NAMES} times.`,
      );
    }
  }
  return { ok: true, request: { method: "GET", path: `/v2/${path}`, query } };
}
