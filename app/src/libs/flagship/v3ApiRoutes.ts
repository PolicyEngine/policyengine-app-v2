import type { MetadataRoutes } from '@/types/metadata';

/**
 * Which API routes app v3's workspace uses.
 *
 * - 'v1': API v1's `GET /{country}/metadata` for the whole model at start,
 *   and saved reforms as `/v2/user-policies` rows pointing at API v1
 *   policies (`POST /{country}/policy`, `legacy_policy_id`).
 * - 'v2', the value app v3 uses: only the small `/v2/model-catalog` at
 *   start; parameters, the parameter tree and search load on demand from
 *   API v2's catalog routes, and every variable of the catalog version
 *   loads once in the background (`/v2/model-catalog/variables`) for the
 *   household builder and breakdown; saved reforms are `/v2/user-policies`
 *   rows pointing at `/v2/policies` (`policy_id`), and reports run on
 *   `/v2/reports`. Reforms and reports saved while the value was 'v1',
 *   which name only an API v1 record, still list and open through
 *   API v1's routes.
 *
 * This constant is the only place app v3 chooses. It is not a runtime flag
 * or an environment variable, so every build behaves the same. Setting it
 * back to 'v1' undoes the move to API v2 without losing anything saved,
 * but at 'v1' app v3 doesn't list the reforms and reports that name only
 * API v2 records, and such a report's link doesn't open. The older report
 * builder, the `(calculator)` route group, stays on API v1 at either
 * value.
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
