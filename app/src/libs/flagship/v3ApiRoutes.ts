import type { MetadataRoutes } from '@/types/metadata';

/**
 * Which API routes app v3's workspace uses.
 *
 * - 'v2': only the small `/v2/model-catalog` at start; parameters, the
 *   parameter tree and search load on demand from API v2's catalog routes,
 *   and every variable of the catalog version loads once in the background
 *   (`/v2/model-catalog/variables`) for the household builder and
 *   breakdown; saved reforms are `/v2/user-policies` rows pointing at
 *   `/v2/policies` (`policy_id`), and reports are `/v2/reports`.
 * - 'v1': `GET /{country}/metadata` for the whole model at start, saved
 *   reforms as `/v2/user-policies` rows pointing at API v1 policies
 *   (`POST /{country}/policy`, `legacy_policy_id`), and API v1 reports.
 *
 * App v3 uses API v2. This constant is the only place app v3 chooses. It is
 * not a runtime flag or an environment variable, so every build behaves the
 * same; the API v1 code it can still select stays until it is deleted. The
 * older report builder, the `(calculator)` route group, stays on API v1
 * regardless.
 */
export type V3ApiRoutes = MetadataRoutes;

export const V3_API_ROUTES: V3ApiRoutes = 'v2';

/** The Next.js route group holding app v3's workspace pages. */
export const V3_WORKSPACE_ROUTE_GROUP = '(workspace)';

/**
 * Where model metadata loads from for a page in this route group (the
 * segment below `[countryId]`): app v3 follows `v3Routes` (V3_API_ROUTES
 * unless a test names other routes); everything else stays on API v1.
 */
export function metadataRoutesForRouteGroup(
  routeGroup: string | null,
  v3Routes: V3ApiRoutes = V3_API_ROUTES
): V3ApiRoutes {
  return routeGroup === V3_WORKSPACE_ROUTE_GROUP ? v3Routes : 'v1';
}

/**
 * Pages that only send the browser on into v3, by their segments below
 * `[countryId]`: the country's index (to Build, or to the older report
 * builder when the v3 shell is off, which loads its own metadata), the old
 * Home launcher (to Build), the old Library and bill tracker (to Reforms),
 * and the paused Ask page (to Build). A page that redirects elsewhere, such
 * as `(calculator)/reports/create/[userReportId]` into the older report
 * builder, is not one of them.
 */
const REDIRECT_ONLY_PAGES: readonly (readonly string[])[] = [
  [],
  ['(calculator)', 'home'],
  ['(calculator)', 'library'],
  ['(calculator)', 'tracker'],
  [V3_WORKSPACE_ROUTE_GROUP, 'ask'],
];

/**
 * Where model metadata loads from for a page, by its segments below
 * `[countryId]` (`useSelectedLayoutSegments`). With app v3 on API v2, a page
 * that only redirects into app v3 loads nothing (its destination loads its
 * own), so it does not start API v1's large download; with app v3 on API v1
 * it loads API v1's. Every other page follows its route group.
 */
export function metadataRoutesForPage(
  segments: readonly string[],
  v3Routes: V3ApiRoutes = V3_API_ROUTES
): MetadataRoutes | null {
  const redirectOnly = REDIRECT_ONLY_PAGES.some(
    (page) => page.length === segments.length && page.every((segment, i) => segments[i] === segment)
  );
  if (redirectOnly && v3Routes === 'v2') {
    return null;
  }
  return metadataRoutesForRouteGroup(segments[0] ?? null, v3Routes);
}
