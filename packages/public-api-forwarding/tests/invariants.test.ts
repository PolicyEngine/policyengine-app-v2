import { inspect } from "node:util";
import { describe, expect, test, vi } from "vitest";

import { checkOrigin, preflightResponse, type CorsPolicy } from "../src/cors";
import {
  createPublicApiForwarder,
  isForwardablePath,
  type ForwardOptions,
  type PublicApiMethod,
  type PublicApiRequest,
} from "../src/forward";
import { ROUTE_ERROR_HEADER } from "../src/responses";
import {
  CREDENTIAL_VARIABLES,
  PRODUCTION_PUBLIC_API_URL,
  readPublicApiSettings,
  type EnvironmentVariables,
} from "../src/settings";
import {
  BROWSER_ADDRESS,
  PREVIEW_ENVIRONMENT_WITH_CREDENTIAL,
  PREVIEW_ENVIRONMENT_WITHOUT_CREDENTIAL,
  SECOND_SERVER_ACCESS_TOKEN,
  SERVER_ACCESS_TOKEN,
  STAGING_PUBLIC_API_URL,
  START_TIME_MILLISECONDS,
  UNAUTHENTICATED_USER_ID,
  USER_ACCESS_TOKEN,
  isTokenRequest,
  jsonResponse,
  tokenResponse,
} from "./fixtures";

const ROUTE_ORIGIN = "https://app.example.test";
const ROUTE_URL = `${ROUTE_ORIGIN}/api/metadata`;
const METADATA: PublicApiRequest = { method: "GET", path: "/us/metadata" };
const CALLER = "invariant-test";
const CACHE = "public, max-age=60";
const CORS_HEADERS = { Vary: "Origin" };

function setup({
  environment = PREVIEW_ENVIRONMENT_WITH_CREDENTIAL,
  apiFetch = () => jsonResponse({ status: "ok" }),
  tokenFetch = () => tokenResponse(),
  sharedTokenStore = null,
}: {
  environment?: EnvironmentVariables;
  apiFetch?: (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => Response | Promise<Response>;
  tokenFetch?: () => Response;
  sharedTokenStore?: Parameters<
    typeof createPublicApiForwarder
  >[0]["sharedTokenStore"];
} = {}) {
  const fetchImplementation = vi.fn<typeof fetch>(async (input, init) =>
    isTokenRequest(input) ? tokenFetch() : apiFetch(input, init),
  );
  const logger = { error: vi.fn(), warn: vi.fn() };
  const forwarder = createPublicApiForwarder({
    environment,
    callerName: CALLER,
    clientAddress: () => ` ${BROWSER_ADDRESS} `,
    sharedTokenStore,
    fetchImplementation,
    now: () => START_TIME_MILLISECONDS,
    logger,
  });

  return {
    fetchImplementation,
    logger,
    forwarder,
    forward: (request = METADATA, options: Partial<ForwardOptions> = {}) =>
      forwarder.forward(request, {
        incomingRequest: new Request(ROUTE_URL),
        responseHeaders: CORS_HEADERS,
        ...options,
      }),
    apiCalls: () =>
      fetchImplementation.mock.calls.filter(
        ([input]) => !isTokenRequest(input),
      ),
  };
}

describe("forwarding destination", () => {
  const characters =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._~-";
  const acceptedPaths = [
    ...Array.from(characters.replace(".", ""), (character) => `/${character}`),
    ...Array.from(
      characters,
      (character) => `/v2/${character}x/metadata/.../1`,
    ),
    "/...",
    "/.metadata",
    "/v2/metadata.",
    "/v2/us/metadata",
    "/v2/us/2026/metadata",
  ];

  test.each([
    { VERCEL_ENV: "production" },
    PREVIEW_ENVIRONMENT_WITHOUT_CREDENTIAL,
    {
      VERCEL_ENV: "preview",
      POLICYENGINE_API_URL:
        "https://API.example.test:8443//v2/source/../base///",
    },
    { POLICYENGINE_API_URL: "http://[::1]:8080/api" },
  ])(
    "given settings %j then every accepted path stays under the base",
    async (environment) => {
      const result = readPublicApiSettings(environment);
      if (!result.ok) {
        throw new Error(result.problem);
      }
      const base = new URL(result.settings.baseUrl);
      const basePath = base.pathname === "/" ? "" : base.pathname;
      const query = new URLSearchParams({
        value: "//elsewhere.example.test/?#",
      });

      for (const candidate of acceptedPaths) {
        const { forward, apiCalls } = setup({ environment });
        expect(isForwardablePath(candidate), candidate).toBe(true);
        expect(
          (await forward({ ...METADATA, path: candidate, query })).status,
          candidate,
        ).toBe(200);
        expect(apiCalls(), candidate).toHaveLength(1);
        const fetched = new URL(String(apiCalls()[0][0]));
        expect(fetched.origin, candidate).toBe(base.origin);
        expect(fetched.pathname).toBe(basePath + candidate);
        expect(fetched.searchParams.toString(), candidate).toBe(
          query.toString(),
        );
        expect(fetched.hash, candidate).toBe("");
      }
    },
  );

  test.each([
    "",
    "/",
    "us",
    "/.",
    "/..",
    "/a/./b",
    "/a/../b",
    "/%2e",
    "/%2E%2e/a",
    "/a%2Fb",
    "/%2f/a",
    "/a\\b",
    "/\\elsewhere.example.test",
    "//elsewhere.example.test",
    "/a//b",
    "/@a",
    "/a?b",
    "/a#b",
    "/a b",
    "/a\t",
    "/a\n",
    "/a\r",
    "/a\u00a0",
    "/é",
    "/a/",
  ])(
    "given invalid path %j then it returns 404 before any fetch",
    async (candidate) => {
      const { forward, fetchImplementation } = setup();
      expect(isForwardablePath(candidate)).toBe(false);
      const response = await forward(
        { ...METADATA, path: candidate },
        { cacheControl: CACHE },
      );
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(fetchImplementation).not.toHaveBeenCalled();
    },
  );
});

describe("forwarding settings", () => {
  const productionUrls = [
    PRODUCTION_PUBLIC_API_URL,
    "https://API.POLICYENGINE.ORG",
    "https://api.policyengine.org:443",
    "https://api.policyengine.org/v2",
    "https://api.policyengine.org.",
    "https://api.policyengine.org:444",
  ];
  test.each(
    productionUrls.flatMap((url) =>
      [undefined, "preview", "development", "Production"].map(
        (vercelEnv) => [url, vercelEnv] as const,
      ),
    ),
  )(
    "given production URL %s and VERCEL_ENV %s then forwarding is refused",
    async (url, vercelEnv) => {
      const environment = { VERCEL_ENV: vercelEnv, POLICYENGINE_API_URL: url };
      const settings = readPublicApiSettings(environment);
      const { forward, fetchImplementation } = setup({ environment });
      const response = await forward();
      expect({
        configured: settings.ok,
        status: response.status,
        fetched: fetchImplementation.mock.calls.map(([input]) => String(input)),
      }).toEqual({ configured: false, status: 503, fetched: [] });
    },
  );

  test.each(productionUrls)(
    "given production then settings accept %s",
    (url) => {
      expect(
        readPublicApiSettings({
          VERCEL_ENV: "production",
          POLICYENGINE_API_URL: url,
        }).ok,
      ).toBe(true);
    },
  );

  test.each([
    ["localhost", true],
    ["127.0.0.1", true],
    ["[::1]", true],
    ["public-api.example.test", false],
    ["localhost.example.test", false],
    ["127.0.0.2", false],
    ["[::2]", false],
  ])("given http on %s then settings acceptance is %s", (host, accepted) => {
    expect(
      readPublicApiSettings({ POLICYENGINE_API_URL: `http://${host}:8080` }).ok,
    ).toBe(accepted);
  });

  const credentialFields = Object.values(CREDENTIAL_VARIABLES);
  test.each(
    Array.from(
      { length: 2 ** credentialFields.length - 2 },
      (_, index) => index + 1,
    ),
  )("given partial credential subset %i then settings are refused", (mask) => {
    const entries = credentialFields
      .filter((_field, index) => mask & (1 << index))
      .map((field) => [field, "fixture"]);
    const result = readPublicApiSettings({
      ...PREVIEW_ENVIRONMENT_WITHOUT_CREDENTIAL,
      ...Object.fromEntries(entries),
    });
    expect(result).toMatchObject({
      ok: false,
      problem: expect.stringContaining("partly configured"),
    });
  });
});

describe("header and credential boundaries", () => {
  test.each([
    ["GET", true],
    ["HEAD", true],
    ["POST", true],
    ["GET", false],
  ] satisfies [PublicApiMethod, boolean][])(
    "given a %s with credential present %s then both header lists are exact",
    async (method, credential) => {
      const allowed = {
        "content-type": "application/json",
        etag: '"metadata"',
        "last-modified": "Mon, 30 Nov 2026 00:00:00 GMT",
        "retry-after": "3",
        "www-authenticate": 'Bearer realm="public-api"',
        "x-policyengine-request-id": "request-id",
        "x-policyengine-observability-id": "observation-id",
      };
      const { forward, fetchImplementation, apiCalls, logger } = setup({
        environment: credential
          ? PREVIEW_ENVIRONMENT_WITH_CREDENTIAL
          : PREVIEW_ENVIRONMENT_WITHOUT_CREDENTIAL,
        apiFetch: () =>
          new Response('{"ok":true}', {
            headers: {
              ...allowed,
              authorization: `Bearer ${SERVER_ACCESS_TOKEN}`,
              "cache-control": "max-age=999",
              "content-encoding": "gzip",
              "content-length": "100",
              location: "https://elsewhere.example.test",
              "set-cookie": "upstream=session",
              [ROUTE_ERROR_HEADER]: "true",
            },
          }),
      });
      const userAuthorization = `Bearer ${USER_ACCESS_TOKEN}`;
      const validators = {
        "if-none-match": '"previous"',
        "if-modified-since": allowed["last-modified"],
      };
      const incomingRequest = new Request(ROUTE_URL, {
        method,
        headers: {
          ...validators,
          authorization: userAuthorization,
          "policyengine-unauthenticated-user": UNAUTHENTICATED_USER_ID,
          "policyengine-user-authorization": "fixture",
          "content-type": "text/plain",
          accept: "text/plain",
          cookie: "browser=session",
          origin: ROUTE_ORIGIN,
          referer: ROUTE_URL,
          "user-agent": "browser",
          "x-forwarded-for": "198.51.100.7",
        },
      });

      const body = method === "POST" ? "{}" : undefined;
      const response = await forward(
        { ...METADATA, method, body },
        { incomingRequest },
      );
      expect(fetchImplementation).toHaveBeenCalledTimes(credential ? 2 : 1);
      expect(apiCalls()).toHaveLength(1);
      const [url, init] = apiCalls()[0];
      expect(String(url)).toBe(STAGING_PUBLIC_API_URL + METADATA.path);
      expect(init?.redirect).toBe("manual");
      expect(init?.body).toBe(body);
      expect(Object.fromEntries(new Headers(init?.headers))).toEqual({
        accept: "application/json",
        "user-agent": CALLER,
        "x-forwarded-for": BROWSER_ADDRESS,
        "policyengine-unauthenticated-user": UNAUTHENTICATED_USER_ID,
        authorization: credential
          ? `Bearer ${SERVER_ACCESS_TOKEN}`
          : userAuthorization,
        ...(credential
          ? { "policyengine-user-authorization": userAuthorization }
          : {}),
        ...(method === "POST"
          ? { "content-type": "application/json" }
          : validators),
      });
      expect(Object.fromEntries(response.headers)).toEqual({
        ...allowed,
        vary: "Origin",
        "cache-control": "no-store",
      });
      expect(await response.text()).toBe(
        method === "HEAD" ? "" : '{"ok":true}',
      );
      expect(logger.error).not.toHaveBeenCalled();
      expect(logger.warn).not.toHaveBeenCalled();
    },
  );

  test.each(["upstream", "caller", "cache control"])(
    "given the token in %s headers then the browser headers omit it",
    async (source) => {
      const { forward } = setup({
        apiFetch: () =>
          jsonResponse(null, 200, {
            ...(source === "upstream"
              ? { "www-authenticate": `Bearer ${SERVER_ACCESS_TOKEN}` }
              : {}),
            etag: '"metadata"',
          }),
      });
      const response = await forward(METADATA, {
        responseHeaders:
          source === "caller"
            ? { ...CORS_HEADERS, "x-caller": SERVER_ACCESS_TOKEN }
            : CORS_HEADERS,
        cacheControl:
          source === "cache control" ? SERVER_ACCESS_TOKEN : undefined,
      });
      expect(response.headers.get("www-authenticate")).toBeNull();
      expect(response.headers.get("x-caller")).toBeNull();
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("etag")).toBe('"metadata"');
    },
  );

  test.each([0, 7])(
    "given a token in a body split at offset %i then the stream stops before disclosing it",
    async (split) => {
      const bytes = new TextEncoder();
      const safePrefix = "Public API response: ";
      const { forward } = setup({
        apiFetch: () =>
          new Response(
            new ReadableStream<Uint8Array>({
              start(controller) {
                controller.enqueue(
                  bytes.encode(
                    safePrefix + SERVER_ACCESS_TOKEN.slice(0, split),
                  ),
                );
                controller.enqueue(
                  bytes.encode(SERVER_ACCESS_TOKEN.slice(split)),
                );
                controller.close();
              },
            }),
          ),
      });
      const response = await forward();
      const reader = response.body!.getReader();
      await expect(reader.read()).resolves.toEqual({
        done: false,
        value: bytes.encode(safePrefix),
      });
      await expect(reader.read()).rejects.toThrow(
        "response contained the server credential",
      );
    },
  );

  test("given an upstream body fails after forwarding starts then the read error omits its details", async () => {
    const { readable, writable } = new TransformStream<
      Uint8Array<ArrayBuffer>,
      Uint8Array<ArrayBuffer>
    >();
    const writer = writable.getWriter();
    const { forward } = setup({ apiFetch: () => new Response(readable) });
    const response = await forward();
    const reader = response.body!.getReader();
    const prefix = new TextEncoder().encode("Public API response: ");

    const firstRead = reader.read();
    await writer.write(prefix);
    await expect(firstRead).resolves.toEqual({ done: false, value: prefix });

    await writer.abort(new Error(SERVER_ACCESS_TOKEN));
    const failure: unknown = await reader
      .read()
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    expect(failure).toHaveProperty(
      "message",
      "The Public API response body could not be read.",
    );
    expect(inspect(failure)).not.toContain(SERVER_ACCESS_TOKEN);
  });

  test("given an ordinary binary body then forwarding preserves every byte", async () => {
    // The body ends with a partial match, which must be emitted on close.
    const body = Uint8Array.of(
      0,
      0x80,
      0xff,
      SERVER_ACCESS_TOKEN.charCodeAt(0),
    );
    const { forward } = setup({ apiFetch: () => new Response(body) });
    expect(await (await forward()).bytes()).toEqual(body);
  });

  test.each([
    ["browser", `${SERVER_ACCESS_TOKEN} `],
    ["server", `${SERVER_ACCESS_TOKEN}\ninvalid`],
  ])(
    "given a malformed token from Auth0 then the %s call fails without fetching the API",
    async (caller, token) => {
      const { forward, forwarder, logger, apiCalls } = setup({
        tokenFetch: () => tokenResponse(token),
      });
      if (caller === "browser") {
        const response = await forward();
        expect(response.status).toBe(502);
        expect(await response.text()).not.toContain(SERVER_ACCESS_TOKEN);
      } else {
        await expect(forwarder.fetchFromServer(METADATA)).rejects.toMatchObject(
          {
            statusCode: 502,
            message: "Could not obtain a credential for the Public API.",
          },
        );
      }
      expect(apiCalls()).toHaveLength(0);
      expect(inspect(logger.error.mock.calls)).not.toContain(
        SERVER_ACCESS_TOKEN,
      );
    },
  );

  test("given a malformed token in the shared cache then the next fetch uses a fresh token", async () => {
    const { forwarder, apiCalls, fetchImplementation } = setup({
      sharedTokenStore: {
        get: async () => ({
          accessToken: `${SERVER_ACCESS_TOKEN} `,
          refreshAtMilliseconds: START_TIME_MILLISECONDS + 60_000,
        }),
        set: async () => {},
      },
      tokenFetch: () => tokenResponse(SECOND_SERVER_ACCESS_TOKEN),
    });
    expect((await forwarder.fetchFromServer(METADATA)).status).toBe(200);
    expect(fetchImplementation).toHaveBeenCalledTimes(2);
    expect(new Headers(apiCalls()[0][1]?.headers).get("Authorization")).toBe(
      `Bearer ${SECOND_SERVER_ACCESS_TOKEN}`,
    );
  });

  test.each(["browser", "server"])(
    "given a %s transport error containing the token then diagnostics do not disclose it",
    async (caller) => {
      const { forward, forwarder, logger, apiCalls } = setup({
        apiFetch: async () => {
          throw new Error(SERVER_ACCESS_TOKEN);
        },
      });
      if (caller === "browser") {
        const response = await forward();
        expect(response.status).toBe(502);
        expect(await response.text()).not.toContain(SERVER_ACCESS_TOKEN);
      } else {
        await expect(forwarder.fetchFromServer(METADATA)).rejects.toMatchObject(
          { statusCode: 502 },
        );
      }
      expect(apiCalls()[0][1]?.redirect).toBe("manual");
      expect(logger.error).toHaveBeenCalledOnce();
      expect(inspect(logger.error.mock.calls)).not.toContain(
        SERVER_ACCESS_TOKEN,
      );
    },
  );

  test("given a shared cache write fails with a token in the error then the warning omits it", async () => {
    const { forward, logger } = setup({
      sharedTokenStore: {
        get: async () => null,
        set: async (_key, value) => {
          throw new Error(value.accessToken);
        },
      },
    });
    expect((await forward()).status).toBe(200);
    expect(logger.warn).toHaveBeenCalledOnce();
    expect(inspect(logger.warn.mock.calls)).not.toContain(SERVER_ACCESS_TOKEN);
  });
});

describe("redirects and caching", () => {
  test.each(
    Array.from({ length: 100 }, (_, index) => index + 300).filter(
      (status) => status !== 304,
    ),
  )(
    "given upstream %i then it returns 502 and never follows the redirect",
    async (status) => {
      const { forward, apiCalls } = setup({
        apiFetch: () =>
          new Response(SERVER_ACCESS_TOKEN, {
            status,
            headers: { location: "https://elsewhere.example.test" },
          }),
      });
      const response = await forward(METADATA, { cacheControl: CACHE });
      expect(response.status).toBe(502);
      expect(apiCalls()).toHaveLength(1);
      expect(apiCalls()[0][1]?.redirect).toBe("manual");
      expect(Object.fromEntries(response.headers)).toEqual({
        "cache-control": "no-store",
        "content-type": "application/json",
        [ROUTE_ERROR_HEADER.toLowerCase()]: "true",
        vary: "Origin",
      });
      expect(await response.text()).not.toContain(SERVER_ACCESS_TOKEN);
    },
  );

  test.each([200, 204, 205, 206, 299, 304, 400, 401, 403, 404, 429, 500, 599])(
    "given upstream status %i then cache control follows the status with or without a caller value",
    async (status) => {
      const { forward } = setup({
        apiFetch: () =>
          [204, 205, 304].includes(status)
            ? new Response(null, { status })
            : status === 429
              ? new Response("upstream rate limit", { status })
              : jsonResponse({ status }, status),
      });
      for (const cacheControl of [undefined, CACHE]) {
        const response = await forward(METADATA, { cacheControl });
        expect(response.status).toBe(status);
        expect(response.headers.get("cache-control")).toBe(
          cacheControl && ((status >= 200 && status < 300) || status === 304)
            ? CACHE
            : "no-store",
        );
        expect(response.headers.get(ROUTE_ERROR_HEADER)).toBe(
          status === 429 ? "true" : null,
        );
      }
    },
  );

  test.each([
    ["settings", 503],
    ["token", 502],
    ["transport", 502],
    ["aborted", 502],
    ["timeout", 504],
    ["network error response", 502],
  ] as const)(
    "given a local %s failure then it returns %i without caching",
    async (failure, status) => {
      const controller = new AbortController();
      if (failure === "aborted") controller.abort();
      const { forward, fetchImplementation } = setup({
        environment:
          failure === "settings" ? {} : PREVIEW_ENVIRONMENT_WITH_CREDENTIAL,
        tokenFetch:
          failure === "token" ? () => jsonResponse(null, 403) : undefined,
        apiFetch: async (_input, init) => {
          if (failure === "network error response") return Response.error();
          if (failure === "aborted") {
            init?.signal?.throwIfAborted();
            return jsonResponse({ status: "ok" });
          }
          if (failure === "timeout") {
            return new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener(
                "abort",
                () => reject(init.signal?.reason),
                { once: true },
              );
            });
          }
          throw new Error("fetch failed");
        },
      });
      const response = await forward(METADATA, {
        incomingRequest: new Request(ROUTE_URL, { signal: controller.signal }),
        cacheControl: CACHE,
        responseHeadersTimeoutMilliseconds: 1,
      });
      expect(response.status).toBe(status);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get(ROUTE_ERROR_HEADER)).toBe("true");
      if (failure === "settings")
        expect(fetchImplementation).not.toHaveBeenCalled();
    },
  );
});

describe("origin boundaries", () => {
  const allowedOrigin = "https://dashboard.example.test";
  const foreignOrigin = "https://elsewhere.example.test";
  const policy: CorsPolicy = {
    isAllowedOrigin: (origin) => origin.origin === allowedOrigin,
    allowedMethods: ["GET"],
    allowedRequestHeaders: [],
    exposedResponseHeaders: [],
    preflightMaxAgeSeconds: 600,
  };

  test.each([
    [ROUTE_ORIGIN, "same-origin"],
    [allowedOrigin, "allowed"],
    [foreignOrigin, "refused"],
    ["null", "refused"],
    [`${ROUTE_ORIGIN}/`, "refused"],
    [`${allowedOrigin}/path`, "refused"],
    [`${ROUTE_ORIGIN}:443`, "refused"],
    [`${allowedOrigin}:443`, "refused"],
    ["http://app.example.test", "refused"],
  ])("given origin %s then the decision is %s", (origin, expected) => {
    const request = new Request(ROUTE_URL, { headers: { origin } });
    expect(checkOrigin(request, policy).kind).toBe(expected);
    if (expected === "refused")
      expect(preflightResponse(request, policy).status).toBe(403);
  });

  test.each(["host", "x-forwarded-host"])(
    "given %s differs from the request URL then it cannot establish the route origin",
    (header) => {
      const request = new Request(ROUTE_URL, {
        headers: { origin: foreignOrigin, [header]: "elsewhere.example.test" },
      });
      expect(checkOrigin(request, policy).kind).toBe("refused");
      expect(preflightResponse(request, policy).status).toBe(403);
    },
  );

  test("given a standard Request then a local URL does not make Host authoritative", () => {
    const request = new Request("http://localhost:3000/api/metadata", {
      headers: {
        host: "elsewhere.example.test:3000",
        origin: "http://elsewhere.example.test:3000",
      },
    });
    expect(checkOrigin(request, policy).kind).toBe("refused");
  });
});
