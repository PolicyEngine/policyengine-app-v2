import { describe, expect, test } from 'vitest';
import {
  isSameScreen,
  isWorkspaceTransition,
  workspaceRoute,
} from '../../../../../calculator-app/src/app/[countryId]/(workspace)/workspaceRoutes';

describe('workspace navigation boundary', () => {
  test.each(['build', 'reforms', 'bills', 'explore'])(
    'given the %s workspace screen then it can switch locally with query parameters',
    (screen) => {
      expect(isWorkspaceTransition('/us/build', `/us/${screen}?filter=yours`)).toBe(true);
    }
  );

  test('given the paused Ask page then it is not a workspace screen', () => {
    expect(workspaceRoute('/us/ask')).toBeNull();
    expect(isWorkspaceTransition('/us/build', '/us/ask')).toBe(false);
  });

  test.each([
    ['/us/build', '/uk/build'],
    ['/us/build', '/us/report/bill'],
    ['/us/build', '/us/report/bill/us-hr904/extra'],
    ['/us/build', '/us/reforms/123'],
    ['/us/build', '/us/bills/ga'],
    ['/us/build', 'https://example.com/us/build'],
    ['/us/build', '//example.com/us/build'],
    ['/us/build', '/us/policies'],
  ])('given navigation from %s to %s then the normal router handles it', (from, to) => {
    expect(isWorkspaceTransition(from, to)).toBe(false);
  });

  test.each([
    ['/us/reforms', '/us/report/bill/us-hr904'],
    ['/us/report/bill/us-hr904', '/us/reforms'],
    ['/us/report/bill/us-hr904', '/us/report/3741'],
    ['/us/report/3741', '/us/build'],
    ['/us/bills?session=2027', '/us/report/bill/ga-hb111-2027'],
    ['/us/report/bill/ga-hb111-2027', '/us/bills?session=archive&state=ga'],
  ])('given navigation from %s to %s then it switches locally', (from, to) => {
    expect(isWorkspaceTransition(from, to)).toBe(true);
  });

  test('given a bill report URL then extracts the bill identifier', () => {
    expect(workspaceRoute('/us/report/bill/us-hr904?tab=overview')).toEqual({
      country: 'us',
      screen: 'bill',
      id: 'us-hr904',
    });
    expect(workspaceRoute('/us/report/3741')).toEqual({
      country: 'us',
      screen: 'report',
      id: '3741',
    });
  });

  test('given a trailing slash and hash then identifies the matching screen', () => {
    expect(workspaceRoute('/uk/build/#parameters')).toEqual({ country: 'uk', screen: 'build' });
  });

  test.each(['us', 'uk'])(
    'given /%s/households then it is the saved households screen, reached from Build without a page load',
    (country) => {
      expect(workspaceRoute(`/${country}/households`)).toEqual({ country, screen: 'households' });
      expect(isWorkspaceTransition(`/${country}/build`, `/${country}/households/`)).toBe(true);
    }
  );

  test.each(['us', 'uk'])(
    "given /%s/households/<id> then it is that saved household's own page, reached from the list without a page load",
    (country) => {
      const savedHouseholdId = '0b9f6f0e-7c1f-4a43-9bd6-0d4d8c6f1e2a';
      expect(workspaceRoute(`/${country}/households/${savedHouseholdId}`)).toEqual({
        country,
        screen: 'household',
        id: savedHouseholdId,
      });
      expect(
        isWorkspaceTransition(
          `/${country}/households`,
          `/${country}/households/${savedHouseholdId}`
        )
      ).toBe(true);
    }
  );
});

describe('same-screen navigation', () => {
  test.each([
    ['/us/report/3741', '/us/report/3741?tab=validation'],
    ['/us/report/3741/', '/us/report/3741?tab=economy'],
    ['/us/report/3741', '/us/report/3741'],
    ['/uk/build', '/uk/build#parameters'],
  ])('given a move from %s to %s then it stays on the same screen', (from, to) => {
    expect(isSameScreen(from, to)).toBe(true);
  });

  test.each([
    ['/us/report/3741', '/us/report/3742?tab=validation'],
    ['/us/report/3741', '/us/build'],
    ['/us/reforms', '/us/report/3741'],
  ])('given a move from %s to %s then it opens another screen', (from, to) => {
    expect(isSameScreen(from, to)).toBe(false);
  });
});
