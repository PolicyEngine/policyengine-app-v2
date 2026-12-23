// A browser client for www.policyengine.org's dashboard API. Dashboards use
// it instead of calling the Public API directly: the website's server adds
// PolicyEngine's credential, so the dashboard needs none.

import {
  EconomyComparisonTimeoutError,
  PolicyEngineApiError,
} from "./errors.js";
import type {
  CatalogDynamicParameters,
  CatalogParameterChild,
  CatalogParameters,
  CatalogVariables,
  Country,
  DashboardApiAnswer,
  EconomyComparisonPollOptions,
  EconomyComparisonRequest,
  HouseholdCalculationRequest,
  ParameterSearchFile,
  PolicyCreationRequest,
  RequestOptions,
} from "./types.js";

export const DEFAULT_BASE_URL = "https://www.policyengine.org";
export const DEFAULT_POLL_INTERVAL_MILLISECONDS = 5_000;
export const DEFAULT_POLL_TIMEOUT_MILLISECONDS = 30 * 60_000;
/**
 * How long polling waits after a 429 that names no Retry-After. The
 * dashboard API's firewall answers a request over its rate limit that way,
 * and counts requests in fixed windows this long.
 */
export const RATE_LIMIT_WAIT_MILLISECONDS = 60_000;

/** setTimeout runs any longer delay at once, so no wait is longer. */
const LONGEST_TIMER_MILLISECONDS = 2 ** 31 - 1;

const RATE_LIMITED_STATUS = 429;
/**
 * The shortest wait after a 429, whatever Retry-After and the polling
 * interval say, so that polling cannot read again at once, over and over.
 */
const SHORTEST_RATE_LIMIT_WAIT_MILLISECONDS = 1_000;
/** Brief gateway failures, which polling waits out and retries. */
const GATEWAY_FAILURE_STATUSES = new Set([502, 503, 504]);
/** How many gateway failures polling retries after the last answer. */
const MAXIMUM_GATEWAY_RETRIES_SINCE_LAST_ANSWER = 3;

/** The most children that API v2 gives in one answer. */
const PARAMETER_CHILDREN_PAGE_SIZE = 500;
/** The format of the parameter search file that ParameterSearchFile describes. */
const SUPPORTED_SEARCH_FILE_FORMAT = 2;

export interface PolicyEngineApiClientOptions {
  /**
   * Where the dashboard API is served, without a trailing slash.
   * https://www.policyengine.org by default; "" calls the page's own origin.
   */
  readonly baseUrl?: string;
  /** The fetch to use; the global fetch by default. */
  readonly fetch?: typeof fetch;
  /** Sent as PolicyEngine-Unauthenticated-User when the page has one. */
  readonly unauthenticatedUserId?: string;
}

export interface PolicyEngineApiClient {
  /**
   * Calculates a household; resolves with the calculated household. The
   * type argument names its shape; it is not checked at run time.
   */
  calculateHousehold<Result = unknown>(
    request: HouseholdCalculationRequest,
    options?: RequestOptions,
  ): Promise<Result>;
  /** Stores parameter changes as a policy; resolves with its ID. */
  createPolicy(
    request: PolicyCreationRequest,
    options?: RequestOptions,
  ): Promise<number>;
  /** Reads an economy comparison once; it may still be computing. */
  getEconomyComparison<Result = unknown>(
    request: EconomyComparisonRequest,
    options?: RequestOptions,
  ): Promise<DashboardApiAnswer<Result>>;
  /** Polls an economy comparison until it finishes; resolves with its result. */
  compareEconomy<Result = unknown>(
    request: EconomyComparisonRequest,
    options?: EconomyComparisonPollOptions,
  ): Promise<Result>;
  /**
   * Reads the versions PolicyEngine runs for a country now:
   * `{version, policyengine_version}`, the country package's version, such
   * as policyengine-us's, and the version of the `policyengine` Python
   * package.
   */
  getMetadata<Result = unknown>(
    country: Country,
    options?: RequestOptions,
  ): Promise<Result>;
  /** Reads every variable of a country's model. */
  getVariables(
    country: Country,
    options?: RequestOptions,
  ): Promise<CatalogVariables>;
  /**
   * Reads what is directly in one folder of policy parameters, such as
   * "gov.irs.credits": its folders and its parameters, without values. ""
   * is the top level. A folder of more than 500 takes several requests. It
   * throws when they answer for two versions of the model, which happens
   * only within an hour of an update, while older answers are still kept.
   */
  getParameterChildren(
    country: Country,
    parentPath: string,
    options?: RequestOptions,
  ): Promise<CatalogParameterChild[]>;
  /**
   * Reads the named policy parameters, 1 to 100 of them, with their values
   * under current law.
   */
  getParameters(
    country: Country,
    names: readonly string[],
    options?: RequestOptions,
  ): Promise<CatalogParameters>;
  /**
   * Reads every dynamic parameter, such as a labour supply elasticity, with
   * its values. The other parameter reads leave these out.
   */
  getDynamicParameters(
    country: Country,
    options?: RequestOptions,
  ): Promise<CatalogDynamicParameters>;
  /**
   * Reads the list of the parameters under "gov", for a search: each one's
   * name and label, and the unit and description of those that app v3 lets a
   * reform change. It is large: about 24 MB for the US, 1 MB compressed.
   */
  getParameterSearchFile(
    country: Country,
    options?: RequestOptions,
  ): Promise<ParameterSearchFile>;
}

function retryAfterSeconds(response: Response): number | null {
  const value = response.headers.get("retry-after");
  if (value === null) {
    return null;
  }
  // A delay is decimal digits only; a date, or anything else, is ignored.
  const digits = value.trim();
  if (!/^[0-9]+$/.test(digits)) {
    return null;
  }
  const seconds = Number(digits);
  return Number.isFinite(seconds) ? seconds : null;
}

function messageFrom(body: unknown, fallback: string): string {
  if (typeof body === "object" && body !== null) {
    const message = (body as { message?: unknown }).message;
    if (typeof message === "string" && message.length > 0) {
      return message;
    }
  }
  return fallback;
}

function waitFor(milliseconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function createPolicyEngineApiClient(
  clientOptions: PolicyEngineApiClientOptions = {},
): PolicyEngineApiClient {
  const baseUrl = (clientOptions.baseUrl ?? DEFAULT_BASE_URL).replace(
    /\/+$/,
    "",
  );
  const fetchImplementation: typeof fetch =
    clientOptions.fetch ?? ((input, init) => globalThis.fetch(input, init));

  async function send(
    method: "GET" | "POST",
    path: string,
    body: unknown,
    signal: AbortSignal | undefined,
  ): Promise<{ response: Response; body: unknown }> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    if (clientOptions.unauthenticatedUserId) {
      headers["PolicyEngine-Unauthenticated-User"] =
        clientOptions.unauthenticatedUserId;
    }

    let response: Response;
    try {
      response = await fetchImplementation(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        // The dashboard API reads no cookies.
        credentials: "omit",
        signal,
      });
    } catch (error) {
      if (signal?.aborted) {
        throw error;
      }
      throw new PolicyEngineApiError(
        `The dashboard API could not be reached: ${error instanceof Error ? error.message : String(error)}`,
        null,
      );
    }

    // Read the whole answer first, so that an abort or a dropped connection
    // while it arrives is not mistaken for an answer that is not JSON.
    let answerText: string;
    try {
      answerText = await response.text();
    } catch (error) {
      if (signal?.aborted) {
        throw error;
      }
      throw new PolicyEngineApiError(
        `The dashboard API's answer could not be read: ${error instanceof Error ? error.message : String(error)}`,
        null,
      );
    }
    let answerBody: unknown = null;
    try {
      answerBody = answerText === "" ? null : JSON.parse(answerText);
    } catch {
      // Not JSON, such as a platform error page; the status still tells.
    }
    return { response, body: answerBody };
  }

  function refusal(response: Response, body: unknown): PolicyEngineApiError {
    return new PolicyEngineApiError(
      messageFrom(body, `The dashboard API answered HTTP ${response.status}.`),
      response.status,
      body,
      retryAfterSeconds(response),
    );
  }

  /** The result of an "ok" answer; anything else is thrown. */
  async function okResult<Result>(
    method: "GET" | "POST",
    path: string,
    body: unknown,
    signal: AbortSignal | undefined,
  ): Promise<Result> {
    const answer = await send(method, path, body, signal);
    const status = (answer.body as { status?: unknown } | null)?.status;
    if (!answer.response.ok || status !== "ok") {
      throw refusal(answer.response, answer.body);
    }
    return (answer.body as DashboardApiAnswer<Result>).result as Result;
  }

  /** The address of one of API v2's catalog reads, on the dashboard API. */
  function catalogPath(
    read: string,
    queryParameters: readonly (readonly [name: string, value: string])[],
  ): string {
    const query = new URLSearchParams(
      queryParameters.map(([name, value]) => [name, value]),
    );
    return `/api/metadata/v2/${read}?${query.toString()}`;
  }

  async function getParameterChildren(
    country: Country,
    parentPath: string,
    options: RequestOptions = {},
  ): Promise<CatalogParameterChild[]> {
    const children: CatalogParameterChild[] = [];
    let firstPageVersion: string | null = null;
    for (;;) {
      const page = await okResult<{
        readonly policyengine_version: string;
        readonly items: readonly CatalogParameterChild[];
        readonly has_more: boolean;
      } | null>(
        "GET",
        catalogPath("parameters/children", [
          ["country_id", country],
          ["parent_path", parentPath],
          ["offset", String(children.length)],
          ["limit", String(PARAMETER_CHILDREN_PAGE_SIZE)],
        ]),
        undefined,
        options.signal,
      );
      if (!page || !Array.isArray(page.items)) {
        throw new PolicyEngineApiError(
          "The dashboard API sent a page of this folder without its children.",
          200,
        );
      }
      // Each page is kept for an hour by itself, so after an update one can
      // be older than another. Joined, they could lose or repeat a child.
      firstPageVersion ??= page.policyengine_version;
      if (page.policyengine_version !== firstPageVersion) {
        throw new PolicyEngineApiError(
          `The dashboard API sent parts of this folder from two versions of PolicyEngine, ${firstPageVersion} and ${page.policyengine_version}. Try again in an hour.`,
          200,
        );
      }
      children.push(...page.items);
      // An empty page would ask for the same offset again, without end.
      if (!page.has_more || page.items.length === 0) {
        return children;
      }
    }
  }

  async function getParameterSearchFile(
    country: Country,
    options: RequestOptions = {},
  ): Promise<ParameterSearchFile> {
    const answer = await send(
      "GET",
      catalogPath("parameters/search-file", [["country_id", country]]),
      undefined,
      options.signal,
    );
    // The answer is the file itself, with no status or result around it.
    const format = (answer.body as { format?: unknown } | null)?.format;
    if (!answer.response.ok || typeof format !== "number") {
      throw refusal(answer.response, answer.body);
    }
    if (format !== SUPPORTED_SEARCH_FILE_FORMAT) {
      throw new PolicyEngineApiError(
        `The dashboard API sent search file format ${format}; this client reads format ${SUPPORTED_SEARCH_FILE_FORMAT}.`,
        answer.response.status,
      );
    }
    return answer.body as ParameterSearchFile;
  }

  function economyComparisonPath(request: EconomyComparisonRequest): string {
    const query = new URLSearchParams({
      country: request.country,
      policy: String(request.policy),
      baseline: String(request.baseline),
      region: request.region,
      year: String(request.year),
    });
    return `/api/economy/compare?${query.toString()}`;
  }

  /**
   * One read of a comparison, with the HTTP status. The Public API answers
   * a failed comparison with 502 and a body naming how long it keeps the
   * failure (`retry_after_seconds`); that is the comparison's answer, not a
   * gateway failure. A 502 whose `retry_after_seconds` is null, or that has
   * none, is thrown, so polling tries again up to three times: the Public
   * API sends null when nothing is stored, when the next request would
   * answer from a newer run, or when it cannot read the failure's lifetime.
   */
  async function readEconomyComparison(
    request: EconomyComparisonRequest,
    signal: AbortSignal | undefined,
  ): Promise<{ answer: DashboardApiAnswer; httpStatus: number }> {
    const answer = await send(
      "GET",
      economyComparisonPath(request),
      undefined,
      signal,
    );
    const fields = (answer.body ?? {}) as Record<string, unknown>;
    const isAnswer =
      answer.response.ok &&
      (fields.status === "ok" ||
        fields.status === "computing" ||
        fields.status === "error");
    const isStoredFailure =
      fields.status === "error" &&
      typeof fields.retry_after_seconds === "number";
    if (!isAnswer && !isStoredFailure) {
      throw refusal(answer.response, answer.body);
    }
    return {
      answer: answer.body as DashboardApiAnswer,
      httpStatus: answer.response.status,
    };
  }

  async function getEconomyComparison<Result = unknown>(
    request: EconomyComparisonRequest,
    options: RequestOptions = {},
  ): Promise<DashboardApiAnswer<Result>> {
    return (await readEconomyComparison(request, options.signal))
      .answer as DashboardApiAnswer<Result>;
  }

  async function compareEconomy<Result = unknown>(
    request: EconomyComparisonRequest,
    options: EconomyComparisonPollOptions = {},
  ): Promise<Result> {
    const intervalMilliseconds =
      options.intervalMilliseconds ?? DEFAULT_POLL_INTERVAL_MILLISECONDS;
    const timeoutMilliseconds =
      options.timeoutMilliseconds ?? DEFAULT_POLL_TIMEOUT_MILLISECONDS;
    // Values outside these ranges, or that are not numbers, would make
    // waits that setTimeout runs at once, or a deadline that never comes.
    if (!Number.isFinite(intervalMilliseconds) || intervalMilliseconds < 0) {
      throw new RangeError(
        `intervalMilliseconds must be a finite number, 0 or more; got ${String(intervalMilliseconds)}.`,
      );
    }
    if (
      typeof timeoutMilliseconds !== "number" ||
      Number.isNaN(timeoutMilliseconds) ||
      timeoutMilliseconds < 0
    ) {
      throw new RangeError(
        `timeoutMilliseconds must be a number, 0 or more, or Infinity; got ${String(timeoutMilliseconds)}.`,
      );
    }
    const deadline = Date.now() + timeoutMilliseconds;
    let gatewayRetriesSinceLastAnswer = 0;

    /**
     * Waits before the next read, but never past the deadline, so the last
     * read happens at the deadline; once the deadline has passed, throws.
     */
    async function waitBeforeNextRead(milliseconds: number): Promise<void> {
      const remainingMilliseconds = deadline - Date.now();
      if (remainingMilliseconds <= 0) {
        throw new EconomyComparisonTimeoutError(
          "The economy comparison did not finish in time.",
        );
      }
      await waitFor(
        Math.min(
          milliseconds,
          remainingMilliseconds,
          LONGEST_TIMER_MILLISECONDS,
        ),
        options.signal,
      );
    }

    for (;;) {
      let answer: DashboardApiAnswer;
      let httpStatus: number;
      try {
        ({ answer, httpStatus } = await readEconomyComparison(
          request,
          options.signal,
        ));
        gatewayRetriesSinceLastAnswer = 0;
      } catch (error) {
        // A rate-limited read is waited out for as long as the deadline
        // allows, and is not counted as a gateway failure. A brief gateway
        // failure is waited out too, but the fourth since the last answer
        // ends polling, as does any other failure.
        if (!(error instanceof PolicyEngineApiError) || error.status === null) {
          throw error;
        }
        const isRateLimited = error.status === RATE_LIMITED_STATUS;
        if (!isRateLimited) {
          if (
            !GATEWAY_FAILURE_STATUSES.has(error.status) ||
            gatewayRetriesSinceLastAnswer >=
              MAXIMUM_GATEWAY_RETRIES_SINCE_LAST_ANSWER
          ) {
            throw error;
          }
          gatewayRetriesSinceLastAnswer += 1;
        }
        const retryAfterMilliseconds =
          error.retryAfterSeconds === null
            ? null
            : error.retryAfterSeconds * 1000;
        // A rate-limited read waits at least one interval, and at least a
        // second, so a Retry-After of 0 cannot make polling read again at
        // once, over and over.
        const waitMilliseconds = isRateLimited
          ? Math.max(
              retryAfterMilliseconds ?? RATE_LIMIT_WAIT_MILLISECONDS,
              intervalMilliseconds,
              SHORTEST_RATE_LIMIT_WAIT_MILLISECONDS,
            )
          : (retryAfterMilliseconds ?? intervalMilliseconds);
        await waitBeforeNextRead(waitMilliseconds);
        continue;
      }

      if (answer.status === "ok") {
        return answer.result as Result;
      }
      if (answer.status === "error") {
        throw new PolicyEngineApiError(
          messageFrom(answer, "The economy comparison failed."),
          httpStatus,
          answer,
          typeof answer.retry_after_seconds === "number"
            ? answer.retry_after_seconds
            : null,
        );
      }
      options.onProgress?.(answer);
      await waitBeforeNextRead(intervalMilliseconds);
    }
  }

  return {
    calculateHousehold: <Result = unknown>(
      request: HouseholdCalculationRequest,
      options: RequestOptions = {},
    ) =>
      okResult<Result>(
        "POST",
        "/api/household/calculate",
        {
          country: request.country,
          household: request.household,
          ...(request.policy === undefined ? {} : { policy: request.policy }),
        },
        options.signal,
      ),

    async createPolicy(request, options = {}) {
      const answer = await send(
        "POST",
        "/api/policies",
        { country: request.country, parameters: request.parameters },
        options.signal,
      );
      const policyId = (answer.body as { id?: unknown } | null)?.id;
      if (!answer.response.ok || typeof policyId !== "number") {
        throw refusal(answer.response, answer.body);
      }
      return policyId;
    },

    getEconomyComparison,
    compareEconomy,

    getMetadata: <Result = unknown>(
      country: Country,
      options: RequestOptions = {},
    ) =>
      okResult<Result>(
        "GET",
        `/api/metadata/${encodeURIComponent(country)}`,
        undefined,
        options.signal,
      ),

    getVariables: (country, options = {}) =>
      okResult<CatalogVariables>(
        "GET",
        catalogPath("model-catalog/variables", [["country_id", country]]),
        undefined,
        options.signal,
      ),

    getParameterChildren,

    getParameters: (country, names, options = {}) =>
      okResult<CatalogParameters>(
        "GET",
        catalogPath("model-catalog/parameters", [
          ["country_id", country],
          ...names.map((name) => ["name", name] as const),
        ]),
        undefined,
        options.signal,
      ),

    getDynamicParameters: (country, options = {}) =>
      okResult<CatalogDynamicParameters>(
        "GET",
        catalogPath("model-catalog/dynamic-parameters", [
          ["country_id", country],
        ]),
        undefined,
        options.signal,
      ),

    getParameterSearchFile,
  };
}
