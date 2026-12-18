'use client';

import type { ComponentType } from 'react';
import type { components } from '@/api/publicApi/schema';
import type { ArticleAuthor } from '@/components/article/ArticleLayout';
import type { PublishedReportCardProperties } from './PublishedReportCard';

/** What the page shows of a published report, as `GET /v2/published-reports/{id}` answers it. */
export type PublishedReportShown = Pick<
  components['schemas']['PublishedReportItem'],
  | 'id'
  | 'slug'
  | 'country_id'
  | 'title'
  | 'summary'
  | 'author_ids'
  | 'tags'
  | 'content'
  | 'show_past_versions'
  | 'saved_report'
  | 'version'
  | 'versions'
  | 'updated_at'
  | 'report'
>;

export interface PublishedReportContentProperties {
  shown: PublishedReportShown;
  /** The page's authors, in its order. */
  authors: ArticleAuthor[];
  /** Draws one card of the report. */
  Card: ComponentType<PublishedReportCardProperties>;
}

/** A published report, laid out as a research post. */
export function PublishedReportContent(_properties: PublishedReportContentProperties) {
  return null;
}
