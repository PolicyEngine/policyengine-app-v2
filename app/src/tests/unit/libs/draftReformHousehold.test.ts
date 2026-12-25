import { beforeEach, describe, expect, test } from 'vitest';
import {
  addDraftProvision,
  clearDraftReform,
  draftHousehold,
  getDraftReform,
  removeDraftProvision,
  setDraftDynamicValue,
  setDraftHousehold,
  setDraftPopulation,
  setDraftSavedHousehold,
  startDraftReform,
} from '@/libs/draftReform';
import { FAMILY_HOUSEHOLD, SAVED_HOUSEHOLD_IDS } from '@/tests/fixtures/api/savedHouseholdMocks';
import {
  CTC_DRAFT_PROVISION,
  DRAFT_HOUSEHOLD_COUNTRY,
  DRAFT_HOUSEHOLD_NAME,
  EDITED_NEW_HOUSEHOLD,
  INCOME_ELASTICITY_DRAFT_DYNAMIC,
  NEW_DRAFT_HOUSEHOLD,
  PICKED_FAMILY,
} from '@/tests/fixtures/libs/draftReformHouseholdMocks';

describe('setDraftHousehold', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
  });

  test('given no draft then it starts one that runs on the household', () => {
    // When
    setDraftHousehold(DRAFT_HOUSEHOLD_COUNTRY, {
      household: NEW_DRAFT_HOUSEHOLD.toJSON(),
      name: DRAFT_HOUSEHOLD_NAME,
    });

    // Then
    const draft = getDraftReform();
    expect(draft?.countryId).toBe(DRAFT_HOUSEHOLD_COUNTRY);
    expect(draft?.provisions).toEqual([]);
    expect(draft?.population).toEqual({
      scope: 'household',
      household: NEW_DRAFT_HOUSEHOLD.toJSON(),
      householdName: DRAFT_HOUSEHOLD_NAME,
    });
  });

  test('given a draft with a reform and a dynamic then both stay as they were', () => {
    // Given
    addDraftProvision(DRAFT_HOUSEHOLD_COUNTRY, CTC_DRAFT_PROVISION);
    setDraftDynamicValue(INCOME_ELASTICITY_DRAFT_DYNAMIC, INCOME_ELASTICITY_DRAFT_DYNAMIC.value);
    const before = getDraftReform();

    // When
    setDraftHousehold(DRAFT_HOUSEHOLD_COUNTRY, PICKED_FAMILY);

    // Then
    const draft = getDraftReform();
    expect(draft?.provisions).toEqual(before?.provisions);
    expect(draft?.dynamics).toEqual(before?.dynamics);
    expect(draft?.startedAt).toBe(before?.startedAt);
    expect(draft?.population.savedHouseholdId).toBe(PICKED_FAMILY.savedHouseholdId);
  });

  test('given a household already in the draft then the new one replaces it without asking', () => {
    // Given
    setDraftHousehold(DRAFT_HOUSEHOLD_COUNTRY, PICKED_FAMILY);

    // When
    setDraftHousehold(DRAFT_HOUSEHOLD_COUNTRY, {
      household: NEW_DRAFT_HOUSEHOLD.toJSON(),
      name: DRAFT_HOUSEHOLD_NAME,
    });

    // Then
    const population = getDraftReform()?.population;
    expect(population?.household).toEqual(NEW_DRAFT_HOUSEHOLD.toJSON());
    expect(population?.householdName).toBe(DRAFT_HOUSEHOLD_NAME);
    expect(population?.savedHouseholdId).toBeUndefined();
  });
});

describe('draftHousehold', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
  });

  test('given a draft holding a household then it gives the household back', () => {
    // Given
    setDraftHousehold(DRAFT_HOUSEHOLD_COUNTRY, PICKED_FAMILY);

    // When
    const household = draftHousehold(getDraftReform());

    // Then
    expect(household?.toJSON()).toEqual(FAMILY_HOUSEHOLD.toJSON());
  });

  test('given a draft without a household then it gives none', () => {
    // Given
    startDraftReform(DRAFT_HOUSEHOLD_COUNTRY, 'manual');

    // Then
    expect(draftHousehold(getDraftReform())).toBeNull();
  });
});

describe('setDraftPopulation with a household in the draft', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
  });

  test('given a household then going to a place and back to the household finds it again', () => {
    // Given
    setDraftHousehold(DRAFT_HOUSEHOLD_COUNTRY, PICKED_FAMILY);

    // When
    setDraftPopulation({ scope: 'national', region: 'state/ca' });
    setDraftPopulation({ scope: 'household' });

    // Then
    expect(getDraftReform()?.population).toEqual({
      scope: 'household',
      household: PICKED_FAMILY.household,
      householdName: PICKED_FAMILY.name,
      savedHouseholdId: PICKED_FAMILY.savedHouseholdId,
    });
  });
});

describe('the mark that a household has values nothing saved holds', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
    setDraftHousehold(DRAFT_HOUSEHOLD_COUNTRY, {
      household: EDITED_NEW_HOUSEHOLD.toJSON(),
      name: '',
      edited: true,
    });
  });

  test('given an edited household then going to a place and back keeps the mark', () => {
    // When
    setDraftPopulation({ scope: 'national' });
    setDraftPopulation({ scope: 'household' });

    // Then
    expect(getDraftReform()?.population.householdEdited).toBe(true);
  });

  test('given an edited household then a run that saves it takes the mark away', () => {
    // Given
    const runDraft = getDraftReform()!;

    // When
    setDraftSavedHousehold(PICKED_FAMILY.savedHouseholdId, runDraft);

    // Then
    const population = getDraftReform()?.population;
    expect(population?.savedHouseholdId).toBe(PICKED_FAMILY.savedHouseholdId);
    expect(population?.householdEdited).toBeUndefined();
  });

  test('given another saved household with the same content chosen during the run then the draft keeps that one', () => {
    // Given
    setDraftHousehold(DRAFT_HOUSEHOLD_COUNTRY, PICKED_FAMILY);
    const runDraft = getDraftReform()!;
    setDraftHousehold(DRAFT_HOUSEHOLD_COUNTRY, {
      ...PICKED_FAMILY,
      savedHouseholdId: SAVED_HOUSEHOLD_IDS.RETIRED,
    });

    // When
    setDraftSavedHousehold(PICKED_FAMILY.savedHouseholdId, runDraft);

    // Then
    expect(getDraftReform()?.population.savedHouseholdId).toBe(SAVED_HOUSEHOLD_IDS.RETIRED);
  });

  test('given an edited household then a saved one in its place has no mark', () => {
    // When
    setDraftHousehold(DRAFT_HOUSEHOLD_COUNTRY, PICKED_FAMILY);

    // Then
    expect(getDraftReform()?.population.householdEdited).toBeUndefined();
  });
});

describe('hasDraftSettings with a household', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
  });

  test('given a draft holding a household then removing its last parameter keeps the draft', () => {
    // Given
    addDraftProvision(DRAFT_HOUSEHOLD_COUNTRY, CTC_DRAFT_PROVISION);
    setDraftHousehold(DRAFT_HOUSEHOLD_COUNTRY, PICKED_FAMILY);

    // When
    removeDraftProvision(CTC_DRAFT_PROVISION.path);

    // Then
    expect(getDraftReform()?.population.household).toEqual(PICKED_FAMILY.household);
  });
});
