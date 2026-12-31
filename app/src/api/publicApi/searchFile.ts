import {
  createPublicApiClient,
  publicApiCountryId,
  requireBody,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';

/**
 * One catalog version's parameter search file (`GET /v2/parameters/search-file`):
 * every parameter a reform can change, with its label, unit, description
 * and whether a draft can edit its value by date; the labels of parameters
 * a reform cannot change; and every labelled node. It carries no values.
 * v3 searches it in its existing web worker (see libs/flagship/v2ParameterSearch).
 *
 * From format 2 the file lists policy parameters only: model assumptions,
 * and the folders holding only them, are left out, as they are of the
 * policy tree (`/v2/parameters/children`). Model assumptions load from their
 * own category instead (see catalogDynamicParameters).
 */
export type ParameterSearchFile = components['schemas']['MetadataParameterSearchFileContent'];
export type ParameterSearchFileParameter =
  components['schemas']['MetadataParameterSearchFileParameter'];

/**
 * The file format this app reads; a later format needs code that reads it.
 * Format 1, which also listed model assumptions, is no longer served.
 */
export const SUPPORTED_SEARCH_FILE_FORMAT = 2;

/**
 * The search file for a catalog version, in the format this app reads.
 * Naming the version and the format lets the browser keep the response for
 * a day (app.policyengine.org's `/api/policyengine` route,
 * `catalogCacheHeaders`; it arrives gzip-encoded): a new version or a new
 * format has a new address.
 */
export async function fetchParameterSearchFile(
  countryId: string,
  policyengineVersion: string,
  client: PublicApiClient = createPublicApiClient()
): Promise<ParameterSearchFile> {
  const file = await requireBody(
    client.GET('/v2/parameters/search-file', {
      params: {
        query: {
          country_id: publicApiCountryId(countryId),
          policyengine_version: policyengineVersion,
          format: SUPPORTED_SEARCH_FILE_FORMAT,
        },
      },
    })
  );
  if (file.format !== SUPPORTED_SEARCH_FILE_FORMAT) {
    throw new Error(
      `The Public API sent search file format ${file.format}; this app reads format ${SUPPORTED_SEARCH_FILE_FORMAT}.`
    );
  }
  return file;
}
