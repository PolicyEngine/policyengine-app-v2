import { cache } from "react";
import { isCountryId } from "@/libs/countries";
import { V3_API_ROUTES } from "@/libs/flagship/v3ApiRoutes";
import { readRunningPolicyengineVersion } from "../api/runningPolicyengineVersion";

/**
 * API v2's running .py version for the pages of one request: the country
 * layout gives it to every page under /{countryId}/, and Build, Reforms and
 * Households preload the search file at it.
 *
 * Read once per request (React's `cache`), so the layout and the page get
 * the same answer even when the 300-second reuse runs out, or a failed read
 * is dropped, between their calls. Null on the 'v1' routes, which read the
 * whole model instead, for a first path segment that isn't a country, and
 * when the server could not read the version.
 */
export const readPageRunningPolicyengineVersion = cache(
  async (countryId: string): Promise<string | null> =>
    V3_API_ROUTES === "v2" && isCountryId(countryId)
      ? readRunningPolicyengineVersion(countryId)
      : null,
);
