import type { V2HouseholdCalculationAxis } from '@/api/v2HouseholdCalculations';
import type { Household } from '@/models/Household';
import {
  addVariationAxesToPythonPackageHouseholdData,
  getPythonPackageHouseholdVariationMaxEarnings,
  PYTHON_PACKAGE_HOUSEHOLD_VARIATION_POINT_COUNT,
} from '@/models/household/pythonPackageCodec';
import type {
  PythonPackageHouseholdData,
  PythonPackageHouseholdVariationAxis,
  PythonPackageHouseholdWithAxes,
} from '@/models/household/pythonPackageTypes';
import { storedPersonNames } from '@/models/household/v2DocumentCodec';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';
import type { MetadataState } from '@/types/metadata';
import type { V2HouseholdDocument } from '@/types/v2Households';
import {
  getValueFromHouseholdCalculationOutput,
  householdHoldsVariable,
} from '@/utils/householdCalculationOutput';

export const HOUSEHOLD_VARIATION_POINT_COUNT = PYTHON_PACKAGE_HOUSEHOLD_VARIATION_POINT_COUNT;
export type HouseholdVariationAxis = PythonPackageHouseholdVariationAxis;

export function getHouseholdVariationMaxEarnings(currentEarnings: number): number {
  return getPythonPackageHouseholdVariationMaxEarnings(currentEarnings);
}

/** The earnings that a calculation varied: evenly spaced from `min` to `max`, both included. */
export type EarningsAxis = Pick<V2HouseholdCalculationAxis, 'min' | 'max' | 'count'>;

/**
 * Where a variation chart puts its points and the household itself. A stored
 * calculation says which earnings it varied (`axis`); one that the app has
 * just asked for has the axis that the app gives every variation.
 */
export function variationChartEarnings(currentEarnings: number, axis?: EarningsAxis | null) {
  const { min, max, count } = axis ?? {
    min: 0,
    max: getHouseholdVariationMaxEarnings(currentEarnings),
    count: HOUSEHOLD_VARIATION_POINT_COUNT,
  };
  return {
    maxEarnings: max,
    xValues: buildHouseholdVariationEarningsAxis(max, min, count),
    currentIndex: getHouseholdVariationIndexForEarnings(currentEarnings, max, min, count),
  };
}

export function buildHouseholdVariationEarningsAxis(
  maxEarnings: number,
  minEarnings = 0,
  pointCount = HOUSEHOLD_VARIATION_POINT_COUNT
): number[] {
  return Array.from(
    { length: pointCount },
    (_, index) => minEarnings + (index * (maxEarnings - minEarnings)) / (pointCount - 1)
  );
}

/**
 * The value a variation chart marks at the household's own earnings: the
 * household's own calculation's, when it holds the charted variable for the
 * year, else the variation's at the point nearest those earnings (none past
 * its last point). On API v2 the household's own calculation holds only the
 * variables the Household tab reads, so a variable picked on Varying
 * earnings is usually read from the variation.
 */
export function valueAtOwnEarnings(
  variableName: string,
  year: string,
  household: HouseholdCalculationOutput,
  variationValues: number[],
  pointIndex: number,
  metadata: MetadataState
): number | undefined {
  if (householdHoldsVariable(variableName, year, household, metadata)) {
    const ownValue = getValueFromHouseholdCalculationOutput(
      variableName,
      year,
      null,
      household,
      metadata
    );
    if (typeof ownValue === 'number') {
      return ownValue;
    }
  }
  return pointIndex < variationValues.length ? variationValues[pointIndex] : undefined;
}

export function getHouseholdVariationIndexForEarnings(
  currentEarnings: number,
  maxEarnings: number,
  minEarnings = 0,
  pointCount = HOUSEHOLD_VARIATION_POINT_COUNT
): number {
  if (maxEarnings <= minEarnings) {
    return 0;
  }

  const clampedEarnings = Math.max(minEarnings, Math.min(currentEarnings, maxEarnings));
  return Math.round(
    ((clampedEarnings - minEarnings) / (maxEarnings - minEarnings)) * (pointCount - 1)
  );
}

export function addHouseholdVariationAxesToPythonPackageData(
  householdInput: PythonPackageHouseholdData,
  year: string,
  personName?: string | null
): PythonPackageHouseholdWithAxes {
  return addVariationAxesToPythonPackageHouseholdData(householdInput, year, personName);
}

/**
 * Builds axes configuration for household variation calculations
 * Sets employment_income to null for the selected person and adds axes array
 *
 * @param household - Native household model
 * @param year - The year to vary employment income for
 * @param personName - Person whose earnings should vary
 * @returns Household data with axes configuration for calculate-full endpoint
 */
export function buildHouseholdVariationAxes(
  household: Household,
  year: string,
  personName?: string | null
): PythonPackageHouseholdWithAxes {
  return addHouseholdVariationAxesToPythonPackageData(
    household.toPythonPackage(),
    year,
    personName
  );
}

/**
 * One varied input of a v2 household calculation (`/v2/household-calculations`):
 * API v1's axis, with the period and the varied person's position
 * (`index`, among the stored household's people) always set.
 */
export type V2HouseholdVariationAxis = V2HouseholdCalculationAxis & {
  period: string;
  index: number;
};

/**
 * The earnings axis for a stored v2 household, as v1's variation varies
 * it: the person's employment income from zero to the variation's maximum
 * (twice their earnings, or the floor), across the variation's points.
 * The person is `personName` (the head), else "you", else the first
 * person; a v2 axis names them by their position among the stored people,
 * which is the order the calculation reads them in.
 */
export function v2EarningsVariationAxes(
  document: V2HouseholdDocument,
  year: string,
  personName?: string | null
): V2HouseholdVariationAxis[][] {
  const names = storedPersonNames(document);
  if (names.length === 0) {
    throw new Error('Household has no people defined');
  }
  const positionOf = (name: string | null | undefined) => (name ? names.indexOf(name) : -1);
  const index = [positionOf(personName), positionOf('you')].find((position) => position >= 0) ?? 0;
  const earnings = (document.people[index].values.employment_income ?? {}) as Record<
    string,
    unknown
  >;
  const currentEarnings = typeof earnings[year] === 'number' ? (earnings[year] as number) : 0;
  return [
    [
      {
        name: 'employment_income',
        period: year,
        min: 0,
        max: getHouseholdVariationMaxEarnings(currentEarnings),
        count: HOUSEHOLD_VARIATION_POINT_COUNT,
        index,
      },
    ],
  ];
}
