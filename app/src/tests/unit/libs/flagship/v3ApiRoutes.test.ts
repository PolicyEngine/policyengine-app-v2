import { describe, expect, test } from 'vitest';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';

describe('v3ApiRoutes', () => {
  test('given this release then v3 still uses the v1 routes until the switch', () => {
    expect(V3_API_ROUTES).toBe('v1');
  });
});
