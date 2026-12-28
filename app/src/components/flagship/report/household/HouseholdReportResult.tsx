import { useContext, type ComponentProps } from 'react';
import HouseholdNetIncomeResult from '@/components/flagship/household/HouseholdNetIncomeResult';
import type { HouseholdBreakdownSource } from '@/components/flagship/report/household/HouseholdBreakdowns';
import HouseholdImpactResult from '@/components/flagship/report/household/HouseholdImpactResult';
import { householdResultCardStyle } from '@/components/flagship/report/household/householdResultParts';
import {
  HouseholdResultSwitchesProvider,
  ShareHouseholdResult,
} from '@/components/flagship/report/household/householdResultSwitches';
import { ReportFigure } from '@/components/flagship/report/ReportChartCard';
import { Group, Title } from '@/components/ui';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { useSharedChart } from '@/contexts/SharedChartContext';
import { spacing } from '@/designTokens';
import type { CountryId } from '@/libs/countries';
import type { FlagshipHouseholdRun } from '@/libs/flagship/householdRun';

/**
 * A household report's result: the change in the household's net income
 * with a reform, or its net income under the one policy the report runs. Its
 * "Share" posts the output that is open, with its switches where they are.
 */
export default function HouseholdReportResult(props: ComponentProps<typeof ReportResult>) {
  const { householdId, baselinePolicyId, reformPolicyId } = props.breakdowns ?? {};
  return (
    <HouseholdResultSwitchesProvider
      // A picked variable belongs to one household under one pair of policies.
      key={`${householdId} ${baselinePolicyId} ${reformPolicyId}`}
      usualView={props.runsReform ? 'summary' : 'net-income'}
    >
      <ReportResult {...props} />
    </HouseholdResultSwitchesProvider>
  );
}

function ReportResult({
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
  const { ref: linkedCardRef } = useSharedChart('household_result');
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
  if (look !== 'app') {
    return <ReportFigure title="Household impact">{impact}</ReportFigure>;
  }
  return (
    <div ref={linkedCardRef} style={{ ...householdResultCardStyle, gap: spacing.xs, minWidth: 0 }}>
      <Group justify="space-between" align="center" wrap="nowrap">
        <Title order={3} style={{ margin: 0 }}>
          Household impact
        </Title>
        <ShareHouseholdResult />
      </Group>
      {impact}
    </div>
  );
}
