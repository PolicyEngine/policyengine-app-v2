import { Household } from '@/models/Household';
import type { AppHouseholdInputGroup, AppHouseholdInputPerson } from '@/models/household/appTypes';
import { isRecord, isYearValueMap } from '@/models/household/utils';
import type { ReportBuilderState } from '../types';

/** What the year checks read of a household: its year and its inputs. */
export type HouseholdYearAndInputs = Pick<Household, 'year' | 'householdData'>;

/** The key of a value that holds for every period. */
const ETERNITY = 'ETERNITY';
/** A month's key in a value set by month: "2026-01". */
const MONTH_KEY = /^\d{4}-\d{2}$/;

function inputCollections(household: HouseholdYearAndInputs) {
  return Object.values(household.householdData) as Array<
    Record<string, AppHouseholdInputPerson | AppHouseholdInputGroup> | undefined
  >;
}

/** Every value of every person and group, a group's list of members included. */
function inputValues(household: HouseholdYearAndInputs): unknown[] {
  return inputCollections(household).flatMap((entities) =>
    Object.values(entities ?? {}).flatMap((entity) => Object.values(entity))
  );
}

export function householdInputYears(household: HouseholdYearAndInputs): string[] {
  const periods = new Set<string>();
  for (const value of inputValues(household)) {
    if (isYearValueMap(value)) {
      Object.keys(value).forEach((period) => periods.add(period));
    }
  }
  return [...periods];
}

export function householdMatchesReportYear(
  household: HouseholdYearAndInputs,
  year: string
): boolean {
  return (
    household.year === Number(year) &&
    householdInputYears(household).every((period) => period === year)
  );
}

/**
 * Whether a value stops a copy into another year: it is an object, but
 * neither a value by four-digit year (`isYearValueMap`) nor one keyed only
 * by `ETERNITY`, so a copy would leave it in the old year.
 */
function isSetByAnotherPeriod(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value) || isYearValueMap(value)) {
    return false;
  }
  const keys = Object.keys(value);
  return !(keys.length === 1 && keys[0] === ETERNITY);
}

function isSetByMonth(value: Record<string, unknown>): boolean {
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every((key) => MONTH_KEY.test(key));
}

/**
 * Why a household can't be copied into the year, as the saved-household
 * picker shows it; null when it needs no copy (`householdMatchesReportYear`)
 * or API v1 can copy it.
 *
 * Mirrors the refusals of API v1's copy into a year,
 * `copy_household_into_year` in
 * `policyengine_api/services/v2/user_report_households/transformations.py`
 * (PolicyEngine/policyengine-api): inputs for more than one year, or a
 * value set by a period other than a year or `ETERNITY`, such as by month.
 * Unlike `copyHouseholdToYear`, it accepts a household without an age for
 * "you", as API v1 does.
 *
 * The household model refuses every value that is an object but not a value
 * by four-digit year, `ETERNITY` ones included (`normalizeHouseholdFieldValue`
 * throws), so a saved household holding one fails to load: the picker lists
 * it as one that cannot be opened, and it never reaches this check. The
 * period checks keep this check in step with API v1. It takes a household's
 * year and inputs, not the model, so that they can be tested.
 */
export function householdCopyRefusal(
  household: HouseholdYearAndInputs,
  year: string
): string | null {
  if (householdMatchesReportYear(household, year)) {
    return null;
  }
  if (householdInputYears(household).length > 1) {
    return `Has inputs for more than one year, so it can't be copied into ${year}`;
  }
  const refusedValues = inputValues(household).filter(isSetByAnotherPeriod);
  if (refusedValues.length === 0) {
    return null;
  }
  return refusedValues.every(isSetByMonth)
    ? `Has a value set by month, so it can't be copied into ${year}`
    : `Has a value set by a period other than a year, so it can't be copied into ${year}`;
}

/** Copy a single annual snapshot into a new draft, without aging or uprating. */
export function copyHouseholdToYear(household: Household, year: string): Household {
  if (!/^\d{4}$/.test(year)) {
    throw new Error('Choose a four-digit report year.');
  }
  const data = household.householdData;
  const collections = Object.values(data) as Array<
    Record<string, AppHouseholdInputPerson | AppHouseholdInputGroup> | undefined
  >;
  const periods = new Set(householdInputYears(household));
  if (periods.size > 1) {
    throw new Error(
      'This household contains inputs for multiple years. Edit its dated inputs explicitly or create a household for the selected year; changing the report year cannot choose which values to copy.'
    );
  }
  if ((periods.size === 0 || periods.has(year)) && household.year === Number(year)) {
    return household;
  }
  // The current household calculation API determines its period from this input.
  // Do not rename people or invent an age to make that inference succeed.
  if (data.people.you?.age === undefined || data.people.you.age === null) {
    throw new Error(
      'This household structure does not identify a calculation year supported by this editor. Re-create the household for the selected year in the household builder before running it.'
    );
  }
  for (const entities of collections) {
    for (const entity of Object.values(entities ?? {})) {
      for (const [variable, value] of Object.entries(entity)) {
        if (isYearValueMap(value)) {
          entity[variable] = { [year]: Object.values(value)[0] };
        }
      }
    }
  }
  return Household.fromAppInput({
    ...household.toJSON(),
    id: `draft-household-${crypto.randomUUID()}`,
    year: Number(year),
    householdData: data,
  });
}

/** Change only this report draft; saved inputs and policy date ranges retain ownership. */
export function changeReportYear(state: ReportBuilderState, year: string): ReportBuilderState {
  if (!/^\d{4}$/.test(year)) {
    throw new Error('Choose a four-digit report year.');
  }
  const copies: Array<{ original: Household; draft: Household }> = [];
  const simulations = state.simulations.map((simulation, index) => {
    const household = simulation.population.household;
    if (!household) {
      return simulation;
    }
    let draft = copies.find(({ original }) => original.isEqual(household))?.draft;
    if (!draft) {
      try {
        draft = copyHouseholdToYear(household, year);
      } catch (error) {
        throw new Error(
          `${index === 0 ? 'Baseline' : 'Reform'} household: ${error instanceof Error ? error.message : 'Unable to change input year.'}`
        );
      }
      copies.push({ original: household, draft });
    }
    if (draft === household) {
      return simulation;
    }
    return {
      ...simulation,
      id: undefined,
      status: 'pending' as const,
      output: null,
      population: { ...simulation.population, household: draft, householdNeedsCreation: true },
    };
  });
  return { ...state, year, simulations };
}
