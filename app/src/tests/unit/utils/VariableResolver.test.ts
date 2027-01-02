import { describe, expect, it, vi } from 'vitest';
import { copyHouseholdToYear, householdCopyRefusal } from '@/libs/flagship/copyHouseholdToYear';
import { Household } from '@/models/Household';
import type { AppHouseholdInputEnvelope } from '@/models/household/appTypes';
import {
  addVariable,
  getValue,
  removeVariableFromEntity,
  setValue,
} from '@/utils/VariableResolver';

const TEST_METADATA = {
  variables: {
    state_name: {
      name: 'state_name',
      label: 'State name',
      entity: 'household',
      valueType: 'str',
      defaultValue: '',
      isInputVariable: true,
      hidden_input: false,
      moduleName: 'household',
    },
    taxable_income: {
      name: 'taxable_income',
      label: 'Taxable income',
      entity: 'tax_unit',
      valueType: 'float',
      defaultValue: 0,
      isInputVariable: true,
      hidden_input: false,
      moduleName: 'tax_unit',
    },
    employment_income: {
      name: 'employment_income',
      label: 'Employment income',
      entity: 'person',
      valueType: 'float',
      defaultValue: 0,
      isInputVariable: true,
      hidden_input: false,
      moduleName: 'person',
    },
  },
  entities: {
    person: {
      plural: 'people',
      label: 'Person',
      is_person: true,
    },
    household: {
      plural: 'households',
      label: 'Household',
      is_person: false,
    },
    tax_unit: {
      plural: 'tax_units',
      label: 'Tax Unit',
      is_person: false,
    },
  },
};

function createNonDefaultGroupHousehold(): Household {
  const household: AppHouseholdInputEnvelope = {
    id: 'household-1',
    countryId: 'us',
    householdData: {
      people: {
        adult: { age: { '2026': 35 } },
      },
      households: {
        household2: {
          members: ['adult'],
          state_name: { '2026': 'ca' },
        },
      },
      taxUnits: {
        taxUnit2: {
          members: ['adult'],
          taxable_income: { '2026': 50000 },
        },
      },
    },
  };

  return Household.fromAppInput(household);
}

/** Metadata with the one input whose change is tested, on the household unless another is given. */
function placeMetadata(variableName: string, entity = 'household') {
  return {
    entities: TEST_METADATA.entities,
    variables: {
      [variableName]: { ...TEST_METADATA.variables.state_name, name: variableName, entity },
    },
  };
}

const NEW_YORK_PLACES = {
  county_fips: '36061',
  zip_code: '10001',
  zcta: '10001',
  tract_geoid: '36061000100',
  block_geoid: '360610001001000',
  place_fips: '51000',
  puma: '03201',
  cbsa_code: '35620',
  vtd: '000001',
  congressional_district_geoid: 3612,
  sldu: '047',
  sldl: '075',
  in_yonkers: false,
  in_wilmington: false,
  in_metro_district_or: false,
};

const EDINBURGH_PLACES = {
  local_authority: 'CITY_OF_EDINBURGH',
  brma: 'LOTHIAN',
  in_rural_fuel_duty_relief_area: false,
};

/** A household with these inputs for each of these years. */
function householdWithPlaces(
  countryId: 'us' | 'uk',
  places: Record<string, string | number | boolean | null>,
  years: string[] = ['2026']
): Household {
  return Household.fromAppInput({
    id: 'household-1',
    countryId,
    householdData: {
      people: { adult: { age: { '2026': 35 } } },
      households: {
        household1: {
          members: ['adult'],
          ...Object.fromEntries(
            Object.entries(places).map(([name, value]) => [
              name,
              Object.fromEntries(years.map((year) => [year, value])),
            ])
          ),
        },
      },
    },
  });
}

function createHouseholdWithPersonVariable(): Household {
  const household: AppHouseholdInputEnvelope = {
    id: 'household-1',
    countryId: 'us',
    householdData: {
      people: {
        adult: {
          age: { '2026': 35 },
          employment_income: { '2026': 50000 },
        },
        child: {
          age: { '2026': 8 },
          employment_income: { '2026': 0 },
        },
      },
    },
  };

  return Household.fromAppInput(household);
}

describe('VariableResolver', () => {
  it('reads household-level values from the first available real group name', () => {
    const household = createNonDefaultGroupHousehold();

    expect(getValue(household, 'state_name', TEST_METADATA, '2026')).toBe('ca');
    expect(getValue(household, 'taxable_income', TEST_METADATA, '2026')).toBe(50000);
  });

  it('writes household-level values to the first available real group name', () => {
    const household = createNonDefaultGroupHousehold();

    const updatedHousehold = setValue(household, 'state_name', 'ny', TEST_METADATA, '2026');
    const updatedTaxUnitHousehold = setValue(
      household,
      'taxable_income',
      75000,
      TEST_METADATA,
      '2026'
    );

    expect(updatedHousehold.householdData.households?.household2?.state_name).toEqual({
      '2026': 'ny',
    });
    expect(updatedTaxUnitHousehold.householdData.taxUnits?.taxUnit2?.taxable_income).toEqual({
      '2026': 75000,
    });
    expect(household.householdData.households?.household2?.state_name).toEqual({
      '2026': 'ca',
    });
    expect(household.householdData.taxUnits?.taxUnit2?.taxable_income).toEqual({
      '2026': 50000,
    });
  });

  it('ignores group variables that are not configured for the household country', () => {
    const household = Household.fromAppInput({
      id: 'uk-household',
      countryId: 'uk',
      householdData: {
        people: {
          adult: { age: { '2026': 35 } },
        },
        taxUnits: {
          taxUnit1: {
            members: ['adult'],
            taxable_income: { '2026': 50000 },
          },
        },
      },
    });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    try {
      const updatedHousehold = setValue(household, 'taxable_income', 75000, TEST_METADATA, '2026');
      const removedHousehold = removeVariableFromEntity(
        household,
        'taxable_income',
        TEST_METADATA,
        'taxUnit1'
      );

      expect(updatedHousehold).toBe(household);
      expect(removedHousehold).toBe(household);
      expect(household.householdData.taxUnits?.taxUnit1?.taxable_income).toEqual({
        '2026': 50000,
      });
      expect(warnSpy).toHaveBeenCalledWith(
        '[VariableResolver] Entity tax_units is not configured for uk households'
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('removes a person-level variable immutably from only the targeted person', () => {
    const household = createHouseholdWithPersonVariable();

    const updatedHousehold = removeVariableFromEntity(
      household,
      'employment_income',
      TEST_METADATA,
      'adult'
    );

    expect(updatedHousehold.householdData.people.adult.employment_income).toBeUndefined();
    expect(updatedHousehold.householdData.people.child.employment_income).toEqual({
      '2026': 0,
    });
    expect(household.householdData.people.adult.employment_income).toEqual({
      '2026': 50000,
    });
    expect(household.householdData.people.child.employment_income).toEqual({
      '2026': 0,
    });
  });

  describe('finer places when the state or region changes', () => {
    it('given New York to California then every finer place goes and other inputs stay', () => {
      const household = householdWithPlaces('us', {
        state_name: 'NY',
        rent: 24000,
        ...NEW_YORK_PLACES,
      });

      const moved = setValue(household, 'state_name', 'CA', placeMetadata('state_name'), '2026');

      expect(moved.householdData.households?.household1).toEqual({
        members: ['adult'],
        state_name: { '2026': 'CA' },
        rent: { '2026': 24000 },
      });
      // Nothing is sent for a place that went: no key, no empty value.
      expect(moved.toV1CreationPayload().data.households?.household1).toEqual({
        members: ['adult'],
        state_name: { '2026': 'CA' },
        rent: { '2026': 24000 },
      });
      expect(household.householdData.households?.household1?.county_fips).toEqual({
        '2026': '36061',
      });
    });

    it('given Scotland to Wales then every finer place goes', () => {
      const household = householdWithPlaces('uk', { region: 'SCOTLAND', ...EDINBURGH_PLACES });

      const moved = setValue(household, 'region', 'WALES', placeMetadata('region'), '2026');

      expect(moved.householdData.households?.household1).toEqual({
        members: ['adult'],
        region: { '2026': 'WALES' },
      });
    });

    it('given the same state again then the finer places stay', () => {
      const household = householdWithPlaces('us', { state_name: 'NY', ...NEW_YORK_PLACES });

      const same = setValue(household, 'state_name', 'NY', placeMetadata('state_name'), '2026');

      expect(same.householdData).toEqual(household.householdData);
    });

    it('given a first state then the finer places stay', () => {
      const household = householdWithPlaces('us', NEW_YORK_PLACES);

      const first = setValue(household, 'state_name', 'NY', placeMetadata('state_name'), '2026');

      expect(first.householdData).toEqual(
        householdWithPlaces('us', { ...NEW_YORK_PLACES, state_name: 'NY' }).householdData
      );
    });

    it("given a change for one year then another year's finer places stay", () => {
      const years = ['2025', '2026'];
      const household = householdWithPlaces('us', { state_name: 'NY', ...NEW_YORK_PLACES }, years);

      const moved = setValue(household, 'state_name', 'CA', placeMetadata('state_name'), '2026');

      const inputs = moved.householdData.households?.household1;
      expect(inputs?.state_name).toEqual({ '2025': 'NY', '2026': 'CA' });
      for (const [name, value] of Object.entries(NEW_YORK_PLACES)) {
        expect(inputs?.[name]).toEqual({ '2025': value });
      }
    });

    it.each([
      ['ca', 'CA'],
      ['CA', ' ca '],
      ['', 'CA'],
      ['  ', 'CA'],
      [null, 'CA'],
      ['NY', ''],
      ['NY', '  '],
      ['NY', null],
    ])('given the state %j then %j, which is no move, then the finer places stay', (from, to) => {
      const household = householdWithPlaces('us', { state_name: from, ...NEW_YORK_PLACES });

      const next = setValue(household, 'state_name', to, placeMetadata('state_name'), '2026');

      expect(next.householdData).toEqual(
        householdWithPlaces('us', { state_name: to, ...NEW_YORK_PLACES }).householdData
      );
    });

    it.each([
      ['the county', { state_name: { '2026': 'NY' }, county_fips: '36061' }],
      ['the earlier state', { state_name: 'NY', county_fips: { '2026': '36061' } }],
      ['both', { state_name: 'NY', county_fips: '36061' }],
    ])('given %s held without a year then a move removes the county and sends none', (_, held) => {
      const household = Household.fromAppInput({
        id: 'household-1',
        countryId: 'us',
        year: 2026,
        householdData: {
          people: { adult: { age: { '2026': 35 } } },
          households: { household1: { members: ['adult'], ...held } },
        },
      });

      const moved = setValue(household, 'state_name', 'CA', placeMetadata('state_name'), '2026');

      expect(household.toV1CreationPayload().data.households?.household1).toEqual({
        members: ['adult'],
        state_name: { '2026': 'NY' },
        county_fips: { '2026': '36061' },
      });
      expect(moved.toV1CreationPayload().data.households?.household1).toEqual({
        members: ['adult'],
        state_name: { '2026': 'CA' },
      });
    });

    it("given a county held without a year then a move in another year leaves the default year's", () => {
      const household = Household.fromAppInput({
        id: 'household-1',
        countryId: 'us',
        year: 2025,
        householdData: {
          people: { adult: { age: { '2025': 35 } } },
          households: {
            household1: {
              members: ['adult'],
              state_name: { '2025': 'NY', '2026': 'NY' },
              county_fips: '36061',
            },
          },
        },
      });

      const moved = setValue(household, 'state_name', 'CA', placeMetadata('state_name'), '2026');

      expect(moved.householdData.households?.household1?.county_fips).toBe('36061');
    });

    it.each([
      ['a UK state_name', 'uk', 'state_name'],
      ['a US region', 'us', 'region'],
    ] as const)('given %s then its change removes nothing', (_, countryId, variableName) => {
      const places = { ...NEW_YORK_PLACES, ...EDINBURGH_PLACES };
      const household = householdWithPlaces(countryId, { [variableName]: 'NY', ...places });

      const next = setValue(household, variableName, 'CA', placeMetadata(variableName), '2026');

      expect(next.householdData).toEqual(
        householdWithPlaces(countryId, { [variableName]: 'CA', ...places }).householdData
      );
    });

    it("given a person's state_name then its change removes nothing", () => {
      const household = householdWithPlaces('us', NEW_YORK_PLACES).setPersonVariableAtYear(
        'adult',
        'state_name',
        '2026',
        'NY'
      );

      const metadata = placeMetadata('state_name', 'person');
      const next = setValue(household, 'state_name', 'CA', metadata, '2026', 'adult');

      expect(next.householdData.people.adult.state_name).toEqual({ '2026': 'CA' });
      expect(next.householdData.households).toEqual(household.householdData.households);
    });

    it.each([
      ['us', 'state_name', 'NY', 'CA'],
      ['uk', 'region', 'SCOTLAND', 'WALES'],
    ] as const)(
      'given plain %s geography then setting %s in another year preserves the default year',
      (countryId, name, from, to) => {
        const household = Household.fromAppInput({
          id: 'household-1',
          countryId,
          year: 2025,
          householdData: {
            people: { adult: { age: { '2025': 35 } } },
            households: { home: { members: ['adult'], [name]: from } },
          },
        });

        const next = setValue(household, name, to, placeMetadata(name), '2026');

        expect(next.toV1CreationPayload().data.households?.home?.[name]).toEqual({
          '2025': from,
          '2026': to,
        });
      }
    );

    it('given a false Yonkers answer then a later move keeps that answer for its year', () => {
      const household = householdWithPlaces('us', { state_name: 'NY', in_yonkers: false }, [
        '2025',
        '2026',
      ]);

      const moved = setValue(household, 'state_name', 'CA', placeMetadata('state_name'), '2026');

      expect(moved.toV1CreationPayload().data.households?.household1?.in_yonkers).toEqual({
        '2025': false,
      });
    });

    it('given a plain state and only 2026 inputs then a move still allows copying', () => {
      const household = Household.fromAppInput({
        id: 'household-1',
        countryId: 'us',
        year: 2025,
        householdData: {
          people: { you: { age: { '2026': 35 } } },
          households: { home: { members: ['you'], state_name: 'NY' } },
        },
      });

      const moved = setValue(household, 'state_name', 'CA', placeMetadata('state_name'), '2026');

      expect(householdCopyRefusal(moved, '2026')).toBeNull();
      expect(copyHouseholdToYear(moved, '2026').householdData.households?.home.state_name).toEqual({
        '2026': 'CA',
      });
    });

    it('given a plain state and inputs in both years then a move keeps the earlier state', () => {
      const household = Household.fromAppInput({
        id: 'household-1',
        countryId: 'us',
        year: 2025,
        householdData: {
          people: { you: { age: { '2025': 34, '2026': 35 } } },
          households: { home: { members: ['you'], state_name: 'NY' } },
        },
      });

      const moved = setValue(household, 'state_name', 'CA', placeMetadata('state_name'), '2026');

      expect(moved.householdData.households?.home.state_name).toEqual({
        '2025': 'NY',
        '2026': 'CA',
      });
    });

    it('given a plain Denver answer then moving out of Colorado removes it', () => {
      const household = Household.fromAppInput({
        id: 'household-1',
        countryId: 'us',
        year: 2026,
        householdData: {
          people: { you: { age: { '2026': 35 } } },
          households: { home: { members: ['you'], state_name: 'CO', in_denver: true } },
        },
      });

      const moved = setValue(household, 'state_name', 'CA', placeMetadata('state_name'), '2026');

      expect(moved.toV1CreationPayload().data.households?.home).not.toHaveProperty('in_denver');
    });
  });
});

describe('free text household inputs', () => {
  it('adds a blank to each person without replacing an existing value', () => {
    const family = Household.starter('uk', '2026')
      .withBuilderChildCount('2026', 1)
      .setPersonVariableAtYear('you', 'reference', '2026', 'AB12');
    const metadata = {
      entities: TEST_METADATA.entities,
      variables: { reference: { name: 'reference', entity: 'person', valueType: 'str' } },
    };

    const added = addVariable(family, 'reference', metadata, '2026');

    expect(added.getPersonVariableAtYear('you', 'reference', '2026')).toBe('AB12');
    expect(added.getPersonVariableAtYear('your first dependent', 'reference', '2026')).toBe('');
    expect(added.toV1CreationPayload()).toEqual(family.toV1CreationPayload());
  });
});
