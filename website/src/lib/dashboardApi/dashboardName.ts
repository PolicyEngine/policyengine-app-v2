// Which dashboard a dashboard API request came from. API v1 records the name
// with the request, so its daily error report can find a dashboard whose
// calls are refused.
//
// The name is the last part of the dashboard's path on the website, such as
// "keep-your-pay-act" for /us/keep-your-pay-act. It always comes from the
// website's own lists, never from the request, so nothing else a page's
// address holds is sent on.

import { appZoneRoutes } from "@/data/appZoneRoutes";

import { OTHER_DASHBOARD_HOSTS } from "./cors";

const WEBSITE_ORIGIN = "https://www.policyengine.org";

interface DashboardPath {
  readonly segments: readonly string[];
  readonly name: string;
}

function pathSegments(path: string): string[] {
  return path.split("/").filter((segment) => segment !== "");
}

function dashboardPath(source: string): DashboardPath {
  const segments = pathSegments(source);
  return { segments, name: segments[segments.length - 1] };
}

const DASHBOARD_PATHS: readonly DashboardPath[] = [
  ...appZoneRoutes.map((route) => route.source),
  // policyengine-model, which next.config.ts serves rather than
  // appZoneRoutes.ts.
  "/:countryId/model",
].map(dashboardPath);

/** The dashboards' own hosts, for pages not served through the website. */
const NAMES_BY_ORIGIN: ReadonlyMap<string, string> = new Map([
  ...appZoneRoutes.map((route): [string, string] => [
    new URL(route.destination, WEBSITE_ORIGIN).origin,
    dashboardPath(route.source).name,
  ]),
  ...[...OTHER_DASHBOARD_HOSTS].map(([host, name]): [string, string] => [
    `https://${host}`,
    name,
  ]),
]);

/**
 * The page that sent the request. A browser gives the website the whole
 * address of its own pages in Referer, and only the origin of a page
 * elsewhere.
 */
function pageAddress(request: Request): URL | null {
  const address =
    request.headers.get("referer") ?? request.headers.get("origin");
  if (address === null) {
    return null;
  }
  try {
    return new URL(address);
  } catch {
    return null;
  }
}

function isAtOrBelow(
  pageSegments: readonly string[],
  dashboard: DashboardPath,
): boolean {
  return dashboard.segments.every((segment, index) =>
    segment.startsWith(":")
      ? pageSegments[index] !== undefined
      : pageSegments[index] === segment,
  );
}

/**
 * The name of the dashboard whose page sent the request, or undefined when
 * no listed dashboard's page did. Local development and previews have no
 * name, so a developer's failed requests are not taken for a dashboard's.
 */
export function dashboardNameOf(request: Request): string | undefined {
  const page = pageAddress(request);
  if (page === null) {
    return undefined;
  }
  if (page.origin !== WEBSITE_ORIGIN) {
    return NAMES_BY_ORIGIN.get(page.origin);
  }
  const pageSegments = pathSegments(page.pathname);
  return DASHBOARD_PATHS.find((dashboard) =>
    isAtOrBelow(pageSegments, dashboard),
  )?.name;
}
