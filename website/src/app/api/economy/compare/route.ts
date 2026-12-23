// GET /api/economy/compare?country=&report=&run= reads one run of an
// economy comparison's API v2 report: {status: "computing" | "ok" |
// "error", message, result}, "computing" until the run has finished, so
// callers poll; then "ok" with API v2's economy result, or "error" with the
// run's error message. It is never cached. Any other query parameter, such
// as the older `policy`, is refused with 400.

import { errorResponse } from "@policyengine/public-api-forwarding";

import { dashboardNameOf } from "@/lib/dashboardApi/dashboardName";
import {
  dashboardApiPreflight,
  handleDashboardApiRequest,
} from "@/lib/dashboardApi/handler";
import { comparisonRead } from "@/lib/dashboardApi/operations";
import { readEconomyComparison } from "@/lib/publicApi/economyComparison";
import { websitePublicApi } from "@/lib/publicApi/forwarder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export function OPTIONS(request: Request): Response {
  return dashboardApiPreflight(request);
}

export async function GET(request: Request): Promise<Response> {
  return handleDashboardApiRequest(request, async (corsHeaders) => {
    const operation = comparisonRead(new URL(request.url).searchParams);
    if (!operation.ok) {
      return errorResponse(400, operation.message, corsHeaders);
    }
    return readEconomyComparison(operation.request, {
      forwarder: websitePublicApi,
      incomingRequest: request,
      dashboardName: dashboardNameOf(request),
      responseHeaders: corsHeaders,
    });
  });
}
