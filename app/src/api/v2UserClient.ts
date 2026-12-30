import { BASE_URL } from '@/constants';
import { ROUTE_ERROR_HEADER } from '@/libs/publicApiRoute/sameOriginRoute';
import type { V2Envelope, V2PageResult } from '@/types/v2User';

/**
 * Fetch wrapper for the PolicyEngine API's saved-work routes
 * (`${BASE_URL}/v2/me*` and `/v2/user-*`). Every request carries who it
 * is made as: a signed-in session's access token (`Authorization: Bearer …`),
 * or, signed out, this browser's unauthenticated user
 * (`PolicyEngine-Unauthenticated-User: <uuid>`). The server derives the
 * owner from that, so callers never send a user ID in a body or query.
 * Shared reports (`/v2/shared-reports`) are read with no credential.
 * Responses are the API's `{status, message, result}` envelope, unwrapped
 * to `result`.
 */

/** Names this browser's unauthenticated user on a signed-out request. */
export const UNAUTHENTICATED_USER_HEADER = 'PolicyEngine-Unauthenticated-User';

/** Largest page the list routes serve. */
export const V2_MAX_PAGE_SIZE = 500;

/**
 * A failed signed-in request: HTTP status (0 for a network failure), the
 * API's message, and the API's `code` when its error names one (such as
 * `email_not_verified`), else null.
 */
export class V2ApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  /**
   * On a 422 `unknown_variables` refusal answered through this client
   * (createV2UserClient's `request`), the variables the model API v2 runs
   * lacks, so a request can be sent again without them; null otherwise.
   * Errors from the typed client (requireBody) don't carry it: their
   * callers read the refusal with unknownVariablesOf.
   */
  readonly unknownVariables: readonly string[] | null;
  /**
   * Whether the Public API itself answered with this error. The
   * calculator's same-origin route writes some errors itself (such as a 502
   * when it can't reach the Public API, marked with ROUTE_ERROR_HEADER), and
   * a proxy may answer without the Public API's error envelope; neither
   * says anything about what the Public API did.
   */
  readonly fromPublicApi: boolean;

  constructor(
    status: number,
    message: string,
    {
      code = null,
      fromPublicApi = false,
      unknownVariables = null,
    }: {
      code?: string | null;
      fromPublicApi?: boolean;
      unknownVariables?: readonly string[] | null;
    } = {}
  ) {
    super(message);
    this.name = 'V2ApiError';
    this.status = status;
    this.code = code;
    this.fromPublicApi = fromPublicApi;
    this.unknownVariables = unknownVariables;
  }
}

export function isV2ApiError(error: unknown, status?: number): error is V2ApiError {
  return error instanceof V2ApiError && (status === undefined || error.status === status);
}

export type AccessTokenGetter = () => Promise<string | null>;

/**
 * Who requests are made as: a signed-in session, this browser's
 * unauthenticated user, or no one (routes anyone may call).
 */
export type V2Credentials =
  | { kind: 'session'; getAccessToken: AccessTokenGetter }
  | { kind: 'unauthenticated'; userId: string }
  | { kind: 'none' };

type QueryValue = string | number | boolean | null | undefined;
export type V2Query = Record<string, QueryValue>;

export interface V2RequestOptions {
  query?: V2Query;
  body?: unknown;
  /** Extra request headers (the upgrade sends the browser's user beside the session). */
  headers?: Record<string, string>;
}

export interface V2UserClient {
  /** Sends a request and returns the envelope's `result` (undefined for 204). */
  request: <R>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    options?: V2RequestOptions
  ) => Promise<R>;
  /** Reads every page of a list route. */
  listAll: <T>(path: string, query?: V2Query) => Promise<T[]>;
}

export interface CreateV2UserClientOptions {
  credentials: V2Credentials;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Messages for errors that arrive without one from the API. 409 and 422
 * cover several causes on the server, so their messages name the likely
 * ones rather than asserting one.
 */
/** The token request itself failed (no network, a timeout); the session may be fine. */
const SIGN_IN_UNREACHABLE_MESSAGE =
  'Could not reach the sign-in service. Check your connection and try again.';

const STATUS_MESSAGES: Record<number, string> = {
  400: 'The request was not valid.',
  401: 'Your session has ended. Sign in again to continue.',
  403: 'This account cannot use saved work.',
  404: 'Not found.',
  409: 'This conflicts with what is already saved: it may exist already, or be kept up to date from elsewhere.',
  413: 'Too much data in one request.',
  422: 'This could not be saved: something in it is not valid, or something it refers to may no longer exist.',
  503: 'Saved work is temporarily unavailable.',
};

function queryString(query: V2Query | undefined): string {
  if (!query) {
    return '';
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) {
      params.set(key, String(value));
    }
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

async function readEnvelope(response: Response): Promise<V2Envelope<unknown> | null> {
  try {
    return (await response.json()) as V2Envelope<unknown>;
  } catch {
    return null;
  }
}

/** The message for a failed response: the API's own, else one for its status. */
export function failureMessage(status: number, apiMessage?: string | null): string {
  return apiMessage || STATUS_MESSAGES[status] || `Request failed (${status})`;
}

/** The header naming who a request is made as. */
export async function credentialHeaders(
  credentials: V2Credentials
): Promise<Record<string, string>> {
  if (credentials.kind === 'none') {
    return {};
  }
  if (credentials.kind === 'unauthenticated') {
    return { [UNAUTHENTICATED_USER_HEADER]: credentials.userId };
  }
  let token: string | null;
  try {
    token = await credentials.getAccessToken();
  } catch {
    throw new V2ApiError(0, SIGN_IN_UNREACHABLE_MESSAGE);
  }
  if (!token) {
    throw new V2ApiError(401, STATUS_MESSAGES[401]);
  }
  return { Authorization: `Bearer ${token}` };
}

export function createV2UserClient({
  credentials,
  baseUrl,
  fetchImpl,
}: CreateV2UserClientOptions): V2UserClient {
  async function request<R>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    { query, body, headers: extraHeaders }: V2RequestOptions = {}
  ): Promise<R> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...extraHeaders,
      ...(await credentialHeaders(credentials)),
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    // Resolved per request so building a client never touches configuration.
    const url = `${baseUrl ?? BASE_URL}/v2/${path.replace(/^\/+/, '')}${queryString(query)}`;
    let response: Response;
    try {
      response = await (fetchImpl ?? fetch)(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      throw new V2ApiError(
        0,
        error instanceof Error ? `Network error: ${error.message}` : 'Network error'
      );
    }

    if (response.status === 204) {
      return undefined as R;
    }

    const envelope = await readEnvelope(response);
    if (!response.ok) {
      throw new V2ApiError(response.status, failureMessage(response.status, envelope?.message), {
        code: typeof envelope?.code === 'string' ? envelope.code : null,
        fromPublicApi:
          envelope?.status === 'error' && response.headers.get(ROUTE_ERROR_HEADER) !== 'true',
        unknownVariables: Array.isArray(envelope?.unknown_variables)
          ? envelope.unknown_variables.filter((name): name is string => typeof name === 'string')
          : null,
      });
    }
    if (!envelope || envelope.status !== 'ok') {
      throw new V2ApiError(
        response.status,
        envelope?.message || 'Unexpected response from the API'
      );
    }
    return envelope.result as R;
  }

  async function listAll<T>(path: string, query: V2Query = {}): Promise<T[]> {
    const items: T[] = [];
    let offset = 0;
    // A generous cap keeps a misbehaving server from looping forever.
    for (let page = 0; page < 100; page += 1) {
      const result = await request<V2PageResult<T>>('GET', path, {
        query: { ...query, offset, limit: V2_MAX_PAGE_SIZE },
      });
      items.push(...result.items);
      if (!result.has_more || result.items.length === 0) {
        break;
      }
      offset += result.items.length;
    }
    return items;
  }

  return { request, listAll };
}
