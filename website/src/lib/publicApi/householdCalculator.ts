// The website's household calculations on API v2, for its server code only:
// submitted to /v2/household-calculations and read until they finish,
// through the website's connection to the back end (forwarder.ts).

import {
  createHouseholdCalculator,
  type HouseholdCalculator,
} from "@policyengine/public-api-forwarding";

import {
  NO_ANSWER_IDS,
  answerIdsOf,
  type ApiV2AnswerIds,
} from "./apiV2AnswerIds";
import { websitePublicApi } from "./forwarder";

export interface WebsiteHouseholdCalculation {
  readonly calculator: HouseholdCalculator;
  /**
   * The IDs of API v2's answer to this calculation's submission: the
   * request that started the calculation, as /calculate's request did, and
   * the only one whose answer has an observability ID. A submission sent
   * again after API v2 said no job would run replaces them.
   */
  readonly submissionAnswerIds: () => ApiV2AnswerIds;
}

/**
 * A calculator for one household calculation, which notes the IDs of
 * API v2's answer to its submission. One per calculation, so calculations
 * running at the same time don't see each other's IDs. Every request it
 * sends names the dashboard the calculation is for, if one is given.
 */
export function websiteHouseholdCalculation(
  dashboardName?: string,
): WebsiteHouseholdCalculation {
  let submissionAnswerIds = NO_ANSWER_IDS;
  const calculator = createHouseholdCalculator({
    forwarder: {
      async fetchFromServer(request, options) {
        const response = await websitePublicApi.fetchFromServer(request, {
          ...options,
          dashboardName,
        });
        // The helper sends only its submission with POST.
        if (request.method === "POST") {
          submissionAnswerIds = answerIdsOf(response);
        }
        return response;
      },
    },
    // Date.now looked up at each call, not kept from when the calculator is
    // made, so a test that fakes the clock moves the calculation's deadline
    // as well as its waits.
    now: () => Date.now(),
  });
  return { calculator, submissionAnswerIds: () => submissionAnswerIds };
}
