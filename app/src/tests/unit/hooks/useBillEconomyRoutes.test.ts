import { describe, expect, test } from 'vitest';
import { useBillEconomy, useV1BillEconomy } from '@/hooks/useBillEconomy';

describe('useBillEconomy before the switch', () => {
  test('given V3_API_ROUTES v1 then the bill page scores bills on the v1 routes', () => {
    expect(useBillEconomy).toBe(useV1BillEconomy);
  });
});
