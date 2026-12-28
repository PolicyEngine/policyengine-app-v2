/**
 * Shared utilities for distributional impact chart titles and CSV exports.
 */

import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { colors } from '@/designTokens/colors';
import type { CsvData } from '@/utils/chartUtils';

export const WINNERS_LOSERS_CATEGORIES = [
  'Gain more than 5%',
  'Gain less than 5%',
  'No change',
  'Lose less than 5%',
  'Lose more than 5%',
] as const;

export type DecileBreakdown = 'income' | 'wealth';
export type WinnersLosersCategory = (typeof WINNERS_LOSERS_CATEGORIES)[number];

/** Each group's color, where a chart's marks are large enough to see the palest. */
export const WINNERS_LOSERS_COLORS: Record<WinnersLosersCategory, string> = {
  'Gain more than 5%': colors.primary[700],
  'Gain less than 5%': colors.primary.alpha[60],
  'No change': colors.gray[200],
  'Lose less than 5%': colors.gray[400],
  'Lose more than 5%': colors.gray[600],
};

/** Each group's name in a legend or on hover. */
export const WINNERS_LOSERS_LABELS: Record<WinnersLosersCategory, string> = {
  'Gain more than 5%': 'Gain more than 5%',
  'Gain less than 5%': 'Gain less than 5%',
  'No change': 'No change',
  'Lose less than 5%': 'Loss less than 5%',
  'Lose more than 5%': 'Loss more than 5%',
};

function sortedDecileEntries(values: Record<string, number> | null | undefined) {
  return Object.entries(values ?? {}).sort(([left], [right]) => Number(left) - Number(right));
}

export function getDecileAverageCsvRows(
  output: SocietyWideReportOutput,
  breakdown: DecileBreakdown = 'income'
): CsvData {
  const deciles = breakdown === 'income' ? output.decile.average : output.wealth_decile?.average;
  const label = breakdown === 'income' ? 'Income decile' : 'Wealth decile';

  return [
    [label, 'Average change'],
    ...sortedDecileEntries(deciles).map(([key, value]) => [key, value]),
  ];
}

export function getDecileRelativeCsvRows(
  output: SocietyWideReportOutput,
  breakdown: DecileBreakdown = 'income'
): CsvData {
  const deciles = breakdown === 'income' ? output.decile.relative : output.wealth_decile?.relative;
  const label = breakdown === 'income' ? 'Income decile' : 'Wealth decile';

  return [
    [label, 'Relative change'],
    ...sortedDecileEntries(deciles).map(([key, value]) => [key, value]),
  ];
}

export function getWinnersLosersCsvRows(
  output: SocietyWideReportOutput,
  breakdown: DecileBreakdown = 'income'
): CsvData {
  const intraDecile =
    breakdown === 'income' ? output.intra_decile : (output.intra_wealth_decile ?? null);
  const deciles = (intraDecile?.deciles ?? {}) as Partial<Record<WinnersLosersCategory, number[]>>;
  const all = (intraDecile?.all ?? {}) as Partial<Record<WinnersLosersCategory, number>>;
  const label = breakdown === 'income' ? 'Income decile' : 'Wealth decile';
  const decileRows = Array.from({ length: 10 }, (_, index) => [
    String(index + 1),
    ...WINNERS_LOSERS_CATEGORIES.map((category) => deciles[category]?.[index]),
  ]);
  const allRow = ['All', ...WINNERS_LOSERS_CATEGORIES.map((category) => all[category])];

  return [[label, ...WINNERS_LOSERS_CATEGORIES], ...decileRows, allRow];
}
