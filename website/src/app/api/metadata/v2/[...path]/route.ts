// GET /api/metadata/v2/{path} -> API v2's GET /v2/{path}, for its five reads
// of a country's variables and parameters (CATALOG_READS). Each is passed on
// by itself, with API v2's answer unchanged, so that a page loads only the
// part it shows. API v2 refuses a request without a PolicyEngine server's
// token, which a page in a visitor's browser must not hold.

import { errorResponse } from "@policyengine/public-api-forwarding";

import { dashboardNameOf } from "@/lib/dashboardApi/dashboardName";
import {
  dashboardApiPreflight,
  handleDashboardApiRequest,
} from "@/lib/dashboardApi/handler";
import {
  CATALOG_CACHE_CONTROL,
  catalogRead,
} from "@/lib/dashboardApi/operations";
import { websitePublicApi } from "@/lib/publicApi/forwarder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export function OPTIONS(request: Request): Response {
  return dashboardApiPreflight(request);
}

// Without this, Next.js answers HEAD with GET's handler, and the website's rate
// limit for /api/metadata/ counts only GET requests: a HEAD request would reach
// API v2 without a limit. No dashboard needs HEAD.
export function HEAD(): Response {
  return new Response(null, {
    status: 405,
    headers: { Allow: "GET, OPTIONS", "Cache-Control": "no-store" },
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await params;
  return handleDashboardApiRequest(request, async (corsHeaders) => {
    const operation = catalogRead(
      path.join("/"),
      new URL(request.url).searchParams,
    );
    if (!operation.ok) {
      return errorResponse(
        operation.statusCode,
        operation.message,
        corsHeaders,
      );
    }
    return websitePublicApi.forward(operation.request, {
      incomingRequest: request,
      responseHeaders: corsHeaders,
      dashboardName: dashboardNameOf(request),
      cacheControl: CATALOG_CACHE_CONTROL,
      responseHeadersTimeoutMilliseconds: 60_000,
    });
  });
}
