// GET /api/metadata/v2/{path}: not written yet.

import { errorResponse } from "@policyengine/public-api-forwarding";

export function OPTIONS(): Response {
  return errorResponse(501, "Not implemented.");
}

export async function GET(
  _request: Request,
  _context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return errorResponse(501, "Not implemented.");
}
