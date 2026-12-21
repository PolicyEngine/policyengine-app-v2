import { vi } from 'vitest';
import type { ArticleAuthor, ArticleTagLink } from '@/components/article/ArticleLayout';

/** Window widths on each side of the article's breakpoints. */
export const WINDOW_WIDTHS = {
  DESKTOP: 1440,
  TABLET: 900,
  PHONE: 390,
} as const;

/** Makes `(max-width: Npx)` media queries match as they would in a window this wide. */
export function mockWindowWidth(windowWidth: number): void {
  vi.mocked(window.matchMedia).mockImplementation((query: string) => {
    const maximumWidth = Number(/\(max-width: (\d+)px\)/.exec(query)?.[1]);
    return {
      matches: windowWidth <= maximumWidth,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    };
  });
}

export const HEADING_MARKDOWN = '## Budget, poverty and inequality';
export const HEADING_SLUG = 'budget-poverty-and-inequality';

export const LIST_MARKDOWN = '- Child poverty falls\n- Deep poverty falls';

export const RESEARCH_URL = 'https://www.policyengine.org/us/research';
export const LINK_MARKDOWN = `Read [our research](${RESEARCH_URL}).`;

export const TABLE_MARKDOWN = [
  '| Year | Cost |',
  '| --- | --- |',
  '| 2026 | $1 billion |',
  '| 2027 | $2 billion |',
].join('\n');

export const FOOTNOTE_MARKDOWN = 'The credit expands.[^1]\n\n[^1]: Includes the refundable part.';

export const HTML_MARKDOWN = 'The credit is <b>larger</b> now.';
export const HTML_BLOCK_MARKDOWN = '<div>The credit is larger now.</div>';
export const HTML_LINK_MARKDOWN =
  'Read <a href="https://www.policyengine.org/us/research">our research</a>.';

export const PICTURE_MARKDOWN = '![Costs by year](https://example.com/costs.png)';

// Split so that ESLint's `no-script-url` doesn't flag an address meant to be refused.
export const UNSAFE_LINK_MARKDOWN = `[Open the tool](${'java'}script:alert(1))`;
/** React-markdown's own check lets this through; only `isSafeHref` refuses it. */
export const SCHEMELESS_LINK_MARKDOWN = '[Open the tool](//example.com/tool)';

export const ARTICLE_AUTHORS: ArticleAuthor[] = [
  {
    id: 'max-ghenis',
    name: 'Max Ghenis',
    title: 'Co-founder and CEO at PolicyEngine',
    headshot: '/assets/authors/max-ghenis.webp',
  },
  {
    id: 'maria-juaristi',
    name: 'María Juaristi',
    title: 'Research associate at PolicyEngine',
    headshot: '/assets/authors/maria-juaristi.webp',
  },
];

export const ARTICLE_TAG_LINKS: ArticleTagLink[] = [
  { label: 'United States', href: '/us/research?locations=us' },
  { label: 'Child Tax Credit', href: '/us/research?topics=child-tax-credit' },
];

export const ARTICLE_LAYOUT_PROPERTIES = {
  title: 'Expanding the Child Tax Credit',
  description: 'What a larger credit costs, and who gains.',
  date: 'December 18, 2026',
  readingTime: '4 min read',
  authors: ARTICLE_AUTHORS,
  tagLinks: ARTICLE_TAG_LINKS,
  contentsMarkdown: '## Costs\n\nText.\n\n### Costs by year\n\nText.',
  countryId: 'us',
};

export const ARTICLE_TEXT = 'The credit costs $1 billion in 2026.';
