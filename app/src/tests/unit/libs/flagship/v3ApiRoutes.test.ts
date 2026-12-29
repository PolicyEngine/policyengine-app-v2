import { describe, expect, test } from 'vitest';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';

describe('v3ApiRoutes', () => {
  test('given this release then app v3 uses the API v2 routes', () => {
    expect(V3_API_ROUTES).toBe('v2');
  });
});
