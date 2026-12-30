/**
 * A published report's picture: the kinds of picture API v2 takes, the
 * largest it takes, and the address anyone reads one at.
 *
 * Its one import is relative and free of imports itself, so the app, the
 * app's server route (calculator-app/src/app/api/policyengine/[...path]/route.ts)
 * and policyengine.org's website can all load it.
 */

import { PUBLIC_API_ROUTE_PREFIX } from '../publicApiRoute/sameOriginRoute';

/** The media types API v2 takes for a picture. It never takes SVG. */
export const PUBLICATION_IMAGE_MEDIA_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export type PublicationImageMediaType = (typeof PUBLICATION_IMAGE_MEDIA_TYPES)[number];

/** The largest picture API v2 takes: 1 MiB. */
export const MAXIMUM_PUBLICATION_IMAGE_BYTES = 1_048_576;

/**
 * The media type a Content-Type names, without parameters and in lower
 * case, when it is one API v2 takes for a picture; otherwise null.
 */
export function publicationImageMediaType(
  contentType: string | null | undefined
): PublicationImageMediaType | null {
  const mediaType = (contentType ?? '').split(';')[0].trim().toLowerCase();
  return (
    PUBLICATION_IMAGE_MEDIA_TYPES.find((imageMediaType) => imageMediaType === mediaType) ?? null
  );
}

/**
 * Where anyone reads a published report's picture: a path on the page's own
 * host. app.policyengine.org's route forwards it to API v2, and
 * policyengine.org passes it to app.policyengine.org.
 *
 * @param userReportId The published report's ID, which is its saved report's ID.
 */
export function publishedReportImagePath(countryId: string, userReportId: string): string {
  const query = new URLSearchParams({ country_id: countryId });
  return `${PUBLIC_API_ROUTE_PREFIX}/v2/published-reports/${encodeURIComponent(userReportId)}/image?${query}`;
}
