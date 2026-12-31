// Sends one request to the Public API on behalf of a browser, from a route
// handler, and streams the answer back.
//
// Uses Web-standard Request, Response and fetch, and Node's own HTTP client
// only to read an answer undecoded (undecodedRead.ts), so the module works
// in any Next.js route handler on the Node.js runtime and in calculator-app
// files that app/'s TypeScript program also checks.

import {
  createAccessTokenProvider,
  type AccessTokenProvider,
  type ForwardingLogger,
  type SharedTokenStore,
} from "./accessToken";
import { isJsonMediaType } from "./mediaType";
import { errorResponse } from "./responses";
import { readPublicApiSettings, type EnvironmentVariables } from "./settings";
import { readUndecoded } from "./undecodedRead";

export type PublicApiMethod =
  | "GET"
  | "HEAD"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE";

/** A request body sent byte for byte, such as a picture. */
export interface PublicApiBinaryBody {
  readonly bytes: ArrayBuffer;
  /** Its media type, sent as Content-Type, such as "image/png". */
  readonly contentType: string;
}

export interface PublicApiRequest {
  readonly method: PublicApiMethod;
  /**
   * The Public API path, such as "/us/calculate". The calling route has
   * already checked it against its allow list.
   */
  readonly path: string;
  readonly query?: URLSearchParams;
  /** A JSON request body as text, or bytes with their media type. */
  readonly body?: string | PublicApiBinaryBody;
}

export interface ForwardOptions {
  /** The browser's request, whose headers carry the user's identity. */
  readonly incomingRequest: Request;
  /**
   * Cache-Control for a successful (2xx) or 304 answer. Every other answer,
   * and every answer when this is omitted, gets "no-store".
   */
  readonly cacheControl?: string;
  /**
   * When true, a GET or HEAD without a body, from a browser whose
   * Accept-Encoding accepts gzip, asks the Public API for gzip and reads its
   * answer undecoded: the browser gets the Public API's bytes unchanged,
   * with their Content-Encoding and Content-Length, and the answer adds
   * Accept-Encoding to its Vary. Vercel's CDN keeps no answer over 10 MB, so
   * this lets it keep one that is larger only once decoded, such as the
   * search file. Every other request is forwarded as when this is omitted.
   */
  readonly passGzipBody?: boolean;
  /**
   * Test of option A (F5 · 20): a GET or HEAD without a body asks the
   * Public API for gzip, whatever the browser accepts, and reads the answer
   * undecoded. A successful gzip answer's bytes go to the browser as a
   * file, Content-Type application/gzip with no Content-Encoding, for the
   * browser to decompress itself; a successful answer that isn't gzip is
   * refused (502). An error's gzip body is decoded here, so the browser can
   * read it as JSON.
   */
  readonly gzipBodyAsFile?: boolean;
  /** How long to wait for the Public API's response headers. */
  readonly responseHeadersTimeoutMilliseconds?: number;
  /** Headers added to every response, such as CORS headers. */
  readonly responseHeaders?: HeadersInit;
  /**
   * The dashboard the request came from, from the route's own list and never
   * from the request: API v1 records it with the request.
   */
  readonly dashboardName?: string;
}

export interface ServerRequestOptions {
  /** Next.js's fetch options, such as { revalidate: 900 } for its data cache. */
  readonly next?: {
    readonly revalidate?: number | false;
    readonly tags?: string[];
  };
  /** How long to wait for the whole request. */
  readonly timeoutMilliseconds?: number;
  /**
   * The caller's signal. When it aborts, the request stops and
   * fetchFromServer rejects with the signal's reason.
   */
  readonly signal?: AbortSignal;
  /** The dashboard the request is for, as in ForwardOptions. */
  readonly dashboardName?: string;
}

/**
 * Why API v1 cannot be called:
 * - "unknown_route": the path is not one a route may name;
 * - "not_configured": the deployment has no API v1 URL, or a partial
 *   credential;
 * - "credential_unavailable": the server credential could not be obtained;
 * - "unreachable": fetch rejected, so API v1 could not be reached;
 * - "timed_out": API v1 did not answer in time;
 * - "answer_lost": API v1 answered, but the answer was lost while it arrived.
 * The first three are found before anything is sent.
 */
export type PublicApiUnavailableReason =
  | "unknown_route"
  | "not_configured"
  | "credential_unavailable"
  | "unreachable"
  | "timed_out"
  | "answer_lost";

const REASONS_AFTER_SENDING: ReadonlySet<PublicApiUnavailableReason> = new Set([
  "unreachable",
  "timed_out",
  "answer_lost",
]);

/**
 * The Public API cannot be called: it is not configured, the server
 * credential cannot be obtained, or the path is not one a route may name.
 * Or, from fetchFromServer, API v1 could not be reached or did not answer in
 * time. The message is safe to show; details go to the server's log.
 */
export class PublicApiUnavailableError extends Error {
  override name = "PublicApiUnavailableError";
  /**
   * False when the request was never sent (an unknown route, no
   * configuration, or no credential), so sending it again cannot repeat
   * it. True otherwise: API v1 may have received the request and acted on
   * it. Fetch doesn't say whether anything was sent, so this is true even
   * for a connection refused before sending.
   */
  readonly requestMayHaveArrived: boolean;

  constructor(
    message: string,
    /** The status a route would answer with for this failure. */
    readonly statusCode: number,
    readonly reason: PublicApiUnavailableReason,
  ) {
    super(message);
    this.requestMayHaveArrived = REASONS_AFTER_SENDING.has(reason);
  }
}

/**
 * Resolves or rejects as `promise` does, but rejects with the signal's
 * reason as soon as the signal aborts. `promise` keeps running: a token
 * request it waits on may be serving other requests too.
 */
function untilAborted<Value>(
  promise: Promise<Value>,
  signal: AbortSignal | undefined,
): Promise<Value> {
  if (signal === undefined) {
    return promise;
  }
  return new Promise<Value>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

export interface PublicApiForwarder {
  /** Sends a browser's request on to the Public API and streams the answer. */
  forward(
    request: PublicApiRequest,
    options: ForwardOptions,
  ): Promise<Response>;
  /**
   * Sends a request from the server's own code, not on behalf of a browser:
   * no browser headers, only the server credential when one is configured.
   * Resolves with the Public API's response as it is, whatever its status;
   * throws PublicApiUnavailableError when the request cannot be sent.
   */
  fetchFromServer(
    request: PublicApiRequest,
    options?: ServerRequestOptions,
  ): Promise<Response>;
}

export interface PublicApiForwarderOptions {
  /** Usually process.env, read on every request. */
  readonly environment: EnvironmentVariables;
  /** Sent as the User-Agent, so the Public API's logs name the caller. */
  readonly callerName: string;
  readonly sharedTokenStore: SharedTokenStore | null;
  /** The browser's IP address, sent to the Public API as X-Forwarded-For. */
  readonly clientAddress: (request: Request) => string | undefined;
  readonly fetchImplementation?: typeof fetch;
  readonly now?: () => number;
  readonly logger?: ForwardingLogger;
}

export const DEFAULT_RESPONSE_HEADERS_TIMEOUT_MILLISECONDS = 60_000;
export const DEFAULT_SERVER_REQUEST_TIMEOUT_MILLISECONDS = 30_000;

export const USER_AUTHORIZATION_HEADER = "PolicyEngine-User-Authorization";
export const UNAUTHENTICATED_USER_HEADER = "PolicyEngine-Unauthenticated-User";
export const DASHBOARD_NAME_HEADER = "PolicyEngine-Dashboard";

// The only Public API response headers a browser sees. Content-Encoding and
// Content-Length are left out on purpose: fetch has already decompressed the
// body, so the Public API's values no longer describe it. An answer read
// undecoded (ForwardOptions.passGzipBody) passes them too
// (UNDECODED_BODY_HEADERS).
// X-Content-Type-Options (nosniff) and Content-Security-Policy are passed on
// for every answer. API v2 sends them with a published report's picture, so
// that a browser uses its bytes only as an image of its stated type: never as
// a script or a page.
const FORWARDED_RESPONSE_HEADERS = [
  "content-type",
  "etag",
  "last-modified",
  "retry-after",
  "www-authenticate",
  "x-content-type-options",
  "content-security-policy",
  "x-policyengine-request-id",
  "x-policyengine-observability-id",
] as const;

// The headers that describe an undecoded body's bytes, passed with them.
const UNDECODED_BODY_HEADERS = ["content-encoding", "content-length"] as const;

/**
 * Whether an Accept-Encoding header accepts gzip: "gzip", "x-gzip" or "*"
 * with a quality above 0 (RFC 9110, section 12.5.3), where "*" counts only
 * when gzip isn't listed itself.
 */
export function acceptsGzip(acceptEncoding: string | null): boolean {
  if (acceptEncoding === null) {
    return false;
  }
  let gzipQuality: number | undefined;
  let anyCodingQuality: number | undefined;
  for (const item of acceptEncoding.split(",")) {
    const [codingText, ...parameters] = item.split(";");
    const coding = codingText.trim().toLowerCase();
    let quality = 1;
    for (const parameter of parameters) {
      const [parameterName, parameterValue = ""] = parameter.split("=");
      if (parameterName.trim().toLowerCase() === "q") {
        const parsedQuality = Number(parameterValue.trim());
        quality = Number.isFinite(parsedQuality) ? parsedQuality : 0;
      }
    }
    if (coding === "gzip" || coding === "x-gzip") {
      gzipQuality = Math.max(gzipQuality ?? 0, quality);
    } else if (coding === "*") {
      anyCodingQuality = quality;
    }
  }
  return (gzipQuality ?? anyCodingQuality ?? 0) > 0;
}

/**
 * The method to read the Public API's answer undecoded with, or null when
 * the request is forwarded with fetch, decoded (ForwardOptions.passGzipBody).
 */
function undecodedReadMethod(
  publicApiRequest: PublicApiRequest,
  forwardOptions: ForwardOptions,
): "GET" | "HEAD" | null {
  const { method } = publicApiRequest;
  if (
    (method !== "GET" && method !== "HEAD") ||
    publicApiRequest.body !== undefined
  ) {
    return null;
  }
  if (forwardOptions.gzipBodyAsFile === true) {
    return method;
  }
  if (
    forwardOptions.passGzipBody !== true ||
    !acceptsGzip(forwardOptions.incomingRequest.headers.get("accept-encoding"))
  ) {
    return null;
  }
  return method;
}

/** The Content-Type a request body is sent with, if it has one. */
function bodyContentType(body: PublicApiRequest["body"]): string | undefined {
  if (body === undefined) {
    return undefined;
  }
  return typeof body === "string" ? "application/json" : body.contentType;
}

/** What fetch sends: JSON text, or the bytes unchanged. */
function bodyToSend(body: PublicApiRequest["body"]): BodyInit | undefined {
  return body === undefined || typeof body === "string" ? body : body.bytes;
}

// Path segments are letters, digits, "-", "_", "." and "~", and never "." or
// "..", so a path can only name a route on the configured Public API.
const PATH_SEGMENT_PATTERN = /^[A-Za-z0-9._~-]+$/;

export function isForwardablePath(path: string): boolean {
  if (!path.startsWith("/") || path.length < 2) {
    return false;
  }
  return path
    .slice(1)
    .split("/")
    .every(
      (segment) =>
        PATH_SEGMENT_PATTERN.test(segment) &&
        segment !== "." &&
        segment !== "..",
    );
}

function upstreamHeaders(
  incomingRequest: Request,
  publicApiRequest: PublicApiRequest,
  serverToken: string | null,
  callerName: string,
  clientAddress: string | undefined,
  dashboardName: string | undefined,
): Headers {
  // Built from nothing: the browser's cookies, Origin, Referer and every
  // other header stay behind.
  const headers = new Headers();
  headers.set("Accept", "application/json");
  headers.set("User-Agent", callerName);
  const contentType = bodyContentType(publicApiRequest.body);
  if (contentType !== undefined) {
    headers.set("Content-Type", contentType);
  }

  const userAuthorization = incomingRequest.headers.get("authorization");
  if (serverToken !== null) {
    headers.set("Authorization", `Bearer ${serverToken}`);
    if (userAuthorization) {
      headers.set(USER_AUTHORIZATION_HEADER, userAuthorization);
    }
  } else if (userAuthorization) {
    // Without a server credential, the Public API still reads the user's
    // token from Authorization, as it does for a direct browser call.
    headers.set("Authorization", userAuthorization);
  }

  const unauthenticatedUser = incomingRequest.headers.get(
    UNAUTHENTICATED_USER_HEADER,
  );
  if (unauthenticatedUser) {
    headers.set(UNAUTHENTICATED_USER_HEADER, unauthenticatedUser);
  }

  if (publicApiRequest.method === "GET" || publicApiRequest.method === "HEAD") {
    for (const conditionalHeader of ["if-none-match", "if-modified-since"]) {
      const value = incomingRequest.headers.get(conditionalHeader);
      if (value) {
        headers.set(conditionalHeader, value);
      }
    }
  }

  const address = clientAddress?.trim();
  if (address) {
    headers.set("X-Forwarded-For", address);
  }
  if (dashboardName !== undefined) {
    headers.set(DASHBOARD_NAME_HEADER, dashboardName);
  }
  return headers;
}

async function discardBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // The body is not needed; a failure to cancel it changes nothing.
  }
}

/**
 * The browser's answer. `bodyIsUndecoded` says that `upstream` was read
 * undecoded, so its body is the Public API's bytes as they were sent.
 */
async function browserResponse(
  upstream: Response,
  publicApiRequest: PublicApiRequest,
  forwardOptions: ForwardOptions,
  logger: ForwardingLogger,
  bodyIsUndecoded: boolean,
): Promise<Response> {
  const statusCode = upstream.status;
  const extraHeaders = forwardOptions.responseHeaders;

  if (statusCode >= 300 && statusCode < 400 && statusCode !== 304) {
    await discardBody(upstream);
    logger.error(
      `The Public API answered ${publicApiRequest.method} ${publicApiRequest.path} with a redirect (HTTP ${statusCode}).`,
    );
    return errorResponse(
      502,
      "The Public API answered with a redirect.",
      extraHeaders,
    );
  }

  if (statusCode >= 500) {
    logger.error(
      `The Public API answered ${publicApiRequest.method} ${publicApiRequest.path} with HTTP ${statusCode}.`,
    );
  }

  const headers = new Headers(extraHeaders);
  for (const headerName of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(headerName);
    if (value !== null) {
      headers.set(headerName, value);
    }
  }
  const sendsGzipFile =
    bodyIsUndecoded && forwardOptions.gzipBodyAsFile === true;
  if (bodyIsUndecoded && !sendsGzipFile) {
    // The answer depends on whether the browser accepts gzip.
    headers.append("Vary", "Accept-Encoding");
  }

  // Errors from in front of the Public API, such as the load balancer's or
  // the rate limiter's, are not JSON; give the caller JSON with the same
  // status instead.
  if (
    statusCode >= 400 &&
    !isJsonMediaType(upstream.headers.get("content-type"))
  ) {
    await discardBody(upstream);
    headers.delete("content-type");
    return errorResponse(
      statusCode,
      `The Public API answered HTTP ${statusCode}.`,
      headers,
    );
  }

  const isCacheable = statusCode < 300 || statusCode === 304;
  headers.set(
    "Cache-Control",
    isCacheable && forwardOptions.cacheControl
      ? forwardOptions.cacheControl
      : "no-store",
  );

  const hasNoBody =
    statusCode === 204 ||
    statusCode === 304 ||
    publicApiRequest.method === "HEAD";
  let body = hasNoBody ? null : upstream.body;
  if (hasNoBody) {
    await discardBody(upstream);
  } else if (sendsGzipFile) {
    const isGzip =
      upstream.headers.get("content-encoding")?.trim().toLowerCase() === "gzip";
    if (statusCode < 300) {
      if (!isGzip) {
        await discardBody(upstream);
        logger.error(
          `The Public API answered ${publicApiRequest.method} ${publicApiRequest.path} without gzip.`,
        );
        return errorResponse(
          502,
          "The Public API didn't send the file gzip-compressed.",
          extraHeaders,
        );
      }
      headers.set("Content-Type", "application/gzip");
    } else if (isGzip && upstream.body !== null) {
      body = upstream.body.pipeThrough(new DecompressionStream("gzip"));
    }
  } else if (bodyIsUndecoded) {
    for (const headerName of UNDECODED_BODY_HEADERS) {
      const value = upstream.headers.get(headerName);
      if (value !== null) {
        headers.set(headerName, value);
      }
    }
  }
  // Streamed, not buffered: Vercel caps buffered function responses at
  // 4.5 MB, and country metadata is far larger.
  return new Response(body, {
    status: statusCode,
    headers,
  });
}

export function createPublicApiForwarder(
  forwarderOptions: PublicApiForwarderOptions,
): PublicApiForwarder {
  const fetchImplementation: typeof fetch =
    forwarderOptions.fetchImplementation ??
    ((input, init) => globalThis.fetch(input, init));
  const logger = forwarderOptions.logger ?? console;
  const getAccessToken: AccessTokenProvider = createAccessTokenProvider({
    sharedStore: forwarderOptions.sharedTokenStore,
    fetchImplementation,
    now: forwarderOptions.now ?? Date.now,
    logger,
  });

  type Connection =
    | {
        readonly ok: true;
        readonly upstreamUrl: URL;
        readonly serverToken: string | null;
      }
    | { readonly ok: false; readonly error: PublicApiUnavailableError };

  /** Checks the path, reads the settings and gets the server token. */
  async function connect(
    publicApiRequest: PublicApiRequest,
  ): Promise<Connection> {
    if (!isForwardablePath(publicApiRequest.path)) {
      return {
        ok: false,
        error: new PublicApiUnavailableError(
          "Unknown route.",
          404,
          "unknown_route",
        ),
      };
    }

    const settingsResult = readPublicApiSettings(forwarderOptions.environment);
    if (!settingsResult.ok) {
      logger.error(
        `Public API forwarding is not configured: ${settingsResult.problem}`,
      );
      return {
        ok: false,
        error: new PublicApiUnavailableError(
          "The Public API is not configured on this deployment.",
          503,
          "not_configured",
        ),
      };
    }
    const { settings } = settingsResult;

    let serverToken: string | null = null;
    if (settings.credential !== null) {
      try {
        serverToken = await getAccessToken(settings.credential);
      } catch (error) {
        logger.error(
          "Could not obtain a Public API access token:",
          error instanceof Error ? error.message : error,
        );
        return {
          ok: false,
          error: new PublicApiUnavailableError(
            "Could not obtain a credential for the Public API.",
            502,
            "credential_unavailable",
          ),
        };
      }
    }

    const upstreamUrl = new URL(`${settings.baseUrl}${publicApiRequest.path}`);
    if (publicApiRequest.query !== undefined) {
      upstreamUrl.search = publicApiRequest.query.toString();
    }
    return { ok: true, upstreamUrl, serverToken };
  }

  function warnIfCredentialRefused(
    publicApiRequest: PublicApiRequest,
    serverToken: string | null,
    upstream: Response,
  ): void {
    if (
      serverToken !== null &&
      (upstream.status === 401 || upstream.status === 403)
    ) {
      logger.warn(
        `The Public API refused ${publicApiRequest.method} ${publicApiRequest.path} (HTTP ${upstream.status}) although the server credential was sent.`,
      );
    }
  }

  async function forward(
    publicApiRequest: PublicApiRequest,
    forwardOptions: ForwardOptions,
  ): Promise<Response> {
    const extraHeaders = forwardOptions.responseHeaders;
    const { incomingRequest } = forwardOptions;

    const connection = await connect(publicApiRequest);
    if (!connection.ok) {
      return errorResponse(
        connection.error.statusCode,
        connection.error.message,
        extraHeaders,
      );
    }
    const { upstreamUrl, serverToken } = connection;

    const abortController = new AbortController();
    let timedOut = false;
    const timeoutTimer = setTimeout(() => {
      timedOut = true;
      abortController.abort();
    }, forwardOptions.responseHeadersTimeoutMilliseconds ?? DEFAULT_RESPONSE_HEADERS_TIMEOUT_MILLISECONDS);
    // A browser that goes away stops the upstream request, including a
    // response that is still streaming.
    const abortForDisconnectedBrowser = () => abortController.abort();
    if (incomingRequest.signal.aborted) {
      abortController.abort();
    } else {
      incomingRequest.signal.addEventListener(
        "abort",
        abortForDisconnectedBrowser,
        { once: true },
      );
    }

    const headers = upstreamHeaders(
      incomingRequest,
      publicApiRequest,
      serverToken,
      forwarderOptions.callerName,
      forwarderOptions.clientAddress(incomingRequest),
      forwardOptions.dashboardName,
    );
    const undecodedMethod = undecodedReadMethod(
      publicApiRequest,
      forwardOptions,
    );
    let upstream: Response;
    try {
      if (undecodedMethod !== null) {
        headers.set("Accept-Encoding", "gzip");
        // Node's HTTP client never follows a redirect, so a redirect can't
        // carry the server credential, and nothing caches its answer.
        upstream = await readUndecoded(upstreamUrl, {
          method: undecodedMethod,
          headers,
          signal: abortController.signal,
        });
      } else {
        upstream = await fetchImplementation(upstreamUrl, {
          method: publicApiRequest.method,
          headers,
          body: bodyToSend(publicApiRequest.body),
          signal: abortController.signal,
          // Never followed: a redirect would carry the server credential.
          redirect: "manual",
          // Next.js would otherwise decide for itself whether to keep the
          // answer in its data cache.
          cache: "no-store",
        });
      }
    } catch (error) {
      incomingRequest.signal.removeEventListener(
        "abort",
        abortForDisconnectedBrowser,
      );
      if (incomingRequest.signal.aborted && !timedOut) {
        // The browser has gone; nobody will read this answer.
        return errorResponse(
          502,
          "The browser closed the request.",
          extraHeaders,
        );
      }
      if (timedOut) {
        logger.error(
          `The Public API did not answer ${publicApiRequest.method} ${publicApiRequest.path} in time.`,
        );
        return errorResponse(
          504,
          "The Public API did not answer in time.",
          extraHeaders,
        );
      }
      logger.error(
        `Could not reach the Public API for ${publicApiRequest.method} ${publicApiRequest.path}:`,
        error instanceof Error ? error.message : error,
      );
      return errorResponse(
        502,
        "The Public API could not be reached.",
        extraHeaders,
      );
    } finally {
      clearTimeout(timeoutTimer);
    }

    warnIfCredentialRefused(publicApiRequest, serverToken, upstream);
    return browserResponse(
      upstream,
      publicApiRequest,
      forwardOptions,
      logger,
      undecodedMethod !== null,
    );
  }

  async function fetchFromServer(
    publicApiRequest: PublicApiRequest,
    serverOptions: ServerRequestOptions = {},
  ): Promise<Response> {
    const callerSignal = serverOptions.signal;
    callerSignal?.throwIfAborted();
    // Getting the token can take a while; when the caller leaves meanwhile,
    // the abort is the answer at once, not whatever the token request
    // ends with.
    const connection = await untilAborted(
      connect(publicApiRequest),
      callerSignal,
    );
    if (!connection.ok) {
      throw connection.error;
    }
    const { upstreamUrl, serverToken } = connection;

    const headers = new Headers({
      Accept: "application/json",
      "User-Agent": forwarderOptions.callerName,
    });
    const contentType = bodyContentType(publicApiRequest.body);
    if (contentType !== undefined) {
      headers.set("Content-Type", contentType);
    }
    if (serverToken !== null) {
      headers.set("Authorization", `Bearer ${serverToken}`);
    }
    if (serverOptions.dashboardName !== undefined) {
      headers.set(DASHBOARD_NAME_HEADER, serverOptions.dashboardName);
    }

    const timeoutSignal = AbortSignal.timeout(
      serverOptions.timeoutMilliseconds ??
        DEFAULT_SERVER_REQUEST_TIMEOUT_MILLISECONDS,
    );
    const init: RequestInit & { next?: ServerRequestOptions["next"] } = {
      method: publicApiRequest.method,
      headers,
      body: bodyToSend(publicApiRequest.body),
      signal:
        callerSignal === undefined
          ? timeoutSignal
          : AbortSignal.any([timeoutSignal, callerSignal]),
      // Never followed: a redirect would carry the server credential.
      redirect: "manual",
    };
    if (serverOptions.next !== undefined) {
      init.next = serverOptions.next;
    }
    let upstream: Response;
    try {
      upstream = await fetchImplementation(upstreamUrl, init);
    } catch (error) {
      if (callerSignal?.aborted) {
        throw callerSignal.reason;
      }
      const timedOut =
        error instanceof DOMException && error.name === "TimeoutError";
      logger.error(
        timedOut
          ? `The Public API did not answer ${publicApiRequest.method} ${publicApiRequest.path} in time.`
          : `Could not reach the Public API for ${publicApiRequest.method} ${publicApiRequest.path}:`,
        error instanceof Error ? error.message : error,
      );
      // The request was sent, so API v1 may have received it.
      throw timedOut
        ? new PublicApiUnavailableError(
            "The Public API did not answer in time.",
            504,
            "timed_out",
          )
        : new PublicApiUnavailableError(
            "The Public API could not be reached.",
            502,
            "unreachable",
          );
    }
    warnIfCredentialRefused(publicApiRequest, serverToken, upstream);
    return upstream;
  }

  return { forward, fetchFromServer };
}
