/**
 * Shared utilities for poverty impact chart titles and CSV exports.
 */

import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { POVERTY_AGE_GROUPS } from '@/components/flagship/report/charts/povertyAgeGroups';
import { relativeChange as rateChange } from '@/components/flagship/report/charts/relativeChange';
import type { PovertyMeasure } from '@/libs/flagship/povertyMeasures';
import type { CsvCell, CsvData } from '@/utils/chartUtils';

export type PovertyBreakdown = 'by-age' | 'by-gender' | 'by-race';
type PovertyRate = { baseline: number; reform: number };

/** One group's poverty rates and their change, reform / baseline − 1; null with no baseline rate. */
export interface PovertyChange extends PovertyRate {
  name: string;
  change: number | null;
}

const NO_RATE: PovertyRate = { baseline: 0, reform: 0 };

/**
 * Each group's poverty rates and change, named and ordered as the poverty
 * charts draw them: by age, the age groups; by gender, men, women and all;
 * by race, each group the output names, then all.
 */
export function povertyChanges(
  output: SocietyWideReportOutput,
  depth: PovertyMeasure,
  breakdown: PovertyBreakdown
): PovertyChange[] {
  const all = output.poverty[depth].all;
  let groups: Array<{ name: string; rate: PovertyRate }>;
  if (breakdown === 'by-age') {
    groups = POVERTY_AGE_GROUPS.map(({ key, label }) => ({
      name: label,
      rate: output.poverty[depth][key],
    }));
  } else if (breakdown === 'by-gender') {
    const gender = output.poverty_by_gender?.[depth];
    groups = [
      { name: 'Male', rate: gender?.male ?? NO_RATE },
      { name: 'Female', rate: gender?.female ?? NO_RATE },
      { name: 'All', rate: all },
    ];
  } else {
    const byRace = output.poverty_by_race as unknown as
      | Partial<Record<PovertyMeasure, Record<string, PovertyRate>>>
      | null
      | undefined;
    const race = byRace?.[depth] ?? {};
    groups = [
      ...Object.entries(race)
        .filter(([key]) => key !== 'all')
        .map(([key, rate]) => ({ name: key.charAt(0).toUpperCase() + key.slice(1), rate })),
      { name: 'All', rate: all },
    ];
  }
  return groups.map(({ name, rate }) => ({
    name,
    baseline: rate.baseline,
    reform: rate.reform,
    change: rateChange(rate.reform, rate.baseline),
  }));
}

function relativeChange(rate?: PovertyRate): CsvCell {
  if (!rate || rate.baseline === 0) {
    return null;
  }
  return rate.reform / rate.baseline - 1;
}

function povertyRow(label: string, rate?: PovertyRate): CsvCell[] {
  return [label, rate?.baseline, rate?.reform, relativeChange(rate)];
}

const AGE_GROUP_CSV_LABELS = {
  child: 'Children',
  adult: 'Working-age adults',
  senior: 'Seniors',
  all: 'All',
};

/** `labels` names the age groups; the default is the v2 report's names. */
export function getPovertyByAgeCsvRows(
  output: SocietyWideReportOutput,
  depth: PovertyMeasure = 'poverty',
  labels: Record<keyof typeof AGE_GROUP_CSV_LABELS, string> = AGE_GROUP_CSV_LABELS
): CsvData {
  const impact = output.poverty[depth];
  return [
    ['Age group', 'Baseline', 'Reform', 'Change'],
    povertyRow(labels.child, impact.child),
    povertyRow(labels.adult, impact.adult),
    povertyRow(labels.senior, impact.senior),
    povertyRow(labels.all, impact.all),
  ];
}

export function getPovertyByGenderCsvRows(
  output: SocietyWideReportOutput,
  depth: PovertyMeasure = 'poverty'
): CsvData {
  const genderImpact = output.poverty_by_gender?.[depth];
  const allImpact = output.poverty[depth];
  return [
    ['Sex', 'Baseline', 'Reform', 'Change'],
    povertyRow('Male', genderImpact?.male),
    povertyRow('Female', genderImpact?.female),
    povertyRow('All', allImpact.all),
  ];
}

export function getPovertyByRaceCsvRows(output: SocietyWideReportOutput): CsvData {
  const raceImpact = output.poverty_by_race?.poverty;
  const allImpact = output.poverty.poverty;
  return [
    ['Race', 'Baseline', 'Reform', 'Change'],
    povertyRow('White (non-Hispanic)', raceImpact?.white),
    povertyRow('Black (non-Hispanic)', raceImpact?.black),
    povertyRow('Hispanic', raceImpact?.hispanic),
    povertyRow('Other', raceImpact?.other),
    povertyRow('All', allImpact.all),
  ];
}
