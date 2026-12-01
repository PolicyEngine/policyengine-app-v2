// Cross-origin rules for the routes that forward to the Public API.
//
// CORS only stops other sites' pages from reading a response; it does not
// stop a request from running. So a request whose Origin is neither the
// route's own site nor an allowed one is refused outright (403) before it
// reaches the Public API, and so is a browser request without an Origin
// that Sec-Fetch-Site marks as coming from another site.

export interface CorsPolicy {
  /** Whether a page at this origin, other than the route's own, may call it. */
  readonly isAllowedOrigin: (origin: URL) => boolean;
  readonly allowedMethods: readonly string[];
  readonly allowedRequestHeaders: readonly string[];
  readonly exposedResponseHeaders: readonly string[];
  readonly preflightMaxAgeSeconds: number;
}

export type OriginCheck =
  | { readonly kind: "no-origin" }
  | { readonly kind: "same-origin" }
  | { readonly kind: "allowed"; readonly origin: string }
  | { readonly kind: "refused" };

const LOCAL_DEVELOPMENT_HOST_NAMES = new Set(["localhost", "127.0.0.1"]);
const NEXT_LISTENER_HOST_NAMES = new Set([
  ...LOCAL_DEVELOPMENT_HOST_NAMES,
  "[::1]",
  "0.0.0.0",
  "[::]",
]);

/** http://localhost and http://127.0.0.1, on any port. */
export function isLocalDevelopmentOrigin(origin: URL): boolean {
  return (
    origin.protocol === "http:" &&
    LOCAL_DEVELOPMENT_HOST_NAMES.has(origin.hostname)
  );
}

function isRouteOrigin(request: Request, origin: URL): boolean {
  const routeUrl = new URL(request.url);
  // Standalone Next can build the request URL from its listen address.
  // For those URLs, Host carries the browser's requested authority.
  if (
    "nextUrl" in request &&
    process.env.VERCEL !== "1" &&
    NEXT_LISTENER_HOST_NAMES.has(routeUrl.hostname)
  ) {
    const host = request.headers.get("host");
    if (host !== null) {
      return (
        origin.protocol === routeUrl.protocol &&
        origin.port === routeUrl.port &&
        origin.host === host.toLowerCase()
      );
    }
  }
  return origin.origin === routeUrl.origin;
}

// Browsers send no Origin on a GET made by an <img>, a <script> or a
// no-cors fetch, but they do say where it came from in Sec-Fetch-Site.
const OTHER_SITE_FETCH_SITES = new Set(["cross-site", "same-site"]);

export function checkOrigin(request: Request, policy: CorsPolicy): OriginCheck {
  const originHeader = request.headers.get("origin");
  if (originHeader === null) {
    // A server, or a browser on the route's own origin, may call without
    // one; another site's page may not.
    const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
    return fetchSite !== undefined && OTHER_SITE_FETCH_SITES.has(fetchSite)
      ? { kind: "refused" }
      : { kind: "no-origin" };
  }

  let origin: URL;
  try {
    origin = new URL(originHeader);
  } catch {
    // Includes "null", which sandboxed frames and local files send.
    return { kind: "refused" };
  }
  if (origin.origin !== originHeader) {
    return { kind: "refused" };
  }
  if (isRouteOrigin(request, origin)) {
    return { kind: "same-origin" };
  }
  return policy.isAllowedOrigin(origin)
    ? { kind: "allowed", origin: origin.origin }
    : { kind: "refused" };
}

/** Headers for a response to an actual (not preflight) request. */
export function corsResponseHeaders(
  check: OriginCheck,
  policy: CorsPolicy,
): Headers {
  // Every answer varies by Origin, so no cache hands one origin's answer
  // to another.
  const headers = new Headers({ Vary: "Origin" });
  if (check.kind === "allowed") {
    headers.set("Access-Control-Allow-Origin", check.origin);
    if (policy.exposedResponseHeaders.length > 0) {
      headers.set(
        "Access-Control-Expose-Headers",
        policy.exposedResponseHeaders.join(", "),
      );
    }
  }
  return headers;
}

/** The answer to an OPTIONS preflight request. */
export function preflightResponse(
  request: Request,
  policy: CorsPolicy,
): Response {
  const check = checkOrigin(request, policy);
  if (check.kind === "refused") {
    return new Response(null, {
      status: 403,
      headers: { Vary: "Origin", "Cache-Control": "no-store" },
    });
  }
  const headers = corsResponseHeaders(check, policy);
  headers.set("Allow", [...policy.allowedMethods, "OPTIONS"].join(", "));
  if (check.kind === "allowed") {
    headers.set(
      "Access-Control-Allow-Methods",
      [...policy.allowedMethods, "OPTIONS"].join(", "),
    );
    headers.set(
      "Access-Control-Allow-Headers",
      policy.allowedRequestHeaders.join(", "),
    );
    headers.set(
      "Access-Control-Max-Age",
      String(policy.preflightMaxAgeSeconds),
    );
  }
  return new Response(null, { status: 204, headers });
}
