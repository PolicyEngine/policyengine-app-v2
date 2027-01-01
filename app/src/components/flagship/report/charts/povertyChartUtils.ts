/**
 * Shared utilities for poverty impact chart titles and CSV exports.
 */

import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import type { PovertyMeasure } from '@/libs/flagship/povertyMeasures';
import type { CsvCell, CsvData } from '@/utils/chartUtils';

type PovertyRate = { baseline: number; reform: number };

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
