import { beforeEach, describe, expect, test } from 'vitest';
import { FOREVER } from '@/constants';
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
  setDraftSavedDynamic,
  setDraftYear,
  startDraftReform,
} from '@/libs/draftReform';
import {
  DRAFT_STORAGE_KEY,
  INCOME_ELASTICITY_PROVISION,
  isTestDynamicParameter,
  SINGLE_DEDUCTION_PROVISION,
  storedDraft,
  SUBSTITUTION_ELASTICITY_PROVISION,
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

  test('given the saved dynamic the dynamics came from then the draft records it with them', () => {
    // When
    loadProvisionsIntoDraft('us', [SINGLE_DEDUCTION_PROVISION], {
      dynamics: [INCOME_ELASTICITY_PROVISION],
      savedDynamic: { id: 'dy-short-run', label: 'Short-run elasticities' },
    });

    // Then
    expect(getDraftReform()?.savedDynamic).toEqual({
      id: 'dy-short-run',
      label: 'Short-run elasticities',
    });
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

describe("the draft's saved dynamic", () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
  });

  test('given a name typed for the dynamics then the draft keeps it, and its dynamics', () => {
    // Given
    startDraftReform('us', 'manual');
    setDraftDynamicValue(INCOME_ELASTICITY_PROVISION, -0.1);

    // When
    setDraftSavedDynamic({ label: 'Short-run elasticities' });

    // Then
    const draft = getDraftReform();
    expect(draft?.savedDynamic).toEqual({ label: 'Short-run elasticities' });
    expect(draft?.dynamics).toEqual([{ ...INCOME_ELASTICITY_PROVISION, value: -0.1 }]);
  });

  test('given a saved dynamic chosen then its values replace the dynamics and the draft records it', () => {
    // Given
    startDraftReform('us', 'manual');
    setDraftDynamicValue(INCOME_ELASTICITY_PROVISION, -0.1);

    // When
    setDraftSavedDynamic({ id: 'dy-long-run', label: 'Long-run elasticities' }, [
      SUBSTITUTION_ELASTICITY_PROVISION,
    ]);

    // Then
    const draft = getDraftReform();
    expect(draft?.dynamics).toEqual([SUBSTITUTION_ELASTICITY_PROVISION]);
    expect(draft?.savedDynamic).toEqual({ id: 'dy-long-run', label: 'Long-run elasticities' });
  });

  test("given a dynamic with its own dates then a change of the draft's year shows its value in that year", () => {
    // Given: a saved dynamic's value from 2026 on, chosen in a 2026 draft.
    startDraftReform('us', 'manual');
    setDraftSavedDynamic({ id: 'dy-short-run', label: 'Short-run elasticities' }, [
      {
        ...INCOME_ELASTICITY_PROVISION,
        value: -0.1,
        intervals: [{ startDate: '2026-01-01', endDate: FOREVER, value: -0.1 }],
      },
    ]);

    // When
    setDraftYear(2025);

    // Then: in 2025 the parameter is at current law, which the run uses.
    expect(getDraftReform()?.dynamics?.[0]).toEqual(
      expect.objectContaining({ value: INCOME_ELASTICITY_PROVISION.baselineValue })
    );
  });

  test('given a saved dynamic chosen and then a value changed then the draft still names it, to save the change to', () => {
    // Given
    startDraftReform('us', 'manual');
    setDraftSavedDynamic({ id: 'dy-long-run', label: 'Long-run elasticities' }, [
      SUBSTITUTION_ELASTICITY_PROVISION,
    ]);

    // When
    setDraftDynamicValue(SUBSTITUTION_ELASTICITY_PROVISION, 0.4);

    // Then
    expect(getDraftReform()?.savedDynamic?.id).toBe('dy-long-run');
  });

  test('given a draft with only a name for its dynamics then removing its last provision keeps the draft', () => {
    // Given
    addDraftProvision('us', SINGLE_DEDUCTION_PROVISION);
    setDraftSavedDynamic({ label: 'Short-run elasticities' });

    // When
    removeDraftProvision(SINGLE_DEDUCTION_PROVISION.path);

    // Then
    expect(getDraftReform()?.savedDynamic).toEqual({ label: 'Short-run elasticities' });
  });
});
