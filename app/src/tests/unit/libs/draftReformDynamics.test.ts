import { beforeEach, describe, expect, test } from 'vitest';
import {
  addDraftProvision,
  clearDraftReform,
  draftToReform,
  getDraftReform,
  loadProvisionsIntoDraft,
  removeDraftDynamic,
  removeDraftProvision,
  resumeDraftFor,
  separateDraftDynamics,
  separateDynamics,
  setDraftDynamicValue,
  startDraftReform,
} from '@/libs/draftReform';
import {
  DRAFT_STORAGE_KEY,
  INCOME_ELASTICITY_PROVISION,
  isTestDynamicParameter,
  SINGLE_DEDUCTION_PROVISION,
  storedDraft,
  UK_DRAFT_SET_ASIDE_KEY,
  UK_INCOME_ELASTICITY_PROVISION,
  UK_PERSONAL_ALLOWANCE_PROVISION,
} from '@/tests/fixtures/libs/draftReformDynamicsMocks';

describe('separateDynamics', () => {
  test('given policy and dynamic parameters then each goes to its own list, in order', () => {
    // When
    const separated = separateDynamics(
      [SINGLE_DEDUCTION_PROVISION, INCOME_ELASTICITY_PROVISION],
      isTestDynamicParameter
    );

    // Then
    expect(separated).toEqual({
      policy: [SINGLE_DEDUCTION_PROVISION],
      dynamics: [INCOME_ELASTICITY_PROVISION],
    });
  });
});

describe('loadProvisionsIntoDraft with dynamic parameters', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
  });

  test('given a check for dynamic parameters then they move into the dynamics with their values', () => {
    // When
    loadProvisionsIntoDraft('us', [SINGLE_DEDUCTION_PROVISION, INCOME_ELASTICITY_PROVISION], {
      isDynamic: isTestDynamicParameter,
    });

    // Then
    const draft = getDraftReform();
    expect(draft?.provisions).toEqual([SINGLE_DEDUCTION_PROVISION]);
    expect(draft?.dynamics).toEqual([INCOME_ELASTICITY_PROVISION]);
  });

  test('given dynamics passed apart from the provisions then the draft keeps them', () => {
    // When
    loadProvisionsIntoDraft('us', [SINGLE_DEDUCTION_PROVISION], {
      dynamics: [INCOME_ELASTICITY_PROVISION],
    });

    // Then
    expect(getDraftReform()?.dynamics).toEqual([INCOME_ELASTICITY_PROVISION]);
  });
});

describe('separateDraftDynamics', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
  });

  test('given a stored draft holding a dynamic parameter then it moves into the dynamics with its value', () => {
    // Given: a draft kept in this browser from before the dynamics had their own list.
    localStorage.setItem(
      DRAFT_STORAGE_KEY,
      storedDraft('us', [SINGLE_DEDUCTION_PROVISION, INCOME_ELASTICITY_PROVISION])
    );

    // When
    separateDraftDynamics(isTestDynamicParameter, 'us');

    // Then
    const draft = getDraftReform();
    expect(draft?.provisions).toEqual([SINGLE_DEDUCTION_PROVISION]);
    expect(draft?.dynamics).toEqual([INCOME_ELASTICITY_PROVISION]);
  });

  test("given another country's draft set aside then it is left for that country's category", () => {
    // Given
    startDraftReform('us', 'manual');
    localStorage.setItem(
      UK_DRAFT_SET_ASIDE_KEY,
      storedDraft('uk', [UK_PERSONAL_ALLOWANCE_PROVISION, UK_INCOME_ELASTICITY_PROVISION])
    );

    // When: the US category decides for US drafts only.
    separateDraftDynamics(isTestDynamicParameter, 'us');

    // Then
    const ukDraft = resumeDraftFor('uk');
    expect(ukDraft?.provisions).toEqual([
      UK_PERSONAL_ALLOWANCE_PROVISION,
      UK_INCOME_ELASTICITY_PROVISION,
    ]);
    expect(ukDraft?.dynamics ?? []).toEqual([]);
  });

  test('given a dynamic parameter already in the dynamics then the moved value replaces it', () => {
    // Given
    localStorage.setItem(
      DRAFT_STORAGE_KEY,
      storedDraft(
        'us',
        [{ ...INCOME_ELASTICITY_PROVISION, value: -0.2 }],
        [INCOME_ELASTICITY_PROVISION]
      )
    );

    // When
    separateDraftDynamics(isTestDynamicParameter, 'us');

    // Then
    expect(getDraftReform()?.dynamics).toEqual([{ ...INCOME_ELASTICITY_PROVISION, value: -0.2 }]);
  });
});

describe('the draft dynamics', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
  });

  test('given a dynamic parameter set then it joins the dynamics, not the provisions', () => {
    // Given
    startDraftReform('us', 'manual');

    // When
    setDraftDynamicValue(INCOME_ELASTICITY_PROVISION, -0.1);

    // Then
    const draft = getDraftReform();
    expect(draft?.provisions).toEqual([]);
    expect(draft?.dynamics).toEqual([{ ...INCOME_ELASTICITY_PROVISION, value: -0.1 }]);
  });

  test('given a dynamic parameter set again then its value changes and its dates go', () => {
    // Given
    startDraftReform('us', 'manual');
    setDraftDynamicValue(
      {
        ...INCOME_ELASTICITY_PROVISION,
        intervals: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: -0.1 }],
      },
      -0.1
    );

    // When
    setDraftDynamicValue(INCOME_ELASTICITY_PROVISION, -0.3);

    // Then
    expect(getDraftReform()?.dynamics).toEqual([{ ...INCOME_ELASTICITY_PROVISION, value: -0.3 }]);
  });

  test('given a dynamic parameter removed then the dynamics no longer hold it', () => {
    // Given
    startDraftReform('us', 'manual');
    setDraftDynamicValue(INCOME_ELASTICITY_PROVISION, -0.1);

    // When
    removeDraftDynamic(INCOME_ELASTICITY_PROVISION.path);

    // Then
    expect(getDraftReform()?.dynamics ?? []).toEqual([]);
  });

  test('given a draft with dynamics then removing its last provision keeps the draft', () => {
    // Given
    addDraftProvision('us', SINGLE_DEDUCTION_PROVISION);
    setDraftDynamicValue(INCOME_ELASTICITY_PROVISION, -0.1);

    // When
    removeDraftProvision(SINGLE_DEDUCTION_PROVISION.path);

    // Then
    expect(getDraftReform()?.dynamics).toEqual([{ ...INCOME_ELASTICITY_PROVISION, value: -0.1 }]);
  });

  test('given a draft with dynamics then the reform it saves holds only its policy', () => {
    // Given
    addDraftProvision('us', { ...SINGLE_DEDUCTION_PROVISION, value: 16000 });
    setDraftDynamicValue(INCOME_ELASTICITY_PROVISION, -0.1);

    // When
    const reform = draftToReform(getDraftReform()!);

    // Then
    expect(reform.parameters.map((parameter) => parameter.name)).toEqual([
      SINGLE_DEDUCTION_PROVISION.path,
    ]);
  });
});
