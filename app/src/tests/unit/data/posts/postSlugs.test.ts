import { describe, expect, test } from 'vitest';
import posts from '@/data/posts/posts.json';
import { postSlug, postSlugs } from '@/data/posts/postSlugs';

describe('postSlug', () => {
  test.each([
    ['uk-scottish-budget-2027-28-energy-payment.md', 'uk-scottish-budget-2027-28-energy-payment'],
    ['How_we_built_it.ipynb', 'how-we-built-it'],
    ['child-tax-credit.draft.md', 'child-tax-credit'],
  ])('given the file %s then the post is named %s', (filename, slug) => {
    expect(postSlug(filename)).toBe(slug);
  });
});

describe('postSlugs', () => {
  test('given the list of posts then it names each of them once', () => {
    expect(postSlugs()).toHaveLength(posts.length);
    expect(new Set(postSlugs()).size).toBe(posts.length);
  });
});
