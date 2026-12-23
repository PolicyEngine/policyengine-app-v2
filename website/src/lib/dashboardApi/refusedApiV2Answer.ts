// The answer a website route gives when API v2 doesn't give it what it
// asked for: API v2's own refusal passed on, with its status, body and
// Retry-After, or the website's own 502 when API v2's answer can't be
// read or is a redirect.

import {
  errorResponse,
  isJsonObject,
  type ForwardingLogger,
} from "@policyengine/public-api-forwarding";

import {
  withAnswerIds,
  type ApiV2AnswerIds,
} from "@/lib/publicApi/apiV2AnswerIds";

/** An answer of API v2's that the route can't use as it is. */
export interface ApiV2Refusal extends ApiV2AnswerIds {
  /** The HTTP status of API v2's answer. */
  readonly statusCode: number;
  /** The answer's parsed body, or null when it was empty or not JSON. */
  readonly body: unknown;
  /**
   * API v2's message, or the website's own when API v2 gave none or the
   * answer can't be read: in the server's log, and in the answer when its
   * body isn't API v2's JSON.
   */
  readonly message: string;
  /** Seconds from the answer's Retry-After, when it had one. */
  readonly retryAfterSeconds: number | null;
}

export interface RefusedApiV2AnswerOptions {
  /** What the request was for, in the server's log: "a household calculation". */
  readonly requestDescription: string;
  /** Headers added to every answer, such as CORS headers. */
  readonly responseHeaders?: HeadersInit;
  readonly logger: Pick<ForwardingLogger, "error">;
  /**
   * The status and body to answer with when the body is API v2's own error
   * answer, `{status: "error", …}`: API v2's status and body by default.
   */
  readonly apiV2ErrorAnswer?: (refusal: ApiV2Refusal) => {
    readonly statusCode: number;
    readonly body: unknown;
  };
}

/**
 * A JSON answer reporting an outcome API v2 decided; unlike
 * errorResponse's, not marked as the route's own error. Never cached.
 */
export function unmarkedJsonAnswer(
  statusCode: number,
  body: BodyInit,
  headers: Headers,
): Response {
  headers.set("Content-Type", "application/json");
  headers.set("Cache-Control", "no-store");
  return new Response(body, { status: statusCode, headers });
}

/**
 * API v2's refusal, as the route answers it: 502 when API v2's answer came
 * with a success status but can't be read, or is a redirect; otherwise API
 * v2's status and Retry-After, with its body when that is API v2's JSON,
 * or the website's error with the refusal's message when it isn't, such as
 * a load balancer's error page. Refusals of 500 or more, and the 502s, are
 * logged.
 */
export function refusedApiV2Answer(
  refusal: ApiV2Refusal,
  options: RefusedApiV2AnswerOptions,
): Response {
  const { requestDescription, responseHeaders, logger } = options;
  const answerDescription = `HTTP ${refusal.statusCode}, request ${refusal.requestId ?? "unknown"}`;
  if (refusal.statusCode < 300) {
    logger.error(
      `API v2's answer for ${requestDescription} could not be read (${answerDescription}): ${refusal.message}`,
    );
    return errorResponse(
      502,
      "API v2's answer could not be read.",
      responseHeaders,
    );
  }
  if (refusal.statusCode < 400) {
    logger.error(
      `API v2 answered ${requestDescription} with a redirect (${answerDescription}).`,
    );
    return errorResponse(
      502,
      "API v2 answered with a redirect.",
      responseHeaders,
    );
  }
  if (refusal.statusCode >= 500) {
    logger.error(
      `API v2 answered ${requestDescription} with ${answerDescription}: ${refusal.message}`,
    );
  }

  const headers = withAnswerIds(responseHeaders, refusal);
  if (refusal.retryAfterSeconds !== null) {
    headers.set("Retry-After", String(refusal.retryAfterSeconds));
  }
  if (!isJsonObject(refusal.body) || refusal.body.status !== "error") {
    return errorResponse(refusal.statusCode, refusal.message, headers);
  }
  const answer = options.apiV2ErrorAnswer?.(refusal) ?? {
    statusCode: refusal.statusCode,
    body: refusal.body,
  };
  return unmarkedJsonAnswer(
    answer.statusCode,
    JSON.stringify(answer.body),
    headers,
  );
}
