import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';

export const MISSING_RESULT_MESSAGE = 'The report finished without a result.';

function isComparison(value: { baseline: number; reform: number } | undefined): boolean {
  return Number.isFinite(value?.baseline) && Number.isFinite(value?.reform);
}

function isDecileMap(value: unknown): boolean {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.values(value).every(Number.isFinite)
  );
}

/** Check the headline and chart inputs shared by US and UK reports. Geography is optional. */
export function isValidSocietyWideOutput(value: unknown): value is SocietyWideReportOutput {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const { budget, intra_decile, poverty, inequality, decile } =
    value as Partial<SocietyWideReportOutput>;
  const shares = intra_decile?.all;
  return (
    Number.isFinite(budget?.budgetary_impact) &&
    Number.isFinite(budget?.benefit_spending_impact) &&
    Number.isFinite(budget?.tax_revenue_impact) &&
    Number.isFinite(budget?.state_tax_revenue_impact) &&
    Number.isFinite(budget?.households) &&
    Number.isFinite(shares?.['Gain less than 5%']) &&
    Number.isFinite(shares?.['Gain more than 5%']) &&
    Number.isFinite(shares?.['Lose less than 5%']) &&
    Number.isFinite(shares?.['Lose more than 5%']) &&
    Number.isFinite(shares?.['No change']) &&
    isDecileMap(decile?.average) &&
    isDecileMap(decile?.relative) &&
    isComparison(inequality?.gini) &&
    isComparison(inequality?.top_10_pct_share) &&
    isComparison(inequality?.top_1_pct_share) &&
    [poverty?.poverty, poverty?.deep_poverty].every(
      (group) =>
        isComparison(group?.all) &&
        isComparison(group?.child) &&
        isComparison(group?.adult) &&
        isComparison(group?.senior)
    )
  );
}
