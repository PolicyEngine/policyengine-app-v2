import { describe, expect, test } from 'vitest';
import counties from '@/data/usCounties/counties_2020.json';
import stateFips from '@/data/usCounties/state_fips_2020.json';
import { countyChoices, isCountyInState, loadUSCounties, US_STATE_NAMES } from '@/libs/usCounties';
import {
  CALIFORNIA_COUNTY_COUNT,
  COUNTIES_IN_MODEL_STATES,
  FIRST_COUNTY_WITHOUT_STATE,
  LOS_ANGELES_COUNTY,
  MODEL_STATE_COUNT,
  NEW_YORK_COUNTY,
  US_COUNTY_COUNT,
  US_STATE_CODE_COUNT,
} from '@/tests/fixtures/spm/spmMocks';

describe('US county lists', () => {
  test('given the county files then every county is in its state, once, under a five-digit code', () => {
    // Given
    const byState: Record<string, string[][]> = counties;
    const prefixes = stateFips as Record<string, string>;
    const everyCode = Object.values(byState).flatMap((list) => list.map(([fips]) => fips));

    // Then
    expect(everyCode).toHaveLength(US_COUNTY_COUNT);
    expect(new Set(everyCode).size).toBe(US_COUNTY_COUNT);
    expect(Object.keys(byState).sort()).toEqual(Object.keys(prefixes).sort());
    expect(Object.keys(byState)).toHaveLength(US_STATE_CODE_COUNT);
    for (const [state, list] of Object.entries(byState)) {
      for (const [fips, name] of list) {
        expect(fips).toMatch(/^\d{5}$/);
        expect(fips.startsWith(prefixes[state])).toBe(true);
        expect(name.trim()).not.toBe('');
      }
    }
  });

  test("given the county files then every state code the model's State input offers has its full name", () => {
    // Then
    expect(Object.keys(counties).filter((state) => !US_STATE_NAMES[state])).toEqual(['AS', 'UM']);
    expect(Object.keys(US_STATE_NAMES)).toHaveLength(MODEL_STATE_COUNT);
    expect(US_STATE_NAMES[LOS_ANGELES_COUNTY.state]).toBe('California');
  });

  test("given a state then its counties come by name, in alphabetical order, with each one's code", async () => {
    // When
    const california = countyChoices(await loadUSCounties(), LOS_ANGELES_COUNTY.state);

    // Then
    expect(california).toHaveLength(CALIFORNIA_COUNTY_COUNT);
    expect(california).toContainEqual({
      fips: LOS_ANGELES_COUNTY.fips,
      name: LOS_ANGELES_COUNTY.name,
      state: LOS_ANGELES_COUNTY.state,
      label: LOS_ANGELES_COUNTY.name,
    });
    const names = california.map((county) => county.name);
    expect(names).toEqual([...names].sort((left, right) => left.localeCompare(right)));
  });

  test("given no state then every county in a state the model offers is listed, in order of its state's full name, and named with it", async () => {
    // When
    const everyCounty = countyChoices(await loadUSCounties(), null);

    // Then
    expect(everyCounty).toHaveLength(COUNTIES_IN_MODEL_STATES);
    expect(everyCounty[0].label).toBe(FIRST_COUNTY_WITHOUT_STATE);
    expect(everyCounty).toContainEqual({
      fips: LOS_ANGELES_COUNTY.fips,
      name: LOS_ANGELES_COUNTY.name,
      state: LOS_ANGELES_COUNTY.state,
      label: LOS_ANGELES_COUNTY.withState,
    });
    const stateNames = everyCounty.map((county) => US_STATE_NAMES[county.state]);
    expect(stateNames).toEqual([...stateNames].sort((left, right) => left.localeCompare(right)));
  });

  test('given a code with no counties then the list is empty', async () => {
    // Then
    expect(countyChoices(await loadUSCounties(), 'XX')).toEqual([]);
  });

  test('given the lists asked for twice then they load once', () => {
    // Then
    expect(loadUSCounties()).toBe(loadUSCounties());
  });

  test('given a county code then it is in the state whose code it starts with, and only that one', () => {
    // Then
    expect(isCountyInState(LOS_ANGELES_COUNTY.fips, LOS_ANGELES_COUNTY.state)).toBe(true);
    expect(isCountyInState(NEW_YORK_COUNTY.fips, NEW_YORK_COUNTY.state)).toBe(true);
    expect(isCountyInState(LOS_ANGELES_COUNTY.fips, NEW_YORK_COUNTY.state)).toBe(false);
    expect(isCountyInState(LOS_ANGELES_COUNTY.fips, null)).toBe(false);
    expect(isCountyInState('6037', LOS_ANGELES_COUNTY.state)).toBe(false);
    expect(isCountyInState('', LOS_ANGELES_COUNTY.state)).toBe(false);
  });
});
