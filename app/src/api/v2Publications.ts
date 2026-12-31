import { useQuery } from '@tanstack/react-query';
import {
  publicApiCountryId,
  requireBody,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import { isV2ApiError } from '@/api/v2UserClient';
import { useV2ReportClient } from '@/hooks/useV2Reports';

/**
 * A saved report's public page, as its author reads and changes it
 * (`/v2/user-reports/{id}/publication`). `userReportId` is always a
 * user-report association's ID. Every failure throws V2ApiError with its
 * status and the API's message.
 */

type Schemas = components['schemas'];

/** A published page as its author reads it: what they wrote, and every version. */
export type PublicationItem = Schemas['PublicationItem'];
/** What publishing a saved report sends. */
export type NewPublication = Schemas['PublicationCreateRequest'];
/** What an edit of a published page may change. */
export type PublicationChanges = Schemas['PublicationPatchRequest'];

const PUBLICATION_PATH = '/v2/user-reports/{association_id}/publication';
const PUBLICATION_VERSIONS_PATH = '/v2/user-reports/{association_id}/publication/versions';

const publicationParameters = (countryId: string, userReportId: string) => ({
  path: { association_id: userReportId },
  query: { country_id: publicApiCountryId(countryId) },
});

/** The saved report's public page; null when it isn't published. */
export async function readPublication(
  client: PublicApiClient,
  countryId: string,
  userReportId: string
): Promise<PublicationItem | null> {
  try {
    const { item } = await requireResult(
      client.GET(PUBLICATION_PATH, { params: publicationParameters(countryId, userReportId) })
    );
    return item;
  } catch (error) {
    if (isV2ApiError(error, 404)) {
      return null;
    }
    throw error;
  }
}

/** Publishes the saved report as a public page that shows the run `run_id`. */
export async function publishReport(
  client: PublicApiClient,
  countryId: string,
  userReportId: string,
  publication: NewPublication
): Promise<PublicationItem> {
  const { item } = await requireResult(
    client.POST(PUBLICATION_PATH, {
      params: publicationParameters(countryId, userReportId),
      body: publication,
    })
  );
  return item;
}

/** Changes the fields given, at least one of them; the page keeps the others. */
export async function updatePublication(
  client: PublicApiClient,
  countryId: string,
  userReportId: string,
  changes: PublicationChanges
): Promise<PublicationItem> {
  const { item } = await requireResult(
    client.PATCH(PUBLICATION_PATH, {
      params: publicationParameters(countryId, userReportId),
      body: changes,
    })
  );
  return item;
}

/** Deletes the public page, with its text and versions. The saved report stays. */
export async function withdrawPublication(
  client: PublicApiClient,
  countryId: string,
  userReportId: string
): Promise<void> {
  await requireBody(
    client
      .DELETE(PUBLICATION_PATH, { params: publicationParameters(countryId, userReportId) })
      // Success is a 204, which has no body.
      .then(({ error, response }) => ({
        data: response.status === 204 ? true : undefined,
        error,
        response,
      }))
  );
}

/**
 * Moves the public page to another run of its report, as its newest version.
 * With `content`, it changes the page's blocks in the same request, such as to
 * its households' newer runs; without, the page keeps them.
 */
export async function publishNewRun(
  client: PublicApiClient,
  countryId: string,
  userReportId: string,
  runId: string,
  content?: PublicationItem['content']
): Promise<PublicationItem> {
  const { item } = await requireResult(
    client.POST(PUBLICATION_VERSIONS_PATH, {
      params: publicationParameters(countryId, userReportId),
      body: { run_id: runId, ...(content ? { content } : {}) },
    })
  );
  return item;
}

export const publicationKeys = {
  one: (countryId: string, userReportId: string) =>
    ['v2-publication', countryId, userReportId] as const,
};

/** The saved report's public page, read as the session's user; null when it isn't published. */
export function usePublication(
  countryId: string,
  userReportId: string,
  { enabled = true }: { enabled?: boolean } = {}
) {
  const client = useV2ReportClient();
  return useQuery({
    queryKey: publicationKeys.one(countryId, userReportId),
    queryFn: () => readPublication(client, countryId, userReportId),
    enabled,
    staleTime: 60_000,
    retry: 1,
  });
}
