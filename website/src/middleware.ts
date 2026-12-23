import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { getLegacyAppRedirectUrl } from "./lib/legacyRedirect";
import { getPublishedReportRewriteUrl } from "./lib/publishedReportRewrite";

export const config = {
  matcher: ["/:countryId/:path*", "/:countryId"],
};

export default function middleware(request: NextRequest) {
  const legacyRedirectUrl = getLegacyAppRedirectUrl(request.url);
  if (legacyRedirectUrl) {
    // Temporary, so that browsers don't store it.
    return NextResponse.redirect(legacyRedirectUrl, 307);
  }

  // Only the list of posts tells a research post from a published report,
  // which app v3 draws, so this can't be a rewrite in next.config.ts.
  const publishedReportUrl = getPublishedReportRewriteUrl(request.url);
  if (publishedReportUrl) {
    return NextResponse.rewrite(publishedReportUrl);
  }

  return NextResponse.next();
}
