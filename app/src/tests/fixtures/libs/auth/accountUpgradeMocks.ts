import { createV2UserClient } from '@/api/v2UserClient';
import { runAccountUpgrade } from '@/libs/auth/accountUpgrade';
import {
  mockMeItem,
  okResponse,
  TEST_ACCESS_TOKEN,
  TEST_API_BASE,
} from '@/tests/fixtures/api/v2UserMocks';

/** The upgrade at sign-in, when the browser's work moved into the account: its notice shows. */
export function runMergedAccountUpgrade() {
  const client = createV2UserClient({
    credentials: { kind: 'session', getAccessToken: async () => TEST_ACCESS_TOKEN },
    baseUrl: TEST_API_BASE,
    fetchImpl: (async () =>
      okResponse({ item: mockMeItem, outcome: 'merged' })) as unknown as typeof fetch,
  });
  return runAccountUpgrade({ client, countryId: 'us' });
}
