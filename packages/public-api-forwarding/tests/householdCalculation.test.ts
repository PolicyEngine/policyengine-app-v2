import { afterEach, describe, expect, test, vi } from "vitest";

import {
  PublicApiUnavailableError,
  type PublicApiRequest,
  type ServerRequestOptions,
} from "../src/forward";
import {
  HOUSEHOLD_CALCULATION_EARLY_POLL_INTERVAL_MILLISECONDS,
  HOUSEHOLD_CALCULATION_EARLY_POLL_PERIOD_MILLISECONDS,
  HOUSEHOLD_CALCULATION_POLL_INTERVAL_MILLISECONDS,
  HOUSEHOLD_CALCULATION_TIME_LIMIT_MILLISECONDS,
  HouseholdCalculationFailedError,
  HouseholdCalculationRefusedError,
  HouseholdCalculationTimeoutError,
  HouseholdSituationError,
  createHouseholdCalculator,
  type HouseholdCalculatorDependencies,
  type InlineHouseholdCalculationRequest,
} from "../src/householdCalculation";
import { jsonResponse } from "./fixtures";

const CALCULATION_ID = "8a1f6b0e-3c2d-4e5f-9a7b-1c2d3e4f5a6b";
const CALCULATION_PATH = `/v2/household-calculations/${CALCULATION_ID}`;
const OBSERVABILITY_ID = "obs-4d2c1b0a";
const COUNTRY_PACKAGE_VERSION = "1.500.0";
const POLICYENGINE_VERSION = "3.4.0";

const US_SITUATION = {
  people: { you: { age: { 2026: 40 }, employment_income: { 2026: 50_000 } } },
  households: {
    your_household: {
      members: ["you"],
      household_net_income: { 2026: null },
    },
  },
};

/** US_SITUATION as API v2's inline request takes it: plain values for 2026. */
const PLAIN_US_SITUATION = {
  people: { you: { age: 40, employment_income: 50_000 } },
  households: {
    your_household: {
      members: ["you"],
      household_net_income: null,
    },
  },
};

const CALCULATED_US_SITUATION = {
  people: { you: { age: { 2026: 40 }, employment_income: { 2026: 50_000 } } },
  households: {
    your_household: {
      members: ["you"],
      household_net_income: { 2026: 44_210.5 },
    },
  },
};

const CHILD_TAX_CREDIT_REFORM = {
  "gov.irs.credits.ctc.amount.base[0].amount": {
    "2026-01-01.2100-12-31": 3000,
  },
};

const US_REFORM_REQUEST: InlineHouseholdCalculationRequest = {
  country: "us",
  household: US_SITUATION,
  policy: CHILD_TAX_CREDIT_REFORM,
};

const INVALID_INPUT_ERROR = {
  type: "unknown_variable",
  name: "employment_incme",
  path: "people.you.employment_incme",
  message: "employment_incme is not a variable of the US model.",
};

type CalculationStatus = "pending" | "running" | "succeeded" | "failed";

const EMPLOYMENT_INCOME_AXES = [
  [
    {
      name: "employment_income",
      count: 401,
      min: 0,
      max: 200_000,
      period: 2026,
    },
  ],
];

function submittedAnswer(status: CalculationStatus = "pending"): Response {
  return jsonResponse(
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

function calculationAnswer(
  status: CalculationStatus | "queued",
  outcome: { result?: unknown; error?: unknown } = {},
  calculationId = CALCULATION_ID,
): Response {
  return jsonResponse({
    status: "ok",
    message: null,
    result: {
      item: {
        calculation_id: calculationId,
        country_id: "us",
        household_id: null,
        policy_id: null,
        dynamic_id: null,
        year: 2026,
        catalog_version_id: "0b9d7c55-6e1f-4a2b-8c3d-4e5f6a7b8c9d",
        country_package_version: COUNTRY_PACKAGE_VERSION,
        policyengine_version: POLICYENGINE_VERSION,
        status,
        created_at: "2026-11-28T12:00:00Z",
        started_at: status === "pending" ? null : "2026-11-28T12:00:01Z",
        completed_at:
          status === "succeeded" || status === "failed"
            ? "2026-11-28T12:00:05Z"
            : null,
        result: outcome.result ?? null,
        error: outcome.error ?? null,
      },
    },
  });
}

function succeededAnswer(): Response {
  return calculationAnswer("succeeded", {
    result: {
      household: CALCULATED_US_SITUATION,
      warnings: ["Ignored input: rent"],
      spm_config: { geography_kind: "national" },
      spm_provenance: { forecast_content_sha256: "ab12" },
    },
  });
}

function errorAnswer(
  statusCode: number,
  message: string,
  extraFields: Record<string, unknown> = {},
  headers: Record<string, string> = {},
): Response {
  return jsonResponse(
    { status: "error", message, ...extraFields },
    statusCode,
    headers,
  );
}

/** EMPLOYMENT_INCOME_AXES as sent: the period, the request's year, dropped. */
const EMPLOYMENT_INCOME_AXES_AS_SENT = [
  [{ name: "employment_income", count: 401, min: 0, max: 200_000 }],
];

/** An answer whose body is lost while it arrives: reading it rejects. */
function lostBodyAnswer(statusCode: number): Response {
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.error(new TypeError("terminated"));
      },
    }),
    { status: statusCode, headers: { "Content-Type": "application/json" } },
  );
}

/**
 * A 503 from the Cloud Run service that runs `policyengine-api`: plain text,
 * not API v2's error body.
 */
function cloudRunUnavailableAnswer(): Response {
  return new Response("Service Unavailable", {
    status: 503,
    headers: { "Content-Type": "text/html" },
  });
}

type ScriptedAnswer = Response | Error;

interface RecordedRequest {
  readonly request: PublicApiRequest;
  readonly options: ServerRequestOptions | undefined;
  readonly atMilliseconds: number;
}

/**
 * A fake API v2 on a fake clock: each request gets the next answer that
 * `answerFor` gives, and each wait moves the clock on instead of sleeping.
 */
function fakeApiV2(
  answerFor: (request: PublicApiRequest) => ScriptedAnswer,
  overrides: Partial<HouseholdCalculatorDependencies> = {},
) {
  const clock = { milliseconds: 0 };
  const requests: RecordedRequest[] = [];
  const waits: number[] = [];
  const fetchFromServer = vi.fn(
    async (request: PublicApiRequest, options?: ServerRequestOptions) => {
      // fetchFromServer hands the timeout to AbortSignal.timeout, which
      // throws for a value it cannot take; so does the fake.
      if (options?.timeoutMilliseconds !== undefined) {
        AbortSignal.timeout(options.timeoutMilliseconds);
      }
      requests.push({ request, options, atMilliseconds: clock.milliseconds });
      const answer = answerFor(request);
      if (answer instanceof Error) {
        throw answer;
      }
      return answer;
    },
  );
  const calculator = createHouseholdCalculator({
    forwarder: { fetchFromServer },
    now: () => clock.milliseconds,
    wait: async (milliseconds, signal) => {
      signal?.throwIfAborted();
      waits.push(milliseconds);
      clock.milliseconds += milliseconds;
    },
    ...overrides,
  });
  const submissions = () =>
    requests.filter(({ request }) => request.method === "POST");
  const reads = () =>
    requests.filter(({ request }) => request.method === "GET");
  return { calculator, requests, submissions, reads, waits, clock };
}

/** Answers the requests in order from a list, failing on any request past its end. */
function inOrder(answers: ScriptedAnswer[]) {
  const remaining = [...answers];
  return (request: PublicApiRequest): ScriptedAnswer => {
    const answer = remaining.shift();
    if (answer === undefined) {
      throw new Error(
        `The test expected no request ${request.method} ${request.path}`,
      );
    }
    return answer;
  };
}

/** Answers the submission with `submission`, and every read with `readAnswer()`. */
function submissionThenEveryRead(
  submission: () => ScriptedAnswer,
  readAnswer: () => ScriptedAnswer,
) {
  return (request: PublicApiRequest): ScriptedAnswer =>
    request.method === "POST" ? submission() : readAnswer();
}

async function failureOf(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => {
      throw new Error("Expected the calculation to fail, but it resolved.");
    },
    (error: unknown) => error,
  );
}

function submittedBody(recorded: RecordedRequest): unknown {
  const { body } = recorded.request;
  if (body !== undefined && typeof body !== "string") {
    throw new Error("Expected a JSON body, but bytes were sent.");
  }
  return JSON.parse(body ?? "null");
}

describe("calculateHousehold", () => {
  test("given a calculation that finishes after several reads then it resolves with the calculated household", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        calculationAnswer("pending"),
        calculationAnswer("running"),
        succeededAnswer(),
      ]),
    );

    // When
    const calculated =
      await api.calculator.calculateHousehold(US_REFORM_REQUEST);

    // Then
    expect(calculated).toEqual({
      calculationId: CALCULATION_ID,
      household: CALCULATED_US_SITUATION,
      warnings: ["Ignored input: rent"],
      spmConfig: { geography_kind: "national" },
      spmProvenance: { forecast_content_sha256: "ab12" },
      countryPackageVersion: COUNTRY_PACKAGE_VERSION,
      policyengineVersion: POLICYENGINE_VERSION,
    });
    expect(api.requests.map(({ request }) => request.method)).toEqual([
      "POST",
      "GET",
      "GET",
      "GET",
    ]);
    expect(api.submissions()[0].request.path).toBe(
      "/v2/household-calculations",
    );
    expect(submittedBody(api.submissions()[0])).toEqual({
      country_id: "us",
      year: 2026,
      household: PLAIN_US_SITUATION,
      policy: CHILD_TAX_CREDIT_REFORM,
    });
    expect(api.reads().map(({ request }) => request.path)).toEqual([
      CALCULATION_PATH,
      CALCULATION_PATH,
      CALCULATION_PATH,
    ]);
    expect(api.waits).toEqual([1_000, 1_000, 1_000]);
  });

  test("given no policy and the missing-variable and SPM options then the submission sends the options and leaves policy out", async () => {
    // Given
    const api = fakeApiV2(inOrder([submittedAnswer(), succeededAnswer()]));

    // When
    await api.calculator.calculateHousehold({
      country: "us",
      household: US_SITUATION,
      addMissingVariables: true,
      spm: { geography_kind: "national" },
    });

    // Then
    expect(submittedBody(api.submissions()[0])).toEqual({
      country_id: "us",
      year: 2026,
      household: PLAIN_US_SITUATION,
      add_missing_variables: true,
      spm: { geography_kind: "national" },
    });
  });

  test("given a calculation that fails then it throws HouseholdCalculationFailedError with the job's error", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        calculationAnswer("running"),
        calculationAnswer("failed", {
          error: {
            code: "invalid_inputs",
            message: "The household names inputs the US model does not have.",
            input_errors: [INVALID_INPUT_ERROR],
            spm_error: null,
          },
        }),
      ]),
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBeInstanceOf(HouseholdCalculationFailedError);
    expect(failure).toMatchObject({
      calculationId: CALCULATION_ID,
      code: "invalid_inputs",
      message: "The household names inputs the US model does not have.",
      inputErrors: [INVALID_INPUT_ERROR],
      spmError: null,
    });
    expect(api.reads()).toHaveLength(2);
  });

  test("given a calculation still running at its time limit then it reads once more at the deadline and throws HouseholdCalculationTimeoutError", async () => {
    // Given
    const api = fakeApiV2(
      submissionThenEveryRead(submittedAnswer, () =>
        calculationAnswer("running"),
      ),
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST, {
        timeLimitMilliseconds: 15_000,
      }),
    );

    // Then
    expect(failure).toBeInstanceOf(HouseholdCalculationTimeoutError);
    expect(failure).toMatchObject({
      calculationId: CALCULATION_ID,
      lastStatus: "running",
    });
    expect(api.waits).toEqual([
      1_000, 1_000, 1_000, 1_000, 1_000, 1_000, 1_000, 1_000, 1_000, 1_000,
      2_000, 2_000, 1_000,
    ]);
    expect(api.reads().map(({ atMilliseconds }) => atMilliseconds)).toEqual([
      1_000, 2_000, 3_000, 4_000, 5_000, 6_000, 7_000, 8_000, 9_000, 10_000,
      12_000, 14_000, 15_000,
    ]);
  });

  test("given the default settings then it reads every second for 10 seconds after the submission is accepted, then every 2 seconds, and gives up 10 minutes after it starts", async () => {
    // Given
    const api = fakeApiV2(
      submissionThenEveryRead(submittedAnswer, () =>
        calculationAnswer("pending"),
      ),
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(HOUSEHOLD_CALCULATION_EARLY_POLL_INTERVAL_MILLISECONDS).toBe(1_000);
    expect(HOUSEHOLD_CALCULATION_EARLY_POLL_PERIOD_MILLISECONDS).toBe(10_000);
    expect(HOUSEHOLD_CALCULATION_POLL_INTERVAL_MILLISECONDS).toBe(2_000);
    expect(HOUSEHOLD_CALCULATION_TIME_LIMIT_MILLISECONDS).toBe(600_000);
    expect(failure).toBeInstanceOf(HouseholdCalculationTimeoutError);
    expect(api.waits.slice(0, 10)).toEqual(Array(10).fill(1_000));
    expect(new Set(api.waits.slice(10))).toEqual(new Set([2_000]));
    // Reads at 1 to 10 seconds, then every 2 seconds from 12 to 600 seconds.
    expect(api.reads()).toHaveLength(305);
    expect(api.reads().at(-1)?.atMilliseconds).toBe(600_000);
  });

  test.each([429, 502, 503, 504])(
    "given a read answers %i then it waits one interval and reads again",
    async (statusCode) => {
      // Given
      const api = fakeApiV2(
        inOrder([
          submittedAnswer(),
          errorAnswer(statusCode, "Try again shortly"),
          succeededAnswer(),
        ]),
      );

      // When
      const calculated =
        await api.calculator.calculateHousehold(US_REFORM_REQUEST);

      // Then
      expect(calculated.household).toEqual(CALCULATED_US_SITUATION);
      expect(api.reads()).toHaveLength(2);
      expect(api.waits).toEqual([1_000, 2_000]);
    },
  );

  test("given a read answers 503 with Retry-After then it waits that many seconds before reading again", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        errorAnswer(503, "Storage is unavailable", {}, { "Retry-After": "7" }),
        succeededAnswer(),
      ]),
    );

    // When
    await api.calculator.calculateHousehold(US_REFORM_REQUEST);

    // Then
    expect(api.waits).toEqual([1_000, 7_000]);
  });

  test("given a retried read during the first 10 seconds then the reads after it return to one second apart", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        errorAnswer(503, "Storage is unavailable"),
        calculationAnswer("running"),
        succeededAnswer(),
      ]),
    );

    // When
    await api.calculator.calculateHousehold(US_REFORM_REQUEST);

    // Then
    expect(api.waits).toEqual([1_000, 2_000, 1_000]);
    expect(api.reads().map(({ atMilliseconds }) => atMilliseconds)).toEqual([
      1_000, 3_000, 4_000,
    ]);
  });

  test("given reads that take time then the one-second reads stop 10 seconds after the submission is accepted", async () => {
    // Given
    const clock = { milliseconds: 0 };
    const readTimes: number[] = [];
    const readTakingTime = () => {
      readTimes.push(clock.milliseconds);
      clock.milliseconds += 400;
      return calculationAnswer("running");
    };
    const api = fakeApiV2(
      submissionThenEveryRead(submittedAnswer, readTakingTime),
      {
        now: () => clock.milliseconds,
        wait: async (milliseconds) => {
          clock.milliseconds += milliseconds;
        },
      },
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST, {
        timeLimitMilliseconds: 14_000,
      }),
    );

    // Then
    // Each read answers 0.4 seconds after it is sent. The read sent at 10.8
    // seconds answers after the first 10 seconds, so the next waits are 2
    // seconds, and the deadline shortens the last one.
    expect(failure).toBeInstanceOf(HouseholdCalculationTimeoutError);
    expect(readTimes).toEqual([
      1_000, 2_400, 3_800, 5_200, 6_600, 8_000, 9_400, 10_800, 13_200, 14_000,
    ]);
  });

  test("given a read cannot reach API v2 then it reads again", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        new PublicApiUnavailableError(
          "Could not be reached.",
          502,
          "unreachable",
        ),
        succeededAnswer(),
      ]),
    );

    // When
    const calculated =
      await api.calculator.calculateHousehold(US_REFORM_REQUEST);

    // Then
    expect(calculated.calculationId).toBe(CALCULATION_ID);
    expect(api.reads()).toHaveLength(2);
    expect(api.waits).toEqual([1_000, 2_000]);
  });

  test("given reads fail for 90 seconds without a good answer then it throws the last failure", async () => {
    // Given
    const api = fakeApiV2(
      submissionThenEveryRead(submittedAnswer, () =>
        errorAnswer(502, "Bad gateway"),
      ),
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBeInstanceOf(HouseholdCalculationRefusedError);
    expect(failure).toMatchObject({
      statusCode: 502,
      calculationId: CALCULATION_ID,
    });
    // The first read is 1 second after the submission is accepted, then
    // one every 2 seconds; the read at 91 seconds is the first past the limit.
    expect(api.reads().at(-1)?.atMilliseconds).toBe(91_000);
    expect(api.reads()).toHaveLength(46);
  });

  test("given a read answers 404 then it throws HouseholdCalculationRefusedError without reading again", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        errorAnswer(404, `Household calculation ${CALCULATION_ID} not found.`),
      ]),
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBeInstanceOf(HouseholdCalculationRefusedError);
    expect(failure).toMatchObject({
      statusCode: 404,
      message: `Household calculation ${CALCULATION_ID} not found.`,
      calculationId: CALCULATION_ID,
    });
    expect(api.reads()).toHaveLength(1);
  });

  test("given the submission answers 503 then it submits again after Retry-After", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        errorAnswer(
          503,
          "The simulation service cannot be reached",
          {},
          { "Retry-After": "3" },
        ),
        submittedAnswer(),
        succeededAnswer(),
      ]),
    );

    // When
    const calculated =
      await api.calculator.calculateHousehold(US_REFORM_REQUEST);

    // Then
    expect(calculated.calculationId).toBe(CALCULATION_ID);
    expect(api.submissions()).toHaveLength(2);
    expect(api.waits).toEqual([3_000, 1_000]);
  });

  test("given the submission answers 502 then it throws without submitting again", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        errorAnswer(
          502,
          "The simulation service's answer cannot be read; submitting again creates a second job if the first went through.",
        ),
      ]),
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBeInstanceOf(HouseholdCalculationRefusedError);
    expect(failure).toMatchObject({ statusCode: 502, calculationId: null });
    expect(api.submissions()).toHaveLength(1);
  });

  test("given the submission may have reached API v2 before its connection failed then it throws without submitting again", async () => {
    // Given
    const timedOut = new PublicApiUnavailableError(
      "Did not answer in time.",
      504,
      "timed_out",
    );
    const api = fakeApiV2(inOrder([timedOut]));

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBe(timedOut);
    expect(api.submissions()).toHaveLength(1);
  });

  test("given the credential cannot be obtained before submitting then it submits again", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        new PublicApiUnavailableError(
          "Could not obtain a server credential for API v1.",
          502,
          "credential_unavailable",
        ),
        submittedAnswer(),
        succeededAnswer(),
      ]),
    );

    // When
    const calculated =
      await api.calculator.calculateHousehold(US_REFORM_REQUEST);

    // Then
    expect(calculated.calculationId).toBe(CALCULATION_ID);
    expect(api.submissions()).toHaveLength(2);
  });

  test("given the deployment has no API v1 URL then it throws without trying again", async () => {
    // Given
    const notConfigured = new PublicApiUnavailableError(
      "No API v1 URL is configured on this deployment.",
      503,
      "not_configured",
    );
    const api = fakeApiV2(inOrder([notConfigured]));

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBe(notConfigured);
    expect(api.requests).toHaveLength(1);
  });

  test("given API v2 refuses a policy with missing parameters then it throws HouseholdCalculationRefusedError with the code and body", async () => {
    // Given
    const refusalBody = {
      status: "error",
      message: "The policy sets parameters the running catalog does not have.",
      code: "missing_parameters",
      missing_parameters: ["gov.irs.credits.ctc.amount.base[0].amount"],
    };
    const api = fakeApiV2(
      inOrder([
        jsonResponse(refusalBody, 422, {
          "X-PolicyEngine-Observability-Id": OBSERVABILITY_ID,
        }),
      ]),
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBeInstanceOf(HouseholdCalculationRefusedError);
    expect(failure).toMatchObject({
      statusCode: 422,
      code: "missing_parameters",
      message: refusalBody.message,
      body: refusalBody,
      observabilityId: OBSERVABILITY_ID,
      calculationId: null,
    });
    expect(api.requests).toHaveLength(1);
  });

  test("given an accepted submission without a calculation ID then it throws HouseholdCalculationRefusedError", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        jsonResponse(
          { status: "ok", message: null, result: { item: {} } },
          202,
        ),
      ]),
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBeInstanceOf(HouseholdCalculationRefusedError);
    expect(failure).toMatchObject({ statusCode: 202, calculationId: null });
  });

  test("given a signal then every request carries it", async () => {
    // Given
    const controller = new AbortController();
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        calculationAnswer("running"),
        succeededAnswer(),
      ]),
    );

    // When
    await api.calculator.calculateHousehold(US_REFORM_REQUEST, {
      signal: controller.signal,
    });

    // Then
    expect(api.requests).toHaveLength(3);
    for (const { options } of api.requests) {
      expect(options?.signal).toBe(controller.signal);
    }
  });

  test("given the signal aborts during a wait then it rejects with the abort reason and reads no more", async () => {
    // Given
    const controller = new AbortController();
    const callerLeft = new Error("The caller went away.");
    const api = fakeApiV2(
      submissionThenEveryRead(submittedAnswer, () =>
        calculationAnswer("running"),
      ),
      {
        // A wait that ends only through the signal it is given: without
        // it, the call would never finish.
        wait: (_milliseconds, signal) =>
          new Promise<void>((_resolve, reject) => {
            signal?.addEventListener("abort", () => reject(signal.reason), {
              once: true,
            });
            controller.abort(callerLeft);
          }),
      },
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST, {
        signal: controller.signal,
      }),
    );

    // Then
    expect(failure).toBe(callerLeft);
    expect(api.reads()).toHaveLength(0);
  });

  test.each([
    ["not a number", Number.NaN],
    ["negative", -1],
    ["a string", "600000" as unknown as number],
  ])(
    "given a time limit that is %s then it rejects with RangeError before submitting",
    async (_description, timeLimitMilliseconds) => {
      // Given
      const api = fakeApiV2(inOrder([submittedAnswer(), succeededAnswer()]));

      // When
      const failure = await failureOf(
        api.calculator.calculateHousehold(US_REFORM_REQUEST, {
          timeLimitMilliseconds,
        }),
      );

      // Then
      expect(failure).toBeInstanceOf(RangeError);
      expect(api.requests).toHaveLength(0);
    },
  );

  test("given an infinite time limit then it keeps reading until the calculation finishes", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        ...Array.from({ length: 400 }, () => calculationAnswer("running")),
        succeededAnswer(),
      ]),
    );

    // When
    const calculated = await api.calculator.calculateHousehold(
      US_REFORM_REQUEST,
      { timeLimitMilliseconds: Number.POSITIVE_INFINITY },
    );

    // Then
    expect(calculated.calculationId).toBe(CALCULATION_ID);
    expect(api.reads()).toHaveLength(401);
  });
  test("given a household with axes then the submission sends them as a separate axes field", async () => {
    // Given
    const householdWithAxes = { ...US_SITUATION, axes: EMPLOYMENT_INCOME_AXES };
    const api = fakeApiV2(inOrder([submittedAnswer(), succeededAnswer()]));

    // When
    await api.calculator.calculateHousehold({
      country: "us",
      household: householdWithAxes,
      policy: CHILD_TAX_CREDIT_REFORM,
    });

    // Then
    expect(submittedBody(api.submissions()[0])).toEqual({
      country_id: "us",
      year: 2026,
      household: PLAIN_US_SITUATION,
      policy: CHILD_TAX_CREDIT_REFORM,
      axes: EMPLOYMENT_INCOME_AXES_AS_SENT,
    });
    expect(householdWithAxes.axes).toBe(EMPLOYMENT_INCOME_AXES);
    expect(EMPLOYMENT_INCOME_AXES[0][0].period).toBe(2026);
  });

  test("given the default time limit then the submission may take until the deadline and each read 30 seconds", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        calculationAnswer("running"),
        succeededAnswer(),
      ]),
    );

    // When
    await api.calculator.calculateHousehold(US_REFORM_REQUEST);

    // Then
    expect(api.submissions()[0].options?.timeoutMilliseconds).toBe(600_000);
    expect(
      api.reads().map(({ options }) => options?.timeoutMilliseconds),
    ).toEqual([30_000, 30_000]);
  });

  test("given a short time limit then the submission still gets 30 seconds", async () => {
    // Given
    const api = fakeApiV2(inOrder([submittedAnswer(), succeededAnswer()]));

    // When
    await api.calculator.calculateHousehold(US_REFORM_REQUEST, {
      timeLimitMilliseconds: 5_000,
    });

    // Then
    expect(api.submissions()[0].options?.timeoutMilliseconds).toBe(30_000);
  });

  test("given the submission gets a 503 that is not API v2's own then it throws without submitting again", async () => {
    // Given
    const api = fakeApiV2(inOrder([cloudRunUnavailableAnswer()]));

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBeInstanceOf(HouseholdCalculationRefusedError);
    expect(failure).toMatchObject({ statusCode: 503, body: null });
    expect(api.submissions()).toHaveLength(1);
  });

  test("given a submission retry would wait until the deadline then it throws the last failure without submitting again", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        errorAnswer(503, "No job will run", {}, { "Retry-After": "10" }),
      ]),
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST, {
        timeLimitMilliseconds: 5_000,
      }),
    );

    // Then
    expect(failure).toBeInstanceOf(HouseholdCalculationRefusedError);
    expect(failure).toMatchObject({ statusCode: 503 });
    expect(api.submissions()).toHaveLength(1);
    expect(api.waits).toEqual([]);
  });

  test("given a time limit of 0 then it submits, reads once and throws HouseholdCalculationTimeoutError", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([submittedAnswer(), calculationAnswer("running")]),
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST, {
        timeLimitMilliseconds: 0,
      }),
    );

    // Then
    expect(failure).toBeInstanceOf(HouseholdCalculationTimeoutError);
    expect(failure).toMatchObject({ lastStatus: "running" });
    expect(api.reads()).toHaveLength(1);
  });

  test("given the submission's connection fails after sending then it throws without submitting again", async () => {
    // Given
    const connectionLost = new PublicApiUnavailableError(
      "Could not be reached.",
      502,
      "unreachable",
    );
    const api = fakeApiV2(inOrder([connectionLost]));

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBe(connectionLost);
    expect(api.submissions()).toHaveLength(1);
  });

  test("given the submission's answer is lost while it arrives then it throws without submitting again", async () => {
    // Given
    const api = fakeApiV2(inOrder([lostBodyAnswer(202)]));

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBeInstanceOf(PublicApiUnavailableError);
    expect(failure).toMatchObject({ requestMayHaveArrived: true });
    expect(api.submissions()).toHaveLength(1);
  });

  test("given the submission answers 429 then it throws without submitting again", async () => {
    // Given
    const api = fakeApiV2(inOrder([errorAnswer(429, "Too many requests")]));

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toMatchObject({ statusCode: 429 });
    expect(api.submissions()).toHaveLength(1);
  });

  test("given the submission answers 503 for 90 seconds then it throws the last answer", async () => {
    // Given
    const api = fakeApiV2(() => errorAnswer(503, "No job will run"));

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBeInstanceOf(HouseholdCalculationRefusedError);
    expect(failure).toMatchObject({ statusCode: 503 });
    expect(api.submissions().at(-1)?.atMilliseconds).toBe(90_000);
    expect(api.submissions()).toHaveLength(46);
  });

  test("given a read's answer is lost while it arrives then it reads again", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([submittedAnswer(), lostBodyAnswer(200), succeededAnswer()]),
    );

    // When
    const calculated =
      await api.calculator.calculateHousehold(US_REFORM_REQUEST);

    // Then
    expect(calculated.calculationId).toBe(CALCULATION_ID);
    expect(api.reads()).toHaveLength(2);
  });

  test("given the credential cannot be obtained for a read then it reads again", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        new PublicApiUnavailableError(
          "Could not obtain a server credential for API v1.",
          502,
          "credential_unavailable",
        ),
        succeededAnswer(),
      ]),
    );

    // When
    const calculated =
      await api.calculator.calculateHousehold(US_REFORM_REQUEST);

    // Then
    expect(calculated.calculationId).toBe(CALCULATION_ID);
    expect(api.reads()).toHaveLength(2);
  });

  test("given the deployment has no API v1 URL when it reads then it throws without reading again", async () => {
    // Given
    const notConfigured = new PublicApiUnavailableError(
      "No API v1 URL is configured on this deployment.",
      503,
      "not_configured",
    );
    const api = fakeApiV2(inOrder([submittedAnswer(), notConfigured]));

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBe(notConfigured);
    expect(api.reads()).toHaveLength(1);
  });

  test("given a read answers 429 with Retry-After then it waits that many seconds", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        errorAnswer(429, "Too many requests", {}, { "Retry-After": "5" }),
        succeededAnswer(),
      ]),
    );

    // When
    await api.calculator.calculateHousehold(US_REFORM_REQUEST);

    // Then
    expect(api.waits).toEqual([1_000, 5_000]);
  });

  test("given a Retry-After that is a date then it waits one interval", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        errorAnswer(
          503,
          "Storage is unavailable",
          {},
          { "Retry-After": "Sat, 28 Nov 2026 12:00:00 GMT" },
        ),
        succeededAnswer(),
      ]),
    );

    // When
    await api.calculator.calculateHousehold(US_REFORM_REQUEST);

    // Then
    expect(api.waits).toEqual([1_000, 2_000]);
  });

  test.each([
    [
      "another calculation's ID",
      () =>
        calculationAnswer(
          "running",
          {},
          "00000000-0000-4000-8000-000000000000",
        ),
    ],
    ["an unknown status", () => calculationAnswer("queued")],
    ["a failure without its error", () => calculationAnswer("failed")],
    ["a success without its result", () => calculationAnswer("succeeded")],
  ])(
    "given a read answer with %s then it throws HouseholdCalculationRefusedError",
    async (_description, unreadableAnswer) => {
      // Given
      const api = fakeApiV2(inOrder([submittedAnswer(), unreadableAnswer()]));

      // When
      const failure = await failureOf(
        api.calculator.calculateHousehold(US_REFORM_REQUEST),
      );

      // Then
      expect(failure).toBeInstanceOf(HouseholdCalculationRefusedError);
      expect(failure).toMatchObject({
        statusCode: 200,
        calculationId: CALCULATION_ID,
      });
      expect(api.reads()).toHaveLength(1);
    },
  );

  test("given a failure without a code then HouseholdCalculationFailedError has a null code", async () => {
    // Given
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        calculationAnswer("failed", {
          error: {
            code: null,
            message: "household_function_error: worker ran out of memory",
            input_errors: [],
            spm_error: null,
          },
        }),
      ]),
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBeInstanceOf(HouseholdCalculationFailedError);
    expect(failure).toMatchObject({
      code: null,
      message: "household_function_error: worker ran out of memory",
      inputErrors: [],
    });
  });

  test("given the signal aborts while an answer arrives then it rejects with the abort reason", async () => {
    // Given
    const controller = new AbortController();
    const callerLeft = new Error("The caller went away.");
    // Built when the submission is sent; the caller aborts only when the
    // helper starts reading the answer's body.
    const abortingAnswer = () =>
      new Response(
        new ReadableStream(
          {
            pull(streamController) {
              controller.abort(callerLeft);
              streamController.error(new DOMException("aborted", "AbortError"));
            },
          },
          { highWaterMark: 0 },
        ),
        { status: 202 },
      );
    const api = fakeApiV2(() => abortingAnswer());

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST, {
        signal: controller.signal,
      }),
    );

    // Then
    expect(failure).toBe(callerLeft);
    expect(api.submissions()).toHaveLength(1);
  });
  test.each([
    [
      "succeeded",
      () => succeededAnswer(),
      async (outcome: Promise<unknown>) => {
        await expect(outcome).resolves.toMatchObject({
          household: CALCULATED_US_SITUATION,
        });
      },
    ],
    [
      "failed",
      () =>
        calculationAnswer("failed", {
          error: {
            code: "invalid_household",
            message: "The household has no people.",
            input_errors: [],
            spm_error: null,
          },
        }),
      async (outcome: Promise<unknown>) => {
        await expect(outcome).rejects.toBeInstanceOf(
          HouseholdCalculationFailedError,
        );
      },
    ],
  ] as const)(
    "given the submission answers that the calculation already %s then it reads it at once",
    async (status, readAnswer, checkOutcome) => {
      // Given
      const api = fakeApiV2(inOrder([submittedAnswer(status), readAnswer()]));

      // When
      const outcome = api.calculator.calculateHousehold(US_REFORM_REQUEST);

      // Then
      await checkOutcome(outcome);
      expect(api.reads()).toHaveLength(1);
      expect(api.waits).toEqual([]);
    },
  );

  test("given a time limit that is not a whole number then the submission's timeout is whole milliseconds", async () => {
    // Given
    const api = fakeApiV2(inOrder([submittedAnswer(), succeededAnswer()]));

    // When
    const calculated = await api.calculator.calculateHousehold(
      US_REFORM_REQUEST,
      { timeLimitMilliseconds: 45_000.5 },
    );

    // Then
    expect(calculated.calculationId).toBe(CALCULATION_ID);
    expect(api.submissions()[0].options?.timeoutMilliseconds).toBe(45_001);
  });

  test("given an infinite time limit then the submission's timeout is the longest a timer can wait", async () => {
    // Given
    const api = fakeApiV2(inOrder([submittedAnswer(), succeededAnswer()]));

    // When
    await api.calculator.calculateHousehold(US_REFORM_REQUEST, {
      timeLimitMilliseconds: Number.POSITIVE_INFINITY,
    });

    // Then
    expect(api.submissions()[0].options?.timeoutMilliseconds).toBe(2 ** 31 - 1);
  });
  test.each([
    ["answers 503", () => errorAnswer(503, "Storage is unavailable")],
    [
      "cannot reach API v2",
      () =>
        new PublicApiUnavailableError(
          "Could not be reached.",
          502,
          "unreachable",
        ),
    ],
  ])(
    "given a read at the deadline %s then it throws HouseholdCalculationTimeoutError without reading again",
    async (_description, failedRead) => {
      // Given
      const api = fakeApiV2(inOrder([submittedAnswer(), failedRead()]));

      // When
      const failure = await failureOf(
        api.calculator.calculateHousehold(US_REFORM_REQUEST, {
          // The first read comes 1 second after the submission is accepted.
          timeLimitMilliseconds: 1_000,
        }),
      );

      // Then
      expect(failure).toBeInstanceOf(HouseholdCalculationTimeoutError);
      expect(failure).toMatchObject({ lastStatus: "pending" });
      expect(api.reads()).toHaveLength(1);
    },
  );

  test("given reads cannot reach API v2 for 90 seconds then it throws the last failure", async () => {
    // Given
    const unreachable = new PublicApiUnavailableError(
      "Could not be reached.",
      502,
      "unreachable",
    );
    const api = fakeApiV2(
      submissionThenEveryRead(submittedAnswer, () => unreachable),
    );

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold(US_REFORM_REQUEST),
    );

    // Then
    expect(failure).toBe(unreachable);
    // The first read is 1 second after the submission is accepted, then
    // one every 2 seconds; the read at 91 seconds is the first past the limit.
    expect(api.reads().at(-1)?.atMilliseconds).toBe(91_000);
    expect(api.reads()).toHaveLength(46);
  });
});

describe("calculateHousehold with its own timer", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function calculatorWithTimer(answers: ScriptedAnswer[]) {
    const answerFor = inOrder(answers);
    const fetchFromServer = vi.fn(async (request: PublicApiRequest) => {
      const answer = answerFor(request);
      if (answer instanceof Error) {
        throw answer;
      }
      return answer;
    });
    const calculator = createHouseholdCalculator({
      forwarder: { fetchFromServer },
      now: () => Date.now(),
    });
    return { calculator, fetchFromServer };
  }

  test("given no wait of its own then it reads 1 second after the submission is accepted", async () => {
    // Given
    vi.useFakeTimers();
    const { calculator, fetchFromServer } = calculatorWithTimer([
      submittedAnswer(),
      succeededAnswer(),
    ]);

    // When
    const calculation = calculator.calculateHousehold(US_REFORM_REQUEST);
    await vi.advanceTimersByTimeAsync(999);
    const requestsBeforeOneSecond = fetchFromServer.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);
    const requestsAtOneSecond = fetchFromServer.mock.calls.length;
    // Lets a calculation that reads later finish too, so the test ends.
    await vi.advanceTimersByTimeAsync(1_000);
    const calculated = await calculation;

    // Then
    expect(requestsBeforeOneSecond).toBe(1);
    expect(requestsAtOneSecond).toBe(2);
    expect(calculated.calculationId).toBe(CALCULATION_ID);
  });

  test("given the signal aborts during its own wait then it rejects at once and leaves no timer", async () => {
    // Given
    vi.useFakeTimers();
    const controller = new AbortController();
    const callerLeft = new Error("The caller went away.");
    const { calculator, fetchFromServer } = calculatorWithTimer([
      submittedAnswer(),
    ]);

    // When
    const calculation = failureOf(
      calculator.calculateHousehold(US_REFORM_REQUEST, {
        signal: controller.signal,
      }),
    );
    await vi.advanceTimersByTimeAsync(500);
    controller.abort(callerLeft);
    const failure = await calculation;

    // Then
    expect(failure).toBe(callerLeft);
    expect(vi.getTimerCount()).toBe(0);
    expect(fetchFromServer).toHaveBeenCalledTimes(1);
  });
});
describe("calculateHousehold's year and plain values", () => {
  /** A one-person US situation with the given values for the person. */
  function situationWithPersonValues(personValues: Record<string, unknown>) {
    return {
      people: { you: personValues },
      households: {
        your_household: {
          members: ["you"],
          household_net_income: { 2026: null },
        },
      },
    };
  }

  async function submittedBodyFor(household: Record<string, unknown>) {
    const api = fakeApiV2(inOrder([submittedAnswer(), succeededAnswer()]));
    await api.calculator.calculateHousehold({ country: "us", household });
    return submittedBody(api.submissions()[0]) as {
      year: number;
      household: Record<string, unknown>;
    };
  }

  test("given only plain values then it sends the current calendar year", async () => {
    // Given
    const api = fakeApiV2(inOrder([submittedAnswer(), succeededAnswer()]));
    api.clock.milliseconds = Date.UTC(2027, 2, 15, 12);

    // When
    await api.calculator.calculateHousehold({
      country: "us",
      household: PLAIN_US_SITUATION,
    });

    // Then
    expect(submittedBody(api.submissions()[0])).toEqual({
      country_id: "us",
      year: 2027,
      household: PLAIN_US_SITUATION,
    });
  });

  test("given values keyed by the eternity period then it sends them as plain values", async () => {
    // Given
    const household = {
      people: {
        you: { age: { 2026: 40 }, is_blind: { eternity: false } },
      },
      households: {
        your_household: {
          members: ["you"],
          state_name: { ETERNITY: "NY" },
        },
      },
    };

    // When
    const body = await submittedBodyFor(household);

    // Then
    expect(body.year).toBe(2026);
    expect(body.household).toEqual({
      people: { you: { age: 40, is_blind: false } },
      households: { your_household: { members: ["you"], state_name: "NY" } },
    });
  });

  test("given values keyed by months then it passes them through unchanged and sends their year", async () => {
    // Given
    const monthlyIncome = { "2026-01": 4_000, "2026-02": 4_000 };
    const household = situationWithPersonValues({
      age: { 2026: 40 },
      employment_income: monthlyIncome,
    });

    // When
    const body = await submittedBodyFor(household);

    // Then
    expect(body.year).toBe(2026);
    expect(body.household).toEqual({
      people: { you: { age: 40, employment_income: monthlyIncome } },
      households: {
        your_household: { members: ["you"], household_net_income: null },
      },
    });
  });

  test("given values keyed only by months then the request's year is theirs", async () => {
    // Given
    const household = {
      people: { you: { employment_income: { "2028-03": 4_000 } } },
    };

    // When
    const body = await submittedBodyFor(household);

    // Then
    expect(body.year).toBe(2028);
  });

  test.each([
    [
      "two years",
      situationWithPersonValues({
        age: { 2025: 39 },
        employment_income: { 2026: 50_000 },
      }),
    ],
    [
      "a year and another year's months",
      situationWithPersonValues({
        age: { 2026: 40 },
        employment_income: { "2025-12": 4_000 },
      }),
    ],
    [
      "two years in one value",
      situationWithPersonValues({
        employment_income: { 2025: 48_000, 2026: 50_000 },
      }),
    ],
    [
      "a year and another year as an axis period",
      {
        ...US_SITUATION,
        axes: [
          [
            {
              name: "employment_income",
              count: 3,
              min: 0,
              max: 1,
              period: 2025,
            },
          ],
        ],
      },
    ],
  ])(
    "given values naming %s then it throws HouseholdSituationError before sending anything",
    async (_description, household) => {
      // Given
      const api = fakeApiV2(inOrder([]));

      // When
      const failure = await failureOf(
        api.calculator.calculateHousehold({ country: "us", household }),
      );

      // Then
      expect(failure).toBeInstanceOf(HouseholdSituationError);
      expect(failure).toMatchObject({ path: null });
      expect((failure as Error).message).toContain("2025");
      expect((failure as Error).message).toContain("2026");
      expect(api.requests).toHaveLength(0);
    },
  );

  test.each([
    ["a day", { "2026-01-01": 4_000 }],
    ["a year written as a period with a size", { "year:2026:1": 50_000 }],
    ["no period at all", {}],
    ["a year and its months together", { 2026: 50_000, "2026-01": 4_000 }],
    ["the eternity period and a year together", { ETERNITY: 1, 2026: 1 }],
    ["the eternity period in mixed case", { Eternity: 1 }],
    ["the eternity period twice", { ETERNITY: 1, eternity: 1 }],
    ["a month that doesn't exist", { "2026-13": 4_000 }],
    ["a year after 2200", { 2300: 50_000 }],
    ["a year before 1900", { 1850: 50_000 }],
    ["a month after 2200", { "2300-01": 4_000 }],
    ["a month whose value is an object", { "2026-01": { amount: 4_000 } }],
    ["a month whose value is a list", { "2026-01": [4_000] }],
    ["a year whose value is an object", { 2026: { "2026-01": 4_000 } }],
    ["a year whose value is a list", { 2026: [1, 2] }],
    ["the eternity period whose value is an object", { ETERNITY: { a: 1 } }],
    ["the eternity period whose value is a list", { ETERNITY: [true] }],
    ["a year whose value is undefined", { 2026: undefined }],
    ["a year whose value is a function", { 2026: () => 1 }],
    ["a year whose value is a BigInt", { 2026: 5n }],
    ["a month whose value isn't a finite number", { "2026-01": Number.NaN }],
  ])(
    "given a value keyed by %s then it throws HouseholdSituationError naming the value",
    async (_description, employmentIncome) => {
      // Given
      const api = fakeApiV2(inOrder([]));
      const household = situationWithPersonValues({
        age: { 2026: 40 },
        employment_income: employmentIncome,
      });

      // When
      const failure = await failureOf(
        api.calculator.calculateHousehold({ country: "us", household }),
      );

      // Then
      expect(failure).toBeInstanceOf(HouseholdSituationError);
      expect(failure).toMatchObject({
        path: "people.you.employment_income",
      });
      expect(api.requests).toHaveLength(0);
    },
  );

  test("given a situation then the caller's object is not changed", async () => {
    // Given
    const household = situationWithPersonValues({
      age: { 2026: 40 },
      employment_income: { "2026-01": 4_000 },
    });
    const before = structuredClone(household);

    // When
    await submittedBodyFor(household);

    // Then
    expect(household).toEqual(before);
  });
  // Each instant is in the other year in the given time zone, so reading
  // local time instead of UTC fails whatever zone the tests run in.
  test.each([
    [
      "the last minutes of 2026",
      Date.UTC(2026, 11, 31, 23, 30),
      "Pacific/Kiritimati",
      2026,
    ],
    [
      "the first minutes of 2027",
      Date.UTC(2027, 0, 1, 0, 30),
      "America/Los_Angeles",
      2027,
    ],
  ])(
    "given only plain values in %s (UTC) then the year is UTC's",
    async (_description, nowMilliseconds, localTimeZone, expectedYear) => {
      // Given
      const previousTimeZone = process.env.TZ;
      process.env.TZ = localTimeZone;
      try {
        expect(new Date(nowMilliseconds).getFullYear()).not.toBe(expectedYear);
        const api = fakeApiV2(inOrder([submittedAnswer(), succeededAnswer()]));
        api.clock.milliseconds = nowMilliseconds;

        // When
        await api.calculator.calculateHousehold({
          country: "us",
          household: PLAIN_US_SITUATION,
        });

        // Then
        expect(submittedBody(api.submissions()[0])).toMatchObject({
          year: expectedYear,
        });
      } finally {
        if (previousTimeZone === undefined) {
          delete process.env.TZ;
        } else {
          process.env.TZ = previousTimeZone;
        }
      }
    },
  );

  test("given collections and records that aren't objects then they are sent unchanged", async () => {
    // Given
    const household = {
      people: { you: { age: { 2026: 40 } }, nobody: null },
      notes: ["kept as it is"],
    };

    // When
    const body = await submittedBodyFor(household);

    // Then
    expect(body.household).toEqual({
      people: { you: { age: 40 }, nobody: null },
      notes: ["kept as it is"],
    });
  });

  test("given a person named __proto__ then the person is sent", async () => {
    // Given a situation parsed from JSON, as the website route reads it
    const household = JSON.parse(
      '{"people": {"__proto__": {"age": {"2026": 40}}, "you": {"age": {"2026": 38}}},' +
        ' "households": {"home": {"members": ["__proto__", "you"]}}}',
    ) as Record<string, unknown>;

    // When
    const body = await submittedBodyFor(household);

    // Then
    const people = body.household.people as Record<string, unknown>;
    expect(Object.keys(people)).toEqual(["__proto__", "you"]);
    expect(Object.getOwnPropertyDescriptor(people, "__proto__")?.value).toEqual(
      { age: 40 },
    );
  });

  test.each([
    ["a number", 2026],
    ["a string", "2026"],
  ])(
    "given an axis period that is the situation's year as %s then the axis is sent without it",
    async (_description, axisPeriod) => {
      // Given
      const household = {
        ...US_SITUATION,
        axes: [
          [
            {
              name: "employment_income",
              count: 401,
              min: 0,
              max: 200_000,
              period: axisPeriod,
            },
          ],
        ],
      };

      // When
      const body = await submittedBodyFor(household);

      // Then
      expect(body.year).toBe(2026);
      expect((body as Record<string, unknown>).axes).toEqual(
        EMPLOYMENT_INCOME_AXES_AS_SENT,
      );
    },
  );

  test("given plain values and an axis period then the request's year is the axis period", async () => {
    // Given
    const household = {
      ...PLAIN_US_SITUATION,
      axes: [
        [
          {
            name: "employment_income",
            count: 401,
            min: 0,
            max: 200_000,
            period: 2025,
          },
        ],
      ],
    };

    // When
    const body = await submittedBodyFor(household);

    // Then
    expect(body.year).toBe(2025);
    expect((body as Record<string, unknown>).axes).toEqual(
      EMPLOYMENT_INCOME_AXES_AS_SENT,
    );
  });

  test("given an axis period that isn't a year then it throws HouseholdSituationError naming the axis", async () => {
    // Given
    const api = fakeApiV2(inOrder([]));
    const household = {
      ...US_SITUATION,
      axes: [
        [
          {
            name: "employment_income",
            count: 401,
            min: 0,
            max: 200_000,
            period: "2026-01",
          },
        ],
      ],
    };

    // When
    const failure = await failureOf(
      api.calculator.calculateHousehold({ country: "us", household }),
    );

    // Then
    expect(failure).toBeInstanceOf(HouseholdSituationError);
    expect(failure).toMatchObject({ path: "axes[0][0].period" });
    expect(api.requests).toHaveLength(0);
  });
  /** US_SITUATION with one employment-income axis whose period is given. */
  function situationWithAxisPeriod(axisPeriod: unknown) {
    return {
      ...US_SITUATION,
      axes: [
        [
          {
            name: "employment_income",
            count: 401,
            min: 0,
            max: 200_000,
            period: axisPeriod,
          },
        ],
      ],
    };
  }

  test.each([
    ["0", 0],
    ["a year after 2200", 2300],
    ["a fraction", 2026.5],
    ["true", true],
    ["a five-digit string", "02026"],
    ["an empty string", ""],
  ])(
    "given an axis period of %s then it throws HouseholdSituationError naming the axis",
    async (_description, axisPeriod) => {
      // Given
      const api = fakeApiV2(inOrder([]));

      // When
      const failure = await failureOf(
        api.calculator.calculateHousehold({
          country: "us",
          household: situationWithAxisPeriod(axisPeriod),
        }),
      );

      // Then
      expect(failure).toBeInstanceOf(HouseholdSituationError);
      expect(failure).toMatchObject({ path: "axes[0][0].period" });
      expect(api.requests).toHaveLength(0);
    },
  );

  test("given an axis period of null then the axis is sent without it", async () => {
    // Given
    const household = situationWithAxisPeriod(null);

    // When
    const body = await submittedBodyFor(household);

    // Then
    expect(body.year).toBe(2026);
    expect((body as Record<string, unknown>).axes).toEqual(
      EMPLOYMENT_INCOME_AXES_AS_SENT,
    );
  });

  test.each([
    ["axes that aren't a list", { name: "employment_income" }],
    ["a group that isn't a list", [{ name: "employment_income" }]],
    ["an axis that isn't an object", [["employment_income"]]],
  ])(
    "given %s then the axes are sent unchanged for API v2 to check",
    async (_description, axes) => {
      // Given
      const household = { ...US_SITUATION, axes };

      // When
      const body = await submittedBodyFor(household);

      // Then
      expect((body as Record<string, unknown>).axes).toEqual(axes);
    },
  );

  test("given axes of null then the request sends empty axes, so the household is calculated with axes as /calculate did", async () => {
    // Given API v1's /calculate counted a household with an axes key, even
    // null, as one with axes; API v2 doesn't pass a null axes on and sim
    // drops one, so only an empty list keeps the household one with axes
    const household = { ...US_SITUATION, axes: null };

    // When
    const body = await submittedBodyFor(household);

    // Then
    expect((body as Record<string, unknown>).axes).toEqual([]);
  });

  test("given axes of undefined then the request has no axes", async () => {
    // Given
    const household = { ...US_SITUATION, axes: undefined };

    // When
    const body = await submittedBodyFor(household);

    // Then
    expect(body).not.toHaveProperty("axes");
  });

  test("given a collection and a variable named __proto__ then both are sent", async () => {
    // Given a situation parsed from JSON, as the website route reads it
    const household = JSON.parse(
      '{"people": {"you": {"age": {"2026": 40}, "__proto__": {"2026": 1}}},' +
        ' "__proto__": {"group": {"members": ["you"]}}}',
    ) as Record<string, unknown>;

    // When
    const body = await submittedBodyFor(household);

    // Then
    const you = (body.household.people as Record<string, unknown>)
      .you as Record<string, unknown>;
    expect(Object.keys(you)).toEqual(["age", "__proto__"]);
    expect(Object.getOwnPropertyDescriptor(you, "__proto__")?.value).toBe(1);
    expect(Object.keys(body.household)).toEqual(["people", "__proto__"]);
    expect(
      Object.getOwnPropertyDescriptor(body.household, "__proto__")?.value,
    ).toEqual({ group: { members: ["you"] } });
  });
  /** A success whose household is `household`, as sim answers it. */
  function succeededWith(household: Record<string, unknown>): Response {
    return calculationAnswer("succeeded", {
      result: {
        household,
        warnings: [],
        spm_config: null,
        spm_provenance: null,
      },
    });
  }

  async function calculatedHouseholdFor(
    household: Record<string, unknown>,
    answeredHousehold: Record<string, unknown>,
  ) {
    const api = fakeApiV2(
      inOrder([submittedAnswer(), succeededWith(answeredHousehold)]),
    );
    const calculated = await api.calculator.calculateHousehold({
      country: "us",
      household,
    });
    return calculated.household;
  }

  test.each([["ETERNITY"], ["eternity"]])(
    "given a value keyed by %s then the result keys it the same way, as /calculate did",
    async (eternityKey) => {
      // Given sim keys every plain value it is sent by the request's year
      const household = situationWithPersonValues({
        age: { 2026: 40 },
        is_household_head: { [eternityKey]: true },
      });
      const answeredHousehold = {
        people: {
          you: { age: { 2026: 40 }, is_household_head: { 2026: true } },
        },
        households: {
          your_household: {
            members: ["you"],
            household_net_income: { 2026: 44_210.5 },
          },
        },
      };

      // When
      const calculatedHousehold = await calculatedHouseholdFor(
        household,
        answeredHousehold,
      );

      // Then
      expect(calculatedHousehold).toEqual({
        people: {
          you: {
            age: { 2026: 40 },
            is_household_head: { [eternityKey]: true },
          },
        },
        households: {
          your_household: {
            members: ["you"],
            household_net_income: { 2026: 44_210.5 },
          },
        },
      });
    },
  );

  test("given a plain value then the result gives it plain, as /calculate did", async () => {
    // Given
    const household = situationWithPersonValues({ age: 40 });
    const answeredHousehold = {
      people: { you: { age: { 2026: 40 } } },
      households: {
        your_household: {
          members: ["you"],
          household_net_income: { 2026: 44_210.5 },
        },
      },
    };

    // When
    const calculatedHousehold = await calculatedHouseholdFor(
      household,
      answeredHousehold,
    );

    // Then
    expect(
      (calculatedHousehold.people as Record<string, Record<string, unknown>>)
        .you,
    ).toEqual({ age: 40 });
  });

  test("given a result value not keyed by the request's year alone then it is left as sim answered it", async () => {
    // Given
    const household = situationWithPersonValues({
      age: { 2026: 40 },
      is_household_head: { ETERNITY: true },
    });
    const unexpectedlyKeyed = { 2026: true, 2027: true };
    const answeredHousehold = {
      people: {
        you: { age: { 2026: 40 }, is_household_head: unexpectedlyKeyed },
      },
    };

    // When
    const calculatedHousehold = await calculatedHouseholdFor(
      household,
      answeredHousehold,
    );

    // Then
    expect(calculatedHousehold).toEqual(answeredHousehold);
  });
  test("given axes and a plain value then the result gives the caller's value, as /calculate did", async () => {
    // Given sim calculates every value when there are axes
    const household = {
      ...situationWithPersonValues({
        age: 40,
        is_household_head: { ETERNITY: true },
      }),
      axes: [
        [{ name: "employment_income", count: 3, min: 0, max: 2, period: 2026 }],
      ],
    };
    const answeredHousehold = {
      people: {
        you: {
          age: { 2026: [40, 40, 40] },
          is_household_head: { 2026: [true, true, true] },
        },
      },
      households: {
        your_household: {
          members: ["you"],
          household_net_income: { 2026: [1, 2, 3] },
        },
      },
      // Sim writes the request's year into each axis it returns.
      axes: [
        [
          {
            name: "employment_income",
            count: 3,
            min: 0,
            max: 2,
            period: "2026",
          },
        ],
      ],
    };

    // When
    const calculatedHousehold = await calculatedHouseholdFor(
      household,
      answeredHousehold,
    );

    // Then
    expect(calculatedHousehold).toEqual({
      people: {
        you: { age: 40, is_household_head: { ETERNITY: [true, true, true] } },
      },
      households: {
        your_household: {
          members: ["you"],
          household_net_income: { 2026: [1, 2, 3] },
        },
      },
      axes: [
        [{ name: "employment_income", count: 3, min: 0, max: 2, period: 2026 }],
      ],
    });
  });

  test("given a plain null then the result gives null, as /calculate did", async () => {
    // Given
    const household = {
      people: { you: { age: { 2026: 40 }, employment_income: null } },
    };
    const answeredHousehold = {
      people: { you: { age: { 2026: 40 }, employment_income: { 2026: 0 } } },
    };

    // When
    const calculatedHousehold = await calculatedHouseholdFor(
      household,
      answeredHousehold,
    );

    // Then
    expect(calculatedHousehold).toEqual({
      people: { you: { age: { 2026: 40 }, employment_income: null } },
    });
  });

  test("given a result value keyed by another year alone then it is left as sim answered it", async () => {
    // Given
    const household = situationWithPersonValues({
      age: { 2026: 40 },
      is_household_head: { ETERNITY: true },
    });
    const answeredHousehold = {
      people: { you: { age: { 2026: 40 }, is_household_head: { 2027: true } } },
    };

    // When
    const calculatedHousehold = await calculatedHouseholdFor(
      household,
      answeredHousehold,
    );

    // Then
    expect(calculatedHousehold).toEqual(answeredHousehold);
  });
  test("given axes then the result's axes are the caller's, as /calculate did", async () => {
    // Given one axis with the year as its period and one with none
    const callerAxes = [
      [{ name: "employment_income", count: 2, min: 0, max: 1, period: 2026 }],
      [{ name: "age", count: 2, min: 30, max: 31 }],
    ];
    const household = { ...US_SITUATION, axes: callerAxes };
    const answeredHousehold = {
      ...CALCULATED_US_SITUATION,
      axes: [
        [
          {
            name: "employment_income",
            count: 2,
            min: 0,
            max: 1,
            period: "2026",
          },
        ],
        [{ name: "age", count: 2, min: 30, max: 31, period: "2026" }],
      ],
    };

    // When
    const calculatedHousehold = await calculatedHouseholdFor(
      household,
      answeredHousehold,
    );

    // Then
    expect(calculatedHousehold.axes).toEqual(callerAxes);
    expect(calculatedHousehold.axes).not.toBe(callerAxes);
  });

  test("given a plain value sim didn't key by the request's year alone then it is left as sim answered it", async () => {
    // Given
    const household = situationWithPersonValues({ age: 40 });
    const answeredHousehold = {
      people: { you: { age: { 2027: 40 } } },
    };

    // When
    const calculatedHousehold = await calculatedHouseholdFor(
      household,
      answeredHousehold,
    );

    // Then
    expect(calculatedHousehold).toEqual(answeredHousehold);
  });

  test("given only plain values that sim keyed by the current year then the result gives them back plain", async () => {
    // Given the request's year is the current one, 2027
    const api = fakeApiV2(
      inOrder([
        submittedAnswer(),
        succeededWith({
          people: {
            you: { age: { 2027: 40 }, employment_income: { 2027: 0 } },
          },
        }),
      ]),
    );
    api.clock.milliseconds = Date.UTC(2027, 5, 1);

    // When
    const calculated = await api.calculator.calculateHousehold({
      country: "us",
      household: { people: { you: { age: 40, employment_income: null } } },
    });

    // Then
    expect(calculated.household).toEqual({
      people: { you: { age: 40, employment_income: null } },
    });
  });

  test("given a person named __proto__ then the result gives their values back under that key", async () => {
    // Given a situation and an answer parsed from JSON
    const household = JSON.parse(
      '{"people": {"__proto__": {"age": {"2026": 40}, "is_household_head": {"ETERNITY": true}}}}',
    ) as Record<string, unknown>;
    const answeredHousehold = JSON.parse(
      '{"people": {"__proto__": {"age": {"2026": 40}, "is_household_head": {"2026": true}}}}',
    ) as Record<string, unknown>;

    // When
    const calculatedHousehold = await calculatedHouseholdFor(
      household,
      answeredHousehold,
    );

    // Then
    const people = calculatedHousehold.people as Record<string, unknown>;
    expect(Object.keys(people)).toEqual(["__proto__"]);
    expect(Object.getOwnPropertyDescriptor(people, "__proto__")?.value).toEqual(
      { age: { 2026: 40 }, is_household_head: { ETERNITY: true } },
    );
  });
  test("given an axis sim dropped as deprecated then the result has no axes, as /calculate did", async () => {
    // Given sim drops an axis naming a deprecated variable, and the axes
    // with it when no group is left
    const household = {
      ...US_SITUATION,
      axes: [
        [
          {
            name: "medical_out_of_pocket_expenses",
            count: 3,
            min: 0,
            max: 2,
            period: 2026,
          },
        ],
      ],
    };

    // When
    const calculatedHousehold = await calculatedHouseholdFor(
      household,
      CALCULATED_US_SITUATION,
    );

    // Then
    expect(calculatedHousehold).not.toHaveProperty("axes");
  });

  test("given sim dropped one axis group then the result has the groups sim kept, in the caller's form", async () => {
    // Given
    const household = {
      ...US_SITUATION,
      axes: [
        [{ name: "employment_income", count: 2, min: 0, max: 1, period: 2026 }],
        [{ name: "medical_out_of_pocket_expenses", count: 5, min: 0, max: 4 }],
        [{ name: "age", count: 2, min: 30, max: 31 }],
      ],
    };
    const answeredHousehold = {
      ...CALCULATED_US_SITUATION,
      axes: [
        [
          {
            max: 1,
            min: 0,
            name: "employment_income",
            count: 2,
            period: "2026",
          },
        ],
        [{ name: "age", count: 2, min: 30, max: 31, period: "2026" }],
      ],
    };

    // When
    const calculatedHousehold = await calculatedHouseholdFor(
      household,
      answeredHousehold,
    );

    // Then
    expect(calculatedHousehold.axes).toEqual([
      [{ name: "employment_income", count: 2, min: 0, max: 1, period: 2026 }],
      [{ name: "age", count: 2, min: 30, max: 31 }],
    ]);
  });

  test("given the caller's axes are null then the result's axes are null, as /calculate did", async () => {
    // Given sim answers a household sent with empty axes: each value a
    // one-element list, and its axes empty
    const household = { ...US_SITUATION, axes: null };
    const answeredHousehold = {
      people: {
        you: { age: { 2026: [40] }, employment_income: { 2026: [50_000] } },
      },
      households: {
        your_household: {
          members: ["you"],
          household_net_income: { 2026: [44_210.5] },
        },
      },
      axes: [],
    };

    // When
    const calculatedHousehold = await calculatedHouseholdFor(
      household,
      answeredHousehold,
    );

    // Then
    expect(calculatedHousehold).toEqual({
      ...answeredHousehold,
      axes: null,
    });
  });

  test("given the caller's axes are an empty list then the result's axes are an empty list", async () => {
    // Given
    const household = { ...US_SITUATION, axes: [] };

    // When
    const body = await submittedBodyFor(household);
    const calculatedHousehold = await calculatedHouseholdFor(household, {
      ...CALCULATED_US_SITUATION,
      axes: [],
    });

    // Then
    expect((body as Record<string, unknown>).axes).toEqual([]);
    expect(calculatedHousehold.axes).toEqual([]);
  });

  test("given an axis with a function in it then the finished calculation still resolves", async () => {
    // Given an axis only a JavaScript caller can build
    const household = {
      ...US_SITUATION,
      axes: [
        [
          {
            name: "employment_income",
            count: 2,
            min: 0,
            max: 1,
            label: () => "income",
          },
        ],
      ],
    };
    const answeredHousehold = {
      ...CALCULATED_US_SITUATION,
      axes: [
        [
          {
            name: "employment_income",
            count: 2,
            min: 0,
            max: 1,
            period: "2026",
          },
        ],
      ],
    };

    // When
    const calculatedHousehold = await calculatedHouseholdFor(
      household,
      answeredHousehold,
    );

    // Then
    expect(calculatedHousehold.axes).toEqual([
      [{ name: "employment_income", count: 2, min: 0, max: 1 }],
    ]);
  });
  /** One axis of a test group: `name` varied over two points. */
  function twoPointAxis(
    name: string,
    extraFields: Record<string, unknown> = {},
  ) {
    return { name, count: 2, min: 0, max: 1, ...extraFields };
  }

  async function resultAxesFor(callerAxes: unknown, answeredAxes: unknown) {
    const calculatedHousehold = await calculatedHouseholdFor(
      { ...US_SITUATION, axes: callerAxes },
      { ...CALCULATED_US_SITUATION, axes: answeredAxes },
    );
    return calculatedHousehold.axes as Record<string, unknown>[][];
  }

  test("given sim dropped a middle axis of a group then the kept axes get their own periods back", async () => {
    // When
    const resultAxes = await resultAxesFor(
      [
        [
          twoPointAxis("employment_income", { period: 2026 }),
          twoPointAxis("medical_out_of_pocket_expenses"),
          twoPointAxis("self_employment_income"),
        ],
      ],
      [
        [
          twoPointAxis("employment_income", { period: "2026" }),
          twoPointAxis("self_employment_income", { period: "2026" }),
        ],
      ],
    );

    // Then
    expect(resultAxes).toEqual([
      [
        twoPointAxis("employment_income", { period: 2026 }),
        twoPointAxis("self_employment_income"),
      ],
    ]);
    expect(resultAxes[0][1]).not.toHaveProperty("period");
  });

  test("given two identical axes in one group then each gets its own period back", async () => {
    // When
    const resultAxes = await resultAxesFor(
      [
        [
          twoPointAxis("employment_income", { period: 2026 }),
          twoPointAxis("employment_income"),
        ],
      ],
      [
        [
          twoPointAxis("employment_income", { period: "2026" }),
          twoPointAxis("employment_income", { period: "2026" }),
        ],
      ],
    );

    // Then
    expect(resultAxes[0][0]).toEqual(
      twoPointAxis("employment_income", { period: 2026 }),
    );
    expect(resultAxes[0][1]).not.toHaveProperty("period");
  });

  test("given a caller's axis period of null then it comes back null", async () => {
    // When
    const resultAxes = await resultAxesFor(
      [[twoPointAxis("employment_income", { period: null })]],
      [[twoPointAxis("employment_income", { period: "2026" })]],
    );

    // Then
    expect(resultAxes).toEqual([
      [twoPointAxis("employment_income", { period: null })],
    ]);
  });

  test("given a group sim answers that matches none sent then it is left as sim answered it", async () => {
    // Given
    const answeredAxes = [[twoPointAxis("age", { period: "2026" })]];

    // When
    const resultAxes = await resultAxesFor(
      [[twoPointAxis("employment_income")]],
      answeredAxes,
    );

    // Then
    expect(resultAxes).toEqual(answeredAxes);
  });

  test("given sim's axes aren't a list then they are left as sim answered them", async () => {
    // When
    const resultAxes = await resultAxesFor(
      [[twoPointAxis("employment_income")]],
      "not a list",
    );

    // Then
    expect(resultAxes).toBe("not a list");
  });
  test("given null under a month and under the eternity period then they are sent", async () => {
    // Given
    const household = situationWithPersonValues({
      age: { 2026: 40 },
      employment_income: { "2026-01": null, "2026-02": 4_000 },
      is_blind: { ETERNITY: null },
    });

    // When
    const body = await submittedBodyFor(household);

    // Then
    expect(
      (body.household.people as Record<string, Record<string, unknown>>).you,
    ).toEqual({
      age: 40,
      employment_income: { "2026-01": null, "2026-02": 4_000 },
      is_blind: null,
    });
  });

  test.each([
    ["an axis that isn't an object", [["not an axis"]]],
    ["a group that isn't a list", ["not a group"]],
  ])(
    "given sim answers %s then it is left as sim answered it",
    async (_description, answeredAxes) => {
      // When
      const resultAxes = await resultAxesFor(
        [[twoPointAxis("employment_income")]],
        answeredAxes,
      );

      // Then
      expect(resultAxes).toEqual(answeredAxes);
    },
  );

  test("given axes that can't be written as JSON then the calculation still resolves", async () => {
    // Given axes only a JavaScript caller can give
    const household = { ...US_SITUATION, axes: () => [] };

    // When
    const calculatedHousehold = await calculatedHouseholdFor(
      household,
      CALCULATED_US_SITUATION,
    );

    // Then
    expect(calculatedHousehold).toEqual(CALCULATED_US_SITUATION);
  });

  test("given the caller changes an axis period during the calculation then the result has the period it was sent with", async () => {
    // Given a caller that changes its axes while the calculation runs
    const callerAxis: Record<string, unknown> = twoPointAxis(
      "employment_income",
      { period: 2026 },
    );
    const household = { ...US_SITUATION, axes: [[callerAxis]] };
    const api = fakeApiV2((request) => {
      if (request.method === "POST") {
        return submittedAnswer();
      }
      callerAxis.period = 1999;
      return succeededWith({
        ...CALCULATED_US_SITUATION,
        axes: [[twoPointAxis("employment_income", { period: "2026" })]],
      });
    });

    // When
    const calculated = await api.calculator.calculateHousehold({
      country: "us",
      household,
    });

    // Then
    expect(calculated.household.axes).toEqual([
      [twoPointAxis("employment_income", { period: 2026 })],
    ]);
  });
  test.each([
    ["a BigInt", 5n],
    ["a function", () => 1],
    ["a symbol", Symbol("income")],
  ])(
    "given a plain value that is %s then it throws HouseholdSituationError naming the value",
    async (_description, plainValue) => {
      // Given
      const api = fakeApiV2(inOrder([]));
      const household = situationWithPersonValues({
        age: { 2026: 40 },
        employment_income: plainValue,
      });

      // When
      const failure = await failureOf(
        api.calculator.calculateHousehold({ country: "us", household }),
      );

      // Then
      expect(failure).toBeInstanceOf(HouseholdSituationError);
      expect(failure).toMatchObject({ path: "people.you.employment_income" });
      expect(api.requests).toHaveLength(0);
    },
  );

  test("given axes with boolean bounds then the kept axis comes back as the caller gave it", async () => {
    // Given API v2 turns boolean bounds into numbers before sim sees them
    const resultAxes = await resultAxesFor(
      [
        [
          {
            name: "employment_income",
            count: 2,
            min: false,
            max: true,
            period: 2026,
          },
        ],
      ],
      [
        [
          {
            name: "employment_income",
            count: 2,
            min: 0,
            max: 1,
            period: "2026",
          },
        ],
      ],
    );

    // Then
    expect(resultAxes).toEqual([
      [
        {
          name: "employment_income",
          count: 2,
          min: false,
          max: true,
          period: 2026,
        },
      ],
    ]);
  });

  test("given axes the household inherits then the result gives back their periods", async () => {
    // Given axes on the household's prototype, which the request sends
    const household = Object.assign(
      Object.create({
        axes: [[twoPointAxis("employment_income", { period: 2026 })]],
      }) as Record<string, unknown>,
      US_SITUATION,
    );

    // When
    const calculatedHousehold = await calculatedHouseholdFor(household, {
      ...CALCULATED_US_SITUATION,
      axes: [[twoPointAxis("employment_income", { period: "2026" })]],
    });

    // Then
    expect(calculatedHousehold.axes).toEqual([
      [twoPointAxis("employment_income", { period: 2026 })],
    ]);
  });

  test("given axes that can't be written as JSON then the request has no axes", async () => {
    // Given
    const household = { ...US_SITUATION, axes: () => [] };

    // When
    const body = await submittedBodyFor(household);

    // Then
    expect(body).not.toHaveProperty("axes");
  });
});
