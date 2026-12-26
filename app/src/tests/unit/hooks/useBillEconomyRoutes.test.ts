import { describe, expect, test, vi } from 'vitest';
import { useBillEconomy, useV1BillEconomy } from '@/hooks/useBillEconomy';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

describe("useBillEconomy on API v1's routes", () => {
  test('given V3_API_ROUTES v1 then the bill page scores bills on the v1 routes', () => {
    expect(useBillEconomy).toBe(useV1BillEconomy);
  });
});
