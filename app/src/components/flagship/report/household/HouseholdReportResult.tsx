import { useContext } from 'react';
import { IconReceipt2, IconUsers } from '@tabler/icons-react';
import HouseholdChangesTable from '@/components/flagship/report/household/HouseholdChangesTable';
import HouseholdHeadline from '@/components/flagship/report/household/HouseholdHeadline';
import HouseholdImpactResult from '@/components/flagship/report/household/HouseholdImpactResult';
import { householdMetrics } from '@/components/flagship/report/household/householdMetrics';
import ReportCard from '@/components/flagship/report/ReportCard';
import { ReportFigure } from '@/components/flagship/report/ReportChartCard';
import ReportSectionCard from '@/components/flagship/report/ReportSectionCard';
import ReportHeadlineNumbers from '@/components/flagship/ReportHeadlineNumbers';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import type { CountryId } from '@/libs/countries';
import type { FlagshipHouseholdRun } from '@/libs/flagship/householdRun';

/**
 * A household report's result, as a society-wide report's Overview shows
 * its own: a card of headline numbers that opens the net income tab, then,
 * with a reform, the amounts it changes. On a published report's page it is
 * the headline alone (`HouseholdHeadline`), as the amounts that change are a
 * card of their own there. In a link's picture, the largest of the amounts it
 * changes take the place of all of them.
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
  const metrics = householdMetrics(run.netIncome, countryId, { runsReform });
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
        <HouseholdHeadline
          summary={summary}
          metrics={metrics}
          change={runsReform ? run.netIncome.change : 0}
        />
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
        <ReportHeadlineNumbers metrics={metrics} />
      </ReportSectionCard>
      {runsReform && (
        <ReportCard title="What changes" icon={IconReceipt2}>
          <HouseholdChangesTable impact={run} countryId={countryId} />
        </ReportCard>
      )}
    </>
  );
}
