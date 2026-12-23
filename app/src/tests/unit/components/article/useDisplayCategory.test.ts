import { describe, expect, test } from 'vitest';
import { displayCategoryForWidth } from '@/components/article/useDisplayCategory';

describe('displayCategoryForWidth', () => {
  test.each([
    [384, 'mobile'],
    [768, 'mobile'],
    [769, 'tablet'],
    [1024, 'tablet'],
    [1025, 'desktop'],
    [1056, 'desktop'],
  ])(
    'given a column %i px wide then the article takes its %s layout, as in a window that wide',
    (columnWidth, expectedCategory) => {
      expect(displayCategoryForWidth(columnWidth)).toBe(expectedCategory);
    }
  );
});
