import { describe, expect, it, vi } from 'vitest';
import { Household } from '@/models/Household';
import type { AppHouseholdInputEnvelope } from '@/models/household/appTypes';
import {
  addVariableToEntity,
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

  it('initializes boolean geography picker variables like in_nyc to null without clearing ZIP', () => {
    const metadata = {
      entities: { household: { plural: 'households' } },
      variables: {
        in_nyc: {
          name: 'in_nyc',
          label: 'Is in NYC',
          entity: 'household',
          valueType: 'bool',
          defaultValue: false,
          isInputVariable: false,
        },
      },
    };
    const ny = Household.starter('us', '2026').setGroupVariableAtYear(
      'households',
      'your household',
      'zip_code',
      '2026',
      '10001'
    );
    const withInNyc = addVariableToEntity(ny, 'in_nyc', metadata, '2026');
    expect(withInNyc.householdData.households?.['your household'].in_nyc).toEqual({
      '2026': null,
    });
    expect(withInNyc.householdData.households?.['your household'].zip_code).toEqual({
      '2026': '10001',
    });
  });
});
