import { describe, expect, test } from 'vitest';
import {
  PUBLISHED_REPORT_SLUG_PATTERN,
  publishedReportPath,
  publishedReportUrl,
} from '@/libs/flagship/publishedReportAddress';

const SLUG = 'expanding-the-child-tax-credit';
const RUN_ID = '70000000-0000-4000-8000-000000000001';

describe('publishedReportPath', () => {
  test('given no run then it is the path of the page alone', () => {
    expect(publishedReportPath('us', SLUG)).toBe(`/us/research/${SLUG}`);
  });

  test('given a run then the path names it in the query', () => {
    expect(publishedReportPath('uk', SLUG, RUN_ID)).toBe(`/uk/research/${SLUG}?run=${RUN_ID}`);
  });
});

describe('publishedReportUrl', () => {
  test('given a page then its address is on policyengine.org', () => {
    expect(publishedReportUrl('us', SLUG)).toBe(`https://www.policyengine.org/us/research/${SLUG}`);
  });
});

describe('PUBLISHED_REPORT_SLUG_PATTERN', () => {
  test.each([SLUG, 'budget', '2026-plan', 'a'.repeat(100)])(
    'given the slug %s then it matches',
    (slug) => {
      expect(slug).toMatch(PUBLISHED_REPORT_SLUG_PATTERN);
    }
  );

  test.each(['', 'Child-tax', 'child_tax', '-child', 'child-', 'child--tax', 'a'.repeat(101)])(
    'given %j then it does not match',
    (slug) => {
      expect(slug).not.toMatch(PUBLISHED_REPORT_SLUG_PATTERN);
    }
  );
});
