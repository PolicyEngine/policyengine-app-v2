import type { MetadataRoutes } from '@/types/metadata';

/**
 * Which Public API routes the v3 workspace uses.
 *
 * - 'v1': `GET /{country}/metadata` for the whole model at start, and saved
 *   reforms as `/v2/user-policies` rows pointing at v1 policies
 *   (`POST /{country}/policy`, `legacy_policy_id`).
 * - 'v2': only the small `/v2/model-catalog` at start; parameters, the
 *   parameter tree and search load on demand from the v2 catalog routes,
 *   and every variable of the catalog version loads once in the background
 *   (`/v2/model-catalog/variables`) for the household builder and
 *   breakdown; saved reforms are `/v2/user-policies` rows pointing at
 *   `/v2/policies` (`policy_id`).
 *
 * This constant is the only place v3 chooses, and it applies to every page,
 * including the metadata that `MetadataBootstrap` loads. It is not a runtime
 * flag or an environment variable, so every build behaves the same. It stays
 * 'v1' until the switch pull request (plan item 4.01), which changes this
 * line to 'v2' (and the test that pins it).
 */
export type V3ApiRoutes = MetadataRoutes;

export const V3_API_ROUTES: V3ApiRoutes = 'v1';
