import { useContext } from 'react';
import { IconReceipt2, IconUsers } from '@tabler/icons-react';
import HouseholdChangesTable from '@/components/flagship/report/household/HouseholdChangesTable';
import HouseholdImpactResult from '@/components/flagship/report/household/HouseholdImpactResult';
import { householdMetrics } from '@/components/flagship/report/household/householdMetrics';
import ReportCard from '@/components/flagship/report/ReportCard';
import { ReportFigure } from '@/components/flagship/report/ReportChartCard';
import ReportSectionCard from '@/components/flagship/report/ReportSectionCard';
import ReportHeadlineNumbers from '@/components/flagship/ReportHeadlineNumbers';
import { Stack, Text } from '@/components/ui';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { colors, spacing, typography } from '@/designTokens';
import type { CountryId } from '@/libs/countries';
import type { FlagshipHouseholdRun } from '@/libs/flagship/householdRun';

/**
 * A household report's result, as a society-wide report's Overview shows
 * its own: a card of headline numbers that opens the net income tab, then,
 * with a reform, the amounts it changes. On a published report's page it is
 * one figure, which also says who the household is, as that page has no
 * cover of this report's own. In a link's picture, the largest of the
 * amounts it changes take the place of all of them.
 */
export default function HouseholdReportResult({
  run,
  countryId,
  summary,
  runsReform,
  onOpenNetIncome,
}: {
  run: FlagshipHouseholdRun;
  countryId: CountryId;
  /** Who the result is for, e.g. "Married · 2 children · California · 2026". */
  summary: string;
  runsReform: boolean;
  /** Opens the page's "Net income" tab; a published report has none. */
  onOpenNetIncome?: () => void;
}) {
  const { look } = useContext(ReportLookContext);
  const title = runsReform ? 'Household impact' : 'Household net income';
  const numbers = (
    <ReportHeadlineNumbers metrics={householdMetrics(run.netIncome, countryId, { runsReform })} />
  );
  const changes = runsReform && <HouseholdChangesTable impact={run} countryId={countryId} />;
  if (look === 'picture') {
    return (
      <ReportFigure title={title}>
        <HouseholdImpactResult impact={run} countryId={countryId} summary={summary} />
      </ReportFigure>
    );
  }
  if (look === 'article') {
    return (
      <ReportFigure title={title}>
        <Stack style={{ gap: spacing.lg }}>
          <Text
            style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}
          >
            {summary}
          </Text>
          {numbers}
          {changes}
        </Stack>
      </ReportFigure>
    );
  }
  return (
    <>
      <ReportSectionCard
        title={title}
        icon={IconUsers}
        action="Explore net income"
        lead
        share={{ card: 'household_result', positions: ['summary'] }}
        onOpen={() => onOpenNetIncome?.()}
      >
        {numbers}
      </ReportSectionCard>
      {changes && (
        <ReportCard title="What changes" icon={IconReceipt2}>
          {changes}
        </ReportCard>
      )}
    </>
  );
}
