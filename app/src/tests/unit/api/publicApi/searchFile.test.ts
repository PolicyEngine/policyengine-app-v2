import { describe, expect, test, vi } from 'vitest';
import { createPublicApiClient } from '@/api/publicApi/client';
import {
  fetchParameterSearchFileBytes,
  parameterSearchFileAddress,
} from '@/api/publicApi/searchFile';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  searchFileByteLength,
  searchFileResponse,
  US_SEARCH_FILE,
} from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { errorResponse, TEST_API_BASE } from '@/tests/fixtures/api/v2UserMocks';

function clientReturning(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  const client = createPublicApiClient({
    baseUrl: TEST_API_BASE,
    fetchImpl: fetchMock as unknown as typeof fetch,
  });
  return { client, fetchMock };
}

describe('fetchParameterSearchFileBytes', () => {
  test('given a catalog version then it asks for that version, so the response can be cached', async () => {
    // Given
    const { client, fetchMock } = clientReturning(searchFileResponse());

    // When
    const fileBytes = await fetchParameterSearchFileBytes('us', TEST_POLICYENGINE_VERSION, client);

    // Then
    const request = fetchMock.mock.calls[0][0] as Request;
    expect(request.url).toBe(
      `${TEST_API_BASE}/v2/parameters/search-file?country_id=us&policyengine_version=${TEST_POLICYENGINE_VERSION}&format=2`
    );
    expect(fileBytes.byteLength).toBe(searchFileByteLength(US_SEARCH_FILE));
    expect(JSON.parse(new TextDecoder().decode(fileBytes))).toEqual(US_SEARCH_FILE);
  });

  test('given a version then the preloaded address is the address it reads', async () => {
    // Given: the client every page uses, on the page's own origin
    const fetchMock = vi.fn().mockResolvedValue(searchFileResponse());
    const client = createPublicApiClient({ fetchImpl: fetchMock as unknown as typeof fetch });

    // When
    await fetchParameterSearchFileBytes('us', TEST_POLICYENGINE_VERSION, client);

    // Then
    const preloadedAddress = parameterSearchFileAddress('us', TEST_POLICYENGINE_VERSION);
    expect(preloadedAddress).toBe(
      `/api/policyengine/v2/parameters/search-file?country_id=us&policyengine_version=${TEST_POLICYENGINE_VERSION}&format=2`
    );
    const request = fetchMock.mock.calls[0][0] as Request;
    expect(request.url).toBe(new URL(preloadedAddress, location.href).href);
  });

  test('given a version without a search file then it rejects with the API status', async () => {
    const { client } = clientReturning(errorResponse(503, 'No search file for this version'));

    await expect(
      fetchParameterSearchFileBytes('us', TEST_POLICYENGINE_VERSION, client)
    ).rejects.toMatchObject({ status: 503 });
  });
});
