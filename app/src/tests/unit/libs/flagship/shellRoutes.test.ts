import { describe, expect, test } from 'vitest';
import {
  isFlagshipPagePath,
  isPublishPagePath,
  isSettingsPagePath,
} from '@/libs/flagship/shellRoutes';

describe('isFlagshipPagePath', () => {
  test.each([
    '/us/build',
    '/uk/build/',
    '/us/reforms',
    '/us/reforms?filter=yours',
    '/us/bills',
    '/us/bills?session=archive&state=ga',
    '/us/ask',
    '/us/report/abc123',
    '/us/report/bill/hr-1',
    '/us/households',
    '/uk/households/',
    '/us/households/0b9f6f0e-7c1f-4a43-9bd6-0d4d8c6f1e2a',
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
    '/us/billing',
  ])('given the other address %s then it is not a flagship page', (path) => {
    expect(isFlagshipPagePath(path)).toBe(false);
  });
});

describe('isSettingsPagePath', () => {
  test.each(['/us/account', '/uk/account/data', '/us/admin/users', '/us/admin/invitations'])(
    'given the settings page %s, which has a sidebar, then it is a settings page',
    (path) => {
      expect(isSettingsPagePath(path)).toBe(true);
    }
  );

  test.each([
    '/us/build',
    '/us/reforms',
    '/us/report/abc123',
    '/us/invitations/accept',
    '/us/callback',
    '/us/accounts',
    '/us/administration',
  ])('given the other address %s then it is not a settings page', (path) => {
    expect(isSettingsPagePath(path)).toBe(false);
  });
});

describe('isPublishPagePath', () => {
  test.each([
    '/us/report/abc123/publish',
    '/uk/report/abc123/publish/',
    '/us/report/abc123/publish?run=def456',
    '/us/report/abc123/publish#settings',
    '/us/report/billing/publish',
  ])('given the publish page %s then it is the publish page', (path) => {
    expect(isPublishPagePath(path)).toBe(true);
  });

  test.each([
    '/us/report/abc123',
    '/us/report/abc123/publishing',
    '/us/report/bill/publish',
    '/us/report/bill/hr-1',
    '/us/report/publish',
    '/us/build',
  ])('given the other address %s then it is not the publish page', (path) => {
    expect(isPublishPagePath(path)).toBe(false);
  });
});
