// API v2's running .py version, read by the website's server so that a page
// can name it before any of its scripts run: the country layout puts it in
// every page under /{countryId}/, and Build, Reforms and Households preload
// the search file at it. The browser then names it in every catalog read
// and never reads the running version itself.
//
// Not a route: Next.js serves only route.ts files in this directory.

import { PublicApiUnavailableError } from "@policyengine/public-api-forwarding";
import { calculatorPublicApi } from "./calculatorPublicApi";

/**
 * How long one read is reused: API v2's own reuse of its answer for the
 * running version (`RUNNING_VERSION_MAX_AGE_SECONDS`, 300 seconds), so a
 * page never names a version API v2 would no longer give.
 */
export const RUNNING_VERSION_REUSE_MILLISECONDS = 300_000;

/**
 * The longest a read may take, getting the server credential's token
 * included: every page's first byte waits for it.
 */
const RUNNING_VERSION_READ_TIMEOUT_MILLISECONDS = 3_000;

/** A .py version, such as "6.25.3" or "6.26.0rc1". */
const POLICYENGINE_VERSION_PATTERN = /^\d+\.\d+\.\d+[0-9A-Za-z.+-]*$/;

interface RunningVersionRead {
  readonly promise: Promise<string | null>;
  /** When the read started, in milliseconds since the epoch. */
  readonly readAt: number;
}

/** The latest read for each country, in this server instance's memory. */
const readsByCountry = new Map<string, RunningVersionRead>();

/**
 * API v2's running .py version for a country, from `GET /v2/model-catalog`
 * without a version, whose answer API v2 selects as its running version.
 *
 * Requests within 300 seconds of a read share it, including requests made
 * while it is still running. A read that fails, or whose answer names no
 * version, gives null and is not kept, so the next request reads again.
 * It never names a version it didn't read.
 */
export function readRunningPolicyengineVersion(
  countryId: string,
): Promise<string | null> {
  const now = Date.now();
  const kept = readsByCountry.get(countryId);
  if (
    kept !== undefined &&
    now - kept.readAt < RUNNING_VERSION_REUSE_MILLISECONDS
  ) {
    return kept.promise;
  }
  const read: RunningVersionRead = {
    readAt: now,
    promise: readFromApiV2(countryId).then((version) => {
      if (version === null && readsByCountry.get(countryId) === read) {
        readsByCountry.delete(countryId);
      }
      return version;
    }),
  };
  readsByCountry.set(countryId, read);
  return read.promise;
}

async function readFromApiV2(countryId: string): Promise<string | null> {
  try {
    const response = await calculatorPublicApi.fetchFromServer(
      {
        method: "GET",
        path: "/v2/model-catalog",
        query: new URLSearchParams({ country_id: countryId }),
      },
      {
        // timeoutMilliseconds limits the request to API v2; only the
        // signal also stops getting the server credential's token.
        timeoutMilliseconds: RUNNING_VERSION_READ_TIMEOUT_MILLISECONDS,
        signal: AbortSignal.timeout(RUNNING_VERSION_READ_TIMEOUT_MILLISECONDS),
        // Kept out of Next.js's data cache: this module decides the reuse.
        next: { revalidate: 0 },
      },
    );
    if (!response.ok) {
      await response.body?.cancel();
      console.error(
        `Could not read API v2's running version for ${countryId}: the model catalog answered ${response.status}.`,
      );
      return null;
    }
    const answer: unknown = await response.json();
    const version = runningVersionOf(answer);
    if (version === null) {
      console.error(
        `Could not read API v2's running version for ${countryId}: the model catalog named no version.`,
      );
    }
    return version;
  } catch (error) {
    if (!isLoggedByForwarder(error)) {
      console.error(
        `Could not read API v2's running version for ${countryId}:`,
        error instanceof Error ? error.message : error,
      );
    }
    return null;
  }
}

/**
 * Whether the forwarding package has already logged this failure, so the
 * read doesn't log it again: it logs every failure it reports with
 * `PublicApiUnavailableError` (no settings, no server credential, API v2
 * unreachable or late) except an unknown route.
 */
function isLoggedByForwarder(error: unknown): boolean {
  return (
    error instanceof PublicApiUnavailableError &&
    error.reason !== "unknown_route"
  );
}

/** The answer's `result.policyengine_version`, when it is a version. */
function runningVersionOf(answer: unknown): string | null {
  if (typeof answer !== "object" || answer === null) {
    return null;
  }
  const result: unknown = (answer as { result?: unknown }).result;
  if (typeof result !== "object" || result === null) {
    return null;
  }
  const version: unknown = (result as { policyengine_version?: unknown })
    .policyengine_version;
  return typeof version === "string" &&
    POLICYENGINE_VERSION_PATTERN.test(version)
    ? version
    : null;
}
