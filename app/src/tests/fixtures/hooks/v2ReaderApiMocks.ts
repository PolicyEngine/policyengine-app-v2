import { createPublicApiClient, type PublicApiClient } from '@/api/publicApi/client';

/**
 * Where a test's API v2 requests go when they are sent as the page's reader:
 * the client a mock of `useV2ReportClient` returns (READER_API_CLIENT) calls
 * `readerApi.fetch`, which each test sets, so a test sees which requests
 * went as the reader and none reach the global fetch. It imports nothing
 * the hooks under test import, so a mock of `@/hooks/useV2Reports` can
 * load it.
 */
export const readerApi: { fetch: (request: Request) => Promise<Response> } = {
  fetch: async () => {
    throw new Error('No API v2 stub for the reader’s requests.');
  },
};

export const READER_API_CLIENT: PublicApiClient = createPublicApiClient({
  fetchImpl: ((input: RequestInfo | URL, init?: RequestInit) =>
    readerApi.fetch(input instanceof Request ? input : new Request(input, init))) as typeof fetch,
});
