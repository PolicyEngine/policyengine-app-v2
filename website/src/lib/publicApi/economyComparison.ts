// Economy comparisons on API v2, for the website's server code only. A
// comparison is an API v2 economy report of a reform policy over a
// baseline policy (or current law), in one region and year. Starting one
// finds or creates the base policies and the base report, whose creation
// starts the report's run or names the run already under way or done on
// the same versions; reading one reads that run. Neither stores a label or
// a user association: a dashboard's visitor has no account.
//
// The bill tracker does the same from the same input, in Python
// (create_v2_policy and create_economy_report in
// PolicyEngine/state-legislative-tracker's scripts/public_api.py), and
// treats API v2's answers alike.

import {
  PublicApiUnavailableError,
  errorResponse,
  isJsonObject,
  resultItem,
  retryAfterSeconds,
  type ForwardingLogger,
  type JsonObject,
  type PublicApiForwarder,
  type PublicApiRequest,
} from "@policyengine/public-api-forwarding";

import {
  UUID_PATTERN,
  type EconomyComparisonRead,
  type EconomyComparisonStart,
  type PolicyParameterValues,
} from "@/lib/dashboardApi/operations";
import {
  refusedApiV2Answer,
  unmarkedJsonAnswer,
} from "@/lib/dashboardApi/refusedApiV2Answer";

import { answerIdsOf } from "./apiV2AnswerIds";

/** How long each request to API v2 may take, all of it. */
export const ECONOMY_COMPARISON_REQUEST_TIMEOUT_MILLISECONDS = 40_000;
/**
 * How long all of a start's or a read's requests to API v2 may take
 * together. A request's own limit ends no later, and fetchFromServer may
 * first wait up to 10 s for the server credential, so the route answers
 * within 110 s, inside its 120 s.
 */
export const ECONOMY_COMPARISON_TIME_LIMIT_MILLISECONDS = 100_000;
/** A request to API v2 is sent only when at least this much time is left. */
export const SHORTEST_REQUEST_MILLISECONDS = 10_000;
/** The most parameters that one read of /v2/model-catalog/parameters names. */
export const PARAMETER_NAMES_PER_CATALOG_READ = 100;

export interface EconomyComparisonOptions {
  /** The website's connection to API v1, whose /v2/ routes are API v2. */
  readonly forwarder: Pick<PublicApiForwarder, "fetchFromServer">;
  /**
   * The browser's request. When its signal aborts, no further request is
   * sent. On Vercel it aborts only in functions with supportsCancellation,
   * which website/vercel.json sets for the household routes alone, so
   * there a start runs to its end after the browser has gone.
   */
  readonly incomingRequest: Request;
  /** The dashboard the request came from, which every request names. */
  readonly dashboardName?: string;
  /** Headers added to every answer, such as CORS headers. */
  readonly responseHeaders?: HeadersInit;
  readonly logger?: Pick<ForwardingLogger, "error">;
}

/** An API v2 policy's value of one parameter, as POST /v2/policies takes it. */
export interface PolicyParameterValueInput {
  readonly parameter_id: string;
  readonly value: unknown;
  readonly start_date: string;
  readonly end_date: string;
}

/** A date as the UTC midnight API v2 stores. */
function utcMidnight(date: string): string {
  return `${date}T00:00:00Z`;
}

/**
 * A policy's values as API v2's list of values: each period's start and end
 * at midnight UTC, an end of 2100-12-31 kept as it is, never left empty, as
 * app v3 sends them (v2ParameterValueInputs in app/src/api/reformStore.ts),
 * so that the same reform from app v3 and from a dashboard is one base
 * policy. Each value is passed on as given. In order of parameter, then of
 * period.
 */
export function policyParameterValues(
  values: PolicyParameterValues,
  parameterIds: ReadonlyMap<string, string>,
): PolicyParameterValueInput[] {
  return Object.keys(values)
    .sort()
    .flatMap((parameterName) => {
      const parameterId = parameterIds.get(parameterName);
      if (parameterId === undefined) {
        throw new Error(`No catalog ID for the parameter ${parameterName}.`);
      }
      const valuesByPeriod = values[parameterName];
      return Object.keys(valuesByPeriod)
        .sort()
        .map((period) => {
          const [startDate, endDate] = period.split(".");
          return {
            parameter_id: parameterId,
            value: valuesByPeriod[period],
            start_date: utcMidnight(startDate),
            end_date: utcMidnight(endDate),
          };
        });
    });
}

/** An answer of API v2's, read whole. */
interface ApiV2Answer {
  readonly response: Response;
  readonly body: unknown;
}

/**
 * The answer a step ends the route's request with, when the request can't
 * go on: thrown by the step, and given by the route.
 */
class FinalAnswer extends Error {
  override name = "FinalAnswer";

  constructor(readonly response: Response) {
    super("The request ended with an answer.");
  }
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/** API v2's message in its answer, or `fallbackMessage` when it gave none. */
function apiV2Message(answer: ApiV2Answer, fallbackMessage: string): string {
  const message = isJsonObject(answer.body) ? answer.body.message : undefined;
  return typeof message === "string" && message.length > 0
    ? message
    : fallbackMessage;
}

/** An answer the route gives itself, never cached. */
function jsonAnswer(
  statusCode: number,
  body: unknown,
  responseHeaders: HeadersInit | undefined,
): Response {
  return unmarkedJsonAnswer(
    statusCode,
    JSON.stringify(body),
    new Headers(responseHeaders),
  );
}

/**
 * The requests of one start or read of a comparison, which share
 * ECONOMY_COMPARISON_TIME_LIMIT_MILLISECONDS from when this is called, and
 * the answers the route gives for them. `outOfTimeMessage` is the answer's
 * message when too little of that time is left to send a request.
 */
function comparisonRequests(
  options: EconomyComparisonOptions,
  requestDescription: string,
  outOfTimeMessage: string,
) {
  const logger = options.logger ?? console;
  const signal = options.incomingRequest.signal;
  const deadline = Date.now() + ECONOMY_COMPARISON_TIME_LIMIT_MILLISECONDS;

  async function send(request: PublicApiRequest): Promise<ApiV2Answer> {
    signal.throwIfAborted();
    const requestName = `${request.method} ${request.path}`;
    const millisecondsLeft = deadline - Date.now();
    if (millisecondsLeft < SHORTEST_REQUEST_MILLISECONDS) {
      logger.error(
        `${requestName} for ${requestDescription} was not sent: ${millisecondsLeft} ms of its time were left.`,
      );
      throw new PublicApiUnavailableError(outOfTimeMessage, 504, "timed_out");
    }
    const response = await options.forwarder.fetchFromServer(request, {
      signal,
      timeoutMilliseconds: Math.min(
        ECONOMY_COMPARISON_REQUEST_TIMEOUT_MILLISECONDS,
        millisecondsLeft,
      ),
      dashboardName: options.dashboardName,
    });
    let text: string;
    try {
      text = await response.text();
    } catch (error) {
      if (signal.aborted) {
        throw signal.reason;
      }
      // fetchFromServer has already given the answer's headers, so it logs
      // neither of these.
      if (error instanceof DOMException && error.name === "TimeoutError") {
        logger.error(
          `API v2's answer to ${requestName} for ${requestDescription} did not arrive in time.`,
        );
        throw new PublicApiUnavailableError(
          "API v2 did not answer in time.",
          504,
          "timed_out",
        );
      }
      logger.error(
        `API v2's answer to ${requestName} for ${requestDescription} was lost before it could be read.`,
      );
      throw new PublicApiUnavailableError(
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

  /**
   * The final answer for an answer of API v2's that the route can't use:
   * a refusal (400 or more) passed on; a success answer that can't be read
   * (`unreadableMessage`, for the server's log) or a redirect, the
   * website's 502.
   */
  function refused(
    answer: ApiV2Answer,
    unreadableMessage?: string,
  ): FinalAnswer {
    return new FinalAnswer(
      refusedApiV2Answer(
        {
          statusCode: answer.response.status,
          body: answer.body,
          message:
            unreadableMessage ??
            apiV2Message(
              answer,
              `API v2 answered HTTP ${answer.response.status}.`,
            ),
          retryAfterSeconds: retryAfterSeconds(answer.response),
          ...answerIdsOf(answer.response),
        },
        {
          requestDescription,
          responseHeaders: options.responseHeaders,
          logger,
        },
      ),
    );
  }

  /** A success answer's `result`; any other answer ends the request. */
  async function sendForResult(request: PublicApiRequest): Promise<{
    readonly answer: ApiV2Answer;
    readonly result: JsonObject;
  }> {
    const answer = await send(request);
    if (!answer.response.ok) {
      throw refused(answer);
    }
    const result = isJsonObject(answer.body) ? answer.body.result : undefined;
    if (!isJsonObject(result)) {
      throw refused(
        answer,
        `API v2's answer to ${request.method} ${request.path} has no result.`,
      );
    }
    return { answer, result };
  }

  /** A success answer's `result.item`; any other answer ends the request. */
  async function sendForItem(request: PublicApiRequest): Promise<{
    readonly answer: ApiV2Answer;
    readonly item: JsonObject;
  }> {
    const answer = await send(request);
    if (!answer.response.ok) {
      throw refused(answer);
    }
    const item = resultItem(answer.body);
    if (item === undefined) {
      throw refused(
        answer,
        `API v2's answer to ${request.method} ${request.path} has no result.item.`,
      );
    }
    return { answer, item };
  }

  /** The answer for a step's failure. */
  function failureAnswer(error: unknown): Response {
    if (error instanceof FinalAnswer) {
      return error.response;
    }
    if (signal.aborted) {
      // The browser has gone; nobody will read this answer.
      return errorResponse(
        502,
        "The browser closed the request.",
        options.responseHeaders,
      );
    }
    if (error instanceof PublicApiUnavailableError) {
      // Already logged: by fetchFromServer, or by send for those it throws.
      return errorResponse(
        error.statusCode,
        error.message,
        options.responseHeaders,
      );
    }
    logger.error(
      `Could not complete ${requestDescription}:`,
      error instanceof Error ? error.message : error,
    );
    return errorResponse(
      500,
      "The economy comparison could not be completed.",
      options.responseHeaders,
    );
  }

  return { send, refused, sendForResult, sendForItem, failureAnswer };
}

/**
 * Starts a comparison, and answers 201 with `{report, run}`: the API v2
 * report's ID and the ID of the run its creation named, both UUIDs. Never
 * throws.
 *
 * It reads the model's ID and its .py version from /v2/model-catalog, and
 * the parameters' IDs from /v2/model-catalog/parameters, naming that
 * version on each read and on POST /v2/policies, as the bill tracker does,
 * so that an upgrade of API v1 between two requests can't mix two
 * catalogs. A parameter that the catalog doesn't have, or that only a
 * dynamic sets (that read gives only policy parameters), is refused with
 * the website's 400. POST /v2/reports names no .py version, so API v2
 * chooses the one API v1 runs. Every refusal of API v2's is passed on.
 */
export async function startEconomyComparison(
  comparison: EconomyComparisonStart,
  options: EconomyComparisonOptions,
): Promise<Response> {
  const requests = comparisonRequests(
    options,
    "the start of an economy comparison",
    "The economy comparison could not be started in time.",
  );
  const country = comparison.country;
  try {
    const catalog = await requests.sendForResult({
      method: "GET",
      path: "/v2/model-catalog",
      query: new URLSearchParams({ country_id: country }),
    });
    const policyengineVersion = catalog.result.policyengine_version;
    const model = catalog.result.model;
    const modelId = isJsonObject(model) ? model.id : undefined;
    if (typeof policyengineVersion !== "string" || !isUuid(modelId)) {
      throw requests.refused(
        catalog.answer,
        "API v2's model catalog has no .py version or model ID.",
      );
    }

    const parameterNames = [
      ...new Set([
        ...Object.keys(comparison.reform),
        ...Object.keys(comparison.baseline),
      ]),
    ].sort();
    const parameterIds = new Map<string, string>();
    for (
      let firstIndex = 0;
      firstIndex < parameterNames.length;
      firstIndex += PARAMETER_NAMES_PER_CATALOG_READ
    ) {
      const query = new URLSearchParams({
        country_id: country,
        policyengine_version: policyengineVersion,
      });
      for (const name of parameterNames.slice(
        firstIndex,
        firstIndex + PARAMETER_NAMES_PER_CATALOG_READ,
      )) {
        query.append("name", name);
      }
      const parametersRead = await requests.sendForResult({
        method: "GET",
        path: "/v2/model-catalog/parameters",
        query,
      });
      const parameters = parametersRead.result.parameters;
      if (!Array.isArray(parameters)) {
        throw requests.refused(
          parametersRead.answer,
          "API v2's answer for the parameters has no list of parameters.",
        );
      }
      for (const parameter of parameters) {
        if (
          !isJsonObject(parameter) ||
          typeof parameter.name !== "string" ||
          !isUuid(parameter.id)
        ) {
          throw requests.refused(
            parametersRead.answer,
            "API v2's answer for the parameters has a parameter without a name or ID.",
          );
        }
        parameterIds.set(parameter.name, parameter.id);
      }
    }
    const missingNames = parameterNames.filter(
      (name) => !parameterIds.has(name),
    );
    if (missingNames.length > 0) {
      return errorResponse(
        400,
        `API v2's catalog for policyengine ${policyengineVersion} has no policy parameter ${missingNames.join(", ")}. A reform can't change a parameter that only a dynamic sets, such as a labour supply elasticity.`,
        options.responseHeaders,
      );
    }

    /** Finds or creates the base policy of `values`, and gives its ID. */
    async function basePolicyId(values: PolicyParameterValues) {
      const created = await requests.sendForItem({
        method: "POST",
        path: "/v2/policies",
        query: new URLSearchParams({
          country_id: country,
          policyengine_version: policyengineVersion as string,
        }),
        body: JSON.stringify({
          country_id: country,
          tax_benefit_model_id: modelId,
          parameter_values: policyParameterValues(values, parameterIds),
        }),
      });
      if (!isUuid(created.item.id)) {
        throw requests.refused(
          created.answer,
          "API v2's answer for the policy has no policy ID.",
        );
      }
      return created.item.id;
    }
    const reformPolicyId = await basePolicyId(comparison.reform);
    const baselinePolicyId =
      Object.keys(comparison.baseline).length === 0
        ? null
        : await basePolicyId(comparison.baseline);

    const reportAnswer = await requests.send({
      method: "POST",
      path: "/v2/reports",
      query: new URLSearchParams({ country_id: country }),
      body: JSON.stringify({
        kind: "economy",
        country_id: country,
        year: comparison.year,
        region_code: comparison.region,
        baseline:
          baselinePolicyId === null ? {} : { policy_id: baselinePolicyId },
        reform: { policy_id: reformPolicyId },
      }),
    });
    const reportFields = isJsonObject(reportAnswer.body)
      ? reportAnswer.body
      : {};
    if (
      reportAnswer.response.status === 502 &&
      isUuid(reportFields.report_id) &&
      isUuid(reportFields.run_id)
    ) {
      // API v2 created the report and its run, and couldn't read them back.
      return jsonAnswer(
        201,
        { report: reportFields.report_id, run: reportFields.run_id },
        options.responseHeaders,
      );
    }
    if (!reportAnswer.response.ok) {
      throw requests.refused(reportAnswer);
    }
    const report = resultItem(reportAnswer.body);
    const run = isJsonObject(report?.run) ? report.run : undefined;
    if (!isUuid(report?.id) || !isUuid(run?.id)) {
      throw requests.refused(
        reportAnswer,
        "API v2's answer for the report has no report ID or run ID.",
      );
    }
    return jsonAnswer(
      201,
      { report: report.id, run: run.id },
      options.responseHeaders,
    );
  } catch (error) {
    return requests.failureAnswer(error);
  }
}

/** API v2's statuses of a report run, and the comparison's status for each. */
const COMPARISON_STATUSES: ReadonlyMap<unknown, "computing" | "ok" | "error"> =
  new Map([
    ["pending", "computing"],
    ["running", "computing"],
    ["succeeded", "ok"],
    ["failed", "error"],
  ]);

/**
 * Reads one run of a comparison's report, and answers 200 with `{status,
 * message, result}`: "computing" while the run is pending or running; "ok"
 * with the report's economy result once it has succeeded; "error" with the
 * run's error message once it has failed. A read never starts a run, so a
 * failed run is answered the same way each time. Every refusal of API
 * v2's, such as 404 for a run that isn't the report's, is passed on. Never
 * throws.
 */
export async function readEconomyComparison(
  comparison: EconomyComparisonRead,
  options: EconomyComparisonOptions,
): Promise<Response> {
  const requests = comparisonRequests(
    options,
    "a read of an economy comparison",
    "The economy comparison could not be read in time.",
  );
  try {
    const read = await requests.sendForItem({
      method: "GET",
      path: `/v2/reports/${comparison.report}`,
      query: new URLSearchParams({
        country_id: comparison.country,
        run_id: comparison.run,
      }),
    });
    const run = read.item.run;
    const status = isJsonObject(run)
      ? COMPARISON_STATUSES.get(run.status)
      : undefined;
    const errorMessage = isJsonObject(run) ? run.error_message : undefined;
    if (
      !isJsonObject(run) ||
      typeof run.id !== "string" ||
      run.id.toLowerCase() !== comparison.run.toLowerCase() ||
      status === undefined ||
      (status === "ok" && !isJsonObject(read.item.result)) ||
      (status === "error" &&
        errorMessage !== null &&
        typeof errorMessage !== "string")
    ) {
      throw requests.refused(
        read.answer,
        `API v2's answer for run ${comparison.run} of report ${comparison.report} can't be read.`,
      );
    }
    return jsonAnswer(
      200,
      {
        status,
        message: status === "error" ? errorMessage : null,
        result: status === "ok" ? read.item.result : null,
      },
      options.responseHeaders,
    );
  } catch (error) {
    return requests.failureAnswer(error);
  }
}
