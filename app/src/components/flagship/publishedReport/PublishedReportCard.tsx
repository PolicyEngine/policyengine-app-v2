import type { components } from '@/api/publicApi/schema';

type PublishedReportItem = components['schemas']['PublishedReportItem'];

export interface PublishedReportCardProperties {
  /** The card's key, as API v2 stores it in the page's content. */
  cardKey: string;
  fullWidth: boolean;
  /** What the author wrote under the card: one line of Markdown. */
  caption: string | null;
  countryId: PublishedReportItem['country_id'];
  report: PublishedReportItem['report'];
  version: PublishedReportItem['version'];
  /** The reform the report was compared with, by name; null when it has no custom baseline. */
  baselineName: string | null;
}

/** One chart or table of a published report, as a research post draws a figure. */
export function PublishedReportCard(_properties: PublishedReportCardProperties) {
  return null;
}
