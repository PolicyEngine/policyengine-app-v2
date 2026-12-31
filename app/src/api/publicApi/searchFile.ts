import {
  createPublicApiClient,
  publicApiCountryId,
  requireBody,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import { SUPPORTED_SEARCH_FILE_FORMAT } from './searchFileFormat';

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

/** The file format this app reads (defined in `searchFileFormat.ts`, which the search worker reads). */
export { SUPPORTED_SEARCH_FILE_FORMAT };

/**
 * The search file for a catalog version, in the format this app reads, as
 * the bytes of its body (JSON). Naming the version and the format lets the
 * browser keep the response for a day (app.policyengine.org's
 * `/api/policyengine` route, `catalogCacheHeaders`; it arrives
 * gzip-encoded): a new version or a new format has a new address. The page
 * keeps the bytes; the search worker parses them and checks their format
 * (`parseV2SearchFile`), so the page never holds the parsed file. Reading
 * the body as bytes changes only how the answer is read: the request is
 * the same.
 */
export async function fetchParameterSearchFileBytes(
  countryId: string,
  policyengineVersion: string,
  client: PublicApiClient = createPublicApiClient()
): Promise<ArrayBuffer> {
  return requireBody(
    client.GET('/v2/parameters/search-file', {
      params: {
        query: {
          country_id: publicApiCountryId(countryId),
          policyengine_version: policyengineVersion,
          format: SUPPORTED_SEARCH_FILE_FORMAT,
        },
      },
      parseAs: 'arrayBuffer',
    })
  );
}
