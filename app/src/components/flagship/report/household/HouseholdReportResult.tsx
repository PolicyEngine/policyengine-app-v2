import { useContext } from 'react';
import HouseholdNetIncomeResult from '@/components/flagship/household/HouseholdNetIncomeResult';
import type { HouseholdBreakdownSource } from '@/components/flagship/report/household/HouseholdBreakdowns';
import HouseholdImpactResult from '@/components/flagship/report/household/HouseholdImpactResult';
import { householdResultCardStyle } from '@/components/flagship/report/household/householdResultParts';
import { ReportFigure } from '@/components/flagship/report/ReportChartCard';
import { Title } from '@/components/ui';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { spacing } from '@/designTokens';
import type { CountryId } from '@/libs/countries';
import type { FlagshipHouseholdRun } from '@/libs/flagship/householdRun';

/**
 * A household report's result: the change in the household's net income
 * with a reform, or its net income under the one policy the report runs.
 */
export default function HouseholdReportResult({
  run,
  countryId,
  summary,
  runsReform,
  breakdowns,
}: {
  run: FlagshipHouseholdRun;
  countryId: CountryId;
  /** Who the result is for, e.g. "Married · 2 children · California · 2026". */
  summary: string;
  runsReform: boolean;
  /** What the breakdowns read; without it, only the result's summary shows. */
  breakdowns?: HouseholdBreakdownSource;
}) {
  const { look } = useContext(ReportLookContext);
  if (!runsReform) {
    return (
      <HouseholdNetIncomeResult
        netIncome={run.netIncome.baseline}
        countryId={countryId}
        summary={summary}
        breakdowns={breakdowns}
      />
    );
  }
  const impact = (
    <HouseholdImpactResult
      impact={run}
      countryId={countryId}
      summary={summary}
      breakdowns={breakdowns}
    />
  );
  if (look === 'article') {
    return <ReportFigure title="Household impact">{impact}</ReportFigure>;
  }
  return (
    <div style={{ ...householdResultCardStyle, gap: spacing.xs, minWidth: 0 }}>
      <Title order={3} style={{ margin: 0 }}>
        Household impact
      </Title>
      {impact}
    </div>
  );
}
