import { describe, expect, test } from 'vitest';
import { readingTimeForWords } from '@/components/article/readingTime';

describe('readingTimeForWords', () => {
  test.each([
    [0, '1 min read'],
    [200, '1 min read'],
    [201, '2 min read'],
    [1000, '5 min read'],
  ])('given %i words then it says "%s"', (wordCount, expectedLabel) => {
    expect(readingTimeForWords(wordCount)).toBe(expectedLabel);
  });
});
