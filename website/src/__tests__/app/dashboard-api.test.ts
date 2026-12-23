// @vitest-environment node
import {
  DEFAULT_SERVER_REQUEST_TIMEOUT_MILLISECONDS,
  HOUSEHOLD_CALCULATION_EARLY_POLL_INTERVAL_MILLISECONDS,
  HOUSEHOLD_CALCULATION_POLL_INTERVAL_MILLISECONDS,
  HOUSEHOLD_CALCULATION_TIME_LIMIT_MILLISECONDS,
  TOKEN_REQUEST_TIMEOUT_MILLISECONDS,
} from "@policyengine/public-api-forwarding";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import * as economyCompareRoute from "@/app/api/economy/compare/route";
import * as householdCalculateRoute from "@/app/api/household/calculate/route";
import * as metadataRoute from "@/app/api/metadata/[country]/route";
import * as catalogRoute from "@/app/api/metadata/v2/[...path]/route";
import {
  DASHBOARD_VERCEL_HOSTS,
  isAllowedDashboardOrigin,
  OTHER_DASHBOARD_HOSTS,
} from "@/lib/dashboardApi/cors";

import { getLegacyAppRedirectUrl } from "@/lib/legacyRedirect";

import { resolveRoute } from "../helpers/resolveRoute";

const SITE_URL = "https://www.policyengine.org";
const STAGING_PUBLIC_API_URL = "https://public-api-staging.example.test";
const DASHBOARD_HOST_ORIGIN = "https://keep-your-pay-act.vercel.app";
const TEAM_PREVIEW_ORIGIN =
  "https://keep-your-pay-act-git-shared-route-policy-engine.vercel.app";
const LOCAL_DASHBOARD_ORIGIN = "http://localhost:5173";
const OTHER_SITE_ORIGIN = "https://other-site.example.test";
const BROWSER_ADDRESS = "203.0.113.7";

const HOUSEHOLD = {
  people: { you: { age: { 2026: 40 } } },
  households: {
    your_household: { members: ["you"], household_net_income: { 2026: null } },
  },
};
// HOUSEHOLD as the helper sends it to API v2: the one year its values name,
// and the values without their period.
const HOUSEHOLD_YEAR = 2026;
const HOUSEHOLD_AS_SENT = {
  people: { you: { age: 40 } },
  households: {
    your_household: { members: ["you"], household_net_income: null },
  },
};
const CALCULATED_HOUSEHOLD = {
  people: { you: { age: { 2026: 40 } } },
  households: {
    your_household: {
      members: ["you"],
      household_net_income: { 2026: 31_850.25 },
    },
  },
};
const REFORM_PARAMETERS = {
  "gov.irs.credits.ctc.amount.base[0].amount": {
    "2026-01-01.2100-12-31": 3000,
  },
};
// What the route answers for a calculated household: /calculate's answer.
const CALCULATION_ANSWER = {
  status: "ok",
  message: null,
  result: CALCULATED_HOUSEHOLD,
};
// What the fake back end answers on any route but API v2's household
// calculation routes.
const OTHER_ROUTE_ANSWER = { status: "ok", message: null, result: {} };
const CALCULATION_ID = "8a1f6b0e-3c2d-4e5f-9a7b-1c2d3e4f5a6b";
// An economy comparison's API v2 report, and the run of it to read.
const COMPARISON_REPORT_ID = "3c5e7a9b-1d2f-4a6b-8c0d-2e4f6a8b0c1d";
const COMPARISON_RUN_ID = "7d9f1b3c-5e7a-4b9c-8d1e-3f5a7b9c1d2e";
const COMPARISON_READ_QUERY = `country=us&report=${COMPARISON_REPORT_ID}&run=${COMPARISON_RUN_ID}`;
const COUNTRIES_URL = `${STAGING_PUBLIC_API_URL}/v2/countries`;
// The versions API v1 runs for each country, as API v2's GET /v2/countries
// gives them.
const UK_VERSIONS = {
  country_package_version: "2.80.0",
  policyengine_version: "3.4.0",
};
const US_VERSIONS = {
  country_package_version: "1.500.0",
  policyengine_version: "3.4.0",
};
// The website's own path to the route file that served the older POST
// /api/policies.
const OLDER_POLICIES_ROUTE_FILE = fileURLToPath(
  new URL("../../app/api/policies/route.ts", import.meta.url),
);
const SUBMISSION_URL = `${STAGING_PUBLIC_API_URL}/v2/household-calculations`;
const CALCULATION_URL = `${SUBMISSION_URL}/${CALCULATION_ID}`;
// A submission that waits minutes for an instance of the back end to start:
// longer than fetchFromServer's usual 30 s timeout, and within the 300 s
// Node's fetch waits for an answer's headers. The back end's load balancer
// recorded API v1 /calculate answers after up to 396 s (2026-11-08), which
// Node's fetch no longer waits for.
const SLOW_SUBMISSION_MILLISECONDS = 290_000;
// How long after its time limit the helper can still end a call: a
// submission started just before the limit takes at least 30 s, the read
// owed after it up to 30 s, and each may first wait up to 10 s for a token.
// Token waits before then count within the time limit.
const LONGEST_CALL_AFTER_TIME_LIMIT_MILLISECONDS =
  2 *
  (DEFAULT_SERVER_REQUEST_TIMEOUT_MILLISECONDS +
    TOKEN_REQUEST_TIMEOUT_MILLISECONDS);
// Reading the request and streaming a large answer back.
const BODY_TRANSFER_MILLISECONDS = 30_000;
// Vercel's longest function duration on the Pro plan with Fluid compute.
const VERCEL_PRO_MAXIMUM_DURATION_SECONDS = 800;

type CalculationStatus = "pending" | "running" | "succeeded";

const fetchMock = vi.fn<typeof fetch>();

/**
 * The IDs the fake API v2 gives its answer to the submission of a household
 * of `country`.
 */
function submissionIdsOf(country: string) {
  return {
    requestId: `submission-${country}`,
    observabilityId: `obs-${country}`,
  };
}

/**
 * Adds API v2's ID headers to an answer: a request ID on every answer, and
 * an observability ID only when given, as API v2 sets one only on the
 * submission's answer.
 */
function withIds(
  answer: Response,
  requestId: string,
  observabilityId?: string,
): Response {
  answer.headers.set("X-PolicyEngine-Request-Id", requestId);
  if (observabilityId !== undefined) {
    answer.headers.set("X-PolicyEngine-Observability-Id", observabilityId);
  }
  return answer;
}

/**
 * Times requests out on the fake clock: fetchFromServer's
 * AbortSignal.timeout otherwise runs on real time, which fake timers don't
 * control.
 */
function timeOutRequestsOnTheFakeClock(): void {
  vi.spyOn(AbortSignal, "timeout").mockImplementation((timeoutMilliseconds) => {
    const timeoutController = new AbortController();
    setTimeout(
      () =>
        timeoutController.abort(
          new DOMException("The operation timed out.", "TimeoutError"),
        ),
      timeoutMilliseconds,
    );
    return timeoutController.signal;
  });
}

function submittedAnswer(status: CalculationStatus): Response {
  return jsonAnswer(
    {
      status: "ok",
      message: null,
      result: {
        item: {
          calculation_id: CALCULATION_ID,
          status,
          country_id: "us",
          household_id: null,
          policy_id: null,
          dynamic_id: null,
          year: 2026,
        },
      },
    },
    202,
  );
}

function calculationAnswer(status: CalculationStatus): Response {
  return jsonAnswer({
    status: "ok",
    message: null,
    result: {
      item: {
        calculation_id: CALCULATION_ID,
        country_id: "us",
        household_id: null,
        policy_id: null,
        dynamic_id: null,
        year: 2026,
        catalog_version_id: "0b9d7c55-6e1f-4a2b-8c3d-4e5f6a7b8c9d",
        country_package_version: "1.500.0",
        policyengine_version: "3.4.0",
        status,
        created_at: "2026-11-28T12:00:00Z",
        started_at: status === "pending" ? null : "2026-11-28T12:00:01Z",
        completed_at: status === "succeeded" ? "2026-11-28T12:00:05Z" : null,
        result:
          status === "succeeded"
            ? {
                household: CALCULATED_HOUSEHOLD,
                warnings: [],
                spm_config: null,
                spm_provenance: null,
              }
            : null,
        error: null,
      },
    },
  });
}

/**
 * A fake back end whose API v2 household calculation goes through `statuses`:
 * the submission's answer gives the first, each read the next, and the
 * last repeats. The submission's answer carries submissionIdsOf(its
 * country); each read's carries the request ID `read-<n>` and no
 * observability ID, as API v2's do. The submission answers after
 * `submissionAnswerAfterMilliseconds` (for its country, when that is a
 * function); aborting it rejects it, as fetch does. Other routes answer
 * OTHER_ROUTE_ANSWER.
 */
function publicApiCalculating(
  statuses: readonly CalculationStatus[],
  submissionAnswerAfterMilliseconds: number | ((country: string) => number) = 0,
): typeof fetch {
  let readCount = 0;
  return (input, init) => {
    const url = String(input);
    if (url === SUBMISSION_URL && init?.method === "POST") {
      const country = String(JSON.parse(String(init.body)).country_id);
      const submissionIds = submissionIdsOf(country);
      return new Promise<Response>((resolve, reject) => {
        const answerTimer = setTimeout(
          () =>
            resolve(
              withIds(
                submittedAnswer(statuses[0]),
                submissionIds.requestId,
                submissionIds.observabilityId,
              ),
            ),
          typeof submissionAnswerAfterMilliseconds === "number"
            ? submissionAnswerAfterMilliseconds
            : submissionAnswerAfterMilliseconds(country),
        );
        init.signal?.addEventListener(
          "abort",
          () => {
            clearTimeout(answerTimer);
            reject(new DOMException("The request was aborted.", "AbortError"));
          },
          { once: true },
        );
      });
    }
    if (url === CALCULATION_URL && init?.method === "GET") {
      readCount += 1;
      const status = statuses[Math.min(readCount, statuses.length - 1)];
      return Promise.resolve(
        withIds(calculationAnswer(status), `read-${readCount}`),
      );
    }
    return Promise.resolve(jsonAnswer(OTHER_ROUTE_ANSWER));
  };
}

function jsonAnswer(body: unknown, statusCode = 200): Response {
  return new Response(JSON.stringify(body), {
    status: statusCode,
    headers: { "Content-Type": "application/json" },
  });
}

/** One item of API v2's list of countries, with the versions given. */
function countryItem(countryId: string, currentVersions: unknown) {
  return {
    id: countryId,
    household_enabled: true,
    society_wide_enabled: true,
    current_versions: currentVersions,
  };
}

/** API v2's answer to GET /v2/countries, listing `items`. */
function countriesListAnswer(items: readonly unknown[]): Response {
  return jsonAnswer({ status: "ok", message: null, result: { items } });
}

function dashboardRequest(
  path: string,
  {
    method = "GET",
    origin,
    referer,
    body,
    contentType = "application/json",
    fetchSite,
    authorization,
    signal,
  }: {
    method?: string;
    origin?: string;
    referer?: string;
    body?: unknown;
    contentType?: string;
    fetchSite?: string;
    authorization?: string;
    signal?: AbortSignal;
  } = {},
): Request {
  const headers = new Headers({
    host: "www.policyengine.org",
    "x-real-ip": BROWSER_ADDRESS,
  });
  if (authorization !== undefined) {
    headers.set("authorization", authorization);
  }
  if (origin !== undefined) {
    headers.set("origin", origin);
  }
  if (referer !== undefined) {
    headers.set("referer", referer);
  }
  if (fetchSite !== undefined) {
    headers.set("sec-fetch-site", fetchSite);
  }
  if (body !== undefined) {
    headers.set("content-type", contentType);
  }
  return new Request(`${SITE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
}

function metadataContext(country: string) {
  return { params: Promise.resolve({ country }) };
}

/** Asks the website for `pathAndQuery`, such as "parameters/children?country_id=us". */
function readCatalog(
  pathAndQuery: string,
  requestOptions: Parameters<typeof dashboardRequest>[1] = {},
): Promise<Response> {
  const [path] = pathAndQuery.split("?");
  return catalogRoute.GET(
    dashboardRequest(`/api/metadata/v2/${pathAndQuery}`, requestOptions),
    { params: Promise.resolve({ path: path.split("/") }) },
  );
}

/** A query naming `count` parameters, as `name=parameter_1&name=parameter_2`. */
function parameterNames(count: number): string {
  return Array.from(
    { length: count },
    (_unused, index) => `name=parameter_${index + 1}`,
  ).join("&");
}

function publicApiCall(callIndex = 0) {
  expect(fetchMock.mock.calls.length).toBeGreaterThan(callIndex);
  const [input, init] = fetchMock.mock.calls[callIndex];
  return {
    url: String(input),
    method: init?.method,
    headers: new Headers(init?.headers),
    body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  // The submission's answer already says the calculation succeeded, so the
  // helper reads it at once and tests that don't fake timers never wait.
  fetchMock.mockImplementation(publicApiCalculating(["succeeded"]));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("POLICYENGINE_API_URL", STAGING_PUBLIC_API_URL);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/household/calculate", () => {
  test("given a household then it submits it to API v2's household calculations, reads the calculation until it succeeds and answers as /calculate did", async () => {
    // Given
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      publicApiCalculating(["pending", "running", "succeeded"]),
    );

    // When
    const responsePromise = householdCalculateRoute.POST(
      dashboardRequest("/api/household/calculate", {
        method: "POST",
        body: { country: "us", household: HOUSEHOLD },
      }),
    );
    await vi.advanceTimersByTimeAsync(
      2 * HOUSEHOLD_CALCULATION_EARLY_POLL_INTERVAL_MILLISECONDS,
    );
    const response = await responsePromise;

    // Then
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(CALCULATION_ANSWER);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-policyengine-request-id")).toBe(
      submissionIdsOf("us").requestId,
    );
    expect(response.headers.get("x-policyengine-observability-id")).toBe(
      submissionIdsOf("us").observabilityId,
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(publicApiCall(0)).toMatchObject({
      url: SUBMISSION_URL,
      method: "POST",
      body: {
        country_id: "us",
        year: HOUSEHOLD_YEAR,
        household: HOUSEHOLD_AS_SENT,
      },
    });
    for (const readIndex of [1, 2]) {
      expect(publicApiCall(readIndex)).toMatchObject({
        url: CALCULATION_URL,
        method: "GET",
      });
    }
  });

  test("given a policy then API v2 calculates the household under it", async () => {
    // When
    const response = await householdCalculateRoute.POST(
      dashboardRequest("/api/household/calculate", {
        method: "POST",
        body: {
          country: "us",
          household: HOUSEHOLD,
          policy: REFORM_PARAMETERS,
        },
      }),
    );

    // Then
    expect(response.status).toBe(200);
    expect(publicApiCall(0).body).toEqual({
      country_id: "us",
      year: HOUSEHOLD_YEAR,
      household: HOUSEHOLD_AS_SENT,
      policy: REFORM_PARAMETERS,
    });
  });

  test("given an empty policy then the household is calculated under current law, with no policy sent", async () => {
    // When
    await householdCalculateRoute.POST(
      dashboardRequest("/api/household/calculate", {
        method: "POST",
        body: { country: "uk", household: HOUSEHOLD, policy: {} },
      }),
    );

    // Then
    expect(publicApiCall(0).body).toEqual({
      country_id: "uk",
      year: HOUSEHOLD_YEAR,
      household: HOUSEHOLD_AS_SENT,
    });
  });

  test("given a household whose values name several years then it answers 400 without calling API v2", async () => {
    // Given
    const householdOverTwoYears = {
      people: { you: { age: { 2025: 40, 2026: 41 } } },
      households: { your_household: { members: ["you"] } },
    };

    // When
    const response = await householdCalculateRoute.POST(
      dashboardRequest("/api/household/calculate", {
        method: "POST",
        body: { country: "us", household: householdOverTwoYears },
      }),
    );

    // Then
    expect(response.status).toBe(400);
    const answer = await response.json();
    expect(answer).toMatchObject({ status: "error", result: null });
    expect(answer.message).toContain("several years");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("given a browser request then API v2 gets the calculation as the website server's own request, without the browser's token or address", async () => {
    // When
    await householdCalculateRoute.POST(
      dashboardRequest("/api/household/calculate", {
        method: "POST",
        body: { country: "us", household: HOUSEHOLD },
        authorization: "Bearer browser-user-token",
      }),
    );

    // Then
    const submission = publicApiCall(0);
    expect(submission.headers.get("user-agent")).toBe("policyengine-website");
    expect(submission.headers.get("authorization")).toBeNull();
    expect(
      submission.headers.get("policyengine-user-authorization"),
    ).toBeNull();
    expect(submission.headers.get("x-forwarded-for")).toBeNull();
  });

  test.each([
    ["an unknown country", { country: "fr", household: HOUSEHOLD }],
    ["no household", { country: "us" }],
    ["an unknown field", { country: "us", household: HOUSEHOLD, spm: {} }],
    [
      "a policy that is not an object",
      { country: "us", household: HOUSEHOLD, policy: [] },
    ],
  ])(
    "given %s then it answers 400 without calling the Public API",
    async (_label, body) => {
      // When
      const response = await householdCalculateRoute.POST(
        dashboardRequest("/api/household/calculate", { method: "POST", body }),
      );

      // Then
      expect(response.status).toBe(400);
      expect((await response.json()).status).toBe("error");
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  test("given a body sent as another JSON media type then it is accepted", async () => {
    // When
    const response = await householdCalculateRoute.POST(
      dashboardRequest("/api/household/calculate", {
        method: "POST",
        body: { country: "us", household: HOUSEHOLD },
        contentType: "application/vnd.policyengine+json; charset=utf-8",
      }),
    );

    // Then
    expect(response.status).toBe(200);
  });

  test("given a body that is not sent as application/json then it answers 415 without calling the Public API", async () => {
    // When
    const response = await householdCalculateRoute.POST(
      dashboardRequest("/api/household/calculate", {
        method: "POST",
        body: { country: "us", household: HOUSEHOLD },
        contentType: "text/plain",
      }),
    );

    // Then
    expect(response.status).toBe(415);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("given a page on another site then it answers 403 without calling the Public API", async () => {
    // When
    const response = await householdCalculateRoute.POST(
      dashboardRequest("/api/household/calculate", {
        method: "POST",
        origin: OTHER_SITE_ORIGIN,
        body: { country: "us", household: HOUSEHOLD },
      }),
    );

    // Then
    expect(response.status).toBe(403);
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test.each([
    ["a dashboard's own Vercel host", DASHBOARD_HOST_ORIGIN],
    ["a PolicyEngine team preview", TEAM_PREVIEW_ORIGIN],
    ["local development", LOCAL_DASHBOARD_ORIGIN],
  ])("given %s then the answer allows that origin", async (_label, origin) => {
    // When
    const response = await householdCalculateRoute.POST(
      dashboardRequest("/api/household/calculate", {
        method: "POST",
        origin,
        body: { country: "us", household: HOUSEHOLD },
      }),
    );

    // Then
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(origin);
    expect(response.headers.get("vary")).toBe("Origin");
  });

  test("given a page on www.policyengine.org itself then it answers without CORS headers", async () => {
    // When
    const response = await householdCalculateRoute.POST(
      dashboardRequest("/api/household/calculate", {
        method: "POST",
        origin: SITE_URL,
        body: { country: "us", household: HOUSEHOLD },
      }),
    );

    // Then
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
  });

  test("given a preflight from a dashboard's own host then it allows the dashboard API's headers", async () => {
    // When
    const response = householdCalculateRoute.OPTIONS(
      dashboardRequest("/api/household/calculate", {
        method: "OPTIONS",
        origin: DASHBOARD_HOST_ORIGIN,
      }),
    );

    // Then
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(
      DASHBOARD_HOST_ORIGIN,
    );
    expect(response.headers.get("access-control-allow-headers")).toBe(
      "Content-Type, Authorization, PolicyEngine-Unauthenticated-User",
    );
  });

  test("given a preflight from another site then it answers 403", async () => {
    // When
    const response = householdCalculateRoute.OPTIONS(
      dashboardRequest("/api/household/calculate", {
        method: "OPTIONS",
        origin: OTHER_SITE_ORIGIN,
      }),
    );

    // Then
    expect(response.status).toBe(403);
  });

  test("given two calculations at once then each answer carries the IDs of its own submission's answer", async () => {
    // Given
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      publicApiCalculating(["succeeded"], (country) =>
        country === "us" ? 2_000 : 1_000,
      ),
    );

    // When
    const answers = Promise.all(
      ["us", "uk"].map((country) =>
        householdCalculateRoute.POST(
          dashboardRequest("/api/household/calculate", {
            method: "POST",
            body: { country, household: HOUSEHOLD },
          }),
        ),
      ),
    );
    await vi.advanceTimersByTimeAsync(2_000);
    const [usAnswer, ukAnswer] = await answers;

    // Then
    for (const [answer, country] of [
      [usAnswer, "us"],
      [ukAnswer, "uk"],
    ] as const) {
      expect(answer.status).toBe(200);
      expect(answer.headers.get("x-policyengine-request-id")).toBe(
        submissionIdsOf(country).requestId,
      );
      expect(answer.headers.get("x-policyengine-observability-id")).toBe(
        submissionIdsOf(country).observabilityId,
      );
    }
  });

  test("given API v2 takes minutes to accept the calculation, longer than the forwarder's usual 30 s, then the route still answers with the calculated household", async () => {
    // Given
    vi.useFakeTimers();
    timeOutRequestsOnTheFakeClock();
    fetchMock.mockImplementation(
      publicApiCalculating(["succeeded"], SLOW_SUBMISSION_MILLISECONDS),
    );

    // When
    const responsePromise = householdCalculateRoute.POST(
      dashboardRequest("/api/household/calculate", {
        method: "POST",
        body: { country: "us", household: HOUSEHOLD },
      }),
    );
    await vi.advanceTimersByTimeAsync(SLOW_SUBMISSION_MILLISECONDS);
    const response = await responsePromise;

    // Then
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(CALCULATION_ANSWER);
  });

  test("given the calculation has not finished within the helper's time limit then the household calculation answers 504", async () => {
    // Given
    vi.useFakeTimers();
    fetchMock.mockImplementation(publicApiCalculating(["pending"]));
    let hasAnswered = false;

    // When
    const responsePromise = householdCalculateRoute
      .POST(
        dashboardRequest("/api/household/calculate", {
          method: "POST",
          body: { country: "us", household: HOUSEHOLD },
        }),
      )
      .then((response) => {
        hasAnswered = true;
        return response;
      });
    await vi.advanceTimersByTimeAsync(
      HOUSEHOLD_CALCULATION_TIME_LIMIT_MILLISECONDS - 1,
    );
    const answeredBeforeTheLimit = hasAnswered;
    await vi.advanceTimersByTimeAsync(1);
    const response = await responsePromise;

    // Then
    expect(answeredBeforeTheLimit).toBe(false);
    expect(response.status).toBe(504);
    expect(await response.json()).toEqual({
      status: "error",
      message: "The household calculation did not finish in time.",
      result: null,
    });
  });

  test("given the browser goes away while the calculation runs then the route stops reading it", async () => {
    // Given
    vi.useFakeTimers();
    fetchMock.mockImplementation(publicApiCalculating(["pending"]));
    const browserConnection = new AbortController();

    // When
    const responsePromise = householdCalculateRoute.POST(
      dashboardRequest("/api/household/calculate", {
        method: "POST",
        body: { country: "us", household: HOUSEHOLD },
        signal: browserConnection.signal,
      }),
    );
    await vi.advanceTimersByTimeAsync(
      HOUSEHOLD_CALCULATION_EARLY_POLL_INTERVAL_MILLISECONDS,
    );
    const requestsBeforeLeaving = fetchMock.mock.calls.length;
    browserConnection.abort();
    await vi.advanceTimersByTimeAsync(
      10 * HOUSEHOLD_CALCULATION_POLL_INTERVAL_MILLISECONDS,
    );
    const response = await responsePromise;

    // Then: the submission and the first read went out before the browser
    // left, and nothing after.
    expect(requestsBeforeLeaving).toBe(2);
    expect(publicApiCall(1)).toMatchObject({
      url: CALCULATION_URL,
      method: "GET",
    });
    expect(fetchMock).toHaveBeenCalledTimes(requestsBeforeLeaving);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      status: "error",
      message: "The browser closed the request.",
      result: null,
    });
  });

  test("given the helper's time limit then the function may run long enough to calculate and stream the answer, within the Pro plan's maximum", () => {
    // Then
    expect(householdCalculateRoute.maxDuration * 1000).toBeGreaterThanOrEqual(
      HOUSEHOLD_CALCULATION_TIME_LIMIT_MILLISECONDS +
        LONGEST_CALL_AFTER_TIME_LIMIT_MILLISECONDS +
        BODY_TRANSFER_MILLISECONDS,
    );
    expect(householdCalculateRoute.maxDuration).toBeLessThanOrEqual(
      VERCEL_PRO_MAXIMUM_DURATION_SECONDS,
    );
  });
});

describe("the older dashboard API requests", () => {
  test("given POST /api/policies, which stored an API v1 policy, then the website has no route for it", () => {
    // Then
    expect(existsSync(OLDER_POLICIES_ROUTE_FILE)).toBe(false);
  });

  test.each([
    [
      "an older comparison of two API v1 policies",
      "country=us&policy=12&baseline=2&region=us&year=2026",
      "Unknown query parameters: policy, baseline, region, year.",
    ],
    [
      "a run's read that also names a policy",
      `${COMPARISON_READ_QUERY}&policy=12`,
      "Unknown query parameters: policy.",
    ],
  ])(
    "given %s then GET /api/economy/compare answers 400 without calling the back end",
    async (_label, query, message) => {
      // When
      const response = await economyCompareRoute.GET(
        dashboardRequest(`/api/economy/compare?${query}`),
      );

      // Then
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        status: "error",
        message,
        result: null,
      });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
});

describe("GET /api/economy/compare", () => {
  test("given another site's page loading it as an image or script, which sends no Origin, then it answers 403 without calling API v2", async () => {
    // When
    const response = await economyCompareRoute.GET(
      dashboardRequest(`/api/economy/compare?${COMPARISON_READ_QUERY}`, {
        fetchSite: "cross-site",
      }),
    );

    // Then
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("GET /api/metadata/{country}", () => {
  test.each([
    ["uk", UK_VERSIONS],
    ["us", US_VERSIONS],
  ])(
    "given %s then it answers with the versions API v2's list of countries gives it, which browsers keep for an hour",
    async (country, currentVersions) => {
      // Given
      fetchMock.mockResolvedValue(
        withIds(
          countriesListAnswer([
            countryItem("uk", UK_VERSIONS),
            countryItem("us", US_VERSIONS),
          ]),
          "countries-read",
        ),
      );

      // When
      const response = await metadataRoute.GET(
        dashboardRequest(`/api/metadata/${country}`),
        metadataContext(country),
      );

      // Then
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("max-age=3600");
      expect(response.headers.get("x-policyengine-request-id")).toBe(
        "countries-read",
      );
      const answerText = await response.text();
      expect(JSON.parse(answerText)).toEqual({
        status: "ok",
        message: null,
        result: {
          version: currentVersions.country_package_version,
          policyengine_version: currentVersions.policyengine_version,
        },
      });
      expect(answerText.length).toBeLessThan(1024);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(publicApiCall()).toMatchObject({
        url: COUNTRIES_URL,
        method: "GET",
      });
    },
  );

  test.each<[string, () => Response]>([
    [
      "a list without the country",
      () => countriesListAnswer([countryItem("uk", UK_VERSIONS)]),
    ],
    [
      "the country without its country package version",
      () =>
        countriesListAnswer([
          countryItem("us", { policyengine_version: "3.4.0" }),
        ]),
    ],
    [
      "the country without its .py version",
      () =>
        countriesListAnswer([
          countryItem("us", { country_package_version: "1.500.0" }),
        ]),
    ],
    [
      "an answer that isn't JSON",
      () =>
        new Response("<html>Service</html>", {
          status: 200,
          headers: { "Content-Type": "text/html" },
        }),
    ],
    [
      "JSON that isn't a list of countries",
      () => jsonAnswer({ status: "ok", message: null, result: {} }),
    ],
  ])(
    "given API v2 answers 200 with %s then it answers 502 that API v2's answer could not be read",
    async (_label, answer) => {
      // Given
      fetchMock.mockResolvedValue(answer());

      // When
      const response = await metadataRoute.GET(
        dashboardRequest("/api/metadata/us"),
        metadataContext("us"),
      );

      // Then
      expect(response.status).toBe(502);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({
        status: "error",
        message: "API v2's answer could not be read.",
        result: null,
      });
    },
  );

  test("given API v2 refuses the list of countries then its status, body and Retry-After reach the caller, uncached", async () => {
    // Given
    const refusal = {
      status: "error",
      message: "The v2 database is not configured or cannot be reached.",
      result: null,
    };
    const refusalAnswer = jsonAnswer(refusal, 503);
    refusalAnswer.headers.set("Retry-After", "30");
    fetchMock.mockResolvedValue(refusalAnswer);

    // When
    const response = await metadataRoute.GET(
      dashboardRequest("/api/metadata/us"),
      metadataContext("us"),
    );

    // Then
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("30");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(refusal);
  });

  test("given a refusal that isn't API v2's JSON, such as a load balancer's 429, then its status and Retry-After reach the caller with the website's message", async () => {
    // Given
    fetchMock.mockResolvedValue(
      new Response("Too Many Requests", {
        status: 429,
        headers: { "Content-Type": "text/plain", "Retry-After": "60" },
      }),
    );

    // When
    const response = await metadataRoute.GET(
      dashboardRequest("/api/metadata/us"),
      metadataContext("us"),
    );

    // Then
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      status: "error",
      message: "API v2 answered HTTP 429.",
      result: null,
    });
  });

  test("given API v2 can't be reached then it answers 502", async () => {
    // Given
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    // When
    const response = await metadataRoute.GET(
      dashboardRequest("/api/metadata/us"),
      metadataContext("us"),
    );

    // Then
    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  test("given API v2 answers after 45 s, longer than the server's usual 30 s, then the versions still arrive", async () => {
    // Given
    const answerAfterMilliseconds = 45_000;
    vi.useFakeTimers();
    timeOutRequestsOnTheFakeClock();
    fetchMock.mockImplementation(
      (_input, init) =>
        new Promise<Response>((resolve, reject) => {
          const answerTimer = setTimeout(
            () =>
              resolve(countriesListAnswer([countryItem("us", US_VERSIONS)])),
            answerAfterMilliseconds,
          );
          init?.signal?.addEventListener(
            "abort",
            () => {
              clearTimeout(answerTimer);
              reject(init.signal?.reason);
            },
            { once: true },
          );
        }),
    );

    // When
    const responsePromise = metadataRoute.GET(
      dashboardRequest("/api/metadata/us"),
      metadataContext("us"),
    );
    await vi.advanceTimersByTimeAsync(answerAfterMilliseconds);
    const response = await responsePromise;

    // Then
    expect(response.status).toBe(200);
    expect((await response.json()).result).toEqual({
      version: US_VERSIONS.country_package_version,
      policyengine_version: US_VERSIONS.policyengine_version,
    });
  });

  test("given API v2's answer hasn't fully arrived after 60 s then it answers 504", async () => {
    // Given
    vi.useFakeTimers();
    timeOutRequestsOnTheFakeClock();
    fetchMock.mockImplementation((_input, init) => {
      // The headers arrive at once; the body never finishes, until the
      // request's time limit stops it.
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"status": "ok"'));
          init?.signal?.addEventListener(
            "abort",
            () => controller.error(init.signal?.reason),
            { once: true },
          );
        },
      });
      return Promise.resolve(
        new Response(body, {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    });
    let hasAnswered = false;

    // When
    const responsePromise = metadataRoute
      .GET(dashboardRequest("/api/metadata/us"), metadataContext("us"))
      .finally(() => {
        hasAnswered = true;
      });
    await vi.advanceTimersByTimeAsync(59_000);
    const answeredBeforeTheLimit = hasAnswered;
    await vi.advanceTimersByTimeAsync(1_000);
    const response = await responsePromise;

    // Then
    expect(answeredBeforeTheLimit).toBe(false);
    expect(response.status).toBe(504);
  });

  test("given a HEAD request, which the rate limit doesn't count, then it answers 405 without calling API v2", () => {
    // Given
    const routeModule: { HEAD?: () => Response } = metadataRoute;

    // When
    const response = routeModule.HEAD?.();

    // Then
    expect(response?.status).toBe(405);
    expect(response?.headers.get("allow")).toBe("GET, OPTIONS");
    expect(response?.headers.get("cache-control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("given an unknown country then it answers 404 without calling API v2", async () => {
    // When
    const response = await metadataRoute.GET(
      dashboardRequest("/api/metadata/xx"),
      metadataContext("xx"),
    );

    // Then
    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("GET /api/metadata/v2/{path}", () => {
  test.each([
    "model-catalog/variables?country_id=us",
    "model-catalog/dynamic-parameters?country_id=uk",
    "parameters/search-file?country_id=us",
    "parameters/children?country_id=us&parent_path=gov.irs.credits",
    "parameters/children?country_id=uk&parent_path=gov&offset=500&limit=500",
    "model-catalog/parameters?country_id=us&name=gov.usda.snap.max_allotment.main.CONTIGUOUS_US.1&name=gov.irs.credits.ctc.amount.base%5B0%5D.amount",
  ])(
    "given %s then it answers API v2's answer unchanged, kept for an hour by browsers and the CDN",
    async (pathAndQuery) => {
      // Given
      const apiV2Answer = {
        status: "ok",
        message: null,
        result: { policyengine_version: "6.25.2", items: [], has_more: false },
      };
      fetchMock.mockResolvedValue(jsonAnswer(apiV2Answer));

      // When
      const response = await readCatalog(pathAndQuery);

      // Then
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(apiV2Answer);
      expect(response.headers.get("cache-control")).toBe(
        "max-age=3600, s-maxage=3600",
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(publicApiCall()).toMatchObject({
        url: `${STAGING_PUBLIC_API_URL}/v2/${pathAndQuery}`,
        method: "GET",
      });
    },
  );

  test.each([
    ["the whole catalog's address", "model-catalog"],
    ["a read of saved records", "user-reports"],
    ["a list that API v2 also has", "parameters"],
    ["a longer path than a read's", "parameters/children/gov"],
    ["a path in other letters", "Parameters/Children"],
    ["a path that steps up", "model-catalog/../me"],
  ])(
    "given %s then it answers 404 without calling API v2",
    async (_label, path) => {
      // When
      const response = await readCatalog(`${path}?country_id=us`);

      // Then
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        status: "error",
        message: expect.any(String),
        result: null,
      });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  test.each([
    ["no country", "model-catalog/variables"],
    ["another country", "model-catalog/variables?country_id=ca"],
    ["two countries", "model-catalog/variables?country_id=us&country_id=uk"],
    [
      "a .py version",
      "model-catalog/variables?country_id=us&policyengine_version=6.25.2",
    ],
    [
      "a query parameter of another read",
      "parameters/search-file?country_id=us&parent_path=gov",
    ],
    [
      "API v2's filter for a reform's parameters",
      "parameters/children?country_id=us&parent_path=gov&reform_changeable=true",
    ],
    ["no parameter names", "model-catalog/parameters?country_id=us"],
    [
      "101 parameter names",
      `model-catalog/parameters?country_id=us&${parameterNames(101)}`,
    ],
  ])(
    "given %s then it answers 400 without calling API v2",
    async (_label, pathAndQuery) => {
      // When
      const response = await readCatalog(pathAndQuery);

      // Then
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        status: "error",
        message: expect.any(String),
        result: null,
      });
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  test("given 100 parameter names then it asks API v2 for all of them", async () => {
    // Given
    const pathAndQuery = `model-catalog/parameters?country_id=us&${parameterNames(100)}`;

    // When
    const response = await readCatalog(pathAndQuery);

    // Then
    expect(response.status).toBe(200);
    expect(publicApiCall().url).toBe(
      `${STAGING_PUBLIC_API_URL}/v2/${pathAndQuery}`,
    );
  });

  test("given a mistake that only API v2 checks then its 422 is passed on and not kept", async () => {
    // Given
    const apiV2Refusal = { status: "error", message: "Invalid API v2 request" };
    fetchMock.mockResolvedValue(jsonAnswer(apiV2Refusal, 422));

    // When
    const response = await readCatalog(
      "parameters/children?country_id=us&parent_path=gov&limit=501",
    );

    // Then
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual(apiV2Refusal);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  test("given a dashboard on its own host then its page may read the answer, which varies by origin", async () => {
    // When
    const response = await readCatalog(
      "model-catalog/variables?country_id=us",
      { origin: DASHBOARD_HOST_ORIGIN },
    );

    // Then
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(
      DASHBOARD_HOST_ORIGIN,
    );
    expect(response.headers.get("vary")).toContain("Origin");
  });

  test("given another site's page then it answers 403 without calling API v2", async () => {
    // When
    const response = await readCatalog(
      "model-catalog/variables?country_id=us",
      { origin: OTHER_SITE_ORIGIN },
    );

    // Then
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("given a HEAD request, which the rate limit doesn't count, then it answers 405 without calling API v2", () => {
    // When
    const response = catalogRoute.HEAD();

    // Then
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET, OPTIONS");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("given a dashboard's preflight then it allows the page's GET", () => {
    // When
    const response = catalogRoute.OPTIONS(
      dashboardRequest("/api/metadata/v2/parameters/children", {
        method: "OPTIONS",
        origin: DASHBOARD_HOST_ORIGIN,
      }),
    );

    // Then
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(
      DASHBOARD_HOST_ORIGIN,
    );
    expect(response.headers.get("access-control-allow-methods")).toContain(
      "GET",
    );
  });
});

describe("the dashboard API's server credential", () => {
  test("given the website's Auth0 client is configured then the Public API receives its token", async () => {
    // Given
    vi.stubEnv("POLICYENGINE_API_AUTH0_DOMAIN", "auth.example.test");
    vi.stubEnv(
      "POLICYENGINE_API_AUTH0_AUDIENCE",
      "https://staging-api.example.test/",
    );
    vi.stubEnv("POLICYENGINE_API_AUTH0_CLIENT_ID", "website-client-id");
    vi.stubEnv("POLICYENGINE_API_AUTH0_CLIENT_SECRET", "website-client-secret");
    const publicApi = publicApiCalculating(["succeeded"]);
    fetchMock.mockImplementation(async (input, init) =>
      String(input) === "https://auth.example.test/oauth/token"
        ? jsonAnswer({
            access_token: "website-server-token",
            expires_in: 86_400,
          })
        : publicApi(input, init),
    );

    // When
    const response = await householdCalculateRoute.POST(
      dashboardRequest("/api/household/calculate", {
        method: "POST",
        body: { country: "us", household: HOUSEHOLD },
      }),
    );

    // Then
    expect(response.status).toBe(200);
    const calculationCalls = fetchMock.mock.calls.flatMap(([input], index) =>
      String(input).startsWith(SUBMISSION_URL) ? [index] : [],
    );
    expect(calculationCalls).toHaveLength(2);
    for (const callIndex of calculationCalls) {
      expect(publicApiCall(callIndex).headers.get("authorization")).toBe(
        "Bearer website-server-token",
      );
    }
    expect(await response.text()).not.toContain("website-server-token");
  });

  test("given a preview deployment without POLICYENGINE_API_URL then it refuses rather than calling the production Public API", async () => {
    // Given
    vi.stubEnv("POLICYENGINE_API_URL", "");

    // When
    const response = await metadataRoute.GET(
      dashboardRequest("/api/metadata/us"),
      metadataContext("us"),
    );

    // Then
    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("the dashboard's name", () => {
  const DASHBOARD_PAGE = `${SITE_URL}/us/keep-your-pay-act`;

  test.each<[string, () => Promise<Response>]>([
    [
      "/api/household/calculate",
      () =>
        householdCalculateRoute.POST(
          dashboardRequest("/api/household/calculate", {
            method: "POST",
            referer: DASHBOARD_PAGE,
            body: { country: "us", household: HOUSEHOLD },
          }),
        ),
    ],
    [
      "/api/economy/compare",
      () =>
        economyCompareRoute.GET(
          dashboardRequest(`/api/economy/compare?${COMPARISON_READ_QUERY}`, {
            referer: DASHBOARD_PAGE,
          }),
        ),
    ],
    [
      "/api/metadata/us",
      () =>
        metadataRoute.GET(
          dashboardRequest("/api/metadata/us", { referer: DASHBOARD_PAGE }),
          metadataContext("us"),
        ),
    ],
    [
      "/api/metadata/v2/parameters/children",
      () =>
        readCatalog("parameters/children?country_id=us&parent_path=gov", {
          referer: DASHBOARD_PAGE,
        }),
    ],
  ])(
    "given a dashboard's page calls %s then every request to the back end names the dashboard",
    async (_route, callRoute) => {
      // When
      await callRoute();

      // Then
      expect(fetchMock).toHaveBeenCalled();
      for (const callIndex of fetchMock.mock.calls.keys()) {
        expect(
          publicApiCall(callIndex).headers.get("policyengine-dashboard"),
        ).toBe("keep-your-pay-act");
      }
    },
  );

  test("given a page that is no dashboard then the request names none", async () => {
    // When
    await metadataRoute.GET(
      dashboardRequest("/api/metadata/us", {
        referer: `${SITE_URL}/us/research`,
      }),
      metadataContext("us"),
    );

    // Then
    expect(publicApiCall().headers.has("policyengine-dashboard")).toBe(false);
  });
});

describe("dashboard API origins", () => {
  test("given the zone routes then every dashboard *.vercel.app host is allowed and an unlisted host is not", () => {
    // Then
    expect(DASHBOARD_VERCEL_HOSTS.size).toBeGreaterThan(50);
    for (const host of DASHBOARD_VERCEL_HOSTS) {
      expect(host).toMatch(/\.vercel\.app$/);
      expect(isAllowedDashboardOrigin(new URL(`https://${host}`))).toBe(true);
    }
    expect(
      isAllowedDashboardOrigin(new URL("https://someone-else.vercel.app")),
    ).toBe(false);
    expect(
      isAllowedDashboardOrigin(
        new URL("https://policyengine--another-app.modal.run"),
      ),
    ).toBe(false);
  });

  // The production hosts of phase 4.1 dashboards whose pages call the
  // dashboard API once their phase 4.1 changes ship, and that the zone
  // routes' *.vercel.app hosts don't cover, with the repository each serves.
  test.each([
    ["montana-flat-tax-dashboard", "montana-flat-tax-dashboard.vercel.app"],
    ["nc-stein-2027-tax-proposals", "nc-governor-tax-proposals.vercel.app"],
    [
      "nc-stein-2027-tax-proposals",
      "policyengine-nc-stein-2027-tax-prop.vercel.app",
    ],
    ["policyengine-model", "policyengine-model-phi.vercel.app"],
    [
      "state-legislative-tracker",
      "policyengine--state-legislative-tracker.modal.run",
    ],
  ])(
    "given %s's production host %s then its pages may call the dashboard API",
    async (_repository, host) => {
      // Given
      const dashboardOrigin = `https://${host}`;

      // When
      const response = await householdCalculateRoute.POST(
        dashboardRequest("/api/household/calculate", {
          method: "POST",
          origin: dashboardOrigin,
          body: { country: "us", household: HOUSEHOLD },
        }),
      );

      // Then
      expect(isAllowedDashboardOrigin(new URL(dashboardOrigin))).toBe(true);
      expect(response.status).toBe(200);
      expect(response.headers.get("access-control-allow-origin")).toBe(
        dashboardOrigin,
      );
    },
  );

  // Dashboards with their own Vercel host whose pages don't call the
  // dashboard API, so they get no entry of their own: aspen-eitc-ctc's
  // production build calls its Modal backend while its Vercel project sets
  // NEXT_PUBLIC_HOUSEHOLD_API_URL. A later zone route may still allow it.
  test.each([["aspen-eitc-ctc", "https://aspen-eitc-ctc.vercel.app"]])(
    "given %s, whose pages don't call the dashboard API, then its host is not listed",
    (_repository, origin) => {
      // Then
      expect(OTHER_DASHBOARD_HOSTS.has(new URL(origin).hostname)).toBe(false);
    },
  );

  test.each([
    ["plain http", "http://policyengine-model-phi.vercel.app"],
    ["another port", "https://policyengine-model-phi.vercel.app:8443"],
    ["a subdomain", "https://preview.policyengine-model-phi.vercel.app"],
    ["a longer name", "https://policyengine-model-phi-copy.vercel.app"],
    [
      "another domain",
      "https://policyengine-model-phi.vercel.app.example.test",
    ],
    [
      "another Modal workspace",
      "https://someone-else--state-legislative-tracker.modal.run",
    ],
    [
      "the Modal app's development address",
      "https://policyengine--state-legislative-tracker-dev.modal.run",
    ],
    [
      "a Vercel name PolicyEngine doesn't hold",
      "https://policyengine-model.vercel.app",
    ],
    ["every PolicyEngine GitHub Pages site", "https://policyengine.github.io"],
  ])(
    "given %s instead of a dashboard's exact host then it answers 403",
    async (_label, origin) => {
      // When
      const response = await householdCalculateRoute.POST(
        dashboardRequest("/api/household/calculate", {
          method: "POST",
          origin,
          body: { country: "us", household: HOUSEHOLD },
        }),
      );

      // Then
      expect(isAllowedDashboardOrigin(new URL(origin))).toBe(false);
      expect(response.status).toBe(403);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  test.each([
    "/api/household/calculate",
    "/api/economy/compare",
    "/api/metadata/us",
    "/api/metadata/v2/parameters/children",
  ])(
    "given %s then no website redirect or zone rewrite takes it",
    async (path) => {
      // When
      const resolved = await resolveRoute(path);

      // Then
      expect(resolved).toEqual({ hops: [], pathname: path, upstream: null });
    },
  );

  test.each([
    "/api/household/calculate",
    "/api/economy/compare",
    "/api/metadata/us",
    "/api/metadata/v2/parameters/children",
  ])(
    "given %s then the middleware's legacy-app redirect leaves it alone",
    (path) => {
      // When
      const redirectUrl = getLegacyAppRedirectUrl(`${SITE_URL}${path}`);

      // Then
      expect(redirectUrl).toBeNull();
    },
  );
});
