/**
 * What a report calls its two poverty measures, by country. API results name
 * them `poverty` and `deep_poverty` in both countries: in the US they are the
 * poverty rate and the deep poverty rate; in the UK, relative and absolute
 * poverty before housing costs.
 *
 * The app's server reads these words too, for a shared chart's title, so this
 * module imports nothing that needs a browser.
 */

/** A poverty measure's name in API results. */
export type PovertyMeasure = 'poverty' | 'deep_poverty';

export interface PovertyMeasureWords {
  /** The measure's position on the poverty chart's switch. */
  label: string;
  /** The measure inside a sentence, as in "children in deep poverty" or "the deep poverty rate". */
  name: string;
  /** Titles of the value axis, longest first. */
  axisTitles: string[];
  /** Titles of the value axis on a report's card, longest first. */
  compactAxisTitles: string[];
  /** The note under the chart. */
  description: string;
}

const US_MEASURES: Record<PovertyMeasure, PovertyMeasureWords> = {
  poverty: {
    label: 'Regular poverty',
    name: 'poverty',
    axisTitles: ['Relative change in poverty rate', 'Poverty change (%)', 'Change (%)'],
    compactAxisTitles: ['Poverty change (%)', 'Change (%)'],
    description:
      'PolicyEngine reports the impact to the Supplemental Poverty Measure. The poverty rate is the population share in resource units with net income (after taxes and transfers) below their poverty threshold.',
  },
  deep_poverty: {
    label: 'Deep poverty',
    name: 'deep poverty',
    axisTitles: ['Relative change in deep poverty rate', 'Deep poverty change (%)', 'Change (%)'],
    compactAxisTitles: ['Deep poverty change (%)', 'Change (%)'],
    description:
      'PolicyEngine reports the impact to the Supplemental Poverty Measure. The deep poverty rate is the population share in resource units with net income (after taxes and transfers) below half their poverty threshold.',
  },
};

// The absolute line's reference year is the model's, and changed from 2010-11
// to 2024-25 in 2026, so a saved run can have either: the note names neither.
const UK_MEASURES: Record<PovertyMeasure, PovertyMeasureWords> = {
  poverty: {
    label: 'Relative poverty',
    name: 'relative poverty',
    axisTitles: ['Change in relative poverty rate (%)', 'Change (%)'],
    compactAxisTitles: ['Change in relative poverty (%)', 'Change (%)'],
    description:
      'PolicyEngine reports the impact to relative poverty before housing costs. The relative poverty rate is the population share in households with net income (after taxes and transfers, adjusted for household size) below 60% of the median in the same year.',
  },
  deep_poverty: {
    label: 'Absolute poverty',
    name: 'absolute poverty',
    axisTitles: ['Change in absolute poverty rate (%)', 'Change (%)'],
    compactAxisTitles: ['Change in absolute poverty (%)', 'Change (%)'],
    description:
      'PolicyEngine reports the impact to absolute poverty before housing costs. The absolute poverty rate is the population share in households with net income (after taxes and transfers, adjusted for household size) below 60% of the median in a fixed reference year, held constant in real terms.',
  },
};

/** The country's words for the measure. */
export function povertyMeasureWords(
  countryId: string,
  measure: PovertyMeasure
): PovertyMeasureWords {
  return (countryId === 'uk' ? UK_MEASURES : US_MEASURES)[measure];
}

/** What the figures that stand alone, outside the poverty chart, say of the measure sent as `poverty`. */
export interface PovertyFigureWords {
  /** The label of the overview's figure, the change in the child poverty rate. */
  childHeadline: string;
  /** The names of the rows of a report over several years. */
  everyone: string;
  children: string;
  /** What those rows' figures mean, under their names. */
  rowNote: string;
  /** The same for the table's other rates, so that it calls a change by one name. */
  changeNote: string;
}

const US_FIGURES: PovertyFigureWords = {
  childHeadline: 'Child poverty · relative change',
  everyone: 'Poverty',
  children: 'Child poverty',
  rowNote: 'relative change',
  changeNote: 'relative change',
};

// "Percentage change", because "relative" is the measure's name here.
const UK_FIGURES: PovertyFigureWords = {
  childHeadline: 'Child poverty (relative, before housing costs) · percentage change',
  everyone: 'Relative poverty',
  children: 'Relative child poverty',
  rowNote: 'before housing costs · percentage change',
  changeNote: 'percentage change',
};

/** The country's words for poverty figures outside the poverty chart. */
export function povertyFigureWords(countryId: string): PovertyFigureWords {
  return countryId === 'uk' ? UK_FIGURES : US_FIGURES;
}

/** The name of a poverty chart's downloaded file, without its ending, such as "deep-poverty-impact-by-age". */
export function povertyImpactFilename(
  countryId: string,
  measure: PovertyMeasure,
  breakdown: string
): string {
  const { name } = povertyMeasureWords(countryId, measure);
  return `${name.replaceAll(' ', '-')}-impact-${breakdown}`;
}
