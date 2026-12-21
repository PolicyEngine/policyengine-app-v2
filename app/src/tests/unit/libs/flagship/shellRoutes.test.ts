import { describe, expect, test } from 'vitest';
import { isFlagshipPagePath, isReportPagePath } from '@/libs/flagship/shellRoutes';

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

describe('isReportPagePath', () => {
  test.each(['/us/report/abc123', '/uk/report/bill/hr-1', '/us/report/abc123?run=r1'])(
    'given the report page %s then it is a report page',
    (path) => {
      expect(isReportPagePath(path)).toBe(true);
    }
  );

  test.each(['/us/build', '/us/reforms', '/us/account', '/us/reports', '/us/report'])(
    'given the other page %s then it is not a report page',
    (path) => {
      expect(isReportPagePath(path)).toBe(false);
    }
  );
});
