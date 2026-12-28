import { money } from '@/components/flagship/report/household/householdMoney';
import { relativeChangeText, type ReportMetric } from '@/components/flagship/ReportContents';
import type { CountryId } from '@/libs/countries';
import type { FlagshipHouseholdImpact } from '@/libs/flagship/householdRun';

/**
 * The headline numbers of a household's result, as `reportMetrics` gives a
 * society-wide report's: with a reform, the change in its annual net income,
 * what it comes to, and the change against the baseline; under one policy,
 * its annual net income.
 */
export function householdMetrics(
  netIncome: FlagshipHouseholdImpact['netIncome'],
  countryId: CountryId,
  { runsReform }: { runsReform: boolean }
): ReportMetric[] {
  if (!runsReform) {
    return [{ value: money(netIncome.baseline, countryId), label: 'Annual net income' }];
  }
  const change = Math.round(netIncome.change);
  return [
    {
      value: money(Math.abs(change), countryId),
      label:
        change > 0
          ? 'Annual net income gain'
          : change < 0
            ? 'Annual net income loss'
            : 'Annual net income change',
    },
    {
      value: money(netIncome.reform, countryId),
      label: 'Annual net income after the reform',
    },
    {
      value: relativeChangeText(
        change === 0 ? { baseline: netIncome.baseline, reform: netIncome.baseline } : netIncome
      ),
      label: 'Net income · relative change',
    },
  ];
}
