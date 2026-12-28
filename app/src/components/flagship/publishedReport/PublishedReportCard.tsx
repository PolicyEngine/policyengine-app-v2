import { useMemo, type ReactNode } from 'react';
import type { components } from '@/api/publicApi/schema';
import { ArticleInlineMarkdown } from '@/components/article/ArticleMarkdown';
import { economyOutputCards } from '@/components/flagship/report/economyOutputCards';
import { householdOutputCards } from '@/components/flagship/report/household/householdOutputCards';
import { ReportLookContext, type ReportLook } from '@/contexts/ReportLookContext';
import type { CardChart, CardHousehold, OutputCardKey } from '@/libs/flagship/outputCards';

type PublishedReportItem = components['schemas']['PublishedReportItem'];

export interface PublishedReportCardProperties {
  /** The card's key: one that `outputCardsFor` offers for this report. */
  cardKey: OutputCardKey;
  fullWidth: boolean;
  /** What the author wrote under the card: one line of Markdown. */
  caption: string | null;
  countryId: PublishedReportItem['country_id'];
  report: PublishedReportItem['report'];
  /** The version of the page shown: `report` is read at its run. */
  version: PublishedReportItem['version'];
  /** The reform the report was compared with, by name; null when it has no custom baseline. */
  baselineName: string | null;
  /** The household the card is about, when it is one of a society-wide report's. */
  household?: CardHousehold | null;
  /** What a chart across earnings draws. */
  chart?: CardChart | null;
}

/** One chart or table of a published report, as a research post draws a figure. */
export function PublishedReportCard({
  cardKey,
  fullWidth,
  caption,
  countryId,
  report,
  baselineName,
}: PublishedReportCardProperties) {
  const look = useMemo<ReportLook>(
    () => ({
      look: 'article',
      caption: caption ? <ArticleInlineMarkdown markdown={caption} /> : undefined,
    }),
    [caption]
  );
  let card: ReactNode = null;
  if (report.kind === 'household') {
    const HouseholdCard = householdOutputCards[cardKey];
    card = HouseholdCard && <HouseholdCard countryId={countryId} report={report} />;
  } else {
    const EconomyCard = economyOutputCards[cardKey];
    card = EconomyCard && (
      <EconomyCard
        countryId={countryId}
        report={report}
        baselineName={baselineName}
        fullWidth={fullWidth}
      />
    );
  }
  return <ReportLookContext.Provider value={look}>{card}</ReportLookContext.Provider>;
}
