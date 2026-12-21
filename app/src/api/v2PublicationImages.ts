import {
  publicApiCountryId,
  requireBody,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import { isV2ApiError } from '@/api/v2UserClient';

/**
 * The picture of a saved report's public page, as its author adds, replaces
 * and removes it (`/v2/user-reports/{id}/publication/image`). The page's
 * card on policyengine.org's research page shows it, and so do the page and
 * link previews, through its og:image. `userReportId` is always a
 * user-report association's ID. Every failure throws V2ApiError with its
 * status and the API's message.
 */

/** The picture API v2 stored: its media type, SHA-256, size and when it changed. */
export type PublicationImage = components['schemas']['PublicationImageItem'];

const PUBLICATION_IMAGE_PATH = '/v2/user-reports/{association_id}/publication/image';

const imageParameters = (countryId: string, userReportId: string) => ({
  path: { association_id: userReportId },
  query: { country_id: publicApiCountryId(countryId) },
});

/**
 * Sends the picture's bytes unchanged, with its own type, in place of any
 * picture the page had. API v2 takes a PNG, JPEG or WebP of at most 1 MiB.
 */
export async function uploadPublicationImage(
  client: PublicApiClient,
  countryId: string,
  userReportId: string,
  picture: Blob
): Promise<PublicationImage> {
  const { item } = await requireResult(
    client.PUT(PUBLICATION_IMAGE_PATH, {
      params: imageParameters(countryId, userReportId),
      // The schema types the picture's bytes as a string; they are sent as
      // they are, never serialized.
      body: picture as unknown as string,
      bodySerializer: (body) => body,
      headers: { 'Content-Type': picture.type },
    })
  );
  return item;
}

/** Deletes the page's picture. A page that has none counts as done. */
export async function removePublicationImage(
  client: PublicApiClient,
  countryId: string,
  userReportId: string
): Promise<void> {
  try {
    await requireBody(
      client
        .DELETE(PUBLICATION_IMAGE_PATH, { params: imageParameters(countryId, userReportId) })
        // Success is a 204, which has no body.
        .then(({ error, response }) => ({
          data: response.status === 204 ? true : undefined,
          error,
          response,
        }))
    );
  } catch (error) {
    // API v2 answers 404 when the page has no picture.
    if (isV2ApiError(error, 404)) {
      return;
    }
    throw error;
  }
}
