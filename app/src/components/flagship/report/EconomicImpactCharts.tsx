import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import {
  BudgetaryImpactChart,
  BudgetByProgrammeChart,
  IncomeChangeByDecileChart,
  IncomeChangeByWealthDecileChart,
  InequalityImpactChart,
  PovertyImpactChart,
  WinnersAndLosersByWealthDecileChart,
  WinnersAndLosersChart,
} from '@/components/flagship/report/economyOutputCards';
import { Stack } from '@/components/ui';
import { spacing } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';

/**
 * Economic impact charts for the flagship report: an always-open grid of
 * chart cards, each expandable into a full-detail dialog.
 */
export default function EconomicImpactCharts({ output }: { output: SocietyWideReportOutput }) {
  // The UK's results also break the budget down by program and rank households by wealth.
  const isUK = useCurrentCountry() === 'uk';
  return (
    <Stack gap="lg">
      <div
        style={{
          display: 'grid',
          // Each group has two charts; prevent empty extra columns on wide screens.
          gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, max(370px, calc((100% - ${spacing.lg}) / 2))), 1fr))`,
          gap: spacing.lg,
        }}
      >
        <BudgetaryImpactChart output={output} fullWidth />
        {isUK && <BudgetByProgrammeChart output={output} fullWidth />}
        <IncomeChangeByDecileChart output={output} />
        <WinnersAndLosersChart output={output} />
        <PovertyImpactChart output={output} />
        <InequalityImpactChart output={output} />
        {isUK && <IncomeChangeByWealthDecileChart output={output} />}
        {isUK && <WinnersAndLosersByWealthDecileChart output={output} />}
      </div>
    </Stack>
  );
}
