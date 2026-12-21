import { describe, expect, test } from 'vitest';
import { isFlagshipPagePath } from '@/libs/flagship/shellRoutes';

describe('isFlagshipPagePath', () => {
  test.each([
    '/us/build',
    '/uk/build/',
    '/us/reforms',
    '/us/reforms?filter=yours',
    '/us/ask',
    '/us/report/abc123',
    '/us/report/bill/hr-1',
  ])('given the v3 page %s then it is a flagship page', (path) => {
    expect(isFlagshipPagePath(path)).toBe(true);
  });

  test.each([
    '/us',
    '/us/account',
    '/us/account/data',
    '/us/admin/users',
    '/us/invitations/accept',
    '/us/callback',
    '/us/reports',
    '/us/report-output/abc123',
    '/us/report',
    '/us/buildings',
  ])('given the other address %s then it is not a flagship page', (path) => {
    expect(isFlagshipPagePath(path)).toBe(false);
  });
});
