// GET /api/metadata/{country} -> the versions API v1 runs for the country,
// from API v2's GET /v2/countries: {status: "ok", message: null, result:
// {version, policyengine_version}}, `version` being the country package's
// version and `policyengine_version` .py's. The bill tracker compares
// `version` with the country package version each bill needs. Browsers keep
// the answer for an hour. API v2's refusals are passed on, and an answer
// that names no versions for the country is the website's 502.

import {
  PublicApiUnavailableError,
  errorResponse,
  isJsonObject,
  retryAfterSeconds,
  type PublicApiRequest,
} from "@policyengine/public-api-forwarding";

import { dashboardNameOf } from "@/lib/dashboardApi/dashboardName";
import {
  dashboardApiPreflight,
  handleDashboardApiRequest,
} from "@/lib/dashboardApi/handler";
import {
  METADATA_CACHE_CONTROL,
  countryVersions,
} from "@/lib/dashboardApi/operations";
import { refusedApiV2Answer } from "@/lib/dashboardApi/refusedApiV2Answer";
import { REQUEST_ID_HEADER, answerIdsOf } from "@/lib/publicApi/apiV2AnswerIds";
import { websitePublicApi } from "@/lib/publicApi/forwarder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** How long the request to API v2 may take, its answer's body included. */
const COUNTRIES_REQUEST_TIMEOUT_MILLISECONDS = 60_000;

const REQUEST_DESCRIPTION = "the list of countries";

interface CountryVersions {
  /** The country package's version, such as policyengine-us's. */
  readonly version: string;
  /** The version of .py (the `policyengine` package). */
  readonly policyengine_version: string;
}

/** An answer of API v2's, read whole. */
interface ApiV2Answer {
  readonly response: Response;
  readonly body: unknown;
}

function isVersion(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/**
 * The country's versions in API v2's list of countries, or null when the
 * answer isn't that list or has no versions for the country.
 */
function listedVersions(
  body: unknown,
  country: string,
): CountryVersions | null {
  if (!isJsonObject(body) || body.status !== "ok") {
    return null;
  }
  const items = isJsonObject(body.result) ? body.result.items : undefined;
  if (!Array.isArray(items)) {
    return null;
  }
  const item: unknown = items.find(
    (candidate: unknown) => isJsonObject(candidate) && candidate.id === country,
  );
  const versions = isJsonObject(item) ? item.current_versions : undefined;
  if (
    !isJsonObject(versions) ||
    !isVersion(versions.country_package_version) ||
    !isVersion(versions.policyengine_version)
  ) {
    return null;
  }
  return {
    version: versions.country_package_version,
    policyengine_version: versions.policyengine_version,
  };
}

/**
 * Sends the request and reads its answer whole, within
 * COUNTRIES_REQUEST_TIMEOUT_MILLISECONDS. Throws PublicApiUnavailableError
 * when API v2 can't be called, can't be reached, or hasn't answered whole
 * in time, and when its answer is lost while it arrives.
 */
async function readFromApiV2(
  request: PublicApiRequest,
  dashboardName: string | undefined,
): Promise<ApiV2Answer> {
  const response = await websitePublicApi.fetchFromServer(request, {
    timeoutMilliseconds: COUNTRIES_REQUEST_TIMEOUT_MILLISECONDS,
    dashboardName,
  });
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    // fetchFromServer's time limit also stops the body.
    const timedOut =
      error instanceof DOMException && error.name === "TimeoutError";
    console.error(
      timedOut
        ? `API v2's answer to ${REQUEST_DESCRIPTION} did not arrive in time.`
        : `API v2's answer to ${REQUEST_DESCRIPTION} was lost:`,
      error instanceof Error ? error.message : error,
    );
    throw timedOut
      ? new PublicApiUnavailableError(
          "API v2 did not answer in time.",
          504,
          "timed_out",
        )
      : new PublicApiUnavailableError(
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

/** The route's answer for an answer of API v2's that gives no versions. */
function refusedAnswer(
  answer: ApiV2Answer,
  message: string,
  corsHeaders: Headers,
): Response {
  return refusedApiV2Answer(
    {
      statusCode: answer.response.status,
      body: answer.body,
      message,
      retryAfterSeconds: retryAfterSeconds(answer.response),
      ...answerIdsOf(answer.response),
    },
    {
      requestDescription: REQUEST_DESCRIPTION,
      responseHeaders: corsHeaders,
      logger: console,
    },
  );
}

function apiV2Message(answer: ApiV2Answer): string {
  const message = isJsonObject(answer.body) ? answer.body.message : undefined;
  return typeof message === "string" && message.length > 0
    ? message
    : `API v2 answered HTTP ${answer.response.status}.`;
}

export function OPTIONS(request: Request): Response {
  return dashboardApiPreflight(request);
}

// Without this, Next.js answers HEAD with GET's handler, and the website's rate
// limit for /api/metadata/ counts only GET requests: a HEAD request would reach
// API v2 without a limit. No dashboard needs HEAD.
export function HEAD(): Response {
  return new Response(null, {
    status: 405,
    headers: { Allow: "GET, OPTIONS", "Cache-Control": "no-store" },
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ country: string }> },
): Promise<Response> {
  const { country } = await params;
  return handleDashboardApiRequest(request, async (corsHeaders) => {
    const operation = countryVersions(country);
    if (!operation.ok) {
      return errorResponse(404, operation.message, corsHeaders);
    }

    let answer: ApiV2Answer;
    try {
      answer = await readFromApiV2(operation.request, dashboardNameOf(request));
    } catch (error) {
      if (error instanceof PublicApiUnavailableError) {
        return errorResponse(error.statusCode, error.message, corsHeaders);
      }
      console.error(
        `Could not read ${REQUEST_DESCRIPTION}:`,
        error instanceof Error ? error.message : error,
      );
      return errorResponse(
        500,
        "The country's versions could not be read.",
        corsHeaders,
      );
    }

    if (answer.response.status >= 300) {
      return refusedAnswer(answer, apiV2Message(answer), corsHeaders);
    }
    const versions = listedVersions(answer.body, country);
    if (versions === null) {
      return refusedAnswer(
        answer,
        `API v2's list of countries gives no versions for ${country}.`,
        corsHeaders,
      );
    }
    const headers = new Headers(corsHeaders);
    headers.set("Content-Type", "application/json");
    headers.set("Cache-Control", METADATA_CACHE_CONTROL);
    const { requestId } = answerIdsOf(answer.response);
    if (requestId !== null) {
      headers.set(REQUEST_ID_HEADER, requestId);
    }
    return new Response(
      JSON.stringify({ status: "ok", message: null, result: versions }),
      { status: 200, headers },
    );
  });
}
