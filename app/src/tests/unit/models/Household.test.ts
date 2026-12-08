import { describe, expect, it } from 'vitest';
import { Household, UK_CLAIMANT_OR_PARTNER_VARIABLE } from '@/models/Household';
import {
  BUILDER_PEOPLE,
  coupleWithAdultDependant,
  householdWithSeparateClaimant,
  ROLE_TEST_YEAR,
  ROLE_TEST_YEAR_NUMBER,
  singleParentWithAdultDependant,
} from '@/tests/fixtures/models/builderClaimantRolesMocks';
import {
  createMockEmptyHouseholdData,
  createMockHouseholdData,
  TEST_COUNTRY_ID,
  TEST_HOUSEHOLD_ID,
  TEST_HOUSEHOLD_LABEL,
} from '@/tests/fixtures/models/shared';
import {
  mockHouseholdMetadata,
  mockHouseholdMetadataWithUnknownEntity,
} from '@/tests/fixtures/models/v1HouseholdMocks';

function createHousehold(overrides?: Parameters<typeof createMockHouseholdData>[0]): Household {
  const data = createMockHouseholdData(overrides);

  return Household.fromAppInput({
    id: data.id,
    countryId: data.countryId,
    label: data.label,
    year: data.year,
    householdData: data.data,
  });
}

function createEmptyHousehold(
  overrides?: Parameters<typeof createMockEmptyHouseholdData>[0]
): Household {
  const data = createMockEmptyHouseholdData(overrides);

  return Household.fromAppInput({
    id: data.id,
    countryId: data.countryId,
    label: data.label,
    year: data.year,
    householdData: data.data,
  });
}

describe('Household', () => {
  describe('constructor and accessors', () => {
    it('stores the core household fields', () => {
      const household = createHousehold();

      expect(household.id).toBe(TEST_HOUSEHOLD_ID);
      expect(household.countryId).toBe(TEST_COUNTRY_ID);
      expect(household.label).toBe(TEST_HOUSEHOLD_LABEL);
      expect(household.year).toBe(2026);
      expect(household.householdData).toHaveProperty('taxUnits');
    });

    it('returns people, person count, and names from the canonical household shape', () => {
      const household = createHousehold();

      expect(household.people).toEqual({
        adult: { age: { 2026: 35 }, employment_income: { 2026: 50000 } },
        child: { age: { 2026: 8 } },
      });
      expect(household.personCount).toBe(2);
      expect(household.personNames).toEqual(['adult', 'child']);
    });

    it('returns sorted person names using builder display order', () => {
      const household = createHousehold({
        data: {
          people: {
            'your second dependent': { age: { 2026: 10 } },
            'your partner': { age: { 2026: 35 } },
            you: { age: { 2026: 34 } },
            alex: { age: { 2026: 25 } },
            'your first dependent': { age: { 2026: 8 } },
          },
        },
      });

      expect(household.getSortedPersonNames()).toEqual([
        'you',
        'your partner',
        'your first dependent',
        'your second dependent',
        'alex',
      ]);
    });

    it('handles households without people', () => {
      const household = createEmptyHousehold();

      expect(household.people).toEqual({});
      expect(household.personCount).toBe(0);
      expect(household.personNames).toEqual([]);
    });

    it('creates starter households through the model factory', () => {
      const household = Household.starter('uk', 2026);

      expect(household.personNames).toEqual(['you']);
      expect(household.getPersonVariableAtYear('you', 'age', '2026')).toBe(30);
      expect(household.getPersonVariableAtYear('you', 'employment_income', '2026')).toBe(0);
      expect(household.getGroupCount('benunits')).toBe(1);
      expect(household.getHouseholdUnitCount()).toBe(1);
      expect(household.householdData.taxUnits).toBeUndefined();
    });

    it('creates immutable copies when changing ids or labels', () => {
      const household = createHousehold();

      expect(household.withId('new-id').id).toBe('new-id');
      expect(household.withLabel('Renamed household').label).toBe('Renamed household');
      expect(household.id).toBe(TEST_HOUSEHOLD_ID);
      expect(household.label).toBe(TEST_HOUSEHOLD_LABEL);
    });

    it('preserves plural app household data when changing ids or labels', () => {
      const household = createHousehold({
        data: {
          people: {
            adult: { age: { 2026: 35 } },
            child: { age: { 2026: 8 } },
            childTwo: { age: { 2026: 6 } },
          },
          maritalUnits: {
            maritalUnit1: { members: ['adult'] },
            maritalUnit2: { members: ['child'] },
            maritalUnit3: { members: ['childTwo'] },
          },
        },
      });

      expect(household.withId('new-id').householdData.maritalUnits).toEqual(
        household.householdData.maritalUnits
      );
      expect(household.withLabel('Renamed household').householdData.maritalUnits).toEqual(
        household.householdData.maritalUnits
      );
    });

    it('preserves multiple groups of the same type in the app household shape', () => {
      const household = createHousehold({
        data: {
          people: {
            adult: { age: { 2026: 35 } },
            child: { age: { 2026: 8 } },
            childTwo: { age: { 2026: 6 } },
          },
          maritalUnits: {
            maritalUnit1: { members: ['adult'] },
            maritalUnit2: { members: ['child'] },
            maritalUnit3: { members: ['childTwo'] },
          },
        },
      });

      expect(household.householdData.maritalUnits).toEqual({
        maritalUnit1: { members: ['adult'] },
        maritalUnit2: { members: ['child'] },
        maritalUnit3: { members: ['childTwo'] },
      });
    });

    it('rejects invalid secondary app-input groups instead of validating only the first one', () => {
      expect(() =>
        Household.fromAppInput({
          countryId: 'us',
          year: 2026,
          householdData: {
            people: {
              adult: { age: { 2026: 35 } },
            },
            taxUnits: {
              validTaxUnit: { members: ['adult'] },
              invalidTaxUnit: { members: ['missing-person'] },
            },
          },
        })
      ).toThrow('references unknown members: missing-person');
    });

    it('rejects invalid app-input groups regardless of object insertion order', () => {
      expect(() =>
        Household.fromAppInput({
          countryId: 'us',
          year: 2026,
          householdData: {
            people: {
              adult: { age: { 2026: 35 } },
            },
            taxUnits: {
              invalidTaxUnit: { members: ['missing-person'] },
              validTaxUnit: { members: ['adult'] },
            },
          },
        })
      ).toThrow('references unknown members: missing-person');
    });

    it('rejects malformed secondary app-input groups with non-array members', () => {
      expect(() =>
        Household.fromAppInput({
          countryId: 'us',
          year: 2026,
          householdData: {
            people: {
              adult: { age: { 2026: 35 } },
              child: { age: { 2026: 8 } },
            },
            maritalUnits: {
              validMaritalUnit: { members: ['adult'] },
              invalidMaritalUnit: {
                members: 'child' as unknown as string[],
              },
            },
          },
        })
      ).toThrow('invalidMaritalUnit.members must be an array');
    });
  });

  describe('builder operations', () => {
    it('creates builder-ready US households with country defaults', () => {
      const household = Household.empty('us', 2026)
        .addAdult('you', 30, { employment_income: 0 })
        .addAdult('your partner', 30, { employment_income: 0 })
        .addChild('your child', 10, ['you', 'your partner'], { employment_income: 0 });

      const householdData = household.toAppInput().householdData;

      expect(householdData.people.you.age).toEqual({ 2026: 30 });
      expect(householdData.people['your child'].is_tax_unit_dependent).toEqual({ 2026: true });
      expect(householdData.taxUnits?.['your tax unit']?.members).toEqual([
        'you',
        'your partner',
        'your child',
      ]);
      expect(householdData.maritalUnits?.['your marital unit']?.members).toEqual([
        'you',
        'your partner',
      ]);
      expect(householdData.maritalUnits?.["your child's marital unit"]?.members).toEqual([
        'your child',
      ]);
    });

    it('creates builder-ready UK households with UK group defaults only', () => {
      const household = Household.empty('uk', 2026).addAdult('you', 30, {
        employment_income: 0,
      });
      const householdData = household.toAppInput().householdData;

      expect(householdData.households?.['your household']?.members).toEqual(['you']);
      expect(householdData.benunits?.['your benefit unit']?.members).toEqual(['you']);
      expect(householdData.taxUnits).toBeUndefined();
      expect(household.getConfiguredGroupCollections().map(({ entityName }) => entityName)).toEqual(
        ['households', 'benunits']
      );
    });

    it('rejects group mutations for entities not configured for the household country', () => {
      const household = Household.empty('uk', 2026).addAdult('you', 30);

      expect(() => household.assignToGroupEntity('you', 'taxUnits', 'taxUnit1')).toThrow(
        'Group entity "taxUnits" is not configured for UK households'
      );
      expect(() => household.ensureGroupInstance('tax_units')).toThrow(
        'Group entity "tax_units" is not configured for UK households'
      );
    });

    it('ignores unsupported marital-unit group data when deriving UK builder composition', () => {
      const household = Household.fromAppInput({
        countryId: 'uk',
        year: 2026,
        householdData: {
          people: {
            adult: { age: { 2026: 35 } },
            child: { age: { 2026: 8 }, is_tax_unit_dependent: { 2026: true } },
          },
          maritalUnits: {
            staleMaritalUnit: {
              members: ['adult', 'child'],
            },
          },
        },
      });

      expect(household.getBuilderPartnerKey('2026', 'adult')).toBeNull();
    });

    it('lists non-person variables from configured household groups only', () => {
      const household = Household.fromAppInput({
        countryId: 'uk',
        year: 2026,
        householdData: {
          people: {
            adult: { age: { 2026: 35 } },
          },
          households: {
            household1: {
              members: ['adult'],
              household_net_income: { 2026: 42000 },
            },
          },
          benunits: {
            benunit1: {
              members: ['adult'],
              housing_benefit: { 2026: 1000 },
            },
          },
          taxUnits: {
            taxUnit1: {
              members: ['adult'],
              taxable_income: { 2026: 50000 },
            },
          },
        },
      });

      expect(household.getHouseholdLevelVariables()).toEqual([
        {
          name: 'household_net_income',
          value: { 2026: 42000 },
          entity: 'households',
          entityName: 'household1',
        },
        {
          name: 'housing_benefit',
          value: { 2026: 1000 },
          entity: 'benunits',
          entityName: 'benunit1',
        },
      ]);
    });

    it('updates variables and removes people immutably', () => {
      const household = Household.empty('us', 2026)
        .addAdult('you', 30)
        .addAdult('your partner', 30)
        .setPersonVariable('you', 'employment_income', 42_000)
        .setGroupVariable('households', 'your household', 'state_name', 'CA');

      const singleHousehold = household.removePerson('your partner');

      expect(household.toAppInput().householdData.people['your partner']).toBeDefined();
      expect(singleHousehold.toAppInput().householdData.people['your partner']).toBeUndefined();
      expect(singleHousehold.toAppInput().householdData.people.you.employment_income).toEqual({
        2026: 42000,
      });
      expect(
        singleHousehold.toAppInput().householdData.households?.['your household']?.state_name
      ).toEqual({ 2026: 'CA' });
    });
  });

  describe('household queries', () => {
    it('derives people, adults, children, and counts from the model', () => {
      const household = createHousehold();

      expect(household.getAllPeople().map((person) => person.name)).toEqual(['adult', 'child']);
      expect(household.getAdults('2026').map((person) => person.name)).toEqual(['adult']);
      expect(household.getChildren('2026').map((person) => person.name)).toEqual(['child']);
      expect(household.getAdultCount('2026')).toBe(1);
      expect(household.getChildCount('2026')).toBe(1);
      expect(household.isEmpty()).toBe(false);
      expect(createEmptyHousehold().isEmpty()).toBe(true);
    });

    it('reads group members and year-keyed variables from the model', () => {
      const household = createHousehold();

      expect(household.getPersonVariableAtYear('adult', 'employment_income', '2026')).toBe(50000);
      expect(household.getGroupMembers('tax_units', 'taxUnit1')).toEqual(['adult', 'child']);
      expect(household.getGroups('households')).toEqual([
        { key: 'household1', members: ['adult', 'child'] },
      ]);
    });
  });

  describe('entity variable updates', () => {
    it('sets, adds, and removes entity variables immutably', () => {
      const household = createHousehold();

      const updated = household.setEntityVariableAtYear(
        'people',
        'adult',
        'employment_income',
        '2026',
        60000
      );
      const added = updated.addEntityVariableIfMissingAtYear(
        'tax_units',
        'your tax unit',
        'taxable_income',
        '2026',
        60000
      );
      const removed = added.removeEntityVariable('people', 'adult', 'employment_income');

      expect(updated.getPersonVariableAtYear('adult', 'employment_income', '2026')).toBe(60000);
      expect(
        added.getGroupVariableAtYear('taxUnits', 'your tax unit', 'taxable_income', '2026')
      ).toBe(60000);
      expect(removed.getPersonVariableAtYear('adult', 'employment_income', '2026')).toBeUndefined();
      expect(household.getPersonVariableAtYear('adult', 'employment_income', '2026')).toBe(50000);
    });
  });

  describe('fromV1Metadata', () => {
    it('maps snake_case v1 household_json into the app household shape', () => {
      const household = Household.fromV1Metadata(mockHouseholdMetadata);

      expect(household.id).toBe('12345');
      expect(household.countryId).toBe('us');
      expect(household.year).toBeGreaterThanOrEqual(2025);
      expect(household.householdData).toEqual({
        people: mockHouseholdMetadata.household_json.people,
        taxUnits: mockHouseholdMetadata.household_json.tax_units,
        maritalUnits: mockHouseholdMetadata.household_json.marital_units,
        spmUnits: mockHouseholdMetadata.household_json.spm_units,
        households: mockHouseholdMetadata.household_json.households,
        families: mockHouseholdMetadata.household_json.families,
      });
    });

    it('rejects unknown entities instead of silently accepting them', () => {
      expect(() => Household.fromV1Metadata(mockHouseholdMetadataWithUnknownEntity)).toThrow(
        'Unsupported household entities in v1 payload: unknown_entity'
      );
    });

    it('rejects v1 member groups that reference unknown people', () => {
      expect(() =>
        Household.fromV1Metadata({
          ...mockHouseholdMetadata,
          household_json: {
            ...mockHouseholdMetadata.household_json,
            tax_units: {
              taxUnit1: {
                members: ['person1', 'missing-person'],
              },
            },
          },
        })
      ).toThrow('references unknown members: missing-person');
    });
  });

  describe('fromV1CreationPayload', () => {
    it('builds a household model directly from a v1 create payload', () => {
      const household = Household.fromV1CreationPayload(
        {
          country_id: 'us',
          label: 'Created household',
          data: mockHouseholdMetadata.household_json,
        },
        { id: 'created-id' }
      );

      expect(household.id).toBe('created-id');
      expect(household.label).toBe('Created household');
      expect(household.householdData.people).toEqual(mockHouseholdMetadata.household_json.people);
      expect(household.householdData.taxUnits).toEqual(
        mockHouseholdMetadata.household_json.tax_units
      );
    });
  });

  describe('toV1CreationPayload', () => {
    it('converts the app household shape back into the v1 creation payload shape', () => {
      const household = createHousehold();

      expect(household.toV1CreationPayload()).toEqual({
        country_id: 'us',
        label: TEST_HOUSEHOLD_LABEL,
        data: {
          people: {
            adult: { age: { 2026: 35 }, employment_income: { 2026: 50000 } },
            child: { age: { 2026: 8 } },
          },
          tax_units: {
            taxUnit1: { members: ['adult', 'child'] },
          },
          families: {
            family1: { members: ['adult', 'child'] },
          },
          spm_units: {
            spmUnit1: { members: ['adult', 'child'] },
          },
          households: {
            household1: { members: ['adult', 'child'] },
          },
        },
      });
    });

    it('wraps scalar canonical values with the household year before emitting v1 payloads', () => {
      const household = Household.fromAppInput({
        id: 'scalar-household',
        countryId: 'us',
        label: 'Scalar household',
        year: 2026,
        householdData: {
          people: {
            adult: {
              age: 35,
            },
          },
        },
      });

      expect(household.toV1CreationPayload()).toEqual({
        country_id: 'us',
        label: 'Scalar household',
        data: {
          people: {
            adult: {
              age: { 2026: 35 },
            },
          },
        },
      });
    });

    it('preserves multi-group household data when emitting a v1 payload', () => {
      const household = Household.fromDraft({
        countryId: 'us',
        year: 2026,
        householdData: {
          people: {
            adult: { age: { 2026: 35 } },
            child: { age: { 2026: 8 } },
            childTwo: { age: { 2026: 6 } },
          },
          maritalUnits: {
            maritalUnit1: { members: ['adult'] },
            maritalUnit2: { members: ['child'] },
            maritalUnit3: { members: ['childTwo'] },
          },
        },
      });

      expect(household.toV1CreationPayload()).toEqual({
        country_id: 'us',
        label: undefined,
        data: {
          people: {
            adult: { age: { 2026: 35 } },
            child: { age: { 2026: 8 } },
            childTwo: { age: { 2026: 6 } },
          },
          marital_units: {
            maritalUnit1: { members: ['adult'] },
            maritalUnit2: { members: ['child'] },
            maritalUnit3: { members: ['childTwo'] },
          },
        },
      });
    });

    it('uses country group strategy when emitting v1 creation payloads', () => {
      const household = Household.fromAppInput({
        id: 'uk-household',
        countryId: 'uk',
        label: 'UK household',
        year: 2026,
        householdData: {
          people: {
            adult: { age: { 2026: 35 } },
          },
          households: {
            household1: { members: ['adult'] },
          },
          benunits: {
            benunit1: { members: ['adult'] },
          },
          taxUnits: {
            taxUnit1: { members: ['adult'] },
          },
        },
      });

      expect(household.toV1CreationPayload()).toEqual({
        country_id: 'uk',
        label: 'UK household',
        data: {
          people: {
            adult: { age: { 2026: 35 } },
          },
          households: {
            household1: { members: ['adult'] },
          },
          benunits: {
            benunit1: { members: ['adult'] },
          },
        },
      });
    });
  });

  describe('toPythonPackage', () => {
    it('converts the app household shape into the Python package situation shape', () => {
      const household = createHousehold();

      expect(household.toPythonPackage()).toEqual({
        people: {
          adult: { age: { 2026: 35 }, employment_income: { 2026: 50000 } },
          child: { age: { 2026: 8 } },
        },
        tax_units: {
          taxUnit1: { members: ['adult', 'child'] },
        },
        families: {
          family1: { members: ['adult', 'child'] },
        },
        spm_units: {
          spmUnit1: { members: ['adult', 'child'] },
        },
        households: {
          household1: { members: ['adult', 'child'] },
        },
      });
    });

    it('wraps scalar canonical values with the household year before emitting Python package data', () => {
      const household = Household.fromAppInput({
        id: 'scalar-household',
        countryId: 'us',
        label: 'Scalar household',
        year: 2026,
        householdData: {
          people: {
            adult: {
              age: 35,
            },
          },
        },
      });

      expect(household.toPythonPackage()).toEqual({
        people: {
          adult: {
            age: { 2026: 35 },
          },
        },
      });
    });

    it('uses UK group entity strategy when emitting Python package data', () => {
      const household = Household.fromAppInput({
        id: 'uk-household',
        countryId: 'uk',
        label: 'UK household',
        year: 2026,
        householdData: {
          people: {
            adult: { age: { 2026: 35 } },
          },
          households: {
            household1: { members: ['adult'] },
          },
          benunits: {
            benunit1: { members: ['adult'] },
          },
          taxUnits: {
            taxUnit1: { members: ['adult'] },
          },
        },
      });

      expect(household.toPythonPackage()).toEqual({
        people: {
          adult: { age: { 2026: 35 } },
        },
        households: {
          household1: { members: ['adult'] },
        },
        benunits: {
          benunit1: { members: ['adult'] },
        },
      });
    });

    it('uses US group entity strategy when emitting Python package data', () => {
      const household = Household.fromAppInput({
        id: 'us-household',
        countryId: 'us',
        label: 'US household',
        year: 2026,
        householdData: {
          people: {
            adult: { age: { 2026: 35 } },
          },
          households: {
            household1: { members: ['adult'] },
          },
          taxUnits: {
            taxUnit1: { members: ['adult'] },
          },
          benunits: {
            benunit1: { members: ['adult'] },
          },
        },
      });

      expect(household.toPythonPackage()).toEqual({
        people: {
          adult: { age: { 2026: 35 } },
        },
        households: {
          household1: { members: ['adult'] },
        },
        tax_units: {
          taxUnit1: { members: ['adult'] },
        },
      });
    });
  });

  describe('serialization and equality', () => {
    it('round-trips through toJSON()', () => {
      const data = createMockHouseholdData();
      const household = Household.fromAppInput({
        id: data.id,
        countryId: data.countryId,
        label: data.label,
        year: data.year,
        householdData: data.data,
      });

      expect(household.toJSON()).toEqual({
        id: data.id,
        countryId: data.countryId,
        label: data.label,
        year: data.year,
        householdData: data.data,
      });
    });

    it('treats identical households as equal', () => {
      const householdA = createHousehold();
      const householdB = createHousehold();

      expect(householdA.isEqual(householdB)).toBe(true);
    });

    it('detects a change in household data', () => {
      const householdA = createHousehold();
      const householdB = createHousehold({
        data: {
          people: {
            solo: { age: { 2026: 99 } },
          },
        },
      });

      expect(householdA.isEqual(householdB)).toBe(false);
    });
  });

  describe('builder claimant roles', () => {
    const roleFor = (household: Household, personName: string) =>
      household.getPersonVariableAtYear(
        personName,
        UK_CLAIMANT_OR_PARTNER_VARIABLE,
        ROLE_TEST_YEAR
      );

    it('gives a lone parent with a dependant aged 25 a single claimant', () => {
      expect(singleParentWithAdultDependant().getBuilderClaimantRoles(ROLE_TEST_YEAR)).toEqual({
        [BUILDER_PEOPLE.YOU]: true,
        [BUILDER_PEOPLE.FIRST_DEPENDANT]: false,
      });
    });

    it('gives a couple with a dependant aged 25 a claimant and partner only', () => {
      expect(coupleWithAdultDependant().getBuilderClaimantRoles(ROLE_TEST_YEAR)).toEqual({
        [BUILDER_PEOPLE.YOU]: true,
        [BUILDER_PEOPLE.PARTNER]: true,
        [BUILDER_PEOPLE.FIRST_DEPENDANT]: false,
      });
    });

    it('gives no roles for households outside the UK builder', () => {
      const usHousehold = singleParentWithAdultDependant('us');
      const ukHouseholdWithoutYou = Household.empty('uk', ROLE_TEST_YEAR)
        .addAdult('claimant', 50)
        .addAdult('adult child', 25);

      expect(usHousehold.getBuilderClaimantRoles(ROLE_TEST_YEAR)).toBeNull();
      expect(ukHouseholdWithoutYou.getBuilderClaimantRoles(ROLE_TEST_YEAR)).toBeNull();
      expect(usHousehold.withBuilderClaimantRoles(ROLE_TEST_YEAR)).toBe(usHousehold);
      expect(ukHouseholdWithoutYou.withBuilderClaimantRoles(ROLE_TEST_YEAR)).toBe(
        ukHouseholdWithoutYou
      );
    });

    it.each([
      ['an unflagged adult', { age: 40 }],
      ['a 17-year-old claiming separately', { age: 17 }],
    ])('gives no roles when %s has their own benefit unit', (_case, separateClaimant) => {
      const household = householdWithSeparateClaimant(separateClaimant);

      expect(household.getBuilderClaimantRoles(ROLE_TEST_YEAR)).toBeNull();
      expect(household.withBuilderClaimantRoles(ROLE_TEST_YEAR)).toBe(household);
    });

    it('gives no roles when someone is outside the benefit unit', () => {
      const household = singleParentWithAdultDependant();
      const outsideUnit = Household.fromAppInput({
        ...household.toAppInput(),
        householdData: {
          ...household.householdData,
          benunits: { 'your benefit unit': { members: [BUILDER_PEOPLE.YOU] } },
        },
      });

      expect(outsideUnit.getBuilderClaimantRoles(ROLE_TEST_YEAR)).toBeNull();
    });

    it('records the roles for the year without touching other years or inputs', () => {
      const household = coupleWithAdultDependant()
        .setPersonVariableAtYear(BUILDER_PEOPLE.YOU, UK_CLAIMANT_OR_PARTNER_VARIABLE, '2025', false)
        .withBuilderClaimantRoles(ROLE_TEST_YEAR);

      expect(household.householdData.people[BUILDER_PEOPLE.YOU]).toEqual({
        age: { [ROLE_TEST_YEAR]: 50 },
        employment_income: { [ROLE_TEST_YEAR]: 0 },
        [UK_CLAIMANT_OR_PARTNER_VARIABLE]: { 2025: false, [ROLE_TEST_YEAR]: true },
      });
      expect(roleFor(household, BUILDER_PEOPLE.PARTNER)).toBe(true);
      expect(roleFor(household, BUILDER_PEOPLE.FIRST_DEPENDANT)).toBe(false);
    });

    it('keeps a role a person already has for the year', () => {
      const household = coupleWithAdultDependant()
        .setPersonVariableAtYear(
          BUILDER_PEOPLE.PARTNER,
          UK_CLAIMANT_OR_PARTNER_VARIABLE,
          ROLE_TEST_YEAR,
          false
        )
        .withBuilderClaimantRoles(ROLE_TEST_YEAR);

      expect(roleFor(household, BUILDER_PEOPLE.PARTNER)).toBe(false);
    });

    it('sends the roles in the v1 creation payload', () => {
      const payload = singleParentWithAdultDependant()
        .withBuilderClaimantRoles(ROLE_TEST_YEAR)
        .toV1CreationPayload();

      expect(payload.data.people[BUILDER_PEOPLE.YOU][UK_CLAIMANT_OR_PARTNER_VARIABLE]).toEqual({
        [ROLE_TEST_YEAR]: true,
      });
      expect(
        payload.data.people[BUILDER_PEOPLE.FIRST_DEPENDANT][UK_CLAIMANT_OR_PARTNER_VARIABLE]
      ).toEqual({ [ROLE_TEST_YEAR]: false });
      expect(payload.data.benunits).toEqual({
        'your benefit unit': { members: [BUILDER_PEOPLE.YOU, BUILDER_PEOPLE.FIRST_DEPENDANT] },
      });
    });

    it('sends the same roles in the Python package situation', () => {
      const household = coupleWithAdultDependant().withBuilderClaimantRoles(ROLE_TEST_YEAR);
      const v1People = household.toV1CreationPayload().data.people;
      const pythonPeople = household.toPythonPackage().people;

      for (const personName of household.personNames) {
        expect(pythonPeople[personName][UK_CLAIMANT_OR_PARTNER_VARIABLE]).toEqual(
          v1People[personName][UK_CLAIMANT_OR_PARTNER_VARIABLE]
        );
      }
    });

    it('keeps the roles and the composition through a saved-household round trip', () => {
      const household = singleParentWithAdultDependant().withBuilderClaimantRoles(ROLE_TEST_YEAR);
      const payload = household.toV1CreationPayload();
      const saved = Household.fromV1Metadata({
        id: 'saved-household',
        country_id: payload.country_id,
        label: null,
        api_version: '0.0.0',
        household_json: payload.data,
        household_hash: 'hash',
      });

      expect(saved.year).toBe(ROLE_TEST_YEAR_NUMBER);
      expect(saved.householdData).toEqual(household.householdData);
      expect(saved.toV1CreationPayload()).toEqual(payload);
      expect(saved.deriveBuilderComposition(ROLE_TEST_YEAR)).toEqual(
        household.deriveBuilderComposition(ROLE_TEST_YEAR)
      );
      expect(saved.withBuilderClaimantRoles(ROLE_TEST_YEAR).isEqual(saved)).toBe(true);
    });
  });

  describe('dependent geography reset on parent change', () => {
    it('clears UK local_authority and brma when region changes from SCOTLAND to WALES', () => {
      const scotland = Household.starter('uk', '2026')
        .setEntityVariableAtYear('households', 'your household', 'region', '2026', 'SCOTLAND')
        .setEntityVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'CITY_OF_EDINBURGH'
        )
        .setEntityVariableAtYear('households', 'your household', 'brma', '2026', 'LOTHIAN');

      // Re-setting the same region keeps finer fields intact
      const unchanged = scotland.setEntityVariableAtYear(
        'households',
        'your household',
        'region',
        '2026',
        'SCOTLAND'
      );
      expect(unchanged.householdData.households?.['your household'].local_authority).toEqual({
        '2026': 'CITY_OF_EDINBURGH',
      });
      expect(unchanged.householdData.households?.['your household'].brma).toEqual({
        '2026': 'LOTHIAN',
      });

      // Changing region clears stale dependent fields so no geography conflict arises
      const wales = scotland.setEntityVariableAtYear(
        'households',
        'your household',
        'region',
        '2026',
        'WALES'
      );
      expect(wales.householdData.households?.['your household'].region).toEqual({
        '2026': 'WALES',
      });
      expect(wales.householdData.households?.['your household'].local_authority).toBeUndefined();
      expect(wales.householdData.households?.['your household'].brma).toBeUndefined();
    });

    it('clears US zip_code, in_nyc, and county flags like in_ala when state_name changes', () => {
      const nyc = Household.starter('us', '2026')
        .setEntityVariableAtYear('households', 'your household', 'state_name', '2026', 'NY')
        .setEntityVariableAtYear('households', 'your household', 'zip_code', '2026', '10001')
        .setEntityVariableAtYear('households', 'your household', 'in_nyc', '2026', true);

      const ca = nyc.setEntityVariableAtYear(
        'households',
        'your household',
        'state_name',
        '2026',
        'CA'
      );
      expect(ca.householdData.households?.['your household'].state_name).toEqual({ '2026': 'CA' });
      expect(ca.householdData.households?.['your household'].zip_code).toBeUndefined();
      expect(ca.householdData.households?.['your household'].in_nyc).toBeUndefined();

      const alameda = Household.starter('us', '2026')
        .setEntityVariableAtYear('households', 'your household', 'state_name', '2026', 'CA')
        .setEntityVariableAtYear('households', 'your household', 'in_ala', '2026', true);
      const ny = alameda.setEntityVariableAtYear(
        'households',
        'your household',
        'state_name',
        '2026',
        'NY'
      );
      expect(ny.householdData.households?.['your household'].in_ala).toBeUndefined();
    });

    it('clears explicit UK country when region changes from SCOTLAND to WALES', () => {
      const scotland = Household.starter('uk', '2026')
        .setEntityVariableAtYear('households', 'your household', 'country', '2026', 'SCOTLAND')
        .setEntityVariableAtYear('households', 'your household', 'region', '2026', 'SCOTLAND');

      const wales = scotland.setEntityVariableAtYear(
        'households',
        'your household',
        'region',
        '2026',
        'WALES'
      );
      expect(wales.householdData.households?.['your household'].region).toEqual({
        '2026': 'WALES',
      });
      expect(wales.householdData.households?.['your household'].country).toBeUndefined();
    });

    it('preserves active-year scalar geography when editing a different year', () => {
      const base = Household.fromAppInput({
        countryId: 'us',
        year: 2025,
        householdData: {
          people: { you: { age: { '2025': 35 } } },
          households: {
            'your household': {
              members: ['you'],
              state_name: { '2025': 'NY' },
              zip_code: '10001',
            },
          },
        },
      });

      const edited2026 = base.setEntityVariableAtYear(
        'households',
        'your household',
        'state_name',
        '2026',
        'CA'
      );
      expect(edited2026.householdData.households?.['your household'].zip_code).toEqual({
        '2025': '10001',
      });
    });

    it('clears stale cbsa_code and district fields when US county_fips changes', () => {
      const la = Household.starter('us', '2026')
        .setEntityVariableAtYear('households', 'your household', 'state_name', '2026', 'CA')
        .setEntityVariableAtYear('households', 'your household', 'county_fips', '2026', '06037')
        .setEntityVariableAtYear('households', 'your household', 'cbsa_code', '2026', '31080');

      const alameda = la.setEntityVariableAtYear(
        'households',
        'your household',
        'county_fips',
        '2026',
        '06001'
      );
      expect(alameda.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '06001',
      });
      expect(alameda.householdData.households?.['your household'].cbsa_code).toBeUndefined();
    });

    it('preserves active-year scalar parent field when editing another year', () => {
      const base = Household.fromAppInput({
        countryId: 'us',
        year: 2025,
        householdData: {
          people: { you: { age: { '2025': 35 } } },
          households: {
            'your household': {
              members: ['you'],
              state_name: 'NY',
            },
          },
        },
      });

      const edited2026 = base.setEntityVariableAtYear(
        'households',
        'your household',
        'state_name',
        '2026',
        'CA'
      );
      expect(edited2026.householdData.households?.['your household'].state_name).toEqual({
        '2025': 'NY',
        '2026': 'CA',
      });
    });

    it('clears 2026 conflicting ZIP even when 2025 scalar state_name matches the new 2026 state', () => {
      const base = Household.fromAppInput({
        countryId: 'us',
        year: 2025,
        householdData: {
          people: { you: { age: { '2025': 35, '2026': 36 } } },
          households: {
            'your household': {
              members: ['you'],
              state_name: 'CA',
              zip_code: { '2026': '10001' },
            },
          },
        },
      });

      const edited2026 = base.setEntityVariableAtYear(
        'households',
        'your household',
        'state_name',
        '2026',
        'CA'
      );
      expect(edited2026.householdData.households?.['your household'].state_name).toEqual({
        '2025': 'CA',
        '2026': 'CA',
      });
      expect(edited2026.householdData.households?.['your household'].zip_code).toBeUndefined();
    });

    it('preserves existing ZIP when typing county_fips from scratch keystroke-by-keystroke', () => {
      let hh = Household.starter('us', '2026').setEntityVariableAtYear(
        'households',
        'your household',
        'zip_code',
        '2026',
        '10601'
      );
      for (const prefix of ['3', '36', '361', '3611', '36119']) {
        hh = hh.setGroupVariableAtYear(
          'households',
          'your household',
          'county_fips',
          '2026',
          prefix
        );
      }
      expect(hh.householdData.households?.['your household'].zip_code).toEqual({ '2026': '10601' });
      expect(hh.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '36119',
      });
    });

    it('preserves existing ZIP when clearing and retyping the same county_fips or reading scalar county_fips', () => {
      let hh = Household.starter('us', '2026')
        .setEntityVariableAtYear('households', 'your household', 'zip_code', '2026', '10601')
        .setEntityVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');

      // Clear and retype 36119 keystroke-by-keystroke
      for (const nextVal of ['', '3', '36', '361', '3611', '36119']) {
        hh = hh.setGroupVariableAtYear(
          'households',
          'your household',
          'county_fips',
          '2026',
          nextVal
        );
      }
      expect(hh.householdData.households?.['your household'].zip_code).toEqual({ '2026': '10601' });
      expect(hh.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '36119',
      });

      // Imported scalar county_fips displays for active year and editing does not clear ZIP prematurely
      const scalarHh = Household.fromAppInput({
        countryId: 'us',
        year: 2026,
        householdData: {
          people: { you: { age: { '2026': 35 } } },
          households: {
            'your household': {
              members: ['you'],
              zip_code: '10601',
              county_fips: '36119',
            },
          },
        },
      });
      expect(
        scalarHh.getGroupVariableAtYear('households', 'your household', 'county_fips', '2026')
      ).toBe('36119');
      const backspaced = scalarHh.setGroupVariableAtYear(
        'households',
        'your household',
        'county_fips',
        '2026',
        '3611'
      );
      expect(backspaced.householdData.households?.['your household'].zip_code).toBe('10601');

      // Clearing 36119 and typing a DIFFERENT county (36061) clears stale White Plains ZIP 10601
      let changed = hh;
      for (const nextVal of ['', '3', '36', '360', '3606', '36061']) {
        changed = changed.setGroupVariableAtYear(
          'households',
          'your household',
          'county_fips',
          '2026',
          nextVal
        );
      }
      expect(changed.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '36061',
      });
      expect(changed.householdData.households?.['your household'].zip_code).toBeUndefined();

      // Renaming household mid-edit (after clearing 36119) still clears stale ZIP when 36061 completes
      let renamedEdit = hh
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '')
        .withLabel('Renamed Household');
      for (const nextVal of ['3', '36', '360', '3606', '36061']) {
        renamedEdit = renamedEdit.setGroupVariableAtYear(
          'households',
          'your household',
          'county_fips',
          '2026',
          nextVal
        );
      }
      expect(renamedEdit.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '36061',
      });
      expect(renamedEdit.householdData.households?.['your household'].zip_code).toBeUndefined();

      // Switching to national SPM drops any partial county_fips (e.g. "36") while preserving ZIP
      const partialThenNational = hh
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36')
        .withSPM({ geography_kind: 'national' });
      expect(
        partialThenNational.householdData.households?.['your household'].county_fips
      ).toBeUndefined();
      expect(partialThenNational.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '10601',
      });

      // Imported household with numeric county_fips=36119 still clears stale ZIP 10601 when edited to 36061
      const importedNumeric = Household.fromAppInput({
        id: 'imported-num',
        countryId: 'us',
        year: 2026,
        spm: { geography_kind: 'national' },
        householdData: {
          people: { you: { age: { '2026': 35 } } },
          households: {
            'your household': {
              members: ['you'],
              state_name: { '2026': 'NY' },
              county_fips: { '2026': 36119 },
              zip_code: { '2026': '10601' },
            },
          },
        },
      });
      let editedImported = importedNumeric
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '');
      editedImported = editedImported.setGroupVariableAtYear(
        'households',
        'your household',
        'county_fips',
        '2026',
        '36061'
      );
      expect(editedImported.householdData.households?.['your household'].zip_code).toBeUndefined();

      // UK region edit clears accepted UK OA aliases (la_code_oa, constituency_code_oa, region_code_oa)
      const ukAliasHh = Household.fromAppInput({
        id: 'uk-alias',
        countryId: 'uk',
        year: 2026,
        householdData: {
          people: { you: { age: { '2026': 35 } } },
          households: {
            'your household': {
              members: ['you'],
              region: { '2026': 'SCOTLAND' },
              la_code_oa: { '2026': 'S12000036' },
              constituency_code_oa: { '2026': 'S14000022' },
              region_code_oa: { '2026': 'S99999999' },
            },
          },
        },
      });
      const ukWales = ukAliasHh.setGroupVariableAtYear(
        'households',
        'your household',
        'region',
        '2026',
        'WALES'
      );
      expect(ukWales.householdData.households?.['your household'].la_code_oa).toBeUndefined();
      expect(
        ukWales.householdData.households?.['your household'].constituency_code_oa
      ).toBeUndefined();
      expect(ukWales.householdData.households?.['your household'].region_code_oa).toBeUndefined();

      // UK local_authority edit clears stale itl3_code / itl2_code (Westminster TLI32 -> Tower Hamlets)
      const ukItlHh = Household.fromAppInput({
        id: 'uk-itl',
        countryId: 'uk',
        year: 2026,
        householdData: {
          people: { you: { age: { '2026': 35 } } },
          households: {
            'your household': {
              members: ['you'],
              region: { '2026': 'LONDON' },
              local_authority: { '2026': 'WESTMINSTER' },
              itl3_code: { '2026': 'TLI32' },
              itl2_code: { '2026': 'TLI3' },
            },
          },
        },
      });
      const ukTower = ukItlHh.setGroupVariableAtYear(
        'households',
        'your household',
        'local_authority',
        '2026',
        'TOWER_HAMLETS'
      );
      expect(ukTower.householdData.households?.['your household'].itl3_code).toBeUndefined();
      expect(ukTower.householdData.households?.['your household'].itl2_code).toBeUndefined();

      // Adding equivalent US state alias (state_name="NY" when state_code="NY" already exists)
      // preserves valid NYC county_fips="36061" and zip_code="10001"
      const nyAliasHh = Household.fromAppInput({
        id: 'ny-alias',
        countryId: 'us',
        year: 2026,
        householdData: {
          people: { you: { age: { '2026': 35 } } },
          households: {
            'your household': {
              members: ['you'],
              state_code: { '2026': 'NY' },
              county_fips: { '2026': '36061' },
              zip_code: { '2026': '10001' },
            },
          },
        },
      });
      const nyWithStateName = nyAliasHh.setGroupVariableAtYear(
        'households',
        'your household',
        'state_name',
        '2026',
        'NY'
      );
      expect(nyWithStateName.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '36061',
      });
      expect(nyWithStateName.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '10001',
      });

      // Adding first county_fips=36119 (Westchester) when zip_code=10001 (Manhattan) is set
      // clears the conflicting Manhattan ZIP while still preserving compatible 10601 + 36119
      const nyZipOnlyHh = Household.fromAppInput({
        id: 'ny-zip-only',
        countryId: 'us',
        year: 2026,
        householdData: {
          people: { you: { age: { '2026': 35 } } },
          households: {
            'your household': {
              members: ['you'],
              state_code: { '2026': 'NY' },
              zip_code: { '2026': '10001' },
            },
          },
        },
      });
      const westchesterEdited = nyZipOnlyHh
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(westchesterEdited.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '36119',
      });
      expect(
        westchesterEdited.householdData.households?.['your household'].zip_code
      ).toBeUndefined();

      // Exact 5-digit ZCTA compatibility: Bronx 10451 cleared for Westchester 36119,
      // while straddling 10470 + 36119 and CT planning region 06238 + 09110 are preserved
      const bronxVsWestchester = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setEntityVariableAtYear('households', 'your household', 'zip_code', '2026', '10451')
        .setEntityVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(
        bronxVsWestchester.householdData.households?.['your household'].zip_code
      ).toBeUndefined();

      const valid10470 = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setEntityVariableAtYear('households', 'your household', 'zip_code', '2026', '10470')
        .setEntityVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(valid10470.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '10470',
      });

      const ctPlanningRegion = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setEntityVariableAtYear('households', 'your household', 'zip_code', '2026', '06238')
        .setEntityVariableAtYear('households', 'your household', 'county_fips', '2026', '09110');
      expect(ctPlanningRegion.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '06238',
      });

      // Adding first compatible parent preserves existing US ZIP or UK OA
      const zipThenNy = Household.starter('us', '2026')
        .setEntityVariableAtYear('households', 'your household', 'zip_code', '2026', '10001')
        .setEntityVariableAtYear('households', 'your household', 'state_name', '2026', 'NY');
      expect(zipThenNy.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '10001',
      });

      const zipThenCa = Household.starter('us', '2026')
        .setEntityVariableAtYear('households', 'your household', 'zip_code', '2026', '10001')
        .setEntityVariableAtYear('households', 'your household', 'state_name', '2026', 'CA');
      expect(zipThenCa.householdData.households?.['your household'].zip_code).toBeUndefined();

      const ukOaThenScotland = Household.fromAppInput({
        id: 'uk-oa-only',
        countryId: 'uk',
        year: 2026,
        householdData: {
          people: { you: { age: { '2026': 35 } } },
          households: {
            'your household': {
              members: ['you'],
              oa_code: { '2026': 'S00135307' },
            },
          },
        },
      }).setGroupVariableAtYear('households', 'your household', 'region', '2026', 'SCOTLAND');
      expect(ukOaThenScotland.householdData.households?.['your household'].oa_code).toEqual({
        '2026': 'S00135307',
      });

      const ukOaThenWales = Household.fromAppInput({
        id: 'uk-oa-only-conflict',
        countryId: 'uk',
        year: 2026,
        householdData: {
          people: { you: { age: { '2026': 35 } } },
          households: {
            'your household': {
              members: ['you'],
              oa_code: { '2026': 'S00135307' },
            },
          },
        },
      }).setGroupVariableAtYear('households', 'your household', 'region', '2026', 'WALES');
      expect(ukOaThenWales.householdData.households?.['your household'].oa_code).toBeUndefined();

      // Round-14: numeric county_fips + state_name, zcta alias clearing, populated-only
      // ZIP check (94501 + SF 06075), UK UNKNOWN->NORTHERN_IRELAND & LA/BRMA->SCOTLAND,
      // and CT 2020 block + 2022 planning region (090093461011001 + 09140)
      const numericCountyNy = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', 36061)
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY');
      expect(numericCountyNy.householdData.households?.['your household'].county_fips).toEqual({
        '2026': 36061,
      });

      const zctaConflict = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', '10451')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(zctaConflict.householdData.households?.['your household'].zcta).toBeUndefined();

      const unpopWaterZip = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '94501')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '06075');
      expect(unpopWaterZip.householdData.households?.['your household'].zip_code).toBeUndefined();

      const ctBlockPlanningRegion = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear(
          'households',
          'your household',
          'block_geoid',
          '2026',
          '090093461011001'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09140');
      expect(
        ctBlockPlanningRegion.householdData.households?.['your household'].block_geoid
      ).toEqual({ '2026': '090093461011001' });

      const ukUnknownToNi = Household.fromAppInput({
        id: 'uk-unknown-ni',
        countryId: 'uk',
        year: 2025,
        householdData: {
          people: { you: { age: { '2025': 35 } } },
          households: {
            h: {
              members: ['you'],
              region: { '2025': 'UNKNOWN' },
              oa_code: { '2025': 'N20000795' },
              brma: { '2025': 'BELFAST' },
            },
          },
        },
      }).setGroupVariableAtYear('households', 'h', 'region', '2025', 'NORTHERN_IRELAND');
      expect(ukUnknownToNi.householdData.households?.h.oa_code).toEqual({ '2025': 'N20000795' });
      expect(ukUnknownToNi.householdData.households?.h.brma).toEqual({ '2025': 'BELFAST' });

      const ukLaBrmaToScotland = Household.fromAppInput({
        id: 'uk-edinburgh-scotland',
        countryId: 'uk',
        year: 2025,
        householdData: {
          people: { you: { age: { '2025': 35 } } },
          households: {
            h: {
              members: ['you'],
              local_authority: { '2025': 'CITY_OF_EDINBURGH' },
              brma: { '2025': 'LOTHIAN' },
            },
          },
        },
      }).setGroupVariableAtYear('households', 'h', 'region', '2025', 'SCOTLAND');
      expect(ukLaBrmaToScotland.householdData.households?.h.local_authority).toEqual({
        '2025': 'CITY_OF_EDINBURGH',
      });
      expect(ukLaBrmaToScotland.householdData.households?.h.brma).toEqual({ '2025': 'LOTHIAN' });

      // Round-15: in_nyc flag preserved for NY and cleared for Westchester 36119;
      // UK LSOA E01000098 preserved when adding LONDON
      const nycThenNy = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'in_nyc', '2026', true)
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY');
      expect(nycThenNy.householdData.households?.['your household'].in_nyc).toEqual({
        '2026': true,
      });

      const nycThenWestchester = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY')
        .setGroupVariableAtYear('households', 'your household', 'in_nyc', '2026', true)
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(
        nycThenWestchester.householdData.households?.['your household'].in_nyc
      ).toBeUndefined();

      const ukLsoaThenLondon = Household.starter('uk', '2025')
        .setGroupVariableAtYear('households', 'your household', 'lsoa_code', '2025', 'E01000098')
        .setGroupVariableAtYear('households', 'your household', 'region', '2025', 'LONDON');
      expect(ukLsoaThenLondon.householdData.households?.['your household'].lsoa_code).toEqual({
        '2025': 'E01000098',
      });

      // Round-16: named county preserved for NY & cleared for Westchester 36119;
      // UK region_code, display-name region, local_authority, and Isles of Scilly ward E06000053
      const namedCounty = Household.starter('us', '2026').setGroupVariableAtYear(
        'households',
        'your household',
        'county',
        '2026',
        'NEW_YORK_COUNTY_NY'
      );
      expect(
        namedCounty.setGroupVariableAtYear(
          'households',
          'your household',
          'state_name',
          '2026',
          'NY'
        ).householdData.households?.['your household'].county
      ).toEqual({ '2026': 'NEW_YORK_COUNTY_NY' });
      expect(
        namedCounty
          .withSPM({ geography_kind: 'county' })
          .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119')
          .householdData.households?.['your household'].county
      ).toBeUndefined();

      const ukNi = Household.starter('uk', '2026')
        .setGroupVariableAtYear('households', 'your household', 'oa_code', '2026', 'N20000795')
        .setGroupVariableAtYear('households', 'your household', 'brma', '2026', 'BELFAST');
      for (const [f, v] of [
        ['region_code', 'N99999999'],
        ['region', 'Northern Ireland'],
        ['local_authority', 'BELFAST'],
      ] as const) {
        const next = ukNi.setGroupVariableAtYear('households', 'your household', f, '2026', v);
        expect(next.householdData.households?.['your household'].oa_code).toEqual({
          '2026': 'N20000795',
        });
        expect(next.householdData.households?.['your household'].brma).toEqual({
          '2026': 'BELFAST',
        });
      }

      const scilly = Household.starter('uk', '2026')
        .setGroupVariableAtYear('households', 'your household', 'ward_code', '2026', 'E06000053')
        .setGroupVariableAtYear('households', 'your household', 'region', '2026', 'SOUTH_WEST');
      expect(scilly.householdData.households?.['your household'].ward_code).toEqual({
        '2026': 'E06000053',
      });

      // Round-17: UK equivalent region rewrite preserves OA & BRMA; UK ward_code N10000304
      // preserved for BELFAST; legacy LA CARLISLE clears Allerdale OA E00096409; US place_fips
      // 3651000 preserved for NY & Manhattan 36061, cleared for Westchester 36119
      const ukEquivRegion = Household.starter('uk', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'region',
          '2026',
          'Northern Ireland'
        )
        .setGroupVariableAtYear('households', 'your household', 'oa_code', '2026', 'N20000795')
        .setGroupVariableAtYear('households', 'your household', 'brma', '2026', 'BELFAST')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'region',
          '2026',
          'NORTHERN_IRELAND'
        );
      expect(ukEquivRegion.householdData.households?.['your household'].oa_code).toEqual({
        '2026': 'N20000795',
      });
      expect(ukEquivRegion.householdData.households?.['your household'].brma).toEqual({
        '2026': 'BELFAST',
      });

      const ukWardBelfast = Household.starter('uk', '2026')
        .setGroupVariableAtYear('households', 'your household', 'ward_code', '2026', 'N10000304')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'BELFAST'
        );
      expect(ukWardBelfast.householdData.households?.['your household'].ward_code).toEqual({
        '2026': 'N10000304',
      });

      const ukAllerdaleVsCarlisle = Household.starter('uk', '2026')
        .setGroupVariableAtYear('households', 'your household', 'oa_code', '2026', 'E00096409')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'CARLISLE'
        );
      expect(
        ukAllerdaleVsCarlisle.householdData.households?.['your household'].oa_code
      ).toBeUndefined();

      const ukAllerdaleVsCumberland = Household.starter('uk', '2026')
        .setGroupVariableAtYear('households', 'your household', 'oa_code', '2026', 'E00096409')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'CUMBERLAND'
        );
      expect(ukAllerdaleVsCumberland.householdData.households?.['your household'].oa_code).toEqual({
        '2026': 'E00096409',
      });

      const usPlaceNy = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '3651000')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY');
      expect(usPlaceNy.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '3651000',
      });

      const usPlaceWestchester = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county',
          '2026',
          'NEW_YORK_COUNTY_NY'
        )
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '3651000')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(
        usPlaceWestchester.householdData.households?.['your household'].place_fips
      ).toBeUndefined();
      expect(
        usPlaceWestchester.householdData.households?.['your household'].county
      ).toBeUndefined();

      const usPlaceManhattan = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '3651000')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36061');
      expect(usPlaceManhattan.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '3651000',
      });

      // Round-18: 5-digit place_fips="51000" preserved for NY; Yorkshire display label rewrite
      // preserves Sheffield OA/BRMA; first-county add clears incompatible school_district & keeps compatible
      const usPlace5Ny = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '51000')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY');
      expect(usPlace5Ny.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '51000',
      });

      const sheffield = Household.starter('uk', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'region',
          '2026',
          'Yorkshire and the Humber'
        )
        .setGroupVariableAtYear('households', 'your household', 'oa_code', '2026', 'E00038827')
        .setGroupVariableAtYear('households', 'your household', 'brma', '2026', 'SHEFFIELD')
        .setGroupVariableAtYear('households', 'your household', 'region', '2026', 'YORKSHIRE');
      expect(sheffield.householdData.households?.['your household'].oa_code).toEqual({
        '2026': 'E00038827',
      });
      expect(sheffield.householdData.households?.['your household'].brma).toEqual({
        '2026': 'SHEFFIELD',
      });

      const incompatSchool = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '5307710'
        )
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '06037');
      expect(
        incompatSchool.householdData.households?.['your household'].school_district
      ).toBeUndefined();

      const compatSchool = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '0622710'
        )
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '06037');
      expect(compatSchool.householdData.households?.['your household'].school_district).toEqual({
        '2026': '0622710',
      });

      // Round-19: integer CD preserved when adding compatible state; first-county add
      // keeps only highest-specificity sub-county dependent when 2+ survive; withSPM
      // preserves valid 4-digit unpadded county_fips ("6037") while dropping partial prefixes
      const cdThenNy = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'congressional_district_geoid',
          '2026',
          3612
        )
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 36);
      expect(
        cdThenNy.householdData.households?.['your household'].congressional_district_geoid
      ).toEqual({ '2026': 3612 });

      const yubaCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '95941')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'congressional_district_geoid',
          '2026',
          601
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '06115');
      expect(yubaCounty.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '95941',
      });
      expect(
        yubaCounty.householdData.households?.['your household'].congressional_district_geoid
      ).toBeUndefined();

      const laUnpaddedNational = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 6)
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '6037')
        .withSPM({ geography_kind: 'national' });
      expect(laUnpaddedNational.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '6037',
      });

      // Round-20: unpadded 4-digit county_fips "6037" (and ambiguous "2013" on SPM exit)
      // clears conflicting ZIP 10001; false city flag (in_nyc=false) does not defeat
      // first-state cross-state straddler pruning (ZIP 97910 + CBSA 36620 + state_fips=16)
      const unpadded6037 = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '10001')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '6037')
        .withSPM({ geography_kind: 'national' });
      expect(unpadded6037.householdData.households?.['your household'].zip_code).toBeUndefined();
      expect(unpadded6037.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '6037',
      });

      const unpadded2013 = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '10001')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '2013')
        .withSPM({ geography_kind: 'national' });
      expect(unpadded2013.householdData.households?.['your household'].zip_code).toBeUndefined();

      const idahoStraddlers = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '97910')
        .setGroupVariableAtYear('households', 'your household', 'cbsa_code', '2026', '36620')
        .setGroupVariableAtYear('households', 'your household', 'in_nyc', '2026', false)
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 16);
      expect(idahoStraddlers.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '97910',
      });
      expect(
        idahoStraddlers.householdData.households?.['your household'].cbsa_code
      ).toBeUndefined();

      // Round-21: ZIP 10708 + in_yonkers=false preserved on Westchester 36119;
      // 4-digit ZIP string "2139" preserved for MA (25); committed 4-digit county "2013"
      // under national SPM immediately clears conflicting ZIP 10001
      const yonkersFalse = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '10708')
        .setGroupVariableAtYear('households', 'your household', 'in_yonkers', '2026', false)
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(yonkersFalse.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '10708',
      });
      expect(yonkersFalse.householdData.households?.['your household'].in_yonkers).toEqual({
        '2026': false,
      });

      const cambridgeZip = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '2139')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 25);
      expect(cambridgeZip.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '2139',
      });

      const national2013 = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'national' })
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '10001')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '2013');
      expect(national2013.householdData.households?.['your household'].zip_code).toBeUndefined();

      // Round-22: named county="WESTCHESTER_COUNTY_NY" preserves ZIP 10708 + in_yonkers=false;
      // strictly contained ZIP 10708 + place_fips 49121 both survive county_fips="36119"
      const namedWestchester = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '10708')
        .setGroupVariableAtYear('households', 'your household', 'in_yonkers', '2026', false)
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county',
          '2026',
          'WESTCHESTER_COUNTY_NY'
        );
      expect(namedWestchester.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '10708',
      });
      expect(namedWestchester.householdData.households?.['your household'].in_yonkers).toEqual({
        '2026': false,
      });

      const mountVernon10708 = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '10708')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '49121')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(mountVernon10708.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '10708',
      });
      expect(mountVernon10708.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '49121',
      });

      // Round-23:
      // 1. CT legacy county 09005 ignores overlapping planning region 09160 so ZIP 06794 + place 52770 both survive
      const ctLegacyCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '06794')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '52770')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09005');
      expect(ctLegacyCounty.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '06794',
      });
      expect(ctLegacyCounty.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '52770',
      });

      // 2. Redundant state_name="AL" with strictly-in-state ZIP 36027 preserves CBSA 17980
      const alabamaCbsa = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '36027')
        .setGroupVariableAtYear('households', 'your household', 'cbsa_code', '2026', '17980')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'AL');
      expect(alabamaCbsa.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '36027',
      });
      expect(alabamaCbsa.householdData.households?.['your household'].cbsa_code).toEqual({
        '2026': '17980',
      });

      // 3. Unpadded place_fips "2690" survives CT county_fips 09005 just like "02690"
      const ctUnpaddedPlace = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'CT')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '2690')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09005');
      expect(ctUnpaddedPlace.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '2690',
      });

      // Round-24:
      // 1. Unpadded PUMA "4103" survives adding state_name="NY"
      const nyUnpaddedPuma = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'puma', '2026', '4103')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY');
      expect(nyUnpaddedPuma.householdData.households?.['your household'].puma).toEqual({
        '2026': '4103',
      });

      // 2. Post-2020 USPS ZIP 97129 (Hillsboro, OR) survives OR state + 41067 county
      const hillsboroZip = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '97129')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'OR')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '41067');
      expect(hillsboroZip.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '97129',
      });

      // Round-25: typing county_fips "20209" digit-by-digit with county SPM enabled
      // does not cache transient "2020" as Anchorage 02020 and preserves ZIP "66012"
      let typed20209 = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '66012');
      for (const prefix of ['2', '20', '202', '2020', '20209']) {
        typed20209 = typed20209.setGroupVariableAtYear(
          'households',
          'your household',
          'county_fips',
          '2026',
          prefix
        );
      }
      const pasted20209 = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '66012')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '20209');
      expect(typed20209.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '66012',
      });
      expect(typed20209.toV1CreationPayload()).toEqual(pasted20209.toV1CreationPayload());

      // Round-26:
      // 1. Removing county_fips clears cached lastCompleteCounty so a subsequent
      //    ZIP + compatible county edit preserves the ZIP (no stale LA county memory)
      const removedThenReadded = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '06037')
        .removeEntityVariable('households', 'your household', 'county_fips')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '10601')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(removedThenReadded.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '10601',
      });

      // 2. UK BRMA display name with '&' ("Bradford & South Dales") survives adding region="YORKSHIRE"
      const ukBrmaAmp = Household.starter('uk', '2025')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'brma',
          '2025',
          'Bradford & South Dales'
        )
        .setGroupVariableAtYear('households', 'your household', 'region', '2025', 'YORKSHIRE');
      expect(ukBrmaAmp.householdData.households?.['your household'].brma).toEqual({
        '2025': 'Bradford & South Dales',
      });

      // Round-27:
      // 12. Saved numeric UK BRMA index 0 (ASHFORD) survives selecting SOUTH_EAST
      const ukNumericBrma0 = Household.starter('uk', '2026')
        .setGroupVariableAtYear('households', 'your household', 'brma', '2026', 0)
        .setGroupVariableAtYear('households', 'your household', 'region', '2026', 'SOUTH_EAST');
      expect(ukNumericBrma0.householdData.households?.['your household'].brma).toEqual({
        '2026': 0,
      });

      // 13. Saved UK BRMA "Bolton & Bury" survives adding compatible LA "ROCHDALE"
      const ukBrmaBoltonRochdale = Household.starter('uk', '2026')
        .setGroupVariableAtYear('households', 'your household', 'brma', '2026', 'Bolton & Bury')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'ROCHDALE'
        );
      expect(ukBrmaBoltonRochdale.householdData.households?.['your household'].brma).toEqual({
        '2026': 'Bolton & Bury',
      });

      // 14. Selecting DOÑA_ANA_COUNTY_NM clears incompatible Santa Fe ZIP 87501
      const usDonaAna = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '87501')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county',
          '2026',
          'DOÑA_ANA_COUNTY_NM'
        );
      expect(usDonaAna.householdData.households?.['your household'].zip_code).toBeUndefined();

      // Round-28: Saved state_code=42 (StateCode.TX.index) + Dallas ZIP 75201 preserves ZIP
      // when reselecting TX in the state picker (both state_code='TX' and state_name='TX'),
      // while state_fips=42 (PA) treats 42 as Pennsylvania FIPS.
      const savedTxOrdinalSameField = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 42)
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '75201')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'TX');
      expect(savedTxOrdinalSameField.householdData.households?.['your household'].zip_code).toEqual(
        { '2026': '75201' }
      );

      const savedTxOrdinalAlias = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 42)
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '75201')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'TX');
      expect(savedTxOrdinalAlias.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '75201',
      });

      const savedPaFips = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 42)
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '19103')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 48);
      expect(savedPaFips.householdData.households?.['your household'].zip_code).toBeUndefined();

      // Round-29:
      // APP-A: Exact unpopulated-ZCTA (89437 -> Storey NV 32029, 32899 -> Brevard FL 12009)
      // and territory postal ZIP (00802 -> St. Thomas VI 78030) compatibility before SCF fallback
      const unpop89437Ca = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '89437')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'CA');
      expect(unpop89437Ca.householdData.households?.['your household'].zip_code).toBeUndefined();

      const unpop89437Washoe = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '89437')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '32031');
      expect(
        unpop89437Washoe.householdData.households?.['your household'].zip_code
      ).toBeUndefined();

      const unpop89437Nv = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '89437')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NV');
      expect(unpop89437Nv.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '89437',
      });

      const unpop89437Storey = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '89437')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '32029');
      expect(unpop89437Storey.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '89437',
      });

      const unpop32899Brevard = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '32899')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '12009');
      expect(unpop32899Brevard.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '32899',
      });

      const unpop32899Orange = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '32899')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '12095');
      expect(
        unpop32899Orange.householdData.households?.['your household'].zip_code
      ).toBeUndefined();

      const terr00802Vi = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '00802')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'VI');
      expect(terr00802Vi.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '00802',
      });

      const terr00802StThomas = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '00802')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '78030');
      expect(terr00802StThomas.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '00802',
      });

      const terr00802StCroix = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '00802')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '78010');
      expect(
        terr00802StCroix.householdData.households?.['your household'].zip_code
      ).toBeUndefined();

      // APP-B: Saved numeric US county enum ordinal 1997 (New York County, NY) survives NY and clears on CA
      const savedCounty1997Ny = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county', '2026', 1997)
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY');
      expect(savedCounty1997Ny.householdData.households?.['your household'].county).toEqual({
        '2026': 1997,
      });

      const savedCounty1997Ca = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county', '2026', 1997)
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'CA');
      expect(savedCounty1997Ca.householdData.households?.['your household'].county).toBeUndefined();

      // Round-31 (#9): Empty zip_code="" does not clear compatible three_digit_zip_code="106"
      // when adding Westchester County 36119
      const emptyZipPrefix106 = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'three_digit_zip_code',
          '2026',
          '106'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(
        emptyZipPrefix106.householdData.households?.['your household'].three_digit_zip_code
      ).toEqual({
        '2026': '106',
      });

      // Round-32 (#7): UNKNOWN sentinel in zip_code or zcta does not clear compatible
      // three_digit_zip_code="106" when adding Westchester County 36119
      const unknownZipPrefix106 = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', 'UNKNOWN')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'three_digit_zip_code',
          '2026',
          '106'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(
        unknownZipPrefix106.householdData.households?.['your household'].three_digit_zip_code
      ).toEqual({
        '2026': '106',
      });

      const unknownZctaPrefix106 = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', 'unknown')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'three_digit_zip_code',
          '2026',
          '106'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(
        unknownZctaPrefix106.householdData.households?.['your household'].three_digit_zip_code
      ).toEqual({
        '2026': '106',
      });

      // Round-34 (#11): Greater London -> LONDON rewrite preserves local_authority="HILLINGDON"
      const greaterLondonToLondon = Household.starter('uk', '2026')
        .setGroupVariableAtYear('households', 'your household', 'region', '2026', 'Greater London')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'HILLINGDON'
        )
        .setGroupVariableAtYear('households', 'your household', 'region', '2026', 'LONDON');
      expect(
        greaterLondonToLondon.householdData.households?.['your household'].local_authority
      ).toEqual({
        '2026': 'HILLINGDON',
      });

      // Round-34 (#12): Adding local_authority="ASHFORD" when both constituency_code="E14001069"
      // and brma="CANTERBURY" straddle Ashford prunes to highest-specificity dependent so
      // no collectively empty 3-way intersection is submitted
      const ashfordTriple = Household.starter('uk', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'constituency_code',
          '2026',
          'E14001069'
        )
        .setGroupVariableAtYear('households', 'your household', 'brma', '2026', 'CANTERBURY')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'ASHFORD'
        );
      expect(ashfordTriple.householdData.households?.['your household'].constituency_code).toEqual({
        '2026': 'E14001069',
      });
      expect(ashfordTriple.householdData.households?.['your household'].brma).toBeUndefined();

      // Round-34 (P0 OGL-only): Belfast BRMA is not compatible with Antrim & Newtownabbey LA
      const antrimBelfast = Household.starter('uk', '2026')
        .setGroupVariableAtYear('households', 'your household', 'brma', '2026', 'BELFAST')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'ANTRIM_AND_NEWTOWNABBEY'
        );
      expect(antrimBelfast.householdData.households?.['your household'].brma).toBeUndefined();

      // Round-35 (#11): Adding local_authority="CROYDON" to E14001527 + OUTER_SOUTH_LONDON
      // preserves all three fields because their 3-way intersection is non-empty (E00005398)
      const croydonTriple = Household.starter('uk', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'constituency_code',
          '2026',
          'E14001527'
        )
        .setGroupVariableAtYear(
          'households',
          'your household',
          'brma',
          '2026',
          'OUTER_SOUTH_LONDON'
        )
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'CROYDON'
        );
      expect(croydonTriple.householdData.households?.['your household'].constituency_code).toEqual({
        '2026': 'E14001527',
      });
      expect(croydonTriple.householdData.households?.['your household'].brma).toEqual({
        '2026': 'OUTER_SOUTH_LONDON',
      });
      expect(croydonTriple.householdData.households?.['your household'].local_authority).toEqual({
        '2026': 'CROYDON',
      });

      // Round-37 (#7): Adding state_code="KS" when unqualified puma="01000" and
      // cbsa_code="28140" both match KS (but have empty intersection inside KS) prunes
      // cbsa_code and preserves puma="01000" so the submitted household is valid.
      const kansasPumaCbsa = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'puma', '2026', '01000')
        .setGroupVariableAtYear('households', 'your household', 'cbsa_code', '2026', '28140')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'KS');
      expect(kansasPumaCbsa.householdData.households?.['your household'].puma).toEqual({
        '2026': '01000',
      });
      expect(kansasPumaCbsa.householdData.households?.['your household'].cbsa_code).toBeUndefined();

      // Round-38 (#10): Adding state_code="MD" to puma="00101" + cbsa_code="25180"
      // preserves both because Washington County, MD (24043) matches both PUMA and CBSA.
      const marylandPumaCbsa = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'puma', '2026', '00101')
        .setGroupVariableAtYear('households', 'your household', 'cbsa_code', '2026', '25180')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'MD');
      expect(marylandPumaCbsa.householdData.households?.['your household'].puma).toEqual({
        '2026': '00101',
      });
      expect(marylandPumaCbsa.householdData.households?.['your household'].cbsa_code).toEqual({
        '2026': '25180',
      });

      // Round-39 (#7): Adding state_code="MD" to puma="00101" + sldu="002" + cbsa_code="25180"
      // preserves all four jointly compatible Washington County, MD inputs.
      const marylandQuad = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'puma', '2026', '00101')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '002')
        .setGroupVariableAtYear('households', 'your household', 'cbsa_code', '2026', '25180')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'MD');
      expect(marylandQuad.householdData.households?.['your household'].puma).toEqual({
        '2026': '00101',
      });
      expect(marylandQuad.householdData.households?.['your household'].sldu).toEqual({
        '2026': '002',
      });
      expect(marylandQuad.householdData.households?.['your household'].cbsa_code).toEqual({
        '2026': '25180',
      });

      // Round-40 (#8): Adding state_code="CA" to cross-state border ZIP "89019" +
      // PUMA "07101" preserves both (San Bernardino County, CA, not Inyo County).
      const caBorderZipPuma = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '89019')
        .setGroupVariableAtYear('households', 'your household', 'puma', '2026', '07101')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'CA');
      expect(caBorderZipPuma.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '89019',
      });
      expect(caBorderZipPuma.householdData.households?.['your household'].puma).toEqual({
        '2026': '07101',
      });

      // Round-41 (#6): Adding state_fips=0 alongside Armed Forces state_code="AE"
      // preserves state_code="AE" instead of wiping it and leaving invalid FIPS 0 alone.
      const armedForcesFipsZero = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'AE')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 0);
      expect(armedForcesFipsZero.householdData.households?.['your household'].state_code).toEqual({
        '2026': 'AE',
      });
      expect(armedForcesFipsZero.householdData.households?.['your household'].state_fips).toEqual({
        '2026': 0,
      });

      // Round-42 (#7): Switching Armed Forces state_code AE -> AP with shared state_fips=0
      // and AE ZIP 09012 clears the stale incompatible AE ZIP.
      const armedForcesSwitch = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'AE')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 0)
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '09012')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'AP');
      expect(armedForcesSwitch.householdData.households?.['your household'].state_code).toEqual({
        '2026': 'AP',
      });
      expect(
        armedForcesSwitch.householdData.households?.['your household'].zip_code
      ).toBeUndefined();

      // Adding state_code="AP" when state_fips=0 and AE ZIP 09012 are already set
      // clears incompatible 09012 while keeping state_fips=0; adding "AE" keeps both.
      const fipsZeroThenAp = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 0)
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '09012')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'AP');
      expect(fipsZeroThenAp.householdData.households?.['your household'].state_code).toEqual({
        '2026': 'AP',
      });
      expect(fipsZeroThenAp.householdData.households?.['your household'].state_fips).toEqual({
        '2026': 0,
      });
      expect(fipsZeroThenAp.householdData.households?.['your household'].zip_code).toBeUndefined();

      const fipsZeroThenAe = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 0)
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '09012')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'AE');
      expect(fipsZeroThenAe.householdData.households?.['your household'].state_code).toEqual({
        '2026': 'AE',
      });
      expect(fipsZeroThenAe.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '09012',
      });

      // Round-43: Adding matching Armed Forces state_code="AE" preserves valid ZIP+4 "09012-1234",
      // while adding incompatible "AP" clears it.
      const aeZipPlus4 = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '09012-1234')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'AE');
      expect(aeZipPlus4.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '09012-1234',
      });
      const apZipPlus4 = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '09012-1234')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'AP');
      expect(apZipPlus4.householdData.households?.['your household'].zip_code).toBeUndefined();

      // Round-44 (#14): Adding successor local_authority="CUMBERLAND" preserves compatible
      // historical Carlisle code local_authority_code="E07000028".
      const carlisleCumberland = Household.starter('uk', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority_code',
          '2026',
          'E07000028'
        )
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'CUMBERLAND'
        );
      expect(
        carlisleCumberland.householdData.households?.['your household'].local_authority_code
      ).toEqual({ '2026': 'E07000028' });
      expect(
        carlisleCumberland.householdData.households?.['your household'].local_authority
      ).toEqual({ '2026': 'CUMBERLAND' });

      // Round-44 (#15): Adding state_code="PW" preserves valid Palau ZIP+4 "96939-1234",
      // while clearing incompatible Guam ZIP "96910".
      const palauZip = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '96939-1234')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'PW');
      expect(palauZip.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '96939-1234',
      });
      const palauWrongZip = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '96910')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'PW');
      expect(palauWrongZip.householdData.households?.['your household'].zip_code).toBeUndefined();

      // Round-45 (#13): Outlying territories outside the 50+DC+PR ZCTA spine clear zcta
      // (while zip_code remains retained) for PW, GU, MP, VI and VI county_fips.
      for (const [zcta, state] of [
        ['96939', 'PW'],
        ['96910', 'GU'],
        ['96950', 'MP'],
        ['00820', 'VI'],
      ] as const) {
        const terrZcta = Household.starter('us', '2026')
          .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', zcta)
          .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', state);
        expect(terrZcta.householdData.households?.['your household'].zcta).toBeUndefined();
      }
      const viCountyZcta = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', '00820')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '78010');
      expect(viCountyZcta.householdData.households?.['your household'].zcta).toBeUndefined();

      // Round-46 (#13): Compatible place_fips="01000" (Albany, OR) + puma="04301" (Linn County)
      // survives adding state_name="OR", while county-overlapping but block-disjoint
      // place_fips="00460" + puma="01403" in AL clears the incompatible PUMA.
      const orPlacePuma = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '01000')
        .setGroupVariableAtYear('households', 'your household', 'puma', '2026', '04301')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'OR');
      expect(orPlacePuma.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '01000',
      });
      expect(orPlacePuma.householdData.households?.['your household'].puma).toEqual({
        '2026': '04301',
      });

      const alDisjointPlacePuma = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '00460')
        .setGroupVariableAtYear('households', 'your household', 'puma', '2026', '01403')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'AL');
      expect(alDisjointPlacePuma.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '00460',
      });
      expect(alDisjointPlacePuma.householdData.households?.['your household'].puma).toBeUndefined();

      // Round-47: 3-field compatible place_fips="26400" + sldu="005" + cbsa_code="38900"
      // survives adding state_name="OR" (resolves Yamhill County 41071, $23,064 FMR),
      // while incompatible CBSA "41420" + puma "07100" clears CBSA.
      const orPlaceSlduCbsa = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '26400')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '005')
        .setGroupVariableAtYear('households', 'your household', 'cbsa_code', '2026', '38900')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'OR');
      expect(orPlaceSlduCbsa.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '26400',
      });
      expect(orPlaceSlduCbsa.householdData.households?.['your household'].sldu).toEqual({
        '2026': '005',
      });
      expect(orPlaceSlduCbsa.householdData.households?.['your household'].cbsa_code).toEqual({
        '2026': '38900',
      });

      const orDisjointPlacePumaCbsa = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '26400')
        .setGroupVariableAtYear('households', 'your household', 'puma', '2026', '09300')
        .setGroupVariableAtYear('households', 'your household', 'cbsa_code', '2026', '38900')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'OR');
      expect(
        orDisjointPlacePumaCbsa.householdData.households?.['your household'].cbsa_code
      ).toBeUndefined();

      // Round-48 (#7): Valid short 3-digit county_fips="061" survives adding state_name="NY",
      // while invalid short county_fips="061" clears when adding state_name="WY".
      const shortCfThenNy = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '061')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY');
      expect(shortCfThenNy.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '061',
      });
      const shortCfThenWy = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '061')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'WY');
      expect(
        shortCfThenWy.householdData.households?.['your household'].county_fips
      ).toBeUndefined();

      // Round-48 (#8): Compatible place_fips="58400" + border three_digit_zip_code="717"
      // survives adding state_name="AR" (resolves Ouachita County 05103).
      const arPlaceZip3 = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '58400')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'three_digit_zip_code',
          '2026',
          '717'
        )
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'AR');
      expect(arPlaceZip3.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '58400',
      });
      expect(arPlaceZip3.householdData.households?.['your household'].three_digit_zip_code).toEqual(
        {
          '2026': '717',
        }
      );

      // Round-48 (#9): Conflicting locality flag in_nyc=false beside place_fips="51000"
      // clears when adding state_name="NY" (avoiding GeographyConflictError).
      const nycPlaceFalseFlag = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '51000')
        .setGroupVariableAtYear('households', 'your household', 'in_nyc', '2026', false)
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY');
      expect(nycPlaceFalseFlag.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '51000',
      });
      expect(nycPlaceFalseFlag.householdData.households?.['your household'].in_nyc).toBeUndefined();

      // Round-49 (#10a): county_fips="007" + zip_code="02861" + state_name="MA" qualifies 007 -> 25007
      // (Dukes County) and clears incompatible ZIP 02861 (Bristol MA 25005 / Providence RI 44007).
      const shortCfZipMa = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '007')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '02861')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'MA');
      expect(shortCfZipMa.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '007',
      });
      expect(shortCfZipMa.householdData.households?.['your household'].zip_code).toBeUndefined();

      // Round-49 (#10b): Numeric short county_fips=61 + state_name="NY" preserves 61 (Manhattan 36061).
      const numShortCfNy = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', 61)
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY');
      expect(numShortCfNy.householdData.households?.['your household'].county_fips).toEqual({
        '2026': 61,
      });

      // Round-49 (#10c): Switching county SPM -> national SPM preserves valid short county_fips="061" paired with NY.
      const spmSwitchShortCf = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '061')
        .withSPM({ geography_kind: 'national' });
      expect(spmSwitchShortCf.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '061',
      });

      // Round-49 (#11): place_fips="58400" + ordinary non-ZCTA postal zip_code="71719" + state_name="AR"
      // preserves ZIP 71719 via ZIP3 "717" fallback (resolving Ouachita County 05103).
      const arPlacePostalZip = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '58400')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '71719')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'AR');
      expect(arPlacePostalZip.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '58400',
      });
      expect(arPlacePostalZip.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '71719',
      });

      // Round-49 (#12a): sldl="090" (strictly inside Yonkers) + in_yonkers=false + state_name="NY"
      // clears conflicting in_yonkers=false.
      const yonkersSldlFalse = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'sldl', '2026', '090')
        .setGroupVariableAtYear('households', 'your household', 'in_yonkers', '2026', false)
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY');
      expect(yonkersSldlFalse.householdData.households?.['your household'].sldl).toEqual({
        '2026': '090',
      });
      expect(
        yonkersSldlFalse.householdData.households?.['your household'].in_yonkers
      ).toBeUndefined();

      // Round-49 (#12b): Exact Yonkers block 361190001011000 + in_yonkers=false + state_name="NY"
      // clears conflicting in_yonkers=false.
      const yonkersBlockFalse = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'block_geoid',
          '2026',
          '361190001011000'
        )
        .setGroupVariableAtYear('households', 'your household', 'in_yonkers', '2026', false)
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY');
      expect(yonkersBlockFalse.householdData.households?.['your household'].block_geoid).toEqual({
        '2026': '361190001011000',
      });
      expect(
        yonkersBlockFalse.householdData.households?.['your household'].in_yonkers
      ).toBeUndefined();

      // Round-50 (#7): Switching to national SPM with zip_code="10470" + short county_fips="119"
      // (no explicit state) preserves "119" (Westchester 36119) via sibling ZIP disambiguation.
      const spmSiblingShortCf = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '10470')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '119')
        .withSPM({ geography_kind: 'national' });
      expect(spmSiblingShortCf.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '119',
      });
      expect(spmSiblingShortCf.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '10470',
      });

      // Round-50 (#8): sldl="090" + in_yonkers=false + county_fips="36119" clears conflicting
      // in_yonkers=false via joint flag compatibility check.
      const yonkersSldlCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'sldl', '2026', '090')
        .setGroupVariableAtYear('households', 'your household', 'in_yonkers', '2026', false)
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(yonkersSldlCounty.householdData.households?.['your household'].sldl).toEqual({
        '2026': '090',
      });
      expect(yonkersSldlCounty.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '36119',
      });
      expect(
        yonkersSldlCounty.householdData.households?.['your household'].in_yonkers
      ).toBeUndefined();

      // Round-51 (#8a): zcta="UNKNOWN" sentinel does not prevent sibling ZIP 10470 from preserving county_fips="119" on SPM switch.
      const spmUnknownZcta = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '10470')
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', 'UNKNOWN')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '119')
        .withSPM({ geography_kind: 'national' });
      expect(spmUnknownZcta.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '119',
      });

      // Round-51 (#8b): Explicit false state flag in_mt=false disambiguates zip_code="57717" + county_fips="011" -> WY 56011 on SPM switch.
      const spmFalseStateFlag = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '57717')
        .setGroupVariableAtYear('households', 'your household', 'in_mt', '2026', false)
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '011')
        .withSPM({ geography_kind: 'national' });
      expect(spmFalseStateFlag.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '011',
      });

      // Round-51 (#9): Switching to national SPM with zip_code="57717" + county_fips="011" + puma="5600200"
      // preserves BOTH the short county "011" AND the disambiguating compatible PUMA "5600200".
      const spmKeepPuma = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '57717')
        .setGroupVariableAtYear('households', 'your household', 'puma', '2026', '5600200')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '011')
        .withSPM({ geography_kind: 'national' });
      expect(spmKeepPuma.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '011',
      });
      expect(spmKeepPuma.householdData.households?.['your household'].puma).toEqual({
        '2026': '5600200',
      });
      expect(spmKeepPuma.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '57717',
      });

      // Round-52 (#13): Named county disambiguates short county_fips="011" + zip_code="57717"
      // to WY 56011 instead of MT 30011 on SPM switch, preserving county="CROOK_COUNTY_WY".
      const spmNamedCountyDisambig = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'county', '2026', 'CROOK_COUNTY_WY')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '57717')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '011')
        .withSPM({ geography_kind: 'national' });
      expect(spmNamedCountyDisambig.householdData.households?.['your household'].county).toEqual({
        '2026': 'CROOK_COUNTY_WY',
      });
      expect(
        spmNamedCountyDisambig.householdData.households?.['your household'].county_fips
      ).toEqual({
        '2026': '011',
      });
      expect(spmNamedCountyDisambig.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '57717',
      });

      // Round-52 (#14): Field-specific zero sentinel puma="00000" is ignored on SPM switch,
      // preserving short county_fips="011" alongside zip_code="57717" + in_mt=false.
      const spmZeroPumaSentinel = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '57717')
        .setGroupVariableAtYear('households', 'your household', 'in_mt', '2026', false)
        .setGroupVariableAtYear('households', 'your household', 'puma', '2026', '00000')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '011')
        .withSPM({ geography_kind: 'national' });
      expect(spmZeroPumaSentinel.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '011',
      });

      // Round-52 (#15): Adding Connecticut planning region county_fips="09110" preserves
      // tract-overlapping legacy county="TOLLAND_COUNTY_CT" (09013), and vice versa.
      const ctPrPreservesLegacy = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county',
          '2026',
          'TOLLAND_COUNTY_CT'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09110');
      expect(ctPrPreservesLegacy.householdData.households?.['your household'].county).toEqual({
        '2026': 'TOLLAND_COUNTY_CT',
      });
      expect(ctPrPreservesLegacy.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '09110',
      });

      const ctLegacyPreservesPr = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09110')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county',
          '2026',
          'TOLLAND_COUNTY_CT'
        );
      expect(ctLegacyPreservesPr.householdData.households?.['your household'].county).toEqual({
        '2026': 'TOLLAND_COUNTY_CT',
      });
      expect(ctLegacyPreservesPr.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '09110',
      });

      // Round-53 (#6): Entering state_fips=0 after military ZIP "09012-1234" preserves the ZIP.
      const milZipThenZeroFips = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '09012-1234')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 0);
      expect(milZipThenZeroFips.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '09012-1234',
      });
      expect(milZipThenZeroFips.householdData.households?.['your household'].state_fips).toEqual({
        '2026': 0,
      });

      // Round-53 (#7): Adding CT planning region 09130 to NEW_LONDON_COUNTY_CT + ZIP 06415
      // clears ZIP 06415 because no block lies in the 3-way intersection (09011, 09130, 06415),
      // while preserving ZIP 06371 which does lie in (09011, 09130).
      const ct3WayConflict = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county',
          '2026',
          'NEW_LONDON_COUNTY_CT'
        )
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '06415')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09130');
      expect(ct3WayConflict.householdData.households?.['your household'].county).toEqual({
        '2026': 'NEW_LONDON_COUNTY_CT',
      });
      expect(ct3WayConflict.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '09130',
      });
      expect(ct3WayConflict.householdData.households?.['your household'].zip_code).toBeUndefined();

      const ct3WayValid = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county',
          '2026',
          'NEW_LONDON_COUNTY_CT'
        )
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '06371')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09130');
      expect(ct3WayValid.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '06371',
      });

      // Round-53 (#8): Changing CT legacy county from TOLLAND_COUNTY_CT to NEW_LONDON_COUNTY_CT
      // preserves compatible CT planning region county_fips="09150".
      const ctCountyEditKeepsPr = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09150')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county',
          '2026',
          'TOLLAND_COUNTY_CT'
        )
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county',
          '2026',
          'NEW_LONDON_COUNTY_CT'
        );
      expect(ctCountyEditKeepsPr.householdData.households?.['your household'].county).toEqual({
        '2026': 'NEW_LONDON_COUNTY_CT',
      });
      expect(ctCountyEditKeepsPr.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '09150',
      });

      // Round-54 (#8): Adding CT planning region 09190 to FAIRFIELD_COUNTY_CT + ZIP 06880 + sldu 028
      // preserves all four fields because block 090010506001000 satisfies the joint intersection.
      const ct4WayValid = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county',
          '2026',
          'FAIRFIELD_COUNTY_CT'
        )
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '06880')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '028')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09190');
      expect(ct4WayValid.householdData.households?.['your household'].county).toEqual({
        '2026': 'FAIRFIELD_COUNTY_CT',
      });
      expect(ct4WayValid.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '09190',
      });
      expect(ct4WayValid.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '06880',
      });
      expect(ct4WayValid.householdData.households?.['your household'].sldu).toEqual({
        '2026': '028',
      });

      // Round-55 (#5): Only populated CT blocks belong in usCtBlockTuples, so adding
      // county="FAIRFIELD_COUNTY_CT" to county_fips="09190" + puma="20904" + cd=904
      // drops incompatible puma="20904" instead of sending an unpopulated-only 4-way combo.
      const ctUnpopPumaPruned = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09190')
        .setGroupVariableAtYear('households', 'your household', 'puma', '2026', '20904')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'congressional_district_geoid',
          '2026',
          904
        )
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county',
          '2026',
          'FAIRFIELD_COUNTY_CT'
        );
      expect(ctUnpopPumaPruned.householdData.households?.['your household'].county).toEqual({
        '2026': 'FAIRFIELD_COUNTY_CT',
      });
      expect(ctUnpopPumaPruned.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '09190',
      });
      expect(
        ctUnpopPumaPruned.householdData.households?.['your household'].congressional_district_geoid
      ).toEqual({
        '2026': 904,
      });
      expect(ctUnpopPumaPruned.householdData.households?.['your household'].puma).toBeUndefined();

      // Round-56 (#6): State-unqualified sldu="015" + sldl="026" (which match OH, not OR)
      // must prune to a single district when adding county="WASHINGTON_COUNTY_OR" without an existing state.
      const orDistrictPruned = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '015')
        .setGroupVariableAtYear('households', 'your household', 'sldl', '2026', '026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county',
          '2026',
          'WASHINGTON_COUNTY_OR'
        );
      expect(orDistrictPruned.householdData.households?.['your household'].county).toEqual({
        '2026': 'WASHINGTON_COUNTY_OR',
      });
      expect(orDistrictPruned.householdData.households?.['your household'].sldl).toEqual({
        '2026': '026',
      });
      expect(orDistrictPruned.householdData.households?.['your household'].sldu).toBeUndefined();

      // Round-57 (#8): Compatible sldl="090" + sldu="037" survives adding Westchester county_fips="36119"
      // without an explicit state (resolving to block 361190011022000).
      const westchesterSldPair = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'sldl', '2026', '090')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '037')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(westchesterSldPair.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '36119',
      });
      expect(westchesterSldPair.householdData.households?.['your household'].sldl).toEqual({
        '2026': '090',
      });
      expect(westchesterSldPair.householdData.households?.['your household'].sldu).toEqual({
        '2026': '037',
      });

      // Round-57 (#9): Non-canonical district formats rejected by resolver (6-digit school_district
      // "622710", 5-char sldl "36090") are cleared when adding a county instead of retained.
      const invalidSixDigitSd = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'school_district', '2026', '622710')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '06037');
      expect(
        invalidSixDigitSd.householdData.households?.['your household'].school_district
      ).toBeUndefined();

      const validSevenDigitSd = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '0622710'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '06037');
      expect(
        validSevenDigitSd.householdData.households?.['your household'].school_district
      ).toEqual({
        '2026': '0622710',
      });

      const invalidFiveCharSldl = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'sldl', '2026', '36090')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(invalidFiveCharSldl.householdData.households?.['your household'].sldl).toBeUndefined();

      // Round-58 (#6): Compatible place_fips="44000" + sldl="066" + sldu="035" all survive
      // adding LA County county_fips="06037" (jointly resolving to 060372913002020).
      const laPlaceAndDistricts = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '44000')
        .setGroupVariableAtYear('households', 'your household', 'sldl', '2026', '066')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '035')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '06037');
      expect(laPlaceAndDistricts.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '44000',
      });
      expect(laPlaceAndDistricts.householdData.households?.['your household'].sldl).toEqual({
        '2026': '066',
      });
      expect(laPlaceAndDistricts.householdData.households?.['your household'].sldu).toEqual({
        '2026': '035',
      });

      // Round-58 (#7): Leading-zero congressional_district_geoid="03617" survives adding
      // Westchester 36119, while lowercase sldl="14b" (rejected by resolver) clears for MN 27009.
      const leadingZeroCd = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'congressional_district_geoid',
          '2026',
          '03617'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(
        leadingZeroCd.householdData.households?.['your household'].congressional_district_geoid
      ).toEqual({ '2026': '03617' });

      const lowercaseSldl = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'sldl', '2026', '14b')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '27009');
      expect(lowercaseSldl.householdData.households?.['your household'].sldl).toBeUndefined();

      const uppercaseSldl = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'sldl', '2026', '14B')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '27009');
      expect(uppercaseSldl.householdData.households?.['your household'].sldl).toEqual({
        '2026': '14B',
      });

      // Round-59 (P0 #5): Five-char leading-zero CD "03616" + in_yonkers=false keeps in_yonkers=false
      // when adding Westchester county_fips="36119".
      const yonkersExcl = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'congressional_district_geoid',
          '2026',
          '03616'
        )
        .setGroupVariableAtYear('households', 'your household', 'in_yonkers', '2026', false)
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(yonkersExcl.householdData.households?.['your household'].in_yonkers).toEqual({
        '2026': false,
      });
      expect(
        yonkersExcl.householdData.households?.['your household'].congressional_district_geoid
      ).toEqual({ '2026': '03616' });

      // Round-59 (P1 #5): Five-char leading-zero CT CD "00904" survives adding CT PR "09190" or county "09001".
      for (const ctCounty of ['09190', '09001']) {
        const ctCd = Household.starter('us', '2026')
          .setGroupVariableAtYear(
            'households',
            'your household',
            'congressional_district_geoid',
            '2026',
            '00904'
          )
          .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', ctCounty);
        expect(
          ctCd.householdData.households?.['your household'].congressional_district_geoid
        ).toEqual({ '2026': '00904' });
      }

      // Round-59 (P1 #6): place_fips="44000" + CD 628 survives adding LA County "06037"
      // (and multi-county Dallas place "19000" + CD 4830 survives adding Dallas County "48113").
      const laPlaceCd = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '44000')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'congressional_district_geoid',
          '2026',
          628
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '06037');
      expect(laPlaceCd.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '44000',
      });
      expect(
        laPlaceCd.householdData.households?.['your household'].congressional_district_geoid
      ).toEqual({ '2026': 628 });

      const dallasPlaceCd = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '19000')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'congressional_district_geoid',
          '2026',
          4830
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '48113');
      expect(dallasPlaceCd.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '19000',
      });
      expect(
        dallasPlaceCd.householdData.households?.['your household'].congressional_district_geoid
      ).toEqual({ '2026': 4830 });

      // Round-59 (P1 #7): ZIP+4 "36855-1234" + zcta="36855" keeps zcta when adding state "AL" or county "01017".
      const zip4State = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '36855-1234')
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', '36855')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'AL');
      expect(zip4State.householdData.households?.['your household'].zcta).toEqual({
        '2026': '36855',
      });

      const zip4County = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '36855-1234')
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', '36855')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01017');
      expect(zip4County.householdData.households?.['your household'].zcta).toEqual({
        '2026': '36855',
      });

      // Round-60 (P1 #6): Selecting canonical YORKSHIRE from "Yorkshire The Humber" keeps YORK LA.
      const yorkRegion = Household.starter('uk', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'region',
          '2026',
          'Yorkshire The Humber'
        )
        .setGroupVariableAtYear('households', 'your household', 'local_authority', '2026', 'YORK')
        .setGroupVariableAtYear('households', 'your household', 'region', '2026', 'YORKSHIRE');
      expect(yorkRegion.householdData.households?.['your household'].local_authority).toEqual({
        '2026': 'YORK',
      });

      // Round-60 (P1 #7): Compatible non-ZCTA ZIP+4 "36831-1234" + ZCTA "36855" keeps ZCTA when adding state AL or county 01017.
      const zip4FallbackState = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '36831-1234')
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', '36855')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'AL');
      expect(zip4FallbackState.householdData.households?.['your household'].zcta).toEqual({
        '2026': '36855',
      });

      const zip4FallbackCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '36831-1234')
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', '36855')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01017');
      expect(zip4FallbackCounty.householdData.households?.['your household'].zcta).toEqual({
        '2026': '36855',
      });

      // Round-61 (P1 #11): ZIP 05641 + place 03175 (Barre VT) keeps place when adding county 50023.
      const vtBarre = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '05641')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '03175')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '50023');
      expect(vtBarre.householdData.households?.['your household'].place_fips).toEqual({
        '2026': '03175',
      });
      expect(vtBarre.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '05641',
      });

      // Round-61 (P1 #12): Text-encoded boolean locality flag in_yonkers="true" survives adding state_code="NY".
      const textFlagNy = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'in_yonkers', '2026', 'true')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'NY');
      expect(textFlagNy.householdData.households?.['your household'].in_yonkers).toEqual({
        '2026': 'true',
      });

      // Round-62 (P1 #11): Text-encoded in_nyc="true" keeps short county_fips="081" on National SPM switch
      // and text-encoded in_yonkers="true" keeps compatible sldu="037" on county_fips="36119" edit.
      const queensTextFlag = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '081')
        .setGroupVariableAtYear('households', 'your household', 'in_nyc', '2026', 'true')
        .withSPM({ geography_kind: 'national' });
      expect(queensTextFlag.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '081',
      });

      const yonkersTextSldu = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'in_yonkers', '2026', 'true')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '037')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(yonkersTextSldu.householdData.households?.['your household'].sldu).toEqual({
        '2026': '037',
      });

      // Round-63 (P0 #4): Adding county_fips="36119" retains in_yonkers="no" (native boolean string token).
      const yonkersNoFlag = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '037')
        .setGroupVariableAtYear('households', 'your household', 'in_yonkers', '2026', 'no')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(yonkersNoFlag.householdData.households?.['your household'].in_yonkers).toEqual({
        '2026': 'no',
      });

      // Round-63 (P1 #12): Replacing state_fips=6 with state_fips=0 preserves compatible military ZIP "09012".
      const replaceStateToMil = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 6)
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '09012')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 0);
      expect(replaceStateToMil.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '09012',
      });
      expect(replaceStateToMil.householdData.households?.['your household'].state_fips).toEqual({
        '2026': 0,
      });

      // Round-63 (P1 #10 & #11): Military postal context helper matches resolver (valid AE forms, rejects 962abc, respects group & scalar year).
      const hhMulti = Household.fromDraft({
        id: 'multi-hh-r63',
        countryId: 'us',
        year: 2025,
        householdData: {
          people: { p1: { age: { '2026': 35 } }, p2: { age: { '2026': 35 } } },
          households: {
            h1: { members: ['p1'], zip_code: '09012' },
            h2: { members: ['p2'], zip_code: { '2026': '11362' } },
          },
        },
      });
      expect(hhMulti.hasUsMilitaryPostalContextAtYear('2025', 'h1')).toBe(true);
      expect(hhMulti.hasUsMilitaryPostalContextAtYear('2026', 'h1')).toBe(false);
      expect(hhMulti.hasUsMilitaryPostalContextAtYear('2026', 'h2')).toBe(false);

      expect(
        Household.starter('us', '2026')
          .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', 9012)
          .hasUsMilitaryPostalContextAtYear('2026', 'your household')
      ).toBe(true);
      expect(
        Household.starter('us', '2026')
          .setGroupVariableAtYear(
            'households',
            'your household',
            'three_digit_zip_code',
            '2026',
            '099'
          )
          .hasUsMilitaryPostalContextAtYear('2026', 'your household')
      ).toBe(true);
      expect(
        Household.starter('us', '2026')
          .setGroupVariableAtYear(
            'households',
            'your household',
            'state_code_str',
            '2026',
            'Armed Forces Europe'
          )
          .hasUsMilitaryPostalContextAtYear('2026', 'your household')
      ).toBe(true);
      expect(
        Household.starter('us', '2026')
          .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '962abc')
          .hasUsMilitaryPostalContextAtYear('2026', 'your household')
      ).toBe(false);

      // Round-64 (P1 #3): Replacing state_fips=6 with 0 clears ZIP3 091 that conflicts with ZIP 09012.
      const replaceMilConflictZip3 = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 6)
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '09012')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'three_digit_zip_code',
          '2026',
          '091'
        )
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 0);
      expect(replaceMilConflictZip3.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '09012',
      });
      expect(
        replaceMilConflictZip3.householdData.households?.['your household'].three_digit_zip_code
      ).toBeUndefined();

      // Round-64 (P1 #2): Switching national household with numeric county_fips=6037 to county SPM normalizes to "06037".
      const numCountyToSpm = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'national' })
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', 6037)
        .withSPM({ geography_kind: 'county' });
      expect(numCountyToSpm.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '06037',
      });

      // Round-64 (P1 #4 & #5): Supported territory counties (66010, 69085, 78010) and numeric block/tract short county 081 validate.
      for (const terrCounty of ['66010', '69085', '78010']) {
        expect(
          Household.starter('us', '2026').resolveUsCountyFipsAtYear(
            terrCounty,
            '2026',
            'your household'
          )
        ).toBe(terrCounty);
      }
      expect(
        Household.starter('us', '2026')
          .setGroupVariableAtYear(
            'households',
            'your household',
            'block_geoid',
            '2026',
            360811551032000
          )
          .resolveUsCountyFipsAtYear('081', '2026', 'your household')
      ).toBe('081');
      expect(
        Household.starter('us', '2026')
          .setGroupVariableAtYear(
            'households',
            'your household',
            'tract_geoid',
            '2026',
            36081155103
          )
          .resolveUsCountyFipsAtYear('081', '2026', 'your household')
      ).toBe('081');

      // Round-65 (P0 #9): Switching to National SPM preserves numeric block_geoid & tract_geoid alongside short county_fips="081".
      const numBlockNationalSpm = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'block_geoid',
          '2026',
          360811551032000
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '081')
        .withSPM({ geography_kind: 'national' });
      expect(numBlockNationalSpm.householdData.households?.['your household'].block_geoid).toEqual({
        '2026': 360811551032000,
      });
      expect(numBlockNationalSpm.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '081',
      });

      const numTractNationalSpm = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'tract_geoid', '2026', 36081155103)
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '081')
        .withSPM({ geography_kind: 'national' });
      expect(numTractNationalSpm.householdData.households?.['your household'].tract_geoid).toEqual({
        '2026': 36081155103,
      });
      expect(numTractNationalSpm.householdData.households?.['your household'].county_fips).toEqual({
        '2026': '081',
      });

      // Round-65 (P1 #7): Supported territory counties preserve valid territory three_digit_zip_code and zip_code.
      const viCountyWithZip3 = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'VI')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'three_digit_zip_code',
          '2026',
          '008'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '78010');
      expect(
        viCountyWithZip3.householdData.households?.['your household'].three_digit_zip_code
      ).toEqual({ '2026': '008' });

      const guCountyWithZip3 = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'GU')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'three_digit_zip_code',
          '2026',
          '969'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '66010');
      expect(
        guCountyWithZip3.householdData.households?.['your household'].three_digit_zip_code
      ).toEqual({ '2026': '969' });

      // Round-66 (P0 #9): Numeric tract + ZIP in NY and numeric CT block survive adding county.
      const nyNumTractZipCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'tract_geoid', '2026', 36119001503)
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '10470')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36119');
      expect(nyNumTractZipCounty.householdData.households?.['your household'].zip_code).toEqual({
        '2026': '10470',
      });
      expect(nyNumTractZipCounty.householdData.households?.['your household'].tract_geoid).toEqual({
        '2026': 36119001503,
      });

      const ctNumBlockCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'block_geoid',
          '2026',
          90010201011000
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09001');
      expect(ctNumBlockCounty.householdData.households?.['your household'].block_geoid).toEqual({
        '2026': 90010201011000,
      });

      // Round-66 (P0 #10): Serializing leading-zero numeric California block/tract pads to 15/11-digit strings.
      const caNumBlockNat = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'block_geoid',
          '2026',
          60371011101000
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '037')
        .withSPM({ geography_kind: 'national' });
      expect(
        caNumBlockNat.toV1CreationPayload().data.households?.['your household'].block_geoid
      ).toEqual({
        '2026': '060371011101000',
      });
      expect(caNumBlockNat.toPythonPackage().households?.['your household'].block_geoid).toEqual({
        '2026': '060371011101000',
      });

      const caNumTractNat = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'tract_geoid', '2026', 6037101110)
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '037')
        .withSPM({ geography_kind: 'national' });
      expect(
        caNumTractNat.toV1CreationPayload().data.households?.['your household'].tract_geoid
      ).toEqual({
        '2026': '06037101110',
      });

      // Round-66 (P1 #4): Selecting Palau (PW) preserves compatible ZIP3 "969".
      const palauZip3 = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'three_digit_zip_code',
          '2026',
          '969'
        )
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'PW');
      expect(palauZip3.householdData.households?.['your household'].three_digit_zip_code).toEqual({
        '2026': '969',
      });

      // Round-67 (P0 #11): Switching CT county vintage from legacy 09001 to planning region 09190 preserves compatible block 090010506001000.
      const ctVintageSwitch = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'block_geoid',
          '2026',
          '090010506001000'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09001')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09190');
      expect(
        ctVintageSwitch.toV1CreationPayload().data.households?.['your household'].block_geoid
      ).toEqual({ '2026': '090010506001000' });

      // Round-68 (P0 #7): Switching CT county vintage from legacy 09001 to planning region 09190 preserves compatible zip_code and zcta.
      const ctVintageZip = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '06831')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09001')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09190');
      expect(
        ctVintageZip.toV1CreationPayload().data.households?.['your household'].zip_code
      ).toEqual({ '2026': '06831' });

      const ctVintageZcta = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', '06831')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09001')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09190');
      expect(ctVintageZcta.toV1CreationPayload().data.households?.['your household'].zcta).toEqual({
        '2026': '06831',
      });

      // Round-68 (P1 #1): Adding an empty/null state_fips field does NOT clear an active invalid SPM county draft.
      const withNullStateInit = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '06037')
        .withInvalidSpmCountyDraft('your household', '99999')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', null);
      expect(withNullStateInit.hasInvalidSpmCountyDraft()).toBe(true);
      expect(withNullStateInit.getInvalidSpmCountyDraft('your household')).toBe('99999');

      // Round-69 (P1 #8): CT county replacement 09003 -> 09140 prunes jointly incompatible zcta="06010" + sldu="016".
      const ctJointPrune = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09003')
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', '06010')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '016')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09140');
      expect(ctJointPrune.toV1CreationPayload().data.households?.['your household'].zcta).toEqual({
        '2026': '06010',
      });
      expect(
        ctJointPrune.toV1CreationPayload().data.households?.['your household'].sldu
      ).toBeUndefined();

      // Round-69 (P1 #9): CT county replacement 09001 -> 09190 preserves explicit native boolean in_nyc=false.
      const ctBoolFlag = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09001')
        .setGroupVariableAtYear('households', 'your household', 'in_nyc', '2026', false)
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09190');
      expect(ctBoolFlag.toV1CreationPayload().data.households?.['your household'].in_nyc).toEqual({
        '2026': false,
      });

      // Round-70 (P0 #5): CT county edit 09013 -> 09110 drops incompatible ZCTA 06242 but preserves compatible PUMA 20301.
      const ctKeepPuma = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09013')
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', '06242')
        .setGroupVariableAtYear('households', 'your household', 'puma', '2026', '20301')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '09110');
      expect(
        ctKeepPuma.toV1CreationPayload().data.households?.['your household'].zcta
      ).toBeUndefined();
      expect(ctKeepPuma.toV1CreationPayload().data.households?.['your household'].puma).toEqual({
        '2026': '20301',
      });

      // Round-71 (P1 #8) & Round-72 (P1 #8): Changing state DE -> NY promotes a pending county_fips="081" draft to 5-digit "36081" (local SPM ready).
      const deToNyPromote = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 10)
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '10003')
        .withInvalidGeoDraft('your household:county_fips', '081')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 36);
      expect(deToNyPromote.hasInvalidGeoDraft()).toBe(false);
      expect(
        deToNyPromote.toV1CreationPayload().data.households?.['your household'].county_fips
      ).toEqual({ '2026': '36081' });

      // Round-71 (P1 #9) & Round-72 (P1 #7): Replacing military ZIP 09012 with civilian ZIP 10001 clears orphaned state_fips=0 and "00".
      const replaceMilZip = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '09012')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', '00')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '10001');
      expect(
        replaceMilZip.toV1CreationPayload().data.households?.['your household'].state_fips
      ).toBeUndefined();
      expect(
        replaceMilZip.toV1CreationPayload().data.households?.['your household'].zip_code
      ).toEqual({ '2026': '10001' });

      // Round-72 (P0 #5): Removing zip_code clears orphaned state_fips=0 per year without erasing other years' state_fips.
      const multiYearZipRemove = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2025', 9)
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '09012')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 0)
        .removeEntityVariable('households', 'your household', 'zip_code');
      expect(
        multiYearZipRemove.toV1CreationPayload().data.households?.['your household'].state_fips
      ).toEqual({ '2025': 9 });

      const priorYearOnlyZeroRemove = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2025', '09012')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2025', '00')
        .removeEntityVariable('households', 'your household', 'zip_code');
      expect(
        priorYearOnlyZeroRemove.toV1CreationPayload().data.households?.['your household'].state_fips
      ).toBeUndefined();

      // Round-73 (P0 #5): Setting state_fips="00" preserves military zip_code="09012".
      const addDoubleZeroState = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '09012')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', '00');
      expect(
        addDoubleZeroState.toV1CreationPayload().data.households?.['your household'].zip_code
      ).toEqual({ '2026': '09012' });
      expect(
        addDoubleZeroState.toV1CreationPayload().data.households?.['your household'].state_fips
      ).toEqual({ '2026': '00' });

      // Round-73 (P1 #8): Under County SPM with null-initialized county_fips, draft "081" promotes to 5-digit "36081" on state_fips=36.
      const nullInitPromote = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', null)
        .withInvalidGeoDraft('your household:county_fips', '081')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 36);
      expect(nullInitPromote.hasInvalidGeoDraft()).toBe(false);
      expect(
        nullInitPromote.toV1CreationPayload().data.households?.['your household'].county_fips
      ).toEqual({ '2026': '36081' });

      // Round-74 (P1 #8): Adding equivalent state alias state_name="New York" retains invalid block_geoid draft.
      const keepBlockDraftOnEquivState = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 36)
        .setGroupVariableAtYear('households', 'your household', 'block_geoid', '2026', null)
        .withInvalidGeoDraft('your household:block_geoid', '36081')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'New York');
      expect(keepBlockDraftOnEquivState.hasInvalidGeoDraft()).toBe(true);
      expect(keepBlockDraftOnEquivState.getInvalidGeoDraft('your household:block_geoid')).toBe(
        '36081'
      );

      // Round-74 (P1 #9): Short territory county "010" resolves against Guam ZIP 96910 and USVI ZIP3 008.
      const guamShortCounty = Household.starter('us', '2026').setGroupVariableAtYear(
        'households',
        'your household',
        'zip_code',
        '2026',
        '96910'
      );
      expect(guamShortCounty.resolveUsCountyFipsAtYear('010', '2026', 'your household')).toBe(
        '010'
      );
      expect(
        guamShortCounty
          .withSPM({ geography_kind: 'county' })
          .resolveUsCountyFipsAtYear('010', '2026', 'your household')
      ).toBe('66010');
      const usviShortCounty = Household.starter('us', '2026').setGroupVariableAtYear(
        'households',
        'your household',
        'three_digit_zip_code',
        '2026',
        '008'
      );
      expect(usviShortCounty.resolveUsCountyFipsAtYear('010', '2026', 'your household')).toBe(
        '010'
      );
      expect(
        usviShortCounty
          .withSPM({ geography_kind: 'county' })
          .resolveUsCountyFipsAtYear('010', '2026', 'your household')
      ).toBe('78010');

      // Round-74 (P1 #10): Switching National -> County SPM normalizes accepted short county "081" (with NY) to "36081".
      const nationalShortCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'state_name', '2026', 'NY')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '081');
      const switchedToCountySpm = nationalShortCounty.withSPM({ geography_kind: 'county' });
      expect(
        switchedToCountySpm.toV1CreationPayload().data.households?.['your household'].county_fips
      ).toEqual({ '2026': '36081' });

      // Round-75 (P1 #6): Adding empty state_fips=null preserves an incomplete block_geoid draft.
      const keepDraftOnNullState = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'block_geoid', '2026', null)
        .withInvalidGeoDraft('your household:block_geoid', '36081')
        .addEntityVariableIfMissingAtYear(
          'households',
          'your household',
          'state_fips',
          '2026',
          null
        );
      expect(keepDraftOnNullState.hasInvalidGeoDraft()).toBe(true);
      expect(keepDraftOnNullState.getInvalidGeoDraft('your household:block_geoid')).toBe('36081');

      // Round-75 (P1 #7): Adding equivalent state alias state_code="NY" retains invalid County SPM draft.
      const keepSpmDraftOnEquivState = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 36)
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36081')
        .withInvalidSpmCountyDraft('your household', '3606')
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'NY');
      expect(keepSpmDraftOnEquivState.hasInvalidSpmCountyDraft()).toBe(true);
      expect(keepSpmDraftOnEquivState.getInvalidSpmCountyDraft('your household')).toBe('3606');

      // Round-75 (P1 #8): PUMA 00100 + short county 033 resolves AL 01033 (lexicographic order), not MS 28033.
      const pumaShortCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'puma', '2026', '00100')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '033')
        .withSPM({ geography_kind: 'county' });
      expect(
        pumaShortCounty.toV1CreationPayload().data.households?.['your household'].county_fips
      ).toEqual({ '2026': '01033' });

      // Round-75 (P1 #9): place_fips 00550 + sldu 024 + short county 003 resolves SC 45003, not HI 15003.
      const placeSlduShortCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '00550')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '024')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '003')
        .withSPM({ geography_kind: 'county' });
      expect(
        placeSlduShortCounty.toV1CreationPayload().data.households?.['your household'].county_fips
      ).toEqual({ '2026': '45003' });

      // Round-76 (P1 #5): CD 3614 + CBSA 35620 + short county 081 resolves Queens 36081 and survives National SPM switch.
      const cdCbsaShortCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'congressional_district_geoid',
          '2026',
          '3614'
        )
        .setGroupVariableAtYear('households', 'your household', 'cbsa_code', '2026', '35620')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '081');
      expect(
        cdCbsaShortCounty.withSPM({ geography_kind: 'county' }).toV1CreationPayload().data
          .households?.['your household'].county_fips
      ).toEqual({ '2026': '36081' });
      expect(
        cdCbsaShortCounty.withSPM({ geography_kind: 'national' }).toV1CreationPayload().data
          .households?.['your household'].county_fips
      ).toEqual({ '2026': '081' });

      // Round-76 (P1 #6): place 51000 + interior ZIP 11370 + short county 081 retains Queens county under National SPM.
      const placeInteriorZipShortCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '51000')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '11370')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '081');
      expect(
        placeInteriorZipShortCounty.withSPM({ geography_kind: 'national' }).toV1CreationPayload()
          .data.households?.['your household'].county_fips
      ).toEqual({ '2026': '081' });
      expect(
        placeInteriorZipShortCounty.withSPM({ geography_kind: 'county' }).toV1CreationPayload().data
          .households?.['your household'].county_fips
      ).toEqual({ '2026': '36081' });

      // Round-76 (P1 #7): Removing redundant state_code="NY" while state_fips=36 remains retains pending County SPM draft.
      const removeRedundantStateKeepsSpmDraft = Household.starter('us', '2026')
        .withSPM({ geography_kind: 'county' })
        .setGroupVariableAtYear('households', 'your household', 'state_fips', '2026', 36)
        .setGroupVariableAtYear('households', 'your household', 'state_code', '2026', 'NY')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '36081')
        .withInvalidSpmCountyDraft('your household', '3606')
        .removeEntityVariable('households', 'your household', 'state_code');
      expect(removeRedundantStateKeepsSpmDraft.hasInvalidSpmCountyDraft()).toBe(true);
      expect(removeRedundantStateKeepsSpmDraft.getInvalidSpmCountyDraft('your household')).toBe(
        '3606'
      );

      // Round-78 (P1 #4): ZCTA 64671 + school district 2917970 + county 29025 keeps all three.
      const zctaSdCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', '64671')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '2917970'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '29025');
      const zctaSdCountyHh = zctaSdCounty.toV1CreationPayload().data.households?.['your household'];
      expect(zctaSdCountyHh?.zcta).toEqual({ '2026': '64671' });
      expect(zctaSdCountyHh?.school_district).toEqual({ '2026': '2917970' });
      expect(zctaSdCountyHh?.county_fips).toEqual({ '2026': '29025' });

      // Round-78 (P1 #4 negative control): Disjoint ZCTA 64671 + school district 2905820 in 29025 drops school_district.
      const disjointZctaSdCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', '64671')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '2905820'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '29025');
      const disjointZctaSdHh =
        disjointZctaSdCounty.toV1CreationPayload().data.households?.['your household'];
      expect(disjointZctaSdHh?.zcta).toEqual({ '2026': '64671' });
      expect(disjointZctaSdHh?.school_district).toBeUndefined();

      // Round-78 (P1 #5): UK LA swap CARLISLE -> CUMBERLAND preserves compatible OA E00096975.
      const ukLaSwap = Household.starter('uk', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'CARLISLE'
        )
        .setGroupVariableAtYear('households', 'your household', 'oa_code', '2026', 'E00096975')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'CUMBERLAND'
        );
      const ukLaSwapHh = ukLaSwap.toV1CreationPayload().data.households?.['your household'];
      expect(ukLaSwapHh?.local_authority).toEqual({ '2026': 'CUMBERLAND' });
      expect(ukLaSwapHh?.oa_code).toEqual({ '2026': 'E00096975' });

      // Incompatible UK LA swap CARLISLE -> WESTMINSTER clears OA E00096975.
      const ukLaIncompatSwap = Household.starter('uk', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'CARLISLE'
        )
        .setGroupVariableAtYear('households', 'your household', 'oa_code', '2026', 'E00096975')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'WESTMINSTER'
        );
      expect(
        ukLaIncompatSwap.toV1CreationPayload().data.households?.['your household'].oa_code
      ).toBeUndefined();

      // Round-79 (P1 #5): Unpopulated ZCTA 35757 + school_district 0101800 in county 01083 drops school_district.
      const unpopZctaSdCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zcta', '2026', '35757')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '0101800'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01083');
      const unpopZctaSdHh =
        unpopZctaSdCounty.toV1CreationPayload().data.households?.['your household'];
      expect(unpopZctaSdHh?.zcta).toEqual({ '2026': '35757' });
      expect(unpopZctaSdHh?.school_district).toBeUndefined();

      // Round-79 (P1 #6): Changing local_authority CARLISLE -> CUMBERLAND clears stale legacy
      // local_authority_code E07000028 even when la_code_oa E06000063 already matches CUMBERLAND.
      const ukAliasSwap = Household.starter('uk', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'CARLISLE'
        )
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority_code',
          '2026',
          'E07000028'
        )
        .setGroupVariableAtYear('households', 'your household', 'la_code_oa', '2026', 'E06000063')
        .setGroupVariableAtYear('households', 'your household', 'oa_code', '2026', 'E00096975')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'local_authority',
          '2026',
          'CUMBERLAND'
        )
        .setGroupVariableAtYear('households', 'your household', 'oa_code', '2026', 'E00096409');
      const ukAliasSwapHh = ukAliasSwap.toV1CreationPayload().data.households?.['your household'];
      expect(ukAliasSwapHh?.local_authority).toEqual({ '2026': 'CUMBERLAND' });
      expect(ukAliasSwapHh?.local_authority_code).toBeUndefined();
      expect(ukAliasSwapHh?.la_code_oa).toEqual({ '2026': 'E06000063' });
      expect(ukAliasSwapHh?.oa_code).toEqual({ '2026': 'E00096409' });

      // Round-83 (P1 #8): ZIP 72073 + place_fips 33850 + county_fips 05001 preserves place_fips.
      const zipPlaceCounty = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '72073')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '33850')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '05001');
      const zipPlaceCountyHh =
        zipPlaceCounty.toV1CreationPayload().data.households?.['your household'];
      expect(zipPlaceCountyHh?.zip_code).toEqual({ '2026': '72073' });
      expect(zipPlaceCountyHh?.place_fips).toEqual({ '2026': '33850' });
      expect(zipPlaceCountyHh?.county_fips).toEqual({ '2026': '05001' });

      // Round-84 (P1 #6): ZIP 35022 + school_district 0100007 + place_fips 35896 + county_fips 01073
      // preserves the 3-way compatible school_district 0100007 while dropping a 3-way disjoint one (0100330).
      const zipPlaceSdCompat = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '35022')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '0100007'
        )
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '35896')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01073');
      const zipPlaceSdCompatHh =
        zipPlaceSdCompat.toV1CreationPayload().data.households?.['your household'];
      expect(zipPlaceSdCompatHh?.zip_code).toEqual({ '2026': '35022' });
      expect(zipPlaceSdCompatHh?.place_fips).toEqual({ '2026': '35896' });
      expect(zipPlaceSdCompatHh?.school_district).toEqual({ '2026': '0100007' });
      expect(zipPlaceSdCompatHh?.county_fips).toEqual({ '2026': '01073' });

      const zipPlaceSdDisjoint = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '35022')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '0100330'
        )
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '35896')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01073');
      const zipPlaceSdDisjointHh =
        zipPlaceSdDisjoint.toV1CreationPayload().data.households?.['your household'];
      expect(zipPlaceSdDisjointHh?.zip_code).toEqual({ '2026': '35022' });
      expect(zipPlaceSdDisjointHh?.place_fips).toEqual({ '2026': '35896' });
      expect(zipPlaceSdDisjointHh?.school_district).toBeUndefined();
      expect(zipPlaceSdDisjointHh?.county_fips).toEqual({ '2026': '01073' });

      // True 3-way disjoint straddler (each pairwise compatible in 01117, 3-way empty).
      const zipPlaceSdStraddlerDisjoint = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '35022')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '0100007'
        )
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '34024')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01117');
      const zipPlaceSdStraddlerDisjointHh =
        zipPlaceSdStraddlerDisjoint.toV1CreationPayload().data.households?.['your household'];
      expect(zipPlaceSdStraddlerDisjointHh?.zip_code).toEqual({ '2026': '35022' });
      expect(zipPlaceSdStraddlerDisjointHh?.place_fips).toEqual({ '2026': '34024' });
      expect(zipPlaceSdStraddlerDisjointHh?.school_district).toBeUndefined();
      expect(zipPlaceSdStraddlerDisjointHh?.county_fips).toEqual({ '2026': '01117' });

      // Round-85 (P1 #8): place_fips 35896 + school_district 0100007 + county_fips 01073
      // WITHOUT a ZIP preserves the compatible school_district 0100007.
      const placeSdNoZip = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '0100007'
        )
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '35896')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01073');
      const placeSdNoZipHh = placeSdNoZip.toV1CreationPayload().data.households?.['your household'];
      expect(placeSdNoZipHh?.place_fips).toEqual({ '2026': '35896' });
      expect(placeSdNoZipHh?.school_district).toEqual({ '2026': '0100007' });
      expect(placeSdNoZipHh?.county_fips).toEqual({ '2026': '01073' });

      // Round-86: county-wide cbsa_code 13820 is also preserved alongside place_fips + school_district.
      const placeSdCbsa = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '0100007'
        )
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '35896')
        .setGroupVariableAtYear('households', 'your household', 'cbsa_code', '2026', '13820')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01073');
      const placeSdCbsaHh = placeSdCbsa.toV1CreationPayload().data.households?.['your household'];
      expect(placeSdCbsaHh?.place_fips).toEqual({ '2026': '35896' });
      expect(placeSdCbsaHh?.school_district).toEqual({ '2026': '0100007' });
      expect(placeSdCbsaHh?.cbsa_code).toEqual({ '2026': '13820' });
      expect(placeSdCbsaHh?.county_fips).toEqual({ '2026': '01073' });

      // Round-87 #1: numeric 5-digit county_fips serializes as string in V1 & Python payloads.
      const numCountyHh = Household.fromAppInput({
        countryId: 'us',
        year: 2026,
        spm: { geography_kind: 'county' },
        householdData: {
          people: { you: { age: { '2026': 35 } } },
          households: {
            'your household': { members: ['you'], county_fips: { '2026': 36119 } },
          },
        },
      });
      expect(
        numCountyHh.toV1CreationPayload().data.households?.['your household']?.county_fips
      ).toEqual({ '2026': '36119' });
      expect(numCountyHh.toPythonPackage().households?.['your household']?.county_fips).toEqual({
        '2026': '36119',
      });

      // Round-87 #2: place_fips + school_district + cbsa_code + compatible sldl 015 + county_fips 01073
      // preserves sldl 015 via exact 6-way tuple lookup, while dropping disjoint sldl 045 with sd 0101920.
      const placeSdCbsaSldl = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '0100007'
        )
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '35896')
        .setGroupVariableAtYear('households', 'your household', 'cbsa_code', '2026', '13820')
        .setGroupVariableAtYear('households', 'your household', 'sldl', '2026', '015')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01073');
      const placeSdCbsaSldlHh =
        placeSdCbsaSldl.toV1CreationPayload().data.households?.['your household'];
      expect(placeSdCbsaSldlHh?.place_fips).toEqual({ '2026': '35896' });
      expect(placeSdCbsaSldlHh?.school_district).toEqual({ '2026': '0100007' });
      expect(placeSdCbsaSldlHh?.cbsa_code).toEqual({ '2026': '13820' });
      expect(placeSdCbsaSldlHh?.sldl).toEqual({ '2026': '015' });
      expect(placeSdCbsaSldlHh?.county_fips).toEqual({ '2026': '01073' });

      const placeSdSldlDisjoint = Household.starter('us', '2026')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '0101920'
        )
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '35896')
        .setGroupVariableAtYear('households', 'your household', 'sldl', '2026', '045')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01073');
      const placeSdSldlDisjointHh =
        placeSdSldlDisjoint.toV1CreationPayload().data.households?.['your household'];
      expect(placeSdSldlDisjointHh?.place_fips).toEqual({ '2026': '35896' });
      expect(placeSdSldlDisjointHh?.school_district).toEqual({ '2026': '0101920' });
      expect(placeSdSldlDisjointHh?.sldl).toBeUndefined();
      expect(placeSdSldlDisjointHh?.county_fips).toEqual({ '2026': '01073' });

      // Round-88 #1: zip_code 56071 + place_fips 45808 + school_district 2723430 + sldl 20B
      // + county_fips 27079 preserves compatible sldl 20B.
      const zipPlaceSdSldl = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '56071')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '45808')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '2723430'
        )
        .setGroupVariableAtYear('households', 'your household', 'sldl', '2026', '20B')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '27079');
      const zipPlaceSdSldlHh =
        zipPlaceSdSldl.toV1CreationPayload().data.households?.['your household'];
      expect(zipPlaceSdSldlHh?.zip_code).toEqual({ '2026': '56071' });
      expect(zipPlaceSdSldlHh?.place_fips).toEqual({ '2026': '45808' });
      expect(zipPlaceSdSldlHh?.school_district).toEqual({ '2026': '2723430' });
      expect(zipPlaceSdSldlHh?.sldl).toEqual({ '2026': '20B' });
      expect(zipPlaceSdSldlHh?.county_fips).toEqual({ '2026': '27079' });

      // Round-90 #7: zip_code 56071 + sldl 20B + county_fips 27079 (no place_fips)
      // preserves compatible sldl 20B, while incompatible sldl 19A is cleared.
      const zipSldlKeep = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '56071')
        .setGroupVariableAtYear('households', 'your household', 'sldl', '2026', '20B')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '27079');
      const zipSldlKeepHh = zipSldlKeep.toV1CreationPayload().data.households?.['your household'];
      expect(zipSldlKeepHh?.zip_code).toEqual({ '2026': '56071' });
      expect(zipSldlKeepHh?.sldl).toEqual({ '2026': '20B' });
      expect(zipSldlKeepHh?.county_fips).toEqual({ '2026': '27079' });

      const zipSldlClear = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '56071')
        .setGroupVariableAtYear('households', 'your household', 'sldl', '2026', '19A')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '27079');
      const zipSldlClearHh = zipSldlClear.toV1CreationPayload().data.households?.['your household'];
      expect(zipSldlClearHh?.zip_code).toEqual({ '2026': '56071' });
      expect(zipSldlClearHh?.sldl).toBeUndefined();
      expect(zipSldlClearHh?.county_fips).toEqual({ '2026': '27079' });

      // Round-91 #8: non-ZCTA ZIP 35011 (prefix 350) + SLDU 017 + county 01115
      // clears incompatible SLDU 017, while compatible SLDU 011 is preserved.
      const nonZctaClear = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '35011')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '017')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01115');
      const nonZctaClearHh = nonZctaClear.toV1CreationPayload().data.households?.['your household'];
      expect(nonZctaClearHh?.zip_code).toEqual({ '2026': '35011' });
      expect(nonZctaClearHh?.sldu).toBeUndefined();
      expect(nonZctaClearHh?.county_fips).toEqual({ '2026': '01115' });

      const nonZctaKeep = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '35011')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '011')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01115');
      const nonZctaKeepHh = nonZctaKeep.toV1CreationPayload().data.households?.['your household'];
      expect(nonZctaKeepHh?.zip_code).toEqual({ '2026': '35011' });
      expect(nonZctaKeepHh?.sldu).toEqual({ '2026': '011' });
      expect(nonZctaKeepHh?.county_fips).toEqual({ '2026': '01115' });

      // Round-92 #2: zip_code 56302 + school_district 2732520 + sldu 013 + county_fips 27009
      // clears incompatible sldu 013 (2732520 only overlaps sldu 015 in Benton County 27009).
      const bentonClear = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '56302')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '2732520'
        )
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '013')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '27009');
      const bentonClearHh = bentonClear.toV1CreationPayload().data.households?.['your household'];
      expect(bentonClearHh?.zip_code).toEqual({ '2026': '56302' });
      expect(bentonClearHh?.school_district).toEqual({ '2026': '2732520' });
      expect(bentonClearHh?.sldu).toBeUndefined();
      expect(bentonClearHh?.county_fips).toEqual({ '2026': '27009' });

      const bentonKeep = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '56302')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '2732520'
        )
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '015')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '27009');
      const bentonKeepHh = bentonKeep.toV1CreationPayload().data.households?.['your household'];
      expect(bentonKeepHh?.sldu).toEqual({ '2026': '015' });

      // Round-93 #5a: Special ZIP 75390 (no populated 753xx in Dallas 48113) uses
      // county-wide fallback and preserves compatible school_district 4837020.
      const dallasSpecial = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '75390')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '4819000')
        .setGroupVariableAtYear(
          'households',
          'your household',
          'school_district',
          '2026',
          '4837020'
        )
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '48113');
      const dallasSpecialHh =
        dallasSpecial.toV1CreationPayload().data.households?.['your household'];
      expect(dallasSpecialHh?.zip_code).toEqual({ '2026': '75390' });
      expect(dallasSpecialHh?.place_fips).toEqual({ '2026': '4819000' });
      expect(dallasSpecialHh?.school_district).toEqual({ '2026': '4837020' });
      expect(dallasSpecialHh?.county_fips).toEqual({ '2026': '48113' });

      // Round-93 #5b: Special ZIP 35249 (populated 352xx exists in Jefferson 01073) uses
      // ZIP3 352 and clears incompatible sldu 005.
      const bhamSpecial = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '35249')
        .setGroupVariableAtYear('households', 'your household', 'place_fips', '2026', '0107000')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '005')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01073');
      const bhamSpecialHh = bhamSpecial.toV1CreationPayload().data.households?.['your household'];
      expect(bhamSpecialHh?.zip_code).toEqual({ '2026': '35249' });
      expect(bhamSpecialHh?.place_fips).toEqual({ '2026': '0107000' });
      expect(bhamSpecialHh?.sldu).toBeUndefined();
      expect(bhamSpecialHh?.county_fips).toEqual({ '2026': '01073' });

      // Round-94 #6: Special ZIP 35249 + sldu 005 + county 01073 WITHOUT place_fips
      // clears incompatible sldu 005, while compatible sldu 018 is preserved.
      const bhamNoPlaceClear = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '35249')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '005')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01073');
      const bhamNoPlaceClearHh =
        bhamNoPlaceClear.toV1CreationPayload().data.households?.['your household'];
      expect(bhamNoPlaceClearHh?.zip_code).toEqual({ '2026': '35249' });
      expect(bhamNoPlaceClearHh?.sldu).toBeUndefined();
      expect(bhamNoPlaceClearHh?.county_fips).toEqual({ '2026': '01073' });

      const bhamNoPlaceKeep = Household.starter('us', '2026')
        .setGroupVariableAtYear('households', 'your household', 'zip_code', '2026', '35249')
        .setGroupVariableAtYear('households', 'your household', 'sldu', '2026', '018')
        .setGroupVariableAtYear('households', 'your household', 'county_fips', '2026', '01073');
      const bhamNoPlaceKeepHh =
        bhamNoPlaceKeep.toV1CreationPayload().data.households?.['your household'];
      expect(bhamNoPlaceKeepHh?.sldu).toEqual({ '2026': '018' });
    });
  });
});
