import type { PublicApiClient } from '@/api/publicApi/client';

/**
 * The client an API v2 report page sends report requests with, as its reader
 * (useV2ReportClient). It imports nothing the hooks under test import, so a
 * mock of `@/hooks/useV2Reports` can load it.
 */
export const READER_CLIENT = { sentAs: 'the reader' } as unknown as PublicApiClient;
