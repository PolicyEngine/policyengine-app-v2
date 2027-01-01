import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  PublicApiUnavailableError,
  createPublicApiForwarder,
  isForwardablePath,
  type PublicApiRequest,
} from "../src/forward";
import {
  BROWSER_ADDRESS,
  PREVIEW_ENVIRONMENT_WITHOUT_CREDENTIAL,
  PREVIEW_ENVIRONMENT_WITH_CREDENTIAL,
  SERVER_ACCESS_TOKEN,
  STAGING_PUBLIC_API_URL,
  START_TIME_MILLISECONDS,
  UNAUTHENTICATED_USER_ID,
  USER_ACCESS_TOKEN,
  createFakeSharedStore,
  isTokenRequest,
  jsonResponse,
  silentLogger,
  tokenResponse,
} from "./fixtures";

const CALCULATE_REQUEST: PublicApiRequest = {
  method: "POST",
  path: "/us/calculate",
  body: JSON.stringify({ household: {}, policy: {} }),
};

const METADATA_REQUEST: PublicApiRequest = {
  method: "GET",
  path: "/us/metadata",
};

const CALCULATION_RESULT = { status: "ok", message: null, result: {} };

interface ForwarderSetup {
  environment?: Record<string, string>;
  publicApiAnswer?: () => Response | Promise<Response>;
  tokenAnswer?: () => Response | Promise<Response>;
}

function forwarderWith({
  environment = PREVIEW_ENVIRONMENT_WITH_CREDENTIAL,
  publicApiAnswer = () => jsonResponse(CALCULATION_RESULT),
  tokenAnswer = () => tokenResponse(),
}: ForwarderSetup = {}) {
  const fetchImplementation = vi.fn(
    async (input: RequestInfo | URL, _init?: RequestInit) =>
      isTokenRequest(input) ? tokenAnswer() : publicApiAnswer(),
  );
  const forwarder = createPublicApiForwarder({
    environment,
    callerName: "policyengine-test-caller",
    sharedTokenStore: createFakeSharedStore(),
    clientAddress: () => BROWSER_ADDRESS,
    fetchImplementation,
    now: () => START_TIME_MILLISECONDS,
    logger: silentLogger,
  });
  const publicApiCalls = () =>
    fetchImplementation.mock.calls.filter(([input]) => !isTokenRequest(input));
  const onlyPublicApiCall = () => {
    const calls = publicApiCalls();
    expect(calls).toHaveLength(1);
    return calls[0];
  };
  return { forwarder, fetchImplementation, publicApiCalls, onlyPublicApiCall };
}

function browserRequest(headers: Record<string, string> = {}): Request {
  return new Request("https://www.example.test/api/household/calculate", {
    method: "POST",
    headers,
  });
}

function sentHeaders(call: [RequestInfo | URL, RequestInit?]): Headers {
  return new Headers(call[1]?.headers);
}

describe("createPublicApiForwarder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("given a configured credential then it sends the server token in Authorization", async () => {
    // Given
    const { forwarder, onlyPublicApiCall } = forwarderWith();

    // When
    await forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest(),
    });

    // Then
    expect(sentHeaders(onlyPublicApiCall()).get("authorization")).toBe(
      `Bearer ${SERVER_ACCESS_TOKEN}`,
    );
  });

  test("given a configured credential and a signed-in user then it moves the user's token to PolicyEngine-User-Authorization", async () => {
    // Given
    const { forwarder, onlyPublicApiCall } = forwarderWith();

    // When
    await forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest({
        Authorization: `Bearer ${USER_ACCESS_TOKEN}`,
      }),
    });

    // Then
    const headers = sentHeaders(onlyPublicApiCall());
    expect(headers.get("authorization")).toBe(`Bearer ${SERVER_ACCESS_TOKEN}`);
    expect(headers.get("policyengine-user-authorization")).toBe(
      `Bearer ${USER_ACCESS_TOKEN}`,
    );
  });

  test("given no credential configured then it forwards without one and leaves the user's token in Authorization", async () => {
    // Given
    const { forwarder, fetchImplementation, onlyPublicApiCall } = forwarderWith(
      {
        environment: PREVIEW_ENVIRONMENT_WITHOUT_CREDENTIAL,
      },
    );

    // When
    const response = await forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest({
        Authorization: `Bearer ${USER_ACCESS_TOKEN}`,
      }),
    });

    // Then
    expect(response.status).toBe(200);
    expect(fetchImplementation).toHaveBeenCalledTimes(1);
    const headers = sentHeaders(onlyPublicApiCall());
    expect(headers.get("authorization")).toBe(`Bearer ${USER_ACCESS_TOKEN}`);
    expect(headers.get("policyengine-user-authorization")).toBeNull();
  });

  test("given a browser request then it sends only the allowed headers: no cookies, Origin or a browser-supplied user header", async () => {
    // Given
    const { forwarder, onlyPublicApiCall } = forwarderWith();

    // When
    await forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest({
        Cookie: "appSession=secret-session",
        Origin: "https://www.example.test",
        Referer: "https://www.example.test/us/some-dashboard",
        "PolicyEngine-User-Authorization": "Bearer forged-user-token",
        "PolicyEngine-Unauthenticated-User": UNAUTHENTICATED_USER_ID,
        "X-Forwarded-For": "198.51.100.1",
      }),
    });

    // Then
    expect(Object.fromEntries(sentHeaders(onlyPublicApiCall()))).toEqual({
      accept: "application/json",
      authorization: `Bearer ${SERVER_ACCESS_TOKEN}`,
      "content-type": "application/json",
      "policyengine-unauthenticated-user": UNAUTHENTICATED_USER_ID,
      "user-agent": "policyengine-test-caller",
      "x-forwarded-for": BROWSER_ADDRESS,
    });
  });

  test("given the route names the dashboard then API v1 receives that name and never one the browser sent", async () => {
    // Given
    const named = forwarderWith();
    const unnamed = forwarderWith();
    const incomingRequest = browserRequest({
      "PolicyEngine-Dashboard": "forged-dashboard",
    });

    // When
    await named.forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest,
      dashboardName: "keep-your-pay-act",
    });
    await unnamed.forwarder.forward(CALCULATE_REQUEST, { incomingRequest });

    // Then
    expect(
      sentHeaders(named.onlyPublicApiCall()).get("policyengine-dashboard"),
    ).toBe("keep-your-pay-act");
    expect(
      sentHeaders(unnamed.onlyPublicApiCall()).has("policyengine-dashboard"),
    ).toBe(false);
  });

  test("given a request then it calls the configured Public API path and never follows redirects", async () => {
    // Given
    const { forwarder, onlyPublicApiCall } = forwarderWith();

    // When
    await forwarder.forward(
      {
        method: "GET",
        path: "/us/economy/12/over/2",
        query: new URLSearchParams({ region: "us", time_period: "2026" }),
      },
      { incomingRequest: browserRequest() },
    );

    // Then
    const [requestUrl, requestInit] = onlyPublicApiCall();
    expect(String(requestUrl)).toBe(
      `${STAGING_PUBLIC_API_URL}/us/economy/12/over/2?region=us&time_period=2026`,
    );
    expect(requestInit?.redirect).toBe("manual");
  });

  test("given a successful answer then it streams the body back with the route's Cache-Control and no upstream encoding headers", async () => {
    // Given
    const { forwarder } = forwarderWith({
      publicApiAnswer: () =>
        jsonResponse(CALCULATION_RESULT, 200, {
          "Content-Encoding": "gzip",
          "Content-Length": "123",
          "Set-Cookie": "upstream=1",
          ETag: '"metadata-version"',
        }),
    });

    // When
    const response = await forwarder.forward(METADATA_REQUEST, {
      incomingRequest: browserRequest(),
      cacheControl: "max-age=3600",
    });

    // Then
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(CALCULATION_RESULT);
    expect(response.headers.get("cache-control")).toBe("max-age=3600");
    expect(response.headers.get("etag")).toBe('"metadata-version"');
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(response.headers.get("content-length")).toBeNull();
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  test("given an error answer then it is never cached even when the route asks for caching", async () => {
    // Given
    const { forwarder } = forwarderWith({
      publicApiAnswer: () =>
        jsonResponse({ status: "error", message: "Invalid household" }, 400),
    });

    // When
    const response = await forwarder.forward(METADATA_REQUEST, {
      incomingRequest: browserRequest(),
      cacheControl: "max-age=3600",
    });

    // Then
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      status: "error",
      message: "Invalid household",
    });
  });

  test("given a Vercel CDN rule then a 200 and a 304 carry it in Vercel-CDN-Cache-Control and an error carries none", async () => {
    // Given
    const vercelCdnCacheControl = "max-age=3600, stale-while-revalidate=86400";
    const answers: ReadonlyArray<[string, () => Response]> = [
      ["200", () => jsonResponse(CALCULATION_RESULT)],
      [
        "304",
        () =>
          new Response(null, {
            status: 304,
            headers: { ETag: '"catalog-version"' },
          }),
      ],
      [
        "JSON error",
        () =>
          jsonResponse({ status: "error", message: "No such version" }, 404),
      ],
      [
        "non-JSON error",
        () =>
          new Response("<html>Unavailable</html>", {
            status: 503,
            headers: { "Content-Type": "text/html" },
          }),
      ],
    ];

    // When
    const headersByAnswer = Object.fromEntries(
      await Promise.all(
        answers.map(async ([answerName, publicApiAnswer]) => {
          const { forwarder } = forwarderWith({ publicApiAnswer });
          const response = await forwarder.forward(METADATA_REQUEST, {
            incomingRequest: browserRequest(),
            cacheControl: "public, max-age=86400",
            vercelCdnCacheControl,
          });
          return [
            answerName,
            {
              cacheControl: response.headers.get("cache-control"),
              vercelCdnCacheControl: response.headers.get(
                "vercel-cdn-cache-control",
              ),
            },
          ] as const;
        }),
      ),
    );

    // Then
    expect(headersByAnswer).toEqual({
      "200": {
        cacheControl: "public, max-age=86400",
        vercelCdnCacheControl,
      },
      "304": {
        cacheControl: "public, max-age=86400",
        vercelCdnCacheControl,
      },
      "JSON error": { cacheControl: "no-store", vercelCdnCacheControl: null },
      "non-JSON error": {
        cacheControl: "no-store",
        vercelCdnCacheControl: null,
      },
    });
  });

  test("given a non-JSON error from in front of the Public API then it answers JSON with the same status", async () => {
    // Given
    const { forwarder } = forwarderWith({
      publicApiAnswer: () =>
        new Response("<html>Too many requests</html>", {
          status: 429,
          headers: { "Content-Type": "text/html", "Retry-After": "30" },
        }),
    });

    // When
    const response = await forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest(),
    });

    // Then
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("30");
    expect(await response.json()).toEqual({
      status: "error",
      message: "The Public API answered HTTP 429.",
      result: null,
    });
  });

  test("given a redirect from the Public API then it answers 502 without following it", async () => {
    // Given
    const { forwarder, publicApiCalls } = forwarderWith({
      publicApiAnswer: () =>
        new Response(null, {
          status: 302,
          headers: { Location: "https://elsewhere.example.test/" },
        }),
    });

    // When
    const response = await forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest(),
    });

    // Then
    expect(response.status).toBe(502);
    expect(response.headers.get("location")).toBeNull();
    expect(publicApiCalls()).toHaveLength(1);
  });

  test("given the Public API cannot be reached then it answers 502", async () => {
    // Given
    const { forwarder } = forwarderWith({
      publicApiAnswer: () => {
        throw new TypeError("fetch failed");
      },
    });

    // When
    const response = await forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest(),
    });

    // Then
    expect(response.status).toBe(502);
    expect((await response.json()).message).toBe(
      "The Public API could not be reached.",
    );
  });

  test("given the Public API does not answer in time then it answers 504", async () => {
    // Given a Public API that never answers until the request is aborted
    const abortableForwarder = createPublicApiForwarder({
      environment: PREVIEW_ENVIRONMENT_WITHOUT_CREDENTIAL,
      callerName: "policyengine-test-caller",
      sharedTokenStore: null,
      clientAddress: () => undefined,
      fetchImplementation: (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
      logger: silentLogger,
    });

    // When
    const response = await abortableForwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest(),
      responseHeadersTimeoutMilliseconds: 10,
    });

    // Then
    expect(response.status).toBe(504);
  });

  test("given the token request fails then it answers 502 without calling the Public API", async () => {
    // Given
    const { forwarder, publicApiCalls } = forwarderWith({
      tokenAnswer: () => jsonResponse({ error: "access_denied" }, 403),
    });

    // When
    const response = await forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest(),
    });

    // Then
    expect(response.status).toBe(502);
    expect(publicApiCalls()).toHaveLength(0);
  });

  test("given a preview deployment without POLICYENGINE_API_URL then it answers 503 without calling anything", async () => {
    // Given
    const { forwarder, fetchImplementation } = forwarderWith({
      environment: { VERCEL_ENV: "preview" },
    });

    // When
    const response = await forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest(),
    });

    // Then
    expect(response.status).toBe(503);
    expect(fetchImplementation).not.toHaveBeenCalled();
  });

  test("given extra response headers then every answer carries them, errors included", async () => {
    // Given
    const { forwarder } = forwarderWith({
      environment: { VERCEL_ENV: "preview" },
    });

    // When
    const response = await forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest(),
      responseHeaders: {
        "Access-Control-Allow-Origin": "http://localhost:3000",
      },
    });

    // Then
    expect(response.headers.get("access-control-allow-origin")).toBe(
      "http://localhost:3000",
    );
  });

  test("given a path that could leave the configured Public API then it answers 404 without calling anything", async () => {
    // Given
    const { forwarder, fetchImplementation } = forwarderWith();

    // When
    const response = await forwarder.forward(
      { method: "GET", path: "//elsewhere.example.test/metadata" },
      { incomingRequest: browserRequest() },
    );

    // Then
    expect(response.status).toBe(404);
    expect(fetchImplementation).not.toHaveBeenCalled();
  });
});

describe("createPublicApiForwarder conditional reads and disconnects", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("given a browser's cached copy then its validators reach the Public API and a 304 keeps the route's Cache-Control", async () => {
    // Given
    const { forwarder, onlyPublicApiCall } = forwarderWith({
      publicApiAnswer: () =>
        new Response(null, {
          status: 304,
          headers: { ETag: '"metadata-version"' },
        }),
    });

    // When
    const response = await forwarder.forward(METADATA_REQUEST, {
      incomingRequest: new Request("https://www.example.test/api/metadata/us", {
        headers: {
          "If-None-Match": '"metadata-version"',
          "If-Modified-Since": "Mon, 09 Nov 2026 12:00:00 GMT",
        },
      }),
      cacheControl: "max-age=3600",
    });

    // Then
    const headers = sentHeaders(onlyPublicApiCall());
    expect(headers.get("if-none-match")).toBe('"metadata-version"');
    expect(headers.get("if-modified-since")).toBe(
      "Mon, 09 Nov 2026 12:00:00 GMT",
    );
    expect(response.status).toBe(304);
    expect(response.headers.get("cache-control")).toBe("max-age=3600");
    expect(response.headers.get("etag")).toBe('"metadata-version"');
  });

  test("given a write then the browser's validators are not sent", async () => {
    // Given
    const { forwarder, onlyPublicApiCall } = forwarderWith();

    // When
    await forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest({ "If-None-Match": '"anything"' }),
    });

    // Then
    expect(sentHeaders(onlyPublicApiCall()).get("if-none-match")).toBeNull();
  });

  test("given the browser goes away then the request to the Public API is aborted", async () => {
    // Given
    const browserConnection = new AbortController();
    let upstreamSignal: AbortSignal | undefined;
    const forwarder = createPublicApiForwarder({
      environment: PREVIEW_ENVIRONMENT_WITHOUT_CREDENTIAL,
      callerName: "policyengine-test-caller",
      sharedTokenStore: null,
      clientAddress: () => undefined,
      fetchImplementation: async (_input, init) => {
        upstreamSignal = init?.signal ?? undefined;
        return jsonResponse(CALCULATION_RESULT);
      },
      logger: silentLogger,
    });
    await forwarder.forward(METADATA_REQUEST, {
      incomingRequest: new Request("https://www.example.test/api/metadata/us", {
        signal: browserConnection.signal,
      }),
    });

    // When
    browserConnection.abort();

    // Then
    expect(upstreamSignal?.aborted).toBe(true);
  });
});

describe("createPublicApiForwarder when the browser has gone", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("given the browser goes away before the Public API answers then nothing is logged as an error", async () => {
    // Given a fetch that, like the real one, rejects on an aborted signal,
    // whether it was aborted before or during the request
    const browserConnection = new AbortController();
    const forwarder = createPublicApiForwarder({
      environment: PREVIEW_ENVIRONMENT_WITHOUT_CREDENTIAL,
      callerName: "policyengine-test-caller",
      sharedTokenStore: null,
      clientAddress: () => undefined,
      fetchImplementation: (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          const rejectAsAborted = () =>
            reject(new DOMException("aborted", "AbortError"));
          if (init?.signal?.aborted) {
            rejectAsAborted();
            return;
          }
          init?.signal?.addEventListener("abort", rejectAsAborted);
        }),
      logger: silentLogger,
    });
    const forwarding = forwarder.forward(METADATA_REQUEST, {
      incomingRequest: new Request("https://www.example.test/api/metadata/us", {
        signal: browserConnection.signal,
      }),
    });

    // When
    browserConnection.abort();
    await forwarding;

    // Then
    expect(silentLogger.error).not.toHaveBeenCalled();
  });
});

// A caller tells an error the route wrote, such as "could not be reached",
// from the Public API's own error of the same status by this header.
const ROUTE_ERROR_HEADER = "X-PolicyEngine-Route-Error";

describe("createPublicApiForwarder errors it writes itself", () => {
  test.each<[string, ForwarderSetup]>([
    [
      "the Public API cannot be reached",
      {
        publicApiAnswer: () => {
          throw new TypeError("fetch failed");
        },
      },
    ],
    [
      "the Public API redirects",
      {
        publicApiAnswer: () =>
          new Response(null, {
            status: 302,
            headers: { Location: "https://elsewhere.example.test/" },
          }),
      },
    ],
    [
      "a non-JSON 502 from in front of the Public API",
      {
        publicApiAnswer: () =>
          new Response("<html>Bad gateway</html>", {
            status: 502,
            headers: { "Content-Type": "text/html" },
          }),
      },
    ],
    [
      "the token request fails",
      { tokenAnswer: () => jsonResponse({ error: "access_denied" }, 403) },
    ],
    ["no Public API configured", { environment: { VERCEL_ENV: "preview" } }],
  ])(
    "given %s then the answer says the route wrote it",
    async (_label, setup) => {
      // Given
      const { forwarder } = forwarderWith(setup);

      // When
      const response = await forwarder.forward(CALCULATE_REQUEST, {
        incomingRequest: browserRequest(),
      });

      // Then
      expect(response.headers.get(ROUTE_ERROR_HEADER)).toBe("true");
    },
  );

  test("given the Public API's own JSON error then the answer does not say the route wrote it", async () => {
    // Given
    const { forwarder } = forwarderWith({
      publicApiAnswer: () =>
        jsonResponse(
          { status: "error", message: "Simulation failed.", result: null },
          502,
        ),
    });

    // When
    const response = await forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest(),
    });

    // Then
    expect(response.status).toBe(502);
    expect(response.headers.get(ROUTE_ERROR_HEADER)).toBeNull();
  });
});

describe("isForwardablePath", () => {
  test.each([
    ["/us/calculate", true],
    ["/v2/user-policies/3f2c8b62-4a43-4d4f-9a5c-0d1b8ad8b7e1", true],
    ["/us/../internal", false],
    ["//elsewhere.example.test", false],
    ["/us/metadata?x=1", false],
    ["/us/%2e%2e/internal", false],
    ["us/metadata", false],
    ["/", false],
  ])("given %s then it returns %s", (path, expected) => {
    // When / Then
    expect(isForwardablePath(path)).toBe(expected);
  });
});

describe("fetchFromServer", () => {
  const DEPLOYMENT_REPORT_REQUEST: PublicApiRequest = {
    method: "GET",
    path: "/deployment",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("given a configured credential then it sends only the server token and its own headers", async () => {
    // Given
    const { forwarder, onlyPublicApiCall } = forwarderWith();

    // When
    const response = await forwarder.fetchFromServer(DEPLOYMENT_REPORT_REQUEST);

    // Then
    expect(response.status).toBe(200);
    const [requestUrl, requestInit] = onlyPublicApiCall();
    expect(String(requestUrl)).toBe(`${STAGING_PUBLIC_API_URL}/deployment`);
    expect(Object.fromEntries(new Headers(requestInit?.headers))).toEqual({
      accept: "application/json",
      authorization: `Bearer ${SERVER_ACCESS_TOKEN}`,
      "user-agent": "policyengine-test-caller",
    });
    expect(requestInit?.redirect).toBe("manual");
  });

  test("given a dashboard name then API v1 receives it", async () => {
    // Given
    const { forwarder, onlyPublicApiCall } = forwarderWith();

    // When
    await forwarder.fetchFromServer(METADATA_REQUEST, {
      dashboardName: "keep-your-pay-act",
    });

    // Then
    expect(sentHeaders(onlyPublicApiCall()).get("policyengine-dashboard")).toBe(
      "keep-your-pay-act",
    );
  });

  test("given no credential configured then it sends no Authorization header", async () => {
    // Given
    const { forwarder, onlyPublicApiCall } = forwarderWith({
      environment: PREVIEW_ENVIRONMENT_WITHOUT_CREDENTIAL,
    });

    // When
    await forwarder.fetchFromServer(DEPLOYMENT_REPORT_REQUEST);

    // Then
    expect(
      new Headers(onlyPublicApiCall()[1]?.headers).get("authorization"),
    ).toBeNull();
  });

  test("given Next.js cache options then they reach fetch", async () => {
    // Given
    const { forwarder, onlyPublicApiCall } = forwarderWith();

    // When
    await forwarder.fetchFromServer(DEPLOYMENT_REPORT_REQUEST, {
      next: { revalidate: 900 },
    });

    // Then
    expect(
      (onlyPublicApiCall()[1] as RequestInit & { next?: unknown }).next,
    ).toEqual({ revalidate: 900 });
  });

  test("given an error answer then it resolves with the Public API's response as it is", async () => {
    // Given
    const { forwarder } = forwarderWith({
      publicApiAnswer: () => jsonResponse({ status: "error" }, 500),
    });

    // When
    const response = await forwarder.fetchFromServer(DEPLOYMENT_REPORT_REQUEST);

    // Then
    expect(response.status).toBe(500);
  });

  test("given a preview deployment without POLICYENGINE_API_URL then it throws without calling anything", async () => {
    // Given
    const { forwarder, fetchImplementation } = forwarderWith({
      environment: { VERCEL_ENV: "preview" },
    });

    // When
    const failure = await forwarder
      .fetchFromServer(DEPLOYMENT_REPORT_REQUEST)
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(PublicApiUnavailableError);
    expect(failure).toMatchObject({ statusCode: 503 });
    expect(fetchImplementation).not.toHaveBeenCalled();
  });

  test("given the token request fails then it throws without calling the Public API", async () => {
    // Given
    const { forwarder, publicApiCalls } = forwarderWith({
      tokenAnswer: () => jsonResponse({ error: "access_denied" }, 403),
    });

    // When
    const failure = await forwarder
      .fetchFromServer(DEPLOYMENT_REPORT_REQUEST)
      .catch((error: unknown) => error);

    // Then
    expect(failure).toMatchObject({ statusCode: 502 });
    expect(publicApiCalls()).toHaveLength(0);
  });

  test("given the Public API cannot be reached then it throws PublicApiUnavailableError with 502", async () => {
    // Given
    const { forwarder } = forwarderWith({
      publicApiAnswer: () => {
        throw new TypeError("fetch failed");
      },
    });

    // When
    const failure = await forwarder
      .fetchFromServer(DEPLOYMENT_REPORT_REQUEST)
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(PublicApiUnavailableError);
    expect(failure).toMatchObject({ statusCode: 502 });
  });

  test("given the Public API does not answer in time then it throws PublicApiUnavailableError with 504", async () => {
    // Given a Public API that answers only when the request is aborted
    const forwarder = createPublicApiForwarder({
      environment: PREVIEW_ENVIRONMENT_WITHOUT_CREDENTIAL,
      callerName: "policyengine-test-caller",
      sharedTokenStore: null,
      clientAddress: () => undefined,
      fetchImplementation: (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("timed out", "TimeoutError")),
          );
        }),
      logger: silentLogger,
    });

    // When
    const failure = await forwarder
      .fetchFromServer(DEPLOYMENT_REPORT_REQUEST, { timeoutMilliseconds: 10 })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(PublicApiUnavailableError);
    expect(failure).toMatchObject({ statusCode: 504 });
  });

  test("given a path that could leave the configured Public API then it throws without calling anything", async () => {
    // Given
    const { forwarder, fetchImplementation } = forwarderWith();

    // When
    const failure = await forwarder
      .fetchFromServer({ method: "GET", path: "/../deployment" })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toMatchObject({ statusCode: 404 });
    expect(fetchImplementation).not.toHaveBeenCalled();
  });

  test("given the caller's signal aborts then it rejects with the signal's reason", async () => {
    // Given an API v1 that answers only when the request is aborted, and
    // says when the request has started
    let requestStarted: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      requestStarted = resolve;
    });
    const fetchImplementation = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          );
          requestStarted();
        }),
    );
    const forwarder = createPublicApiForwarder({
      environment: PREVIEW_ENVIRONMENT_WITHOUT_CREDENTIAL,
      callerName: "policyengine-test-caller",
      sharedTokenStore: null,
      clientAddress: () => undefined,
      fetchImplementation,
      logger: silentLogger,
    });
    const controller = new AbortController();
    const callerLeft = new Error("The caller went away.");

    // When the caller aborts while the request is in flight, long before
    // the request's own timeout would end it
    const pendingRequest = forwarder
      .fetchFromServer(DEPLOYMENT_REPORT_REQUEST, {
        signal: controller.signal,
        timeoutMilliseconds: 60_000,
      })
      .catch((error: unknown) => error);
    await started;
    controller.abort(callerLeft);
    const failure = await pendingRequest;

    // Then
    expect(fetchImplementation).toHaveBeenCalledTimes(1);
    expect(failure).toBe(callerLeft);
  });

  test("given the caller aborts while the token is fetched then it rejects with the signal's reason without waiting for the token request", async () => {
    // Given a token request that fails only when the test says so
    let tokenRequested: () => void = () => {};
    const requested = new Promise<void>((resolve) => {
      tokenRequested = resolve;
    });
    let failTokenRequest: () => void = () => {};
    const tokenFailure = new Promise<Response>((resolve) => {
      failTokenRequest = () =>
        resolve(jsonResponse({ error: "access_denied" }, 403));
    });
    const { forwarder, publicApiCalls } = forwarderWith({
      tokenAnswer: () => {
        tokenRequested();
        return tokenFailure;
      },
    });
    const controller = new AbortController();
    const callerLeft = new Error("The caller went away.");

    // When the caller aborts while the token request is still running
    const pendingRequest = forwarder
      .fetchFromServer(DEPLOYMENT_REPORT_REQUEST, { signal: controller.signal })
      .catch((error: unknown) => error);
    await requested;
    controller.abort(callerLeft);
    const failure = await pendingRequest;
    failTokenRequest();

    // Then
    expect(failure).toBe(callerLeft);
    expect(publicApiCalls()).toHaveLength(0);
  });

  test("given the token request fails then the error says the request never reached API v1", async () => {
    // Given
    const { forwarder } = forwarderWith({
      tokenAnswer: () => jsonResponse({ error: "access_denied" }, 403),
    });

    // When
    const failure = await forwarder
      .fetchFromServer(DEPLOYMENT_REPORT_REQUEST)
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(PublicApiUnavailableError);
    expect(failure).toMatchObject({
      statusCode: 502,
      reason: "credential_unavailable",
      requestMayHaveArrived: false,
    });
  });

  test("given API v1 cannot be reached then the error says the request may have arrived", async () => {
    // Given
    const { forwarder } = forwarderWith({
      publicApiAnswer: () => {
        throw new TypeError("fetch failed");
      },
    });

    // When
    const failure = await forwarder
      .fetchFromServer(DEPLOYMENT_REPORT_REQUEST)
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(PublicApiUnavailableError);
    expect(failure).toMatchObject({
      statusCode: 502,
      reason: "unreachable",
      requestMayHaveArrived: true,
    });
  });

  test("given a path that could leave API v1 then the error names an unknown route that was never sent", async () => {
    // Given
    const { forwarder } = forwarderWith();

    // When
    const failure = await forwarder
      .fetchFromServer({ method: "GET", path: "/../deployment" })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toMatchObject({
      reason: "unknown_route",
      requestMayHaveArrived: false,
    });
  });

  test("given no API v1 URL on a preview deployment then the error names a missing configuration that was never sent", async () => {
    // Given
    const { forwarder } = forwarderWith({
      environment: { VERCEL_ENV: "preview" },
    });

    // When
    const failure = await forwarder
      .fetchFromServer(DEPLOYMENT_REPORT_REQUEST)
      .catch((error: unknown) => error);

    // Then
    expect(failure).toMatchObject({
      reason: "not_configured",
      requestMayHaveArrived: false,
    });
  });

  test("given API v1 does not answer in time then the error names a timeout that may have arrived", async () => {
    // Given an API v1 that answers only when the request is aborted
    const forwarder = createPublicApiForwarder({
      environment: PREVIEW_ENVIRONMENT_WITHOUT_CREDENTIAL,
      callerName: "policyengine-test-caller",
      sharedTokenStore: null,
      clientAddress: () => undefined,
      fetchImplementation: (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("timed out", "TimeoutError")),
          );
        }),
      logger: silentLogger,
    });

    // When
    const failure = await forwarder
      .fetchFromServer(DEPLOYMENT_REPORT_REQUEST, { timeoutMilliseconds: 10 })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toMatchObject({
      statusCode: 504,
      reason: "timed_out",
      requestMayHaveArrived: true,
    });
  });
});

describe("createPublicApiForwarder pictures", () => {
  // A PNG's signature, then bytes that aren't text in any encoding.
  const PICTURE_BYTES = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0xfe, 0x80,
  ]);
  const PICTURE_UPLOAD: PublicApiRequest = {
    method: "PUT",
    path: `/v2/user-reports/${UNAUTHENTICATED_USER_ID}/publication/image`,
    body: { bytes: PICTURE_BYTES.slice().buffer, contentType: "image/png" },
  };
  const PICTURE_READ: PublicApiRequest = {
    method: "GET",
    path: `/v2/published-reports/${UNAUTHENTICATED_USER_ID}/image`,
  };
  const PICTURE_HEADERS = {
    "Content-Type": "image/png",
    ETag: '"picture-sha256"',
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };

  const sentBytes = async (call: [RequestInfo | URL, RequestInit?]) =>
    new Uint8Array(await new Response(call[1]?.body).arrayBuffer());

  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("given a picture's bytes then API v2 receives them unchanged, with their type", async () => {
    // Given
    const { forwarder, onlyPublicApiCall } = forwarderWith();

    // When
    await forwarder.forward(PICTURE_UPLOAD, {
      incomingRequest: browserRequest(),
    });

    // Then
    const call = onlyPublicApiCall();
    expect(sentHeaders(call).get("content-type")).toBe("image/png");
    expect(await sentBytes(call)).toEqual(PICTURE_BYTES);
  });

  test("given a picture's bytes from the server's own code then API v2 receives them unchanged, with their type", async () => {
    // Given
    const { forwarder, onlyPublicApiCall } = forwarderWith();

    // When
    await forwarder.fetchFromServer(PICTURE_UPLOAD);

    // Then
    const call = onlyPublicApiCall();
    expect(sentHeaders(call).get("content-type")).toBe("image/png");
    expect(await sentBytes(call)).toEqual(PICTURE_BYTES);
  });

  test("given a JSON body then it is still sent as JSON", async () => {
    // Given
    const { forwarder, onlyPublicApiCall } = forwarderWith();

    // When
    await forwarder.forward(CALCULATE_REQUEST, {
      incomingRequest: browserRequest(),
    });

    // Then
    const call = onlyPublicApiCall();
    expect(sentHeaders(call).get("content-type")).toBe("application/json");
    expect(call[1]?.body).toBe(CALCULATE_REQUEST.body);
  });

  test("given a picture then the browser gets its bytes, its type and the headers that stop a browser treating it as a page", async () => {
    // Given
    const { forwarder } = forwarderWith({
      publicApiAnswer: () =>
        new Response(PICTURE_BYTES, { headers: PICTURE_HEADERS }),
    });

    // When
    const response = await forwarder.forward(PICTURE_READ, {
      incomingRequest: new Request("https://www.example.test/picture"),
      cacheControl: "public, max-age=300",
    });

    // Then
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PICTURE_BYTES);
    expect(Object.fromEntries(response.headers)).toMatchObject({
      "content-type": "image/png",
      etag: '"picture-sha256"',
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "cache-control": "public, max-age=300",
    });
  });
});

describe("createPublicApiForwarder gzip files", () => {
  // API v2 stores the search file at gzip level 9 and sends those bytes
  // unchanged to a client that accepts gzip, with an ETag naming the decoded
  // file's hash and "-gzip".
  const SEARCH_FILE_TEXT = JSON.stringify({
    format: 2,
    parameters: Array.from({ length: 200 }, (_unused, parameterIndex) => ({
      name: `gov.example.parameter_${parameterIndex}`,
      label: `Example parameter ${parameterIndex}`,
    })),
  });
  const SEARCH_FILE_GZIP = gzipSync(SEARCH_FILE_TEXT, { level: 9 });
  const SEARCH_FILE_GZIP_ETAG = '"search-file-sha256-gzip"';
  const SEARCH_FILE_REQUEST: PublicApiRequest = {
    method: "GET",
    path: "/v2/parameters/search-file",
    query: new URLSearchParams({
      country_id: "us",
      policyengine_version: "6.25.3",
      format: "2",
    }),
  };
  const CATALOG_CACHE_CONTROL = "public, max-age=86400";
  const ERROR_BODY = {
    status: "error",
    message: "Unknown search file format.",
    result: null,
  };

  type AnswerWriter = (
    request: IncomingMessage,
    response: ServerResponse,
  ) => void;

  /** Answers as API v2 answers a search file read. */
  const answerLikeApiV2: AnswerWriter = (request, response) => {
    if (request.headers["if-none-match"] === SEARCH_FILE_GZIP_ETAG) {
      response.writeHead(304, { ETag: SEARCH_FILE_GZIP_ETAG });
      response.end();
      return;
    }
    const acceptEncoding = String(request.headers["accept-encoding"] ?? "");
    if (/\bgzip\b/.test(acceptEncoding)) {
      response.writeHead(200, {
        "Content-Type": "application/json",
        "Content-Encoding": "gzip",
        "Content-Length": String(SEARCH_FILE_GZIP.byteLength),
        ETag: SEARCH_FILE_GZIP_ETAG,
      });
      response.end(SEARCH_FILE_GZIP);
      return;
    }
    response.writeHead(200, {
      "Content-Type": "application/json",
      "Content-Length": String(Buffer.byteLength(SEARCH_FILE_TEXT)),
      ETag: '"search-file-sha256"',
    });
    response.end(SEARCH_FILE_TEXT);
  };

  interface LocalApiV2 {
    readonly url: string;
    readonly receivedHeaders: IncomingHttpHeaders[];
    close(): Promise<void>;
  }

  let localApiV2: LocalApiV2 | undefined;

  /** A real HTTP server on this computer, standing in for API v2. */
  async function startLocalApiV2(
    writeAnswer: AnswerWriter = answerLikeApiV2,
  ): Promise<LocalApiV2> {
    const receivedHeaders: IncomingHttpHeaders[] = [];
    const server = createServer((request, response) => {
      receivedHeaders.push(request.headers);
      writeAnswer(request, response);
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const { port } = server.address() as AddressInfo;
    localApiV2 = {
      url: `http://127.0.0.1:${port}`,
      receivedHeaders,
      close: () =>
        new Promise<void>((resolve) => {
          server.closeAllConnections();
          server.close(() => resolve());
        }),
    };
    return localApiV2;
  }

  function forwarderTo(apiV2: LocalApiV2) {
    return createPublicApiForwarder({
      environment: { VERCEL_ENV: "preview", POLICYENGINE_API_URL: apiV2.url },
      callerName: "policyengine-test-caller",
      sharedTokenStore: null,
      clientAddress: () => undefined,
      logger: silentLogger,
    });
  }

  function searchFileBrowserRequest(
    headers: Record<string, string> = {},
  ): Request {
    return new Request(
      "https://www.example.test/api/policyengine/v2/parameters/search-file",
      { headers },
    );
  }

  /** Answers every request with `body`, gzip-compressed, as `status`. */
  function gzipAnswer(
    status: number,
    contentType: string,
    body: string,
  ): AnswerWriter {
    const bodyGzip = gzipSync(body);
    return (_request, response) => {
      response.writeHead(status, {
        "Content-Type": contentType,
        "Content-Encoding": "gzip",
        "Content-Length": String(bodyGzip.byteLength),
      });
      response.end(bodyGzip);
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await localApiV2?.close();
    localApiV2 = undefined;
  });

  test("given a gzip file read then API v2 is asked for gzip whatever the browser accepts, and its bytes pass unchanged as application/gzip with no Content-Encoding", async () => {
    // Given
    const apiV2 = await startLocalApiV2();
    const browserAcceptEncodings = [
      "gzip, deflate, br, zstd",
      "identity",
      "br",
    ];

    for (const browserAcceptEncoding of browserAcceptEncodings) {
      // When
      const response = await forwarderTo(apiV2).forward(SEARCH_FILE_REQUEST, {
        incomingRequest: searchFileBrowserRequest({
          "Accept-Encoding": browserAcceptEncoding,
        }),
        responseHeaders: { Vary: "Origin" },
        cacheControl: CATALOG_CACHE_CONTROL,
        gzipBodyAsFile: true,
      });

      // Then
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/gzip");
      expect(response.headers.get("content-encoding")).toBeNull();
      expect(response.headers.get("etag")).toBe(SEARCH_FILE_GZIP_ETAG);
      expect(response.headers.get("cache-control")).toBe(CATALOG_CACHE_CONTROL);
      expect(response.headers.get("vary")).toBe("Origin");
      expect(Buffer.from(await response.arrayBuffer())).toEqual(
        SEARCH_FILE_GZIP,
      );
    }
    expect(
      apiV2.receivedHeaders.map((headers) => headers["accept-encoding"]),
    ).toEqual(["gzip", "gzip", "gzip"]);
  });

  test("given a gzip file read and a successful answer that isn't gzip then it answers 502", async () => {
    // Given
    const apiV2 = await startLocalApiV2((_request, response) => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(SEARCH_FILE_TEXT);
    });

    // When
    const response = await forwarderTo(apiV2).forward(SEARCH_FILE_REQUEST, {
      incomingRequest: searchFileBrowserRequest(),
      cacheControl: CATALOG_CACHE_CONTROL,
      gzipBodyAsFile: true,
    });

    // Then
    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      status: "error",
      message: "API v2 didn't send the file gzip-compressed.",
      result: null,
    });
  });

  test("given a gzip file HEAD then it is answered as its GET is, as application/gzip with no Content-Encoding, and with no body", async () => {
    // Given
    const apiV2 = await startLocalApiV2();
    const searchFileHead: PublicApiRequest = {
      ...SEARCH_FILE_REQUEST,
      method: "HEAD",
    };

    // When
    const response = await forwarderTo(apiV2).forward(searchFileHead, {
      incomingRequest: searchFileBrowserRequest({ "Accept-Encoding": "br" }),
      cacheControl: CATALOG_CACHE_CONTROL,
      gzipBodyAsFile: true,
    });

    // Then
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/gzip");
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(response.headers.get("etag")).toBe(SEARCH_FILE_GZIP_ETAG);
    expect(response.headers.get("cache-control")).toBe(CATALOG_CACHE_CONTROL);
    expect(response.body).toBeNull();
    expect(apiV2.receivedHeaders[0]["accept-encoding"]).toBe("gzip");
  });

  test("given a gzip file HEAD and a successful answer that isn't gzip then it answers 502, as its GET would", async () => {
    // Given
    const apiV2 = await startLocalApiV2((_request, response) => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end();
    });
    const searchFileHead: PublicApiRequest = {
      ...SEARCH_FILE_REQUEST,
      method: "HEAD",
    };

    // When
    const response = await forwarderTo(apiV2).forward(searchFileHead, {
      incomingRequest: searchFileBrowserRequest(),
      cacheControl: CATALOG_CACHE_CONTROL,
      gzipBodyAsFile: true,
    });

    // Then
    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  test("given a gzip file read and API v2's gzip-encoded JSON error then the browser gets the JSON decoded, and nothing may keep it", async () => {
    // Given
    const apiV2 = await startLocalApiV2(
      gzipAnswer(422, "application/json", JSON.stringify(ERROR_BODY)),
    );

    // When
    const response = await forwarderTo(apiV2).forward(SEARCH_FILE_REQUEST, {
      incomingRequest: searchFileBrowserRequest(),
      cacheControl: CATALOG_CACHE_CONTROL,
      gzipBodyAsFile: true,
    });

    // Then
    expect(response.status).toBe(422);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(ERROR_BODY);
  });

  test("given a gzip file read and the browser's copy then its validator reaches API v2 and a 304 passes with no body", async () => {
    // Given
    const apiV2 = await startLocalApiV2();

    // When
    const response = await forwarderTo(apiV2).forward(SEARCH_FILE_REQUEST, {
      incomingRequest: searchFileBrowserRequest({
        "If-None-Match": SEARCH_FILE_GZIP_ETAG,
      }),
      cacheControl: CATALOG_CACHE_CONTROL,
      gzipBodyAsFile: true,
    });

    // Then
    expect(apiV2.receivedHeaders[0]["if-none-match"]).toBe(
      SEARCH_FILE_GZIP_ETAG,
    );
    expect(response.status).toBe(304);
    expect(response.body).toBeNull();
    expect(response.headers.get("etag")).toBe(SEARCH_FILE_GZIP_ETAG);
    expect(response.headers.get("cache-control")).toBe(CATALOG_CACHE_CONTROL);
  });

  test("given a gzip file read and API v2 doesn't answer in time then it answers 504", async () => {
    // Given: a server that never answers.
    const apiV2 = await startLocalApiV2(() => undefined);

    // When
    const response = await forwarderTo(apiV2).forward(SEARCH_FILE_REQUEST, {
      incomingRequest: searchFileBrowserRequest(),
      cacheControl: CATALOG_CACHE_CONTROL,
      responseHeadersTimeoutMilliseconds: 50,
      gzipBodyAsFile: true,
    });

    // Then
    expect(response.status).toBe(504);
  });

  test("given a gzip file read and a gzip-encoded error page from in front of API v2 then it answers JSON", async () => {
    // Given
    const apiV2 = await startLocalApiV2(
      gzipAnswer(
        503,
        "text/html",
        "<html><body>Service unavailable</body></html>",
      ),
    );

    // When
    const response = await forwarderTo(apiV2).forward(SEARCH_FILE_REQUEST, {
      incomingRequest: searchFileBrowserRequest(),
      cacheControl: CATALOG_CACHE_CONTROL,
      gzipBodyAsFile: true,
    });

    // Then
    expect(response.status).toBe(503);
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(await response.json()).toEqual({
      status: "error",
      message: "The Public API answered HTTP 503.",
      result: null,
    });
  });
});
