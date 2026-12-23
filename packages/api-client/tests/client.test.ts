import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { DEFAULT_BASE_URL, createPolicyEngineApiClient } from "../src/client";
import {
  EconomyComparisonTimeoutError,
  PolicyEngineApiError,
} from "../src/errors";
import type { EconomyComparisonPollOptions } from "../src/types";

const HOUSEHOLD = {
  people: { you: { age: { 2026: 40 } } },
  households: { your_household: { members: ["you"] } },
};
const CALCULATED_HOUSEHOLD = {
  ...HOUSEHOLD,
  people: { you: { age: { 2026: 40 }, net_income: { 2026: 50_000 } } },
};
const REFORM_PARAMETERS = {
  "gov.irs.credits.ctc.amount.base[0].amount": {
    "2026-01-01.2100-12-31": 3000,
  },
};
const STORED_POLICY_ID = 98765;
const CURRENT_LAW_POLICY_ID = 2;
const ECONOMY_RESULT = { budget: { budgetary_impact: -1_000_000_000 } };
const COMPARISON_REQUEST = {
  country: "us",
  policy: STORED_POLICY_ID,
  baseline: CURRENT_LAW_POLICY_ID,
  region: "state/ca",
  year: 2026,
} as const;
const UNAUTHENTICATED_USER_ID = "3f2c8b62-4a43-4d4f-9a5c-0d1b8ad8b7e1";

function jsonAnswer(
  body: unknown,
  statusCode = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status: statusCode,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

const okAnswer = (result: unknown) =>
  jsonAnswer({ status: "ok", message: null, result });
/** Vercel's firewall refuses a request over a rate limit with this answer. */
const firewallRateLimitAnswer = () =>
  new Response("Too Many Requests", {
    status: 429,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "x-vercel-mitigated": "deny",
    },
  });
/** The firewall's rate limits count requests in fixed windows this long. */
const FIREWALL_WINDOW_MILLISECONDS = 60_000;
const computingAnswer = (queuePosition: number) =>
  jsonAnswer({
    status: "computing",
    message: null,
    result: null,
    queue_position: queuePosition,
  });

const fetchMock = vi.fn<typeof fetch>();

function sentRequest(callIndex = 0) {
  expect(fetchMock.mock.calls.length).toBeGreaterThan(callIndex);
  const [input, init] = fetchMock.mock.calls[callIndex];
  return {
    url: String(input),
    method: init?.method,
    headers: new Headers(init?.headers),
    credentials: init?.credentials,
    body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
  };
}

beforeEach(() => {
  fetchMock.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

/** Records when a promise settles, so a test can check it has not yet. */
function trackSettlement<Value>(promise: Promise<Value>) {
  const tracked = { settled: false, promise };
  tracked.promise = promise.finally(() => {
    tracked.settled = true;
  });
  return tracked;
}

describe("calculateHousehold", () => {
  test("given a household then it posts it to the dashboard API on www.policyengine.org and resolves with the result", async () => {
    // Given
    fetchMock.mockResolvedValue(okAnswer(CALCULATED_HOUSEHOLD));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const result = await client.calculateHousehold({
      country: "us",
      household: HOUSEHOLD,
      policy: REFORM_PARAMETERS,
    });

    // Then
    expect(result).toEqual(CALCULATED_HOUSEHOLD);
    expect(sentRequest()).toMatchObject({
      url: `${DEFAULT_BASE_URL}/api/household/calculate`,
      method: "POST",
      credentials: "omit",
      body: { country: "us", household: HOUSEHOLD, policy: REFORM_PARAMETERS },
    });
    expect(sentRequest().headers.get("content-type")).toBe("application/json");
  });

  test("given an unauthenticated user ID then every request carries it", async () => {
    // Given
    fetchMock.mockResolvedValue(okAnswer(CALCULATED_HOUSEHOLD));
    const client = createPolicyEngineApiClient({
      fetch: fetchMock,
      unauthenticatedUserId: UNAUTHENTICATED_USER_ID,
    });

    // When
    await client.calculateHousehold({ country: "us", household: HOUSEHOLD });

    // Then
    expect(sentRequest().headers.get("policyengine-unauthenticated-user")).toBe(
      UNAUTHENTICATED_USER_ID,
    );
  });

  test("given a base URL of the page's own origin then it calls relative paths", async () => {
    // Given
    fetchMock.mockResolvedValue(okAnswer(CALCULATED_HOUSEHOLD));
    const client = createPolicyEngineApiClient({
      fetch: fetchMock,
      baseUrl: "",
    });

    // When
    await client.calculateHousehold({ country: "uk", household: HOUSEHOLD });

    // Then
    expect(sentRequest().url).toBe("/api/household/calculate");
  });

  test("given the dashboard API refuses the household then it throws with the status and message", async () => {
    // Given
    fetchMock.mockResolvedValue(
      jsonAnswer(
        {
          status: "error",
          message: "household must be a JSON object.",
          result: null,
        },
        400,
      ),
    );
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const failure = await client
      .calculateHousehold({ country: "us", household: HOUSEHOLD })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(PolicyEngineApiError);
    expect(failure).toMatchObject({
      status: 400,
      message: "household must be a JSON object.",
    });
  });

  test("given a rate-limited request then the error carries Retry-After", async () => {
    // Given
    fetchMock.mockResolvedValue(
      jsonAnswer({ status: "error", message: "Slow down", result: null }, 429, {
        "Retry-After": "30",
      }),
    );
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const failure = await client
      .calculateHousehold({ country: "us", household: HOUSEHOLD })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toMatchObject({ status: 429, retryAfterSeconds: 30 });
  });

  test.each([
    { description: "empty", retryAfter: "" },
    { description: "hexadecimal", retryAfter: "0x3c" },
  ])(
    "given a Retry-After that is $description then the error carries no Retry-After",
    async ({ retryAfter }) => {
      // Given
      fetchMock.mockResolvedValue(
        jsonAnswer(
          { status: "error", message: "Slow down", result: null },
          429,
          { "Retry-After": retryAfter },
        ),
      );
      const client = createPolicyEngineApiClient({ fetch: fetchMock });

      // When
      const failure = await client
        .calculateHousehold({ country: "us", household: HOUSEHOLD })
        .catch((error: unknown) => error);

      // Then
      expect(failure).toMatchObject({ status: 429, retryAfterSeconds: null });
    },
  );

  test("given the firewall's 429 then it throws it with no Retry-After, no body and the fallback message", async () => {
    // Given
    fetchMock.mockResolvedValue(firewallRateLimitAnswer());
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const failure = await client
      .calculateHousehold({ country: "us", household: HOUSEHOLD })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(PolicyEngineApiError);
    expect(failure).toMatchObject({
      status: 429,
      retryAfterSeconds: null,
      body: null,
      message: "The dashboard API answered HTTP 429.",
    });
  });

  test("given the network fails then it throws a PolicyEngineApiError without a status", async () => {
    // Given
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const failure = await client
      .calculateHousehold({ country: "us", household: HOUSEHOLD })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(PolicyEngineApiError);
    expect(failure).toMatchObject({ status: null });
  });
});

describe("createPolicy", () => {
  test("given parameters then it posts them and resolves with the stored policy's ID", async () => {
    // Given
    fetchMock.mockResolvedValue(jsonAnswer({ id: STORED_POLICY_ID }, 201));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const policyId = await client.createPolicy({
      country: "us",
      parameters: REFORM_PARAMETERS,
    });

    // Then
    expect(policyId).toBe(STORED_POLICY_ID);
    expect(sentRequest()).toMatchObject({
      url: `${DEFAULT_BASE_URL}/api/policies`,
      method: "POST",
      body: { country: "us", parameters: REFORM_PARAMETERS },
    });
  });
});

describe("getEconomyComparison", () => {
  test("given a comparison then it reads it once with the comparison's query", async () => {
    // Given
    fetchMock.mockResolvedValue(computingAnswer(3));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const answer = await client.getEconomyComparison(COMPARISON_REQUEST);

    // Then
    expect(answer.status).toBe("computing");
    expect(sentRequest()).toMatchObject({
      url: `${DEFAULT_BASE_URL}/api/economy/compare?country=us&policy=98765&baseline=2&region=state%2Fca&year=2026`,
      method: "GET",
    });
  });
});

describe("compareEconomy", () => {
  test("given a comparison that computes for two reads then it polls until it resolves with the result", async () => {
    // Given
    fetchMock
      .mockResolvedValueOnce(computingAnswer(2))
      .mockResolvedValueOnce(computingAnswer(1))
      .mockResolvedValueOnce(okAnswer(ECONOMY_RESULT));
    const onProgress = vi.fn();
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const result = await client.compareEconomy(COMPARISON_REQUEST, {
      intervalMilliseconds: 1,
      onProgress,
    });

    // Then
    expect(result).toEqual(ECONOMY_RESULT);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(onProgress).toHaveBeenCalledTimes(2);
  });

  test("given a comparison that fails then it throws the comparison's message", async () => {
    // Given
    fetchMock.mockResolvedValue(
      jsonAnswer({
        status: "error",
        message: "Simulation failed",
        result: null,
      }),
    );
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const failure = await client
      .compareEconomy(COMPARISON_REQUEST, { intervalMilliseconds: 1 })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(PolicyEngineApiError);
    expect((failure as Error).message).toBe("Simulation failed");
  });

  test("given a rate-limited read then it waits and keeps polling", async () => {
    // Given
    fetchMock
      .mockResolvedValueOnce(
        jsonAnswer(
          { status: "error", message: "Slow down", result: null },
          429,
          {
            "Retry-After": "0",
          },
        ),
      )
      .mockResolvedValueOnce(okAnswer(ECONOMY_RESULT));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const result = await client.compareEconomy(COMPARISON_REQUEST, {
      intervalMilliseconds: 1,
    });

    // Then
    expect(result).toEqual(ECONOMY_RESULT);
  });

  test("given four gateway failures in a row then it stops polling and throws", async () => {
    // Given
    fetchMock.mockImplementation(async () =>
      jsonAnswer(
        { status: "error", message: "Bad gateway", result: null },
        502,
      ),
    );
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const failure = await client
      .compareEconomy(COMPARISON_REQUEST, { intervalMilliseconds: 1 })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toMatchObject({ status: 502 });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  test("given a gateway failure with less than an interval left then it reads once more at the deadline", async () => {
    // Given
    vi.useFakeTimers();
    const timeoutMilliseconds = 3_000;
    fetchMock
      .mockResolvedValueOnce(
        jsonAnswer(
          { status: "error", message: "Bad gateway", result: null },
          502,
        ),
      )
      .mockResolvedValueOnce(okAnswer(ECONOMY_RESULT));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const polling = trackSettlement(
      client
        .compareEconomy(COMPARISON_REQUEST, {
          intervalMilliseconds: 5_000,
          timeoutMilliseconds,
        })
        .catch((error: unknown) => error),
    );
    await vi.advanceTimersByTimeAsync(timeoutMilliseconds - 1);
    const settledBeforeTheDeadline = polling.settled;
    await vi.advanceTimersByTimeAsync(1);
    const outcome = await polling.promise;

    // Then
    expect(settledBeforeTheDeadline).toBe(false);
    expect(outcome).toEqual(ECONOMY_RESULT);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  describe("given the firewall's rate limit", () => {
    test("given a rate-limited read without Retry-After then it waits the firewall's 60-second window before reading again", async () => {
      // Given
      vi.useFakeTimers();
      fetchMock
        .mockResolvedValueOnce(firewallRateLimitAnswer())
        .mockResolvedValueOnce(okAnswer(ECONOMY_RESULT));
      const client = createPolicyEngineApiClient({ fetch: fetchMock });

      // When
      const polling = client
        .compareEconomy(COMPARISON_REQUEST)
        .catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(FIREWALL_WINDOW_MILLISECONDS - 1);
      const readsBeforeTheWindowEnds = fetchMock.mock.calls.length;
      await vi.advanceTimersByTimeAsync(1);
      const outcome = await polling;

      // Then
      expect(readsBeforeTheWindowEnds).toBe(1);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(outcome).toEqual(ECONOMY_RESULT);
    });

    test("given more than three rate-limited reads in a row then it keeps polling until the comparison is ready", async () => {
      // Given
      vi.useFakeTimers();
      for (let refusal = 0; refusal < 5; refusal += 1) {
        fetchMock.mockResolvedValueOnce(firewallRateLimitAnswer());
      }
      fetchMock.mockResolvedValueOnce(okAnswer(ECONOMY_RESULT));
      const client = createPolicyEngineApiClient({ fetch: fetchMock });

      // When
      const polling = client
        .compareEconomy(COMPARISON_REQUEST)
        .catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(FIREWALL_WINDOW_MILLISECONDS * 5);
      const outcome = await polling;

      // Then
      expect(outcome).toEqual(ECONOMY_RESULT);
      expect(fetchMock).toHaveBeenCalledTimes(6);
    });

    test("given rate-limited reads between gateway failures then the fourth gateway failure since the last answer still ends polling", async () => {
      // Given
      vi.useFakeTimers();
      const gatewayFailure = () =>
        jsonAnswer(
          { status: "error", message: "Bad gateway", result: null },
          502,
        );
      fetchMock
        .mockResolvedValueOnce(gatewayFailure())
        .mockResolvedValueOnce(firewallRateLimitAnswer())
        .mockResolvedValueOnce(gatewayFailure())
        .mockResolvedValueOnce(firewallRateLimitAnswer())
        .mockResolvedValueOnce(gatewayFailure())
        .mockResolvedValueOnce(gatewayFailure())
        .mockResolvedValue(okAnswer(ECONOMY_RESULT));
      const client = createPolicyEngineApiClient({ fetch: fetchMock });

      // When
      const polling = client
        .compareEconomy(COMPARISON_REQUEST)
        .catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(FIREWALL_WINDOW_MILLISECONDS * 3);
      const failure = await polling;

      // Then
      expect(failure).toMatchObject({ status: 502 });
      expect(fetchMock).toHaveBeenCalledTimes(6);
    });

    test("given a rate-limited read with less than a window left then a read at the deadline can still resolve the comparison", async () => {
      // Given
      vi.useFakeTimers();
      const timeoutMilliseconds = FIREWALL_WINDOW_MILLISECONDS * 0.75;
      fetchMock
        .mockResolvedValueOnce(firewallRateLimitAnswer())
        .mockResolvedValueOnce(okAnswer(ECONOMY_RESULT));
      const client = createPolicyEngineApiClient({ fetch: fetchMock });

      // When
      const polling = trackSettlement(
        client
          .compareEconomy(COMPARISON_REQUEST, { timeoutMilliseconds })
          .catch((error: unknown) => error),
      );
      await vi.advanceTimersByTimeAsync(timeoutMilliseconds - 1);
      const settledBeforeTheDeadline = polling.settled;
      await vi.advanceTimersByTimeAsync(1);
      const outcome = await polling.promise;

      // Then
      expect(settledBeforeTheDeadline).toBe(false);
      expect(outcome).toEqual(ECONOMY_RESULT);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    test("given rate-limited reads until the deadline then it reads once more at the deadline and throws a timeout error", async () => {
      // Given
      vi.useFakeTimers();
      const timeoutMilliseconds = FIREWALL_WINDOW_MILLISECONDS * 1.5;
      fetchMock.mockImplementation(async () => firewallRateLimitAnswer());
      const client = createPolicyEngineApiClient({ fetch: fetchMock });

      // When
      const polling = trackSettlement(
        client
          .compareEconomy(COMPARISON_REQUEST, { timeoutMilliseconds })
          .catch((error: unknown) => error),
      );
      await vi.advanceTimersByTimeAsync(timeoutMilliseconds - 1);
      const settledBeforeTheDeadline = polling.settled;
      await vi.advanceTimersByTimeAsync(1);
      const failure = await polling.promise;

      // Then
      expect(settledBeforeTheDeadline).toBe(false);
      expect(failure).toBeInstanceOf(EconomyComparisonTimeoutError);
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });
  });

  test("given a rate-limited read with Retry-After 0 then it still waits one interval before reading again", async () => {
    // Given
    vi.useFakeTimers();
    const intervalMilliseconds = 5_000;
    fetchMock
      .mockResolvedValueOnce(
        jsonAnswer(
          { status: "error", message: "Slow down", result: null },
          429,
          { "Retry-After": "0" },
        ),
      )
      .mockResolvedValueOnce(okAnswer(ECONOMY_RESULT));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const polling = client
      .compareEconomy(COMPARISON_REQUEST, { intervalMilliseconds })
      .catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(intervalMilliseconds - 1);
    const readsBeforeTheInterval = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);
    const outcome = await polling;

    // Then
    expect(readsBeforeTheInterval).toBe(1);
    expect(outcome).toEqual(ECONOMY_RESULT);
  });

  test("given a rate-limited read with Retry-After 0 and an interval of 0 then it still waits a second before reading again", async () => {
    // Given
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(
        jsonAnswer(
          { status: "error", message: "Slow down", result: null },
          429,
          { "Retry-After": "0" },
        ),
      )
      .mockResolvedValueOnce(okAnswer(ECONOMY_RESULT));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const polling = client
      .compareEconomy(COMPARISON_REQUEST, { intervalMilliseconds: 0 })
      .catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(999);
    const readsBeforeASecond = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);
    const outcome = await polling;

    // Then
    expect(readsBeforeASecond).toBe(1);
    expect(outcome).toEqual(ECONOMY_RESULT);
  });

  test("given a comparison that finishes between the last full interval and the deadline then the read at the deadline resolves it", async () => {
    // Given
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(computingAnswer(3))
      .mockResolvedValueOnce(computingAnswer(2))
      .mockResolvedValueOnce(computingAnswer(1))
      .mockResolvedValueOnce(okAnswer(ECONOMY_RESULT));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const polling = trackSettlement(
      client
        .compareEconomy(COMPARISON_REQUEST, {
          intervalMilliseconds: 5_000,
          timeoutMilliseconds: 12_000,
        })
        .catch((error: unknown) => error),
    );
    await vi.advanceTimersByTimeAsync(12_000 - 1);
    const settledBeforeTheDeadline = polling.settled;
    await vi.advanceTimersByTimeAsync(1);
    const outcome = await polling.promise;

    // Then
    expect(settledBeforeTheDeadline).toBe(false);
    expect(outcome).toEqual(ECONOMY_RESULT);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  describe("given poll options that would make it read without waiting", () => {
    /** Polls for a moment with real timers, then stops it. */
    async function pollBriefly(pollOptions: EconomyComparisonPollOptions) {
      const abortController = new AbortController();
      const client = createPolicyEngineApiClient({ fetch: fetchMock });
      const polling = client
        .compareEconomy(COMPARISON_REQUEST, {
          ...pollOptions,
          signal: abortController.signal,
        })
        .catch((error: unknown) => error);
      await new Promise((resolve) => setTimeout(resolve, 50));
      abortController.abort(new DOMException("Test over", "AbortError"));
      return polling;
    }

    test.each([Number.NaN, -1, Number.POSITIVE_INFINITY])(
      "given an interval of %s then it rejects with a RangeError without reading",
      async (intervalMilliseconds) => {
        // Given
        fetchMock.mockImplementation(async () => computingAnswer(1));

        // When
        const outcome = await pollBriefly({ intervalMilliseconds });

        // Then
        expect(outcome).toBeInstanceOf(RangeError);
        expect(fetchMock).not.toHaveBeenCalled();
      },
    );

    test.each([Number.NaN, -1])(
      "given a timeout of %s then it rejects with a RangeError without reading",
      async (timeoutMilliseconds) => {
        // Given
        fetchMock.mockImplementation(async () => computingAnswer(1));

        // When
        const outcome = await pollBriefly({ timeoutMilliseconds });

        // Then
        expect(outcome).toBeInstanceOf(RangeError);
        expect(fetchMock).not.toHaveBeenCalled();
      },
    );

    test.each([
      { description: 'the string "60000"', timeoutValue: "60000" },
      { description: "an object", timeoutValue: {} },
    ])(
      "given a timeout that is $description then it rejects with a RangeError without reading",
      async ({ timeoutValue }) => {
        // Given
        fetchMock.mockImplementation(async () => computingAnswer(1));

        // When
        const outcome = await pollBriefly({
          timeoutMilliseconds: timeoutValue as unknown as number,
        });

        // Then
        expect(outcome).toBeInstanceOf(RangeError);
        expect(fetchMock).not.toHaveBeenCalled();
      },
    );

    test("given a Retry-After longer than the longest timer and no timeout then it waits instead of reading again at once", async () => {
      // Given
      fetchMock
        .mockResolvedValueOnce(
          jsonAnswer(
            { status: "error", message: "Slow down", result: null },
            429,
            { "Retry-After": "3000000" },
          ),
        )
        .mockResolvedValue(okAnswer(ECONOMY_RESULT));

      // When
      const outcome = await pollBriefly({
        timeoutMilliseconds: Number.POSITIVE_INFINITY,
      });

      // Then
      expect((outcome as DOMException).name).toBe("AbortError");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  test("given the firewall's 429 on another origin, which fetch reports as a network failure, then it stops at once with no status", async () => {
    // Given
    fetchMock
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue(okAnswer(ECONOMY_RESULT));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const failure = await client
      .compareEconomy(COMPARISON_REQUEST, { intervalMilliseconds: 1 })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(PolicyEngineApiError);
    expect(failure).toMatchObject({ status: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("given a comparison still computing at the deadline then it throws a timeout error", async () => {
    // Given
    fetchMock.mockImplementation(async () => computingAnswer(1));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const failure = await client
      .compareEconomy(COMPARISON_REQUEST, {
        intervalMilliseconds: 5,
        timeoutMilliseconds: 12,
      })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(EconomyComparisonTimeoutError);
  });

  test("given the caller aborts while it waits then it stops polling", async () => {
    // Given
    fetchMock.mockImplementation(async () => computingAnswer(1));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });
    const abortController = new AbortController();

    // When
    const polling = client
      .compareEconomy(COMPARISON_REQUEST, {
        intervalMilliseconds: 60_000,
        signal: abortController.signal,
      })
      .catch((error: unknown) => error);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    abortController.abort(new DOMException("Left the page", "AbortError"));
    const failure = await polling;

    // Then
    expect((failure as DOMException).name).toBe("AbortError");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("getMetadata", () => {
  test("given a country then it reads the versions PolicyEngine runs for it", async () => {
    // Given
    const versions = { version: "2.80.0", policyengine_version: "3.4.0" };
    fetchMock.mockResolvedValue(okAnswer(versions));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const result = await client.getMetadata("uk");

    // Then
    expect(result).toEqual(versions);
    expect(sentRequest()).toMatchObject({
      url: `${DEFAULT_BASE_URL}/api/metadata/uk`,
      method: "GET",
    });
  });
});

describe("compareEconomy failures from the Public API", () => {
  const STORED_FAILURE = {
    status: "error",
    message: "The simulation failed: dataset unavailable",
    result: null,
    retry_after_seconds: 3600,
    delete_after_seconds: 0,
  };
  const SIMULATION_SERVICE_UNREACHABLE = {
    status: "error",
    message: "The simulation service did not respond",
    result: null,
    retry_after_seconds: null,
    delete_after_seconds: null,
  };

  test("given a stored failed comparison answered with 502 then getEconomyComparison resolves with the error answer", async () => {
    // Given
    fetchMock.mockResolvedValue(jsonAnswer(STORED_FAILURE, 502));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const answer = await client
      .getEconomyComparison(COMPARISON_REQUEST)
      .catch((error: unknown) => error);

    // Then
    expect(answer).toEqual(STORED_FAILURE);
  });

  test("given a stored failed comparison then compareEconomy throws its message once, without polling again", async () => {
    // Given
    fetchMock.mockResolvedValue(jsonAnswer(STORED_FAILURE, 502));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const failure = await client
      .compareEconomy(COMPARISON_REQUEST, { intervalMilliseconds: 1 })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(PolicyEngineApiError);
    expect(failure).toMatchObject({
      status: 502,
      message: STORED_FAILURE.message,
      body: STORED_FAILURE,
      retryAfterSeconds: STORED_FAILURE.retry_after_seconds,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("given a stored failure whose lifetime has run out then compareEconomy still throws it once rather than starting a new run", async () => {
    // Given
    fetchMock.mockResolvedValue(
      jsonAnswer({ ...STORED_FAILURE, retry_after_seconds: 0 }, 502),
    );
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const failure = await client
      .compareEconomy(COMPARISON_REQUEST, { intervalMilliseconds: 1 })
      .catch((error: unknown) => error);

    // Then
    expect(failure).toMatchObject({ status: 502, retryAfterSeconds: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("given a gateway's own 502, which the dashboard API turns into JSON with no retry_after_seconds, then compareEconomy polls again", async () => {
    // Given
    fetchMock
      .mockResolvedValueOnce(
        jsonAnswer(
          {
            status: "error",
            message: "The Public API answered HTTP 502.",
            result: null,
          },
          502,
        ),
      )
      .mockResolvedValueOnce(okAnswer(ECONOMY_RESULT));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const result = await client.compareEconomy(COMPARISON_REQUEST, {
      intervalMilliseconds: 1,
    });

    // Then
    expect(result).toEqual(ECONOMY_RESULT);
  });

  test("given the caller aborts before any answer arrives then compareEconomy rejects with the abort without retrying", async () => {
    // Given
    const abortController = new AbortController();
    abortController.abort(new DOMException("Left the page", "AbortError"));
    fetchMock.mockImplementation(async (_input, init) => {
      throw init?.signal?.reason;
    });
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const failure = await client
      .compareEconomy(COMPARISON_REQUEST, {
        intervalMilliseconds: 1,
        signal: abortController.signal,
      })
      .catch((error: unknown) => error);

    // Then
    expect((failure as DOMException).name).toBe("AbortError");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("given the simulation service did not respond, so nothing is stored, then compareEconomy polls again", async () => {
    // Given
    fetchMock
      .mockResolvedValueOnce(jsonAnswer(SIMULATION_SERVICE_UNREACHABLE, 502))
      .mockResolvedValueOnce(okAnswer(ECONOMY_RESULT));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const result = await client.compareEconomy(COMPARISON_REQUEST, {
      intervalMilliseconds: 1,
    });

    // Then
    expect(result).toEqual(ECONOMY_RESULT);
  });
});

describe("request failures", () => {
  test("given the caller aborts while the answer is still arriving then it rejects with the abort", async () => {
    // Given
    const abortController = new AbortController();
    fetchMock.mockImplementation(
      async () =>
        new Response(
          new ReadableStream({
            start(streamController) {
              streamController.enqueue(new TextEncoder().encode('{"status"'));
              abortController.signal.addEventListener("abort", () =>
                streamController.error(abortController.signal.reason),
              );
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const loading = client
      .getMetadata("us", { signal: abortController.signal })
      .catch((error: unknown) => error);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    abortController.abort(new DOMException("Changed country", "AbortError"));
    const failure = await loading;

    // Then
    expect(failure).not.toBeInstanceOf(PolicyEngineApiError);
    expect((failure as DOMException).name).toBe("AbortError");
  });

  test("given the connection drops while the answer is arriving then it throws without claiming an answer arrived", async () => {
    // Given
    fetchMock.mockImplementation(
      async () =>
        new Response(
          new ReadableStream({
            start(streamController) {
              streamController.enqueue(new TextEncoder().encode('{"status"'));
              streamController.error(new TypeError("terminated"));
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const failure = await client
      .getMetadata("us")
      .catch((error: unknown) => error);

    // Then
    expect(failure).toBeInstanceOf(PolicyEngineApiError);
    expect(failure).toMatchObject({ status: null });
  });

  test.each([
    [
      "createPolicy",
      (client: ReturnType<typeof createPolicyEngineApiClient>) =>
        client.createPolicy({ country: "us", parameters: REFORM_PARAMETERS }),
      400,
    ],
    [
      "getMetadata",
      (client: ReturnType<typeof createPolicyEngineApiClient>) =>
        client.getMetadata("uk"),
      503,
    ],
  ])(
    "given the dashboard API refuses %s then it throws with the status",
    async (_methodName, callClient, statusCode) => {
      // Given
      fetchMock.mockResolvedValue(
        jsonAnswer(
          { status: "error", message: "Refused", result: null },
          statusCode,
        ),
      );
      const client = createPolicyEngineApiClient({ fetch: fetchMock });

      // When
      const failure = await callClient(client).catch((error: unknown) => error);

      // Then
      expect(failure).toBeInstanceOf(PolicyEngineApiError);
      expect(failure).toMatchObject({ status: statusCode, message: "Refused" });
    },
  );
});

const PARAMETER_NAME = "gov.usda.snap.max_allotment.main.CONTIGUOUS_US.1";
const PARAMETER_SUMMARY = {
  id: "012d30ad-5fdc-5310-b92c-70856d33d4eb",
  name: PARAMETER_NAME,
  label: "SNAP max allotment (Contiguous US, Household size 1)",
  description: null,
  data_type: "int",
  unit: "currency-USD",
  period: "month",
  economy: true,
  household: true,
};
const CATALOG_PARAMETER = {
  ...PARAMETER_SUMMARY,
  values: [
    {
      start_date: "2025-10-01T00:00:00Z",
      end_date: null,
      value: 298,
    },
  ],
};
const CATALOG_VARIABLES = {
  policyengine_version: "6.25.2",
  catalog_format: 2,
  variables: [
    {
      id: "0d1f1b55-5a2e-5b0e-8a4e-6f0e0d9b1c11",
      name: "age",
      label: "age",
      entity: "person",
      description: null,
      data_type: "int",
      possible_values: null,
      default_value: 40,
      adds: null,
      subtracts: null,
      is_input_variable: true,
      hidden_input: false,
      module_name: "household.demographic.person.age",
      adds_parameter_path: null,
      subtracts_parameter_path: null,
      enum_values: null,
      unit: null,
      definition_period: "year",
    },
  ],
  part_parameter_values: {},
};
const CATALOG_PARAMETERS = {
  policyengine_version: "6.25.2",
  catalog_format: 2,
  parameters: [CATALOG_PARAMETER],
  node_labels: { "gov.usda.snap": "SNAP" },
  missing_names: ["gov.usda.snap.old_name"],
};
const CATALOG_DYNAMIC_PARAMETERS = {
  policyengine_version: "6.25.2",
  catalog_format: 2,
  parameters: [CATALOG_PARAMETER],
  node_labels: { "gov.simulation": "Simulation" },
};
const SEARCH_FILE = {
  format: 2,
  country_id: "us",
  policyengine_version: "6.25.2",
  parameters: [
    {
      path: PARAMETER_NAME,
      label: PARAMETER_SUMMARY.label,
      unit: "currency-USD",
      description: null,
      editable: true,
    },
  ],
  other_parameters: [{ path: "gov.irs.vehicles", label: null }],
  nodes: [{ path: "gov.usda.snap", label: "SNAP" }],
};
/** How many children one request for a folder asks for. */
const CHILDREN_PAGE_SIZE = 500;
const CATALOG_URL = `${DEFAULT_BASE_URL}/api/metadata/v2`;

/** The `count` folders of `gov.abolitions` from the one at `firstIndex`. */
function abolitionFolders(firstIndex: number, count: number) {
  return Array.from({ length: count }, (_unused, index) => ({
    path: `gov.abolitions.variable_${firstIndex + index}`,
    label: `Variable ${firstIndex + index}`,
    type: "node",
    child_count: 1,
    // The model explorer doesn't count parameters under gov.abolitions.
    logical_parameter_count: 0,
    description: null,
    parameter: null,
  }));
}

function childrenPage(
  items: unknown[],
  offset: number,
  hasMore: boolean,
  policyengineVersion = "6.25.2",
) {
  return okAnswer({
    policyengine_version: policyengineVersion,
    items,
    offset,
    limit: CHILDREN_PAGE_SIZE,
    has_more: hasMore,
  });
}

describe("getVariables", () => {
  test("given a country then it reads API v2's variables through the dashboard API and resolves with the result", async () => {
    // Given
    fetchMock.mockResolvedValue(okAnswer(CATALOG_VARIABLES));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const variables = client.getVariables("us");

    // Then
    await expect(variables).resolves.toEqual(CATALOG_VARIABLES);
    expect(sentRequest()).toMatchObject({
      url: `${CATALOG_URL}/model-catalog/variables?country_id=us`,
      method: "GET",
    });
  });

  test("given a failed read then it throws the dashboard API's error", async () => {
    // Given
    const refusal = {
      status: "error",
      message: "The Public API did not answer in time.",
      result: null,
    };
    fetchMock.mockResolvedValue(jsonAnswer(refusal, 504));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const variables = client.getVariables("us");

    // Then
    await expect(variables).rejects.toMatchObject({
      name: "PolicyEngineApiError",
      status: 504,
      message: refusal.message,
      body: refusal,
    });
  });
});

describe("getDynamicParameters", () => {
  test("given a country then it reads API v2's dynamic parameters and resolves with the result", async () => {
    // Given
    fetchMock.mockResolvedValue(okAnswer(CATALOG_DYNAMIC_PARAMETERS));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const dynamicParameters = client.getDynamicParameters("uk");

    // Then
    await expect(dynamicParameters).resolves.toEqual(
      CATALOG_DYNAMIC_PARAMETERS,
    );
    expect(sentRequest()).toMatchObject({
      url: `${CATALOG_URL}/model-catalog/dynamic-parameters?country_id=uk`,
      method: "GET",
    });
  });
});

describe("getParameters", () => {
  test("given names then it sends each one and resolves with the parameters and the missing names", async () => {
    // Given
    fetchMock.mockResolvedValue(okAnswer(CATALOG_PARAMETERS));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });
    const names = [
      PARAMETER_NAME,
      "gov.irs.credits.ctc.amount.base[0].amount",
      "gov.usda.snap.old_name",
    ];

    // When
    const parameters = client.getParameters("us", names);

    // Then
    await expect(parameters).resolves.toEqual(CATALOG_PARAMETERS);
    const requestedUrl = new URL(sentRequest().url);
    expect(`${requestedUrl.origin}${requestedUrl.pathname}`).toBe(
      `${CATALOG_URL}/model-catalog/parameters`,
    );
    expect([...requestedUrl.searchParams]).toEqual([
      ["country_id", "us"],
      ...names.map((name) => ["name", name]),
    ]);
  });

  test("given no names then the dashboard API's 400 is thrown", async () => {
    // Given
    const refusal = {
      status: "error",
      message: "Give the query parameter name 1 to 100 times.",
      result: null,
    };
    fetchMock.mockResolvedValue(jsonAnswer(refusal, 400));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const parameters = client.getParameters("us", []);

    // Then
    await expect(parameters).rejects.toMatchObject({
      name: "PolicyEngineApiError",
      status: 400,
      message: refusal.message,
    });
  });
});

describe("getParameterChildren", () => {
  test("given a folder of one page then one request gives its children", async () => {
    // Given
    const children = [
      {
        path: "gov.usda.snap.max_allotment.main.CONTIGUOUS_US",
        label: "Contiguous US",
        type: "node",
        child_count: 8,
        // Its eight parameters, one for each household size, are parts of one
        // logical parameter above it (gov.usda.snap.max_allotment.main), so it
        // counts 1.
        logical_parameter_count: 1,
        description: "The USDA gives these maximum SNAP allotments.",
        parameter: null,
      },
      {
        path: PARAMETER_NAME,
        label: "1",
        type: "parameter",
        child_count: null,
        logical_parameter_count: null,
        description: null,
        parameter: PARAMETER_SUMMARY,
      },
    ];
    fetchMock.mockResolvedValue(childrenPage(children, 0, false));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const folder = client.getParameterChildren("us", "gov.usda.snap");

    // Then
    await expect(folder).resolves.toEqual(children);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sentRequest().url).toBe(
      `${CATALOG_URL}/parameters/children?country_id=us&parent_path=gov.usda.snap&offset=0&limit=${CHILDREN_PAGE_SIZE}`,
    );
  });

  test("given a folder of more than one page then it reads every page and resolves with one list", async () => {
    // Given
    const firstPage = abolitionFolders(0, CHILDREN_PAGE_SIZE);
    const secondPage = abolitionFolders(CHILDREN_PAGE_SIZE, 2);
    fetchMock
      .mockResolvedValueOnce(childrenPage(firstPage, 0, true))
      .mockResolvedValueOnce(
        childrenPage(secondPage, CHILDREN_PAGE_SIZE, false),
      );
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const folder = client.getParameterChildren("us", "gov.abolitions");

    // Then
    await expect(folder).resolves.toEqual([...firstPage, ...secondPage]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      [0, 1].map((callIndex) =>
        new URL(sentRequest(callIndex).url).searchParams.get("offset"),
      ),
    ).toEqual(["0", String(CHILDREN_PAGE_SIZE)]);
  });

  test("given a later page that fails then it throws rather than giving part of the folder", async () => {
    // Given
    fetchMock
      .mockResolvedValueOnce(
        childrenPage(abolitionFolders(0, CHILDREN_PAGE_SIZE), 0, true),
      )
      .mockResolvedValueOnce(firewallRateLimitAnswer());
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const folder = client.getParameterChildren("us", "gov.abolitions");

    // Then
    await expect(folder).rejects.toMatchObject({
      name: "PolicyEngineApiError",
      status: 429,
    });
  });

  test("given pages of two model versions then it throws rather than mixing them in one list", async () => {
    // Given
    fetchMock
      .mockResolvedValueOnce(
        childrenPage(abolitionFolders(0, CHILDREN_PAGE_SIZE), 0, true),
      )
      .mockResolvedValueOnce(
        childrenPage(
          abolitionFolders(CHILDREN_PAGE_SIZE - 1, 2),
          CHILDREN_PAGE_SIZE,
          false,
          "6.26.0",
        ),
      );
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const folder = client.getParameterChildren("us", "gov.abolitions");

    // Then
    await expect(folder).rejects.toMatchObject({
      name: "PolicyEngineApiError",
      status: 200,
      body: null,
      message:
        "The dashboard API sent parts of this folder from two versions of PolicyEngine, 6.25.2 and 6.26.0. Try again in an hour.",
    });
  });

  test("given an empty page that says there are more then it stops asking", async () => {
    // Given
    const firstPage = abolitionFolders(0, CHILDREN_PAGE_SIZE);
    fetchMock
      .mockResolvedValueOnce(childrenPage(firstPage, 0, true))
      .mockResolvedValueOnce(childrenPage([], CHILDREN_PAGE_SIZE, true));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const folder = client.getParameterChildren("us", "gov.abolitions");

    // Then
    await expect(folder).resolves.toEqual(firstPage);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test.each([
    ["no result", null],
    [
      "a result without its children",
      { policyengine_version: "6.25.2", has_more: false },
    ],
  ])(
    "given an answer with %s then it throws the client's own error",
    async (_description, malformedResult) => {
      // Given
      fetchMock.mockResolvedValueOnce(okAnswer(malformedResult));
      const client = createPolicyEngineApiClient({ fetch: fetchMock });

      // When
      const folder = client.getParameterChildren("us", "gov");

      // Then
      await expect(folder).rejects.toBeInstanceOf(PolicyEngineApiError);
    },
  );

  test("given a signal then every page's request carries it", async () => {
    // Given
    fetchMock
      .mockResolvedValueOnce(
        childrenPage(abolitionFolders(0, CHILDREN_PAGE_SIZE), 0, true),
      )
      .mockResolvedValueOnce(childrenPage([], CHILDREN_PAGE_SIZE, false));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });
    const { signal } = new AbortController();

    // When
    const folder = client.getParameterChildren("us", "gov.abolitions", {
      signal,
    });

    // Then
    await expect(folder).resolves.toHaveLength(CHILDREN_PAGE_SIZE);
    expect(fetchMock.mock.calls.map(([, init]) => init?.signal)).toEqual([
      signal,
      signal,
    ]);
  });
});

describe("getParameterSearchFile", () => {
  test("given a file of format 2 then it resolves with the file itself", async () => {
    // Given
    fetchMock.mockResolvedValue(jsonAnswer(SEARCH_FILE));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const searchFile = client.getParameterSearchFile("us");

    // Then
    await expect(searchFile).resolves.toEqual(SEARCH_FILE);
    expect(sentRequest()).toMatchObject({
      url: `${CATALOG_URL}/parameters/search-file?country_id=us`,
      method: "GET",
    });
  });

  test("given a file of another format then it throws an error naming both formats", async () => {
    // Given
    fetchMock.mockResolvedValue(jsonAnswer({ ...SEARCH_FILE, format: 3 }));
    const client = createPolicyEngineApiClient({ fetch: fetchMock });

    // When
    const searchFile = client.getParameterSearchFile("us");

    // Then
    await expect(searchFile).rejects.toMatchObject({
      name: "PolicyEngineApiError",
      status: 200,
      body: null,
      message:
        "The dashboard API sent search file format 3; this client reads format 2.",
    });
  });

  test.each([
    [
      "a refusal",
      () =>
        jsonAnswer(
          { status: "error", message: "No catalog.", result: null },
          503,
        ),
      { status: 503, message: "No catalog." },
    ],
    [
      "an answer that is not a search file",
      () => new Response("<html></html>", { status: 200 }),
      { status: 200, message: "The dashboard API answered HTTP 200." },
    ],
  ])(
    "given %s then it throws PolicyEngineApiError",
    async (_label, answer, expectedError) => {
      // Given
      fetchMock.mockResolvedValue(answer());
      const client = createPolicyEngineApiClient({ fetch: fetchMock });

      // When
      const searchFile = client.getParameterSearchFile("us");

      // Then
      await expect(searchFile).rejects.toMatchObject({
        name: "PolicyEngineApiError",
        ...expectedError,
      });
    },
  );
});

describe("the catalog reads of one request", () => {
  type Client = ReturnType<typeof createPolicyEngineApiClient>;

  test.each<
    [string, unknown, (client: Client, signal: AbortSignal) => unknown]
  >([
    [
      "getVariables",
      { status: "ok", result: CATALOG_VARIABLES },
      (client, signal) => client.getVariables("us", { signal }),
    ],
    [
      "getParameters",
      { status: "ok", result: CATALOG_PARAMETERS },
      (client, signal) =>
        client.getParameters("us", [PARAMETER_NAME], { signal }),
    ],
    [
      "getDynamicParameters",
      { status: "ok", result: CATALOG_DYNAMIC_PARAMETERS },
      (client, signal) => client.getDynamicParameters("us", { signal }),
    ],
    [
      "getParameterSearchFile",
      SEARCH_FILE,
      (client, signal) => client.getParameterSearchFile("us", { signal }),
    ],
  ])(
    "given a signal then %s's request carries it",
    async (_methodName, answer, read) => {
      // Given
      fetchMock.mockResolvedValue(jsonAnswer(answer));
      const client = createPolicyEngineApiClient({ fetch: fetchMock });
      const { signal } = new AbortController();

      // When
      await read(client, signal);

      // Then
      expect(fetchMock.mock.calls[0][1]?.signal).toBe(signal);
    },
  );
});
