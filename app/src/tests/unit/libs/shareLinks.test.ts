import { describe, expect, test } from 'vitest';
import { shareLinks } from '@/libs/shareLinks';

const PAGE = {
  url: 'https://app.policyengine.org/us/report/44444444-4444-4444-8444-444444444444?tab=economy&chart=winners_and_losers',
  title: 'Winners & losers: 50% #1',
  summary: 'California · 2026',
};

describe('shareLinks', () => {
  test('given a page then X gets its title and address', () => {
    const address = new URL(shareLinks(PAGE).x);

    expect(address.origin + address.pathname).toBe('https://twitter.com/intent/tweet');
    expect(address.searchParams.get('text')).toBe(PAGE.title);
    expect(address.searchParams.get('url')).toBe(PAGE.url);
  });

  test('given a page then Facebook gets its address', () => {
    const address = new URL(shareLinks(PAGE).facebook);

    expect(address.origin + address.pathname).toBe('https://www.facebook.com/sharer/sharer.php');
    expect(address.searchParams.get('u')).toBe(PAGE.url);
  });

  test('given a page then LinkedIn gets its address, title and summary', () => {
    const address = new URL(shareLinks(PAGE).linkedin);

    expect(address.origin + address.pathname).toBe('https://www.linkedin.com/shareArticle');
    expect(address.searchParams.get('url')).toBe(PAGE.url);
    expect(address.searchParams.get('title')).toBe(PAGE.title);
    expect(address.searchParams.get('summary')).toBe(PAGE.summary);
  });

  test('given a page then the email has its title as the subject and its address as the text', () => {
    const address = new URL(shareLinks(PAGE).email);

    expect(address.protocol).toBe('mailto:');
    expect(address.searchParams.get('subject')).toBe(PAGE.title);
    expect(address.searchParams.get('body')).toBe(PAGE.url);
  });
});
