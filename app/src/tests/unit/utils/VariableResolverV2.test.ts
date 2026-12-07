import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { Household } from '@/models/Household';
import { store } from '@/store';
import {
  clearV2CatalogVariables,
  seedV2CatalogVariables,
} from '@/tests/fixtures/api/publicApi/catalogVariablesStore';
import { addVariableToEntity, getInputVariables } from '@/utils/VariableResolver';

describe('getInputVariables on the v2 variables', () => {
  beforeEach(async () => {
    await seedV2CatalogVariables();
  });

  afterEach(() => {
    clearV2CatalogVariables();
  });

  test('given v2 variables then the picker offers entered variables and hides hidden inputs', () => {
    // When
    const names = getInputVariables(store.getState().metadata).map((variable) => variable.name);

    // Then
    expect(names).toEqual(expect.arrayContaining(['age', 'employment_income', 'filing_status']));
    expect(names).not.toContain('medicaid_rating_area');
    expect(names).not.toContain('snap');
  });

  test('given an enum variable then the picker reads its value labels', () => {
    // When
    const filingStatus = getInputVariables(store.getState().metadata).find(
      (variable) => variable.name === 'filing_status'
    );

    // Then
    expect(filingStatus?.possibleValues).toEqual([
      { value: 'SINGLE', label: 'Single' },
      { value: 'JOINT', label: 2 },
    ]);
  });

  test('given geography spine variables with isInputVariable false then the picker still offers them unless hidden', () => {
    const metadata = {
      variables: {
        zip_code: {
          name: 'zip_code',
          label: 'ZIP code',
          entity: 'household',
          valueType: 'str',
          isInputVariable: false,
          hiddenInput: false,
        },
        county_fips: {
          name: 'county_fips',
          label: 'County FIPS code',
          entity: 'household',
          valueType: 'str',
          isInputVariable: false,
          hiddenInput: false,
        },
        hidden_zip: {
          name: 'zip_code',
          label: 'Hidden ZIP',
          entity: 'household',
          valueType: 'str',
          isInputVariable: false,
          hiddenInput: true,
        },
      },
    };
    const names = getInputVariables(metadata).map((variable) => variable.name);
    expect(names).toEqual(['zip_code', 'county_fips']);
  });

  test('given existing geography then picking state_fips or local_authority initializes to null without erasing location', () => {
    const metadata = {
      entities: { household: { plural: 'households', label: 'Household' } },
      variables: {
        state_fips: {
          name: 'state_fips',
          label: 'State FIPS code',
          entity: 'household',
          valueType: 'int',
          defaultValue: 6,
          isInputVariable: false,
        },
        local_authority: {
          name: 'local_authority',
          label: 'Local Authority',
          entity: 'household',
          valueType: 'Enum',
          defaultValue: 'MAIDSTONE',
          isInputVariable: false,
        },
      },
    };
    const nyZip = Household.starter('us', '2026').setGroupVariableAtYear(
      'households',
      'your household',
      'zip_code',
      '2026',
      '10001'
    );
    const pickedUs = addVariableToEntity(nyZip, 'state_fips', metadata, '2026', 'your household');
    expect(pickedUs.householdData.households?.['your household'].zip_code).toEqual({
      '2026': '10001',
    });
    expect(pickedUs.householdData.households?.['your household'].state_fips).toEqual({
      '2026': null,
    });
    const after36 = pickedUs.setGroupVariableAtYear(
      'households',
      'your household',
      'state_fips',
      '2026',
      36
    );
    expect(after36.householdData.households?.['your household'].zip_code).toEqual({
      '2026': '10001',
    });

    const belfast = Household.starter('uk', '2026')
      .setGroupVariableAtYear('households', 'your household', 'oa_code', '2026', 'N20000795')
      .setGroupVariableAtYear('households', 'your household', 'brma', '2026', 'BELFAST');
    const pickedUk = addVariableToEntity(
      belfast,
      'local_authority',
      metadata,
      '2026',
      'your household'
    );
    expect(pickedUk.householdData.households?.['your household'].oa_code).toEqual({
      '2026': 'N20000795',
    });
    expect(pickedUk.householdData.households?.['your household'].brma).toEqual({
      '2026': 'BELFAST',
    });
  });
});
