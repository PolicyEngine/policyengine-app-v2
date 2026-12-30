import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { components } from '@/api/publicApi/schema';
import { ArticleInlineMarkdown } from '@/components/article/ArticleMarkdown';
import { economyOutputCards } from '@/components/flagship/report/economyOutputCards';
import {
  householdOutputCards,
  HouseholdReadError,
} from '@/components/flagship/report/household/householdOutputCards';
import { LoadingStatus } from '@/components/flagship/report/household/householdResultParts';
import { ReportFigure } from '@/components/flagship/report/ReportChartCard';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import { ReportLookContext, type ReportLook } from '@/contexts/ReportLookContext';
import { v2HouseholdReportAtRunQuery } from '@/hooks/useV2Reports';
import {
  OUTPUT_CARD_TITLES,
  outputCardTitle,
  type CardChart,
  type CardHousehold,
  type OutputCardKey,
} from '@/libs/flagship/outputCards';
import type { RootState } from '@/store';

type PublishedReportItem = components['schemas']['PublishedReportItem'];

export interface PublishedReportCardProperties {
  /** The card's key: one that `drawsCard` allows on this report's page. */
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
  household = null,
  chart = null,
}: PublishedReportCardProperties) {
  const variables = useSelector((state: RootState) => state.metadata.variables);
  // The other cards draw their own titles.
  const title =
    household || chart
      ? outputCardTitle({ output: cardKey, household, chart }, report, variables)
      : undefined;
  const look = useMemo<ReportLook>(
    () => ({
      look: 'article',
      caption: caption ? <ArticleInlineMarkdown markdown={caption} /> : undefined,
      title,
    }),
    [caption, title]
  );
  let card: ReactNode = null;
  if (household) {
    card = (
      <LinkedHouseholdCard
        cardKey={cardKey}
        countryId={countryId}
        household={household}
        baselineName={baselineName}
        chart={chart}
      />
    );
  } else if (report.kind === 'household') {
    const HouseholdCard = householdOutputCards[cardKey];
    card = HouseholdCard && (
      <HouseholdCard
        countryId={countryId}
        report={report}
        baselineName={baselineName}
        chart={chart}
      />
    );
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
  return (
    <ReportLookContext.Provider value={look}>
      {chart ? (
        // Its title names the amount by its label, so it waits for the labels.
        <V3VariablesGate label="Loading the chart">{card}</V3VariablesGate>
      ) : (
        card
      )}
    </ReportLookContext.Provider>
  );
}

/**
 * A card about one of a society-wide report's households: the household's own
 * report is read, at the run that the page names, and drawn as a published
 * household report's card is.
 */
function LinkedHouseholdCard({
  cardKey,
  countryId,
  household,
  baselineName,
  chart,
}: Pick<PublishedReportCardProperties, 'cardKey' | 'countryId' | 'baselineName' | 'chart'> & {
  household: CardHousehold;
}) {
  const {
    data: report,
    error,
    refetch,
  } = useQuery(v2HouseholdReportAtRunQuery(countryId, household.report_id, household.run_id));
  const HouseholdCard = householdOutputCards[cardKey];
  if (!HouseholdCard) {
    return null;
  }
  if (report) {
    return (
      <HouseholdCard
        countryId={countryId}
        report={report}
        baselineName={baselineName}
        chart={chart}
      />
    );
  }
  return (
    <ReportFigure title={OUTPUT_CARD_TITLES[cardKey]}>
      {error ? (
        <HouseholdReadError error={error} onRetry={() => refetch()} />
      ) : (
        <LoadingStatus>Reading the household</LoadingStatus>
      )}
    </ReportFigure>
  );
}
