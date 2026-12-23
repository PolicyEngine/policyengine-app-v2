import { beforeEach, describe, expect, test } from 'vitest';
import { clearDraftReform, getDraftReform, loadProvisionsIntoDraft } from '@/libs/draftReform';
import { FAMILY_HOUSEHOLD, SAVED_HOUSEHOLD_IDS } from '@/tests/fixtures/api/savedHouseholdMocks';
import {
  FOUND_SAVED_HOUSEHOLD_NAME,
  HOUSEHOLD_REPORT_BASELINE_REFORM_ID,
  HOUSEHOLD_REPORT_REFORM_ID,
  HOUSEHOLD_REPORT_TITLE,
  HOUSEHOLD_REPORT_YEAR,
  REFORM_PROVISIONS,
} from '@/tests/fixtures/components/flagship/report/household/societyWideReportSectionMocks';
import { US_INCOME_ELASTICITY_SET } from '@/tests/fixtures/hooks/modelAssumptionsMocks';

/** "Edit in Build" from a household report: the draft runs on the report's household. */
describe('loadProvisionsIntoDraft with a household', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
  });

  test('given a saved household then the draft runs on it, under its name, with the report’s reform, year and dynamics', () => {
    // When
    loadProvisionsIntoDraft('us', REFORM_PROVISIONS, {
      label: HOUSEHOLD_REPORT_TITLE,
      year: HOUSEHOLD_REPORT_YEAR,
      reformId: HOUSEHOLD_REPORT_REFORM_ID,
      baselineReformId: HOUSEHOLD_REPORT_BASELINE_REFORM_ID,
      dynamics: [US_INCOME_ELASTICITY_SET],
      household: {
        household: FAMILY_HOUSEHOLD.toJSON(),
        name: FOUND_SAVED_HOUSEHOLD_NAME,
        savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
      },
    });

    // Then
    const draft = getDraftReform();
    expect(draft?.population).toEqual({
      scope: 'household',
      household: FAMILY_HOUSEHOLD.toJSON(),
      householdName: FOUND_SAVED_HOUSEHOLD_NAME,
      savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
    });
    expect(draft?.provisions).toEqual(REFORM_PROVISIONS);
    expect(draft?.dynamics).toEqual([US_INCOME_ELASTICITY_SET]);
    expect(draft?.year).toBe(HOUSEHOLD_REPORT_YEAR);
    expect(draft?.editingReformId).toBe(HOUSEHOLD_REPORT_REFORM_ID);
    expect(draft?.baselineReformId).toBe(HOUSEHOLD_REPORT_BASELINE_REFORM_ID);
  });

  test('given a household with no saved household then the draft names none', () => {
    // When
    loadProvisionsIntoDraft('us', REFORM_PROVISIONS, {
      household: { household: FAMILY_HOUSEHOLD.toJSON(), name: HOUSEHOLD_REPORT_TITLE },
    });

    // Then
    expect(getDraftReform()?.population).toEqual({
      scope: 'household',
      household: FAMILY_HOUSEHOLD.toJSON(),
      householdName: HOUSEHOLD_REPORT_TITLE,
    });
  });
});
