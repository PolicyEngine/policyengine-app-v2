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

/** GET /api/economy/compare?country=&policy=&baseline=&region=&year= */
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
