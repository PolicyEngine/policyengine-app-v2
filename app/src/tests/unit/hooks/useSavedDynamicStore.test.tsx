import type { ReactNode } from 'react';
import { onlineManager } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useSavedDynamicStore } from '@/hooks/useSavedDynamicStore';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import {
  INCOME_ELASTICITY_CHANGE,
  userDynamicItem,
  V2_DYNAMIC_ID,
  v2DynamicItem,
} from '@/tests/fixtures/api/savedDynamicMocks';
import { okResponse, pageResponse } from '@/tests/fixtures/api/v2UserMocks';
import { v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';

/** App v3 on API v2: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const DYNAMIC_PATH = `/v2/dynamics/${V2_DYNAMIC_ID}`;
const fetchMock = vi.fn();

const dynamicRequests = () =>
  fetchMock.mock.calls.filter(([input]) => publicApiPathOf(input) === DYNAMIC_PATH).length;

/** App v3 in the US, signed in, so saved dynamics are the account's. */
const StoreWrapper = v3Wrapper();
const wrapper = ({ children }: { children: ReactNode }) => (
  <StoreWrapper>
    <AuthTestProvider value={signedInAuthValue()}>{children}</AuthTestProvider>
  </StoreWrapper>
);

describe('useSavedDynamicStore', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    // The saved dynamics' list, and the values of the one it holds
    fetchMock.mockImplementation(async (input: RequestInfo | URL) =>
      publicApiPathOf(input) === DYNAMIC_PATH
        ? okResponse({ item: v2DynamicItem() })
        : pageResponse([userDynamicItem()])
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
  });

  test("given the browser counts itself offline then a saved dynamic's values are still asked for, not waited for", async () => {
    // Given
    const savedDynamics = renderHook(() => useSavedDynamicStore(), { wrapper }).result.current;
    onlineManager.setOnline(false);

    // When
    const listing = savedDynamics.findMine('us');

    // Then
    await waitFor(() => expect(dynamicRequests()).toBe(1));
    expect((await listing)[0].parameters).toEqual([
      expect.objectContaining({ name: INCOME_ELASTICITY_CHANGE.name }),
    ]);
  });
});
