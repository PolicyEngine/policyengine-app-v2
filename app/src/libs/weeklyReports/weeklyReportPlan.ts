import type { ValuesList } from '@/types/subIngredients/valueInterval';

/** A report the weekly scheduled job submits. Placeholder until the job is built. */
export interface WeeklyReportDefinition {
  id: string;
  countryId: 'uk' | 'us';
  region: string | null;
  title: string;
  parameterPath: string;
  withLocalAreas: boolean;
}

export const WEEKLY_REPORTS: readonly WeeklyReportDefinition[] = [];

export function findWeeklyReport(_reportName: string): WeeklyReportDefinition {
  return {
    id: '',
    countryId: 'uk',
    region: null,
    title: '',
    parameterPath: '',
    withLocalAreas: false,
  };
}

export function reportWeekNumber(_date: Date): number {
  return 0;
}

export function weeklyReformValue(
  baselineValue: number,
  _date: Date,
  _manualRunNumber: number | null
): number {
  return baselineValue;
}

export function valueInForceOn(_values: ValuesList, _date: string): number {
  return Number.NaN;
}
