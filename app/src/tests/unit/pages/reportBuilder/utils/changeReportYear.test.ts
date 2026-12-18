import { describe, expect, test } from 'vitest';
import { Household } from '@/models/Household';
import {
  copyHouseholdToYear,
  householdCopyRefusal,
  householdSetUpYear,
} from '@/pages/reportBuilder/utils/changeReportYear';
import {
  annualYearCopyData,
  COPY_REFUSAL_REASONS,
  mixedYearCopyHousehold,
  scalarYearCopyHousehold,
  ukYearCopyHousehold,
  YEAR_COPY_MEMBERS,
  YEAR_COPY_SOURCE,
  YEAR_COPY_SPM,
  YEAR_COPY_TARGET,
  yearCopyHousehold,
  yearCopyHouseholdWithoutYearAnchor,
} from '@/tests/fixtures/pages/reportBuilder/changeReportYearMocks';

describe('copyHouseholdToYear', () => {
  test('given an annual household then copies every input group with exact values and preserved explicit SPM settings', () => {
    const original = yearCopyHousehold();
    const originalSnapshot = original.toJSON();
    const copied = copyHouseholdToYear(original, YEAR_COPY_TARGET);

    expect(copied.id).not.toBe(original.id);
    expect(copied.year).toBe(Number(YEAR_COPY_TARGET));
    expect(copied.countryId).toBe(original.countryId);
    expect(copied.label).toBe(original.label);
    expect(copied.householdData).toEqual(annualYearCopyData(YEAR_COPY_TARGET));
    expect(copied.spm).toEqual(YEAR_COPY_SPM);
    const payload = copied.toV1CreationPayload();
    expect(payload.spm).toEqual(YEAR_COPY_SPM);
    expect(payload.data.people.you.age).toEqual({ [YEAR_COPY_TARGET]: 40 });
    expect(payload.data.people.you.employment_income).toEqual({ [YEAR_COPY_TARGET]: 50000 });
    expect(payload.data.people.you.birth_date).toEqual({ [YEAR_COPY_TARGET]: '1986-04-12' });
    expect(payload.data.households?.['home 06037'].county_fips).toEqual({
      [YEAR_COPY_TARGET]: '06037',
    });
    expect(payload.data.households?.['home 06037'].rent).toEqual({ [YEAR_COPY_TARGET]: 12000 });
    for (const groups of [
      payload.data.households,
      payload.data.families,
      payload.data.tax_units,
      payload.data.spm_units,
    ]) {
      expect(Object.values(groups!)[0].members).toEqual(YEAR_COPY_MEMBERS);
    }
    expect(payload.data.marital_units?.['your marital unit'].members).toEqual(['you']);
    expect(payload.data.marital_units?.["Sam's marital unit"].members).toEqual(['Sam false null']);
    expect(original.toJSON()).toEqual(originalSnapshot);
    expect(original.toV1CreationPayload().data.people.you.age).toEqual({ [YEAR_COPY_SOURCE]: 40 });
  });

  test('given UK benefit-unit inputs then copies their periods without changing membership or values', () => {
    const original = ukYearCopyHousehold();
    const copied = copyHouseholdToYear(original, YEAR_COPY_TARGET);
    expect(copied.toV1CreationPayload().data.benunits).toEqual({
      'benefit unit': { members: ['you'], benunit_income: { [YEAR_COPY_TARGET]: 35000 } },
    });
    expect(copied.spm).toBeUndefined();
    expect(original.toV1CreationPayload().data.benunits?.['benefit unit'].benunit_income).toEqual({
      [YEAR_COPY_SOURCE]: 35000,
    });
  });

  test('given scalar inputs then serializes their unchanged values in the selected year', () => {
    const original = scalarYearCopyHousehold(YEAR_COPY_SOURCE);
    const copied = copyHouseholdToYear(original, YEAR_COPY_TARGET);
    expect(copied.householdData).toEqual(original.householdData);
    expect(copied.toV1CreationPayload().data.people.you).toEqual({
      age: { [YEAR_COPY_TARGET]: 40 },
      employment_income: { [YEAR_COPY_TARGET]: 50000 },
    });
    expect(copied.toV1CreationPayload().data.households?.home.county_fips).toEqual({
      [YEAR_COPY_TARGET]: '06037',
    });
  });

  test.each(['dated', 'scalar'] as const)(
    'given %s inputs already owned by the selected year then reuses the saved household',
    (kind) => {
      const household =
        kind === 'dated'
          ? yearCopyHousehold(YEAR_COPY_TARGET)
          : scalarYearCopyHousehold(YEAR_COPY_TARGET);
      expect(copyHouseholdToYear(household, YEAR_COPY_TARGET)).toBe(household);
    }
  );
});

describe('householdSetUpYear', () => {
  test('given inputs by year for one year then it is set up for that year, whatever its default year', () => {
    const household = Household.fromAppInput({
      ...yearCopyHousehold(YEAR_COPY_SOURCE).toJSON(),
      year: Number(YEAR_COPY_TARGET),
    });

    expect(householdSetUpYear(household)).toBe(YEAR_COPY_SOURCE);
  });

  test('given no inputs by year then it is set up for its default year', () => {
    expect(householdSetUpYear(scalarYearCopyHousehold(YEAR_COPY_SOURCE))).toBe(YEAR_COPY_SOURCE);
  });
});

describe('householdCopyRefusal', () => {
  test('given a household set up for the year then nothing is refused', () => {
    expect(householdCopyRefusal(yearCopyHousehold(YEAR_COPY_TARGET), YEAR_COPY_TARGET)).toBeNull();
  });

  test('given a household of another year with inputs in one year then it can be copied', () => {
    expect(householdCopyRefusal(yearCopyHousehold(), YEAR_COPY_TARGET)).toBeNull();
  });

  test('given inputs for two years then it says it has inputs for more than one year', () => {
    expect(householdCopyRefusal(mixedYearCopyHousehold(), YEAR_COPY_TARGET)).toBe(
      COPY_REFUSAL_REASONS.MORE_THAN_ONE_YEAR(YEAR_COPY_TARGET)
    );
  });

  test('given a household with no dated inputs set up for another year then it can be copied', () => {
    expect(
      householdCopyRefusal(scalarYearCopyHousehold(YEAR_COPY_SOURCE), YEAR_COPY_TARGET)
    ).toBeNull();
  });

  test('given no age for "you" then it can still be copied, as API v2 copies it', () => {
    expect(
      householdCopyRefusal(yearCopyHouseholdWithoutYearAnchor('missing age'), YEAR_COPY_TARGET)
    ).toBeNull();
  });
});
