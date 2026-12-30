import { beforeEach, describe, expect, test } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import { copyHouseholdToYear } from '@/libs/flagship/copyHouseholdToYear';
import type { ReportBaselineStatus } from '@/libs/flagship/reportBaseline';
import { loadReportIntoDraft, populationDiffers } from '@/libs/flagship/reportToChange';
import {
  EDITED_FAMILY_HOUSEHOLD,
  FAMILY_HOUSEHOLD,
  LATER_REPORT_YEAR,
  SAVED_HOUSEHOLD_IDS,
  SAVED_HOUSEHOLD_YEAR,
  TWO_YEAR_FAMILY_HOUSEHOLD,
} from '@/tests/fixtures/api/savedHouseholdMocks';

const OWN_RECORD = {
  id: 'lfr-family',
  countryId: 'us',
  title: 'Family credit',
  apiReportId: '902',
  reformId: 'rf-family',
  createdAt: '2026-12-01T00:00:00.000Z',
} as FlagshipReportRecord;

function openInBuild(baselineStatus: ReportBaselineStatus, name = 'Family credit') {
  loadReportIntoDraft(
    {
      countryId: 'us',
      title: 'Family credit',
      year: 2026,
      provisions: [
        {
          path: 'gov.irs.income.exemption.amount',
          breadcrumb: 'IRS → Income → Exemption → Amount',
          unit: 'currency-USD',
          baselineValue: 5000,
          value: 6000,
        },
      ],
      baselineStatus,
      ownRecord: OWN_RECORD,
    },
    { name }
  );
}

describe('loadReportIntoDraft', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
  });

  test("given the reader's own report then Build can update it", () => {
    openInBuild('ready');

    expect(getDraftReform()).toMatchObject({
      editingReformId: 'rf-family',
      report: { id: 'lfr-family', name: 'Family credit', reformId: 'rf-family' },
    });
  });

  test.each(['error', 'loading'] as const)(
    "given the comparison's status is %s then Build changes neither the report nor its saved reform",
    (baselineStatus) => {
      openInBuild(baselineStatus);

      expect(getDraftReform()?.provisions).toHaveLength(1);
      expect(getDraftReform()?.report).toBeUndefined();
      expect(getDraftReform()?.editingReformId).toBeUndefined();
    }
  );

  test('given a report of current law that the app named then the draft has no name, as a new one', () => {
    loadReportIntoDraft(
      {
        countryId: 'us',
        title: 'Current law',
        year: 2026,
        provisions: [],
        baselineStatus: 'ready',
        ownRecord: { ...OWN_RECORD, title: 'Current law', reformId: null },
      },
      { name: 'Current law' }
    );

    expect(getDraftReform()?.label).toBe('');
    expect(getDraftReform()?.report?.name).toBe('Current law');
  });

  test('given a report of a reform that the person named "Current law" then the draft keeps the name', () => {
    openInBuild('ready', 'Current law');

    expect(getDraftReform()?.label).toBe('Current law');
  });

  test("given the reader's own household report then Build runs on its household and can update it", () => {
    loadReportIntoDraft(
      {
        countryId: 'us',
        title: 'Family credit',
        year: 2026,
        provisions: [],
        household: {
          household: FAMILY_HOUSEHOLD.toJSON(),
          name: 'Our family',
          savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
        },
        baselineStatus: 'ready',
        ownRecord: OWN_RECORD,
      },
      { name: 'Family credit' }
    );

    expect(getDraftReform()).toMatchObject({
      population: {
        scope: 'household',
        household: FAMILY_HOUSEHOLD.toJSON(),
        householdName: 'Our family',
        savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
      },
      report: {
        id: 'lfr-family',
        name: 'Family credit',
        reformId: 'rf-family',
        household: FAMILY_HOUSEHOLD.toJSON(),
      },
    });
  });

  test("given the reader's own household report of one policy then Build gets its saved reform as the reform, compared with current law", () => {
    loadReportIntoDraft(
      {
        countryId: 'us',
        title: 'Family credit',
        year: 2026,
        provisions: [],
        onePolicy: true,
        baselineStatus: 'ready',
        ownRecord: { ...OWN_RECORD, reformId: null, baselineReformId: 'rf-family' },
      },
      { name: 'Family credit' }
    );

    const draft = getDraftReform();
    expect(draft?.editingReformId).toBe('rf-family');
    expect(draft?.baselineReformId).toBeUndefined();
    expect(draft?.report).toMatchObject({
      id: 'lfr-family',
      reformId: 'rf-family',
      reformStoredAsComparison: true,
    });
  });
});

describe('populationDiffers', () => {
  const family = FAMILY_HOUSEHOLD.toJSON();
  /** The same household, as a draft stored in this browser holds it. */
  const storedFamily = JSON.parse(JSON.stringify(family));
  /** Build copies the household when the draft's year changes. */
  const inLaterYear = copyHouseholdToYear(FAMILY_HOUSEHOLD, LATER_REPORT_YEAR);
  const editedInLaterYear = copyHouseholdToYear(EDITED_FAMILY_HOUSEHOLD, LATER_REPORT_YEAR);
  const twoYearFamily = TWO_YEAR_FAMILY_HOUSEHOLD.toJSON();

  test.each([
    ['the same place', { region: 'state/ca' }, { region: 'state/ca' }, false],
    ['the whole country', {}, { region: undefined }, false],
    ['another place', { region: 'state/ca' }, { region: undefined }, true],
    ['the same household', { household: family }, { household: storedFamily }, false],
    [
      'a changed household',
      { household: family },
      { household: EDITED_FAMILY_HOUSEHOLD.toJSON() },
      true,
    ],
    [
      'the same household, copied to another year,',
      { household: family },
      { household: inLaterYear.toJSON() },
      false,
    ],
    [
      'the same household, copied to another year and back,',
      { household: family },
      { household: copyHouseholdToYear(inLaterYear, SAVED_HOUSEHOLD_YEAR).toJSON() },
      false,
    ],
    [
      'a household changed and copied to another year,',
      { household: family },
      { household: editedInLaterYear.toJSON() },
      true,
    ],
    [
      'the same household with inputs in two years',
      { household: twoYearFamily },
      { household: JSON.parse(JSON.stringify(twoYearFamily)) },
      false,
    ],
    ['a place, where the report ran on a household,', { household: family }, {}, true],
    ['a household, where the report ran on a place,', {}, { household: family }, true],
  ])(
    'given %s then it answers whether the draft runs on another',
    (_name, report, runsOn, differs) => {
      expect(populationDiffers(report, runsOn)).toBe(differs);
    }
  );
});
