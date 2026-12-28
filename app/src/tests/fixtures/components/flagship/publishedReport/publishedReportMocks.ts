import type { components } from '@/api/publicApi/schema';
import type { ArticleAuthor } from '@/components/article/ArticleLayout';
import { V2_REPORT_RUN_ID, v2EconomyReport } from '@/tests/fixtures/api/publicApi/v2ReportMocks';

type Schemas = components['schemas'];
export type PublishedReportItem = Schemas['PublishedReportItem'];
type ContentBlock = PublishedReportItem['content'][number];

/** The user-report association's ID: the report's own link in app v3. */
export const PUBLISHED_REPORT_ID = '3f2b8c1e-0000-4000-8000-000000000001';
export const PUBLISHED_REPORT_SLUG = 'expanding-the-child-tax-credit';
/** The address the page had before its author changed it. */
export const OLDER_SLUG = 'a-larger-child-tax-credit';
export const OLDER_RUN_ID = '70000000-0000-4000-8000-000000000099';

export const PUBLISHED_REPORT_TITLE = 'Expanding the Child Tax Credit';
export const PUBLISHED_REPORT_SUMMARY = 'What a larger credit costs, and who gains.';

export const NEWEST_VERSION: Schemas['PublicationVersionItem'] = {
  run_id: V2_REPORT_RUN_ID,
  country_package_version: '1.653.0',
  policyengine_version: '6.25.2',
  published_at: '2026-12-18T15:00:00Z',
};

export const OLDER_VERSION: Schemas['PublicationVersionItem'] = {
  run_id: OLDER_RUN_ID,
  country_package_version: '1.640.0',
  policyengine_version: '6.20.0',
  published_at: '2026-11-02T15:00:00Z',
};

export const markdownBlock = (markdown: string): ContentBlock => ({ type: 'markdown', markdown });

export const outputBlock = (
  output: string,
  layout: Partial<Schemas['OutputBlockItem']> = {}
): ContentBlock => ({
  type: 'output',
  output,
  width: 'full',
  caption: null,
  side_text: null,
  household: null,
  chart: null,
  ...layout,
});

/** A US economy report's public page: a text and two cards. */
export function publishedReportItem(
  overrides: Partial<PublishedReportItem> = {}
): PublishedReportItem {
  return {
    id: PUBLISHED_REPORT_ID,
    slug: PUBLISHED_REPORT_SLUG,
    country_id: 'us',
    title: PUBLISHED_REPORT_TITLE,
    summary: PUBLISHED_REPORT_SUMMARY,
    author_ids: ['max-ghenis', 'no-such-author'],
    tags: ['us', 'child-tax-credit'],
    content: [
      markdownBlock('## What it costs\n\nThe credit costs $1 billion.'),
      outputBlock('budgetary_impact'),
      outputBlock('poverty_impact'),
    ],
    show_past_versions: false,
    saved_report: {
      source_note: null,
      validation: null,
      budget_window_years: null,
      baseline_reform: null,
      archived: false,
    },
    version: NEWEST_VERSION,
    versions: [NEWEST_VERSION],
    published_at: '2026-11-02T15:00:00Z',
    updated_at: '2026-12-18T15:00:00Z',
    report: v2EconomyReport(),
    image: null,
    image_credit: null,
    hide_header_image: false,
    ...overrides,
  };
}

/** The same page with an older version that readers may open. */
export function publishedReportWithPastVersion(
  overrides: Partial<PublishedReportItem> = {}
): PublishedReportItem {
  return publishedReportItem({
    show_past_versions: true,
    versions: [NEWEST_VERSION, OLDER_VERSION],
    ...overrides,
  });
}

export const PUBLISHED_REPORT_AUTHORS: ArticleAuthor[] = [
  {
    id: 'max-ghenis',
    name: 'Max Ghenis',
    title: "PolicyEngine's Co-founder and CEO",
    headshot: 'https://www.policyengine.org/assets/authors/max-ghenis.webp',
  },
];
