import type { PublishedReportCardProperties } from '@/components/flagship/publishedReport/PublishedReportCard';

/**
 * Imports nothing of the app's, so that a test's mock of PublishedReportCard
 * can load it while the page that draws the card is still loading.
 */

/** Stands for a card in the preview: what the page asks the real one to draw. */
export function CardStandIn({
  cardKey,
  fullWidth,
  caption,
  report,
  version,
  baselineName,
  household,
  chart,
}: PublishedReportCardProperties) {
  return (
    <div
      role="figure"
      aria-label={cardKey}
      data-full-width={fullWidth}
      data-run={report.run?.id}
      data-version={version.run_id}
      data-label={report.label ?? ''}
      data-description={report.description ?? ''}
      data-baseline={baselineName ?? ''}
      data-household-run={household?.run_id}
      data-charted={chart?.variable}
    >
      {caption}
    </div>
  );
}
