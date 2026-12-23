// POST /api/economy/compare {country, region, year, reform, baseline?}
// -> API v2's base policies (POST /v2/policies) and base report
// (POST /v2/reports), after reading the parameters' IDs from its catalog.
// The answer is 201 {report, run}: the report's ID and the ID of the run its
// creation named.
//
// GET /api/economy/compare?country=&report=&run=
// -> API v2's GET /v2/reports/{report}?run_id={run}. The answer is 200
// {status, message, result}: "computing" until the run ends, so callers
// poll; then "ok" with the economy result, or "error" with the run's error
// message. A read never starts a run.
//
// GET /api/economy/compare?country=&policy=&baseline=&region=&year=
// -> API v1's GET /{country}/economy/{policy}/over/{baseline}
// ?region=&time_period=, for version 0.1 of @policyengine/api-client. The
// answer is API v1's {status, result}.
//
// None is ever cached.

import { errorResponse } from "@policyengine/public-api-forwarding";

import { dashboardNameOf } from "@/lib/dashboardApi/dashboardName";
import {
  dashboardApiPreflight,
  handleDashboardApiRequest,
  readJsonBody,
} from "@/lib/dashboardApi/handler";
import {
  comparisonRead,
  comparisonStart,
  economyComparison,
} from "@/lib/dashboardApi/operations";
import {
  readEconomyComparison,
  startEconomyComparison,
} from "@/lib/publicApi/economyComparison";
import { websitePublicApi } from "@/lib/publicApi/forwarder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// A start makes four or more requests to API v2, each of up to 40 s, and
// all of them within ECONOMY_COMPARISON_TIME_LIMIT_MILLISECONDS (100 s), so
// the route answers before Vercel stops it.
export const maxDuration = 120;

export function OPTIONS(request: Request): Response {
  return dashboardApiPreflight(request);
}

export async function POST(request: Request): Promise<Response> {
  return handleDashboardApiRequest(request, async (corsHeaders) => {
    const bodyResult = await readJsonBody(request, corsHeaders);
    if (!bodyResult.ok) {
      return bodyResult.response;
    }
    const operation = comparisonStart(bodyResult.body);
    if (!operation.ok) {
      return errorResponse(400, operation.message, corsHeaders);
    }
    return startEconomyComparison(operation.request, {
      forwarder: websitePublicApi,
      incomingRequest: request,
      dashboardName: dashboardNameOf(request),
      responseHeaders: corsHeaders,
    });
  });
}

export async function GET(request: Request): Promise<Response> {
  return handleDashboardApiRequest(request, async (corsHeaders) => {
    const query = new URL(request.url).searchParams;
    const readsReport = query.has("report");
    if (readsReport === query.has("policy")) {
      return errorResponse(
        400,
        "Give either report and run, to read a comparison that POST /api/economy/compare started, or policy and baseline, but not both.",
        corsHeaders,
      );
    }
    if (readsReport) {
      const operation = comparisonRead(query);
      if (!operation.ok) {
        return errorResponse(400, operation.message, corsHeaders);
      }
      return readEconomyComparison(operation.request, {
        forwarder: websitePublicApi,
        incomingRequest: request,
        dashboardName: dashboardNameOf(request),
        responseHeaders: corsHeaders,
      });
    }
    const operation = economyComparison(query);
    if (!operation.ok) {
      return errorResponse(400, operation.message, corsHeaders);
    }
    return websitePublicApi.forward(operation.request, {
      incomingRequest: request,
      dashboardName: dashboardNameOf(request),
      responseHeaders: corsHeaders,
      responseHeadersTimeoutMilliseconds: 40_000,
    });
  });
}
