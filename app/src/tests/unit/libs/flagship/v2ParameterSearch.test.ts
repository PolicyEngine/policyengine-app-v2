import { describe, expect, test } from 'vitest';
import {
  buildV2SearchCatalog,
  editableOn,
  isNameListInFile,
  searchCollectionFromFile,
} from '@/libs/flagship/v2ParameterSearch';
import { DEFAULT_SEARCH_FILTERS, searchParametersWidening } from '@/libs/parameterSearch';
import {
  CTC_ARPA_AMOUNT,
  CTC_FIRST_BRACKET_AMOUNT,
  CTC_FULLY_REFUNDABLE,
  CTC_PHASE_OUT_SINGLE,
  STANDARD_DEDUCTION_JOINT,
  STANDARD_DEDUCTION_SINGLE,
  US_SEARCH_FILE,
} from '@/tests/fixtures/api/publicApi/searchFileMocks';

const SNAP_CATEGORICAL_ELIGIBILITY = 'gov.usda.snap.categorical_eligibility';
const SCHEDULE_RATES = 'gov.example.schedule_rate';
const START_DATE = 'gov.example.start_date';
const BRACKET_THRESHOLDS = 'gov.example.brackets[0].threshold';

/**
 * The search file with what it says of parameters a reform can't set as
 * a number: a list of names (no unit, never editable), and a rate, a date
 * and a bracket's threshold it marks as not editable.
 */
const US_SEARCH_FILE_WITH_LISTS = {
  ...US_SEARCH_FILE,
  parameters: [
    ...US_SEARCH_FILE.parameters,
    {
      path: SNAP_CATEGORICAL_ELIGIBILITY,
      label: 'SNAP categorical eligibility',
      unit: null,
      description: 'Programs that make a household eligible for SNAP.',
      editable: false,
    },
    { path: SCHEDULE_RATES, label: 'Rates', unit: '/1', description: null, editable: false },
    { path: START_DATE, label: 'Start', unit: 'date', description: null, editable: false },
    {
      path: BRACKET_THRESHOLDS,
      label: 'Threshold',
      unit: 'currency-USD',
      description: null,
      editable: false,
    },
  ],
};

const BEFORE_2026 = '2025-06-30';
const IN_2026 = '2026-03-01';

describe('searchCollectionFromFile', () => {
  test('given parameters without a label then they take the label v1 gave them', () => {
    const collection = searchCollectionFromFile(US_SEARCH_FILE);

    expect(collection[STANDARD_DEDUCTION_SINGLE].label).toBe('SINGLE');
    expect(collection[CTC_FIRST_BRACKET_AMOUNT].label).toBe('amount');
    expect(collection[CTC_FULLY_REFUNDABLE].label).toBe('Child Tax Credit fully refundable');
  });

  test('given unlabelled ancestors then each is a node with v1 label, a bracket as "bracket N"', () => {
    const collection = searchCollectionFromFile(US_SEARCH_FILE);

    expect(collection['gov.irs.deductions']).toMatchObject({
      type: 'parameterNode',
      label: 'deductions',
    });
    expect(collection['gov.irs.credits.ctc.amount.base[0]']).toMatchObject({
      type: 'parameterNode',
      label: 'bracket 1',
    });
    expect(collection['gov.irs.deductions.standard']).toMatchObject({
      type: 'parameterNode',
      label: 'Standard deduction',
    });
  });

  test('given the file then it carries no values: they load on demand', () => {
    const collection = searchCollectionFromFile(US_SEARCH_FILE);

    expect(Object.values(collection).every((entry) => entry.values === undefined)).toBe(true);
  });

  test('given a parameter a reform cannot change then it is labelled but not searchable', () => {
    const collection = searchCollectionFromFile(US_SEARCH_FILE);

    expect(collection[CTC_ARPA_AMOUNT]).toMatchObject({
      label: 'ARPA Child Tax Credit amount',
      economy: false,
      household: false,
    });
  });
});

describe('editableOn', () => {
  test('given a parameter whose value becomes editable later then the date decides', () => {
    const phaseOut = US_SEARCH_FILE.parameters.find(
      (entry) => entry.path === CTC_PHASE_OUT_SINGLE
    )!;

    expect(editableOn(phaseOut, BEFORE_2026)).toBe(false);
    expect(editableOn(phaseOut, IN_2026)).toBe(true);
    expect(editableOn(phaseOut, '2026-01-01')).toBe(true);
  });
});

describe('buildV2SearchCatalog', () => {
  test('given a date then only parameters a draft can edit then are offered', () => {
    const before = buildV2SearchCatalog(US_SEARCH_FILE, BEFORE_2026);
    const during = buildV2SearchCatalog(US_SEARCH_FILE, IN_2026);

    expect(before.addablePaths.has(CTC_PHASE_OUT_SINGLE)).toBe(false);
    expect(during.addablePaths.has(CTC_PHASE_OUT_SINGLE)).toBe(true);
    expect(before.addablePaths.has(CTC_ARPA_AMOUNT)).toBe(false);
    expect([...before.addablePaths].sort()).toEqual(
      [
        CTC_FIRST_BRACKET_AMOUNT,
        CTC_FULLY_REFUNDABLE,
        STANDARD_DEDUCTION_JOINT,
        STANDARD_DEDUCTION_SINGLE,
      ].sort()
    );
  });

  test('given the catalog then entries carry breadcrumbs from the node labels', () => {
    const catalog = buildV2SearchCatalog(US_SEARCH_FILE, IN_2026);

    const entry = catalog.entriesByPath.get(STANDARD_DEDUCTION_SINGLE)!;
    expect(entry.breadcrumb).toContain('Standard deduction');
    expect(entry.unit).toBe('currency-USD');
    expect(entry.description).toBe('Standard deduction for single filers.');
  });

  test('given a query then v3 search finds it in the index built from the file', () => {
    const catalog = buildV2SearchCatalog(US_SEARCH_FILE, IN_2026);

    const result = searchParametersWidening(
      catalog.index,
      'standard deduction',
      10,
      DEFAULT_SEARCH_FILTERS
    );

    expect(result.entries.map((entry) => entry.path)).toContain(STANDARD_DEDUCTION_SINGLE);
  });

  test('given a parameter the file never marks as editable then it is a list of names, offered', () => {
    const catalog = buildV2SearchCatalog(US_SEARCH_FILE_WITH_LISTS, IN_2026);

    expect(catalog.addablePaths.has(SNAP_CATEGORICAL_ELIGIBILITY)).toBe(true);
    expect(catalog.entriesByPath.get(SNAP_CATEGORICAL_ELIGIBILITY)?.nameList).toBe(true);
    expect(catalog.entriesByPath.get(STANDARD_DEDUCTION_SINGLE)?.nameList).toBeFalsy();
  });

  test('given a rate, a date or a bracket the file marks as not editable then it is not offered', () => {
    const catalog = buildV2SearchCatalog(US_SEARCH_FILE_WITH_LISTS, IN_2026);

    expect(catalog.addablePaths.has(SCHEDULE_RATES)).toBe(false);
    expect(catalog.addablePaths.has(START_DATE)).toBe(false);
    expect(catalog.addablePaths.has(BRACKET_THRESHOLDS)).toBe(false);
  });

  test('given a parameter that becomes editable later then it is not a list of names', () => {
    const phaseOut = US_SEARCH_FILE.parameters.find(
      (entry) => entry.path === CTC_PHASE_OUT_SINGLE
    )!;

    expect(isNameListInFile(phaseOut)).toBe(false);
    expect(
      buildV2SearchCatalog(US_SEARCH_FILE, BEFORE_2026).addablePaths.has(CTC_PHASE_OUT_SINGLE)
    ).toBe(false);
  });

  test('given the same file and date twice then the catalog is built once', () => {
    expect(buildV2SearchCatalog(US_SEARCH_FILE, IN_2026)).toBe(
      buildV2SearchCatalog(US_SEARCH_FILE, IN_2026)
    );
  });
});
