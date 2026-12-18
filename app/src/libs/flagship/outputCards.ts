import type { V2ReportItem } from '@/api/v2Reports';

/** One chart or table of a report that its author can place in a published page. */
export interface OutputCard {
  /** The name API v2 stores for the card in a page's `content`. */
  key: string;
  title: string;
}

/** The cards that a published page can show for this report, in their standard order. */
export function outputCardsFor(_report: V2ReportItem, _countryId: string): OutputCard[] {
  return [];
}

/** Each card's height in pixels while it loads, by its key. */
export const OUTPUT_CARD_HEIGHTS: Record<string, number> = {};
