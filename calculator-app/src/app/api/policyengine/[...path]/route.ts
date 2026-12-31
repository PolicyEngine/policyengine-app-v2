// app.policyengine.org's own route to the Public API:
// /api/policyengine/{Public API path}, same-origin, so the browser needs no
// CORS and sends no preflights. It forwards only the operations the
// calculator calls (app/src/libs/publicApiRoute/allowList.ts) through the
// shared forwarding package, with the calculator's own server credential
// when one is configured, and answers 404 for any other path or method.
// Like calculator-app/src/app/api/uk-chat/[...path]/route.ts, it is an
// allow-listed proxy, never an open one.
//
// Handlers use Web-standard Request/Response (not next/server): these
// files are also typechecked inside app/tsconfig.json's program.

import {
  checkOrigin,
  corsResponseHeaders,
  errorResponse,
  isJsonMediaType,
  ROUTE_ERROR_HEADER,
  isLocalDevelopmentOrigin,
  preflightResponse,
  type CorsPolicy,
  type PublicApiRequest,
} from "@policyengine/public-api-forwarding";

import {
  MAXIMUM_PUBLICATION_IMAGE_BYTES,
  publicationImageMediaType,
} from "@/libs/flagship/publishedReportImage";

import {
  catalogCacheHeaders,
  FORWARDED_METHODS,
  GZIP_FILE_QUERY,
  PUBLIC_API_WAIT_MILLISECONDS,
  PUBLIC_API_ROUTE_PREFIX,
  matchAllowedOperation,
  type AllowedOperation,
} from "@/libs/publicApiRoute/allowList";

import { calculatorPublicApi } from "../../calculatorPublicApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// A household calculation, or any answer from a starting Public API
// instance, can take minutes. The route may run for 800 s, Vercel Pro's
// standard limit on Fluid compute: a token request of up to 10 s, a wait of
// up to 750 s (PUBLIC_API_WAIT_MILLISECONDS) and then the streamed answer.
// calculator-app/vercel.json turns on Vercel's request cancellation for
// this route, so a browser that goes away stops the function and its
// request to the Public API, rather than holding them for that long.
// Cancellation applies to every method: a write the browser has fully sent
// is dropped if the browser goes away before the route forwards it, which
// is usually milliseconds and at most the token request. Browsers calling
// the Public API directly had no such window.
export const maxDuration = 800;

// The calculator's own pages are same-origin. Only local work on another
// port, such as the Vite dev server or Storybook, needs CORS.
const LOCAL_DEVELOPMENT_CORS_POLICY: CorsPolicy = {
  isAllowedOrigin: isLocalDevelopmentOrigin,
  allowedMethods: FORWARDED_METHODS,
  allowedRequestHeaders: [
    "Content-Type",
    "Authorization",
    "PolicyEngine-Unauthenticated-User",
  ],
  exposedResponseHeaders: [
    "Retry-After",
    "X-PolicyEngine-Request-Id",
    "X-PolicyEngine-Observability-Id",
    ROUTE_ERROR_HEADER,
  ],
  preflightMaxAgeSeconds: 600,
};

/**
 * The request's bytes, or null once they pass `maximumBytes`, in which case
 * the rest is never read.
 */
async function readAtMost(
  request: Request,
  maximumBytes: number,
): Promise<ArrayBuffer | null> {
  if (request.body === null) {
    return new ArrayBuffer(0);
  }
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let byteCount = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    byteCount += value.byteLength;
    if (byteCount > maximumBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    parts.push(value);
  }
  const bytes = new Uint8Array(byteCount);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return bytes.buffer;
}

const PICTURE_TOO_LARGE = `A picture can be at most 1 MiB (${MAXIMUM_PUBLICATION_IMAGE_BYTES.toLocaleString("en-US")} bytes).`;

/**
 * The body to forward, or the answer refusing it: a picture's bytes, as API
 * v2 takes them (PNG, JPEG or WebP, at most 1 MiB), or JSON text. Methods
 * without a body forward none.
 */
async function requestBody(
  request: Request,
  operation: AllowedOperation,
  corsHeaders: HeadersInit,
): Promise<PublicApiRequest["body"] | Response> {
  if (
    request.method !== "POST" &&
    request.method !== "PUT" &&
    request.method !== "PATCH"
  ) {
    return undefined;
  }

  if (operation.body === "image") {
    // Refused before it is read: API v2 would refuse it too.
    const mediaType = publicationImageMediaType(
      request.headers.get("content-type"),
    );
    if (mediaType === null) {
      return errorResponse(
        415,
        "Send the picture as image/png, image/jpeg or image/webp.",
        corsHeaders,
      );
    }
    const statedLength = Number(request.headers.get("content-length"));
    if (statedLength > MAXIMUM_PUBLICATION_IMAGE_BYTES) {
      return errorResponse(413, PICTURE_TOO_LARGE, corsHeaders);
    }
    // A browser may send it in parts without stating its length.
    const bytes = await readAtMost(request, MAXIMUM_PUBLICATION_IMAGE_BYTES);
    if (bytes === null) {
      return errorResponse(413, PICTURE_TOO_LARGE, corsHeaders);
    }
    return { bytes, contentType: mediaType };
  }

  const bodyText = await request.text();
  if (bodyText === "") {
    return undefined;
  }
  if (!isJsonMediaType(request.headers.get("content-type"))) {
    return errorResponse(
      415,
      "Send the request body as application/json.",
      corsHeaders,
    );
  }
  return bodyText;
}

async function forwardAllowedOperation(request: Request): Promise<Response> {
  const originCheck = checkOrigin(request, LOCAL_DEVELOPMENT_CORS_POLICY);
  if (originCheck.kind === "refused") {
    return errorResponse(403, "Pages on this origin may not call this route.", {
      Vary: "Origin",
    });
  }
  const corsHeaders = corsResponseHeaders(
    originCheck,
    LOCAL_DEVELOPMENT_CORS_POLICY,
  );

  // The raw path, before any decoding, so "%2F" or "%2E" cannot form a new
  // segment that the allow list would then match.
  const requestUrl = new URL(request.url);
  if (!requestUrl.pathname.startsWith(`${PUBLIC_API_ROUTE_PREFIX}/`)) {
    return errorResponse(404, "Unknown route.", corsHeaders);
  }
  const publicApiPath = requestUrl.pathname.slice(
    PUBLIC_API_ROUTE_PREFIX.length,
  );
  const operation = matchAllowedOperation(request.method, publicApiPath);
  if (operation === null) {
    return errorResponse(404, "Unknown route.", corsHeaders);
  }

  let query = requestUrl.search ? requestUrl.searchParams : undefined;
  if (operation.sendsGzipFile === true) {
    // Only the gzip file is sent: the decoded file is too large for Vercel's
    // CDN. Nothing is sent to API v2 for another query.
    if (
      requestUrl.searchParams.get(GZIP_FILE_QUERY.name) !==
      GZIP_FILE_QUERY.value
    ) {
      return errorResponse(
        400,
        `Read the search file with ${GZIP_FILE_QUERY.name}=${GZIP_FILE_QUERY.value}.`,
        corsHeaders,
      );
    }
    query = new URLSearchParams(requestUrl.searchParams);
    query.delete(GZIP_FILE_QUERY.name);
  }

  const body = await requestBody(request, operation, corsHeaders);
  if (body instanceof Response) {
    return body;
  }

  return calculatorPublicApi.forward(
    {
      method: request.method as (typeof FORWARDED_METHODS)[number],
      path: publicApiPath,
      query,
      body,
    },
    {
      incomingRequest: request,
      responseHeaders: corsHeaders,
      ...catalogCacheHeaders(operation, requestUrl.searchParams),
      responseHeadersTimeoutMilliseconds: PUBLIC_API_WAIT_MILLISECONDS,
      gzipBodyAsFile: operation.sendsGzipFile === true,
    },
  );
}

export function OPTIONS(request: Request): Response {
  return preflightResponse(request, LOCAL_DEVELOPMENT_CORS_POLICY);
}

export const GET = forwardAllowedOperation;
export const POST = forwardAllowedOperation;
export const PUT = forwardAllowedOperation;
export const PATCH = forwardAllowedOperation;
export const DELETE = forwardAllowedOperation;
