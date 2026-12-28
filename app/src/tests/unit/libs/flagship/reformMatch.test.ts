import { describe, expect, test } from 'vitest';
import { FOREVER } from '@/constants';
import { findMatchingReform, sameReformChanges } from '@/libs/flagship/reformMatch';
import { provisionsFromPolicy } from '@/libs/flagship/reportProvenance';
import { provisionParameters } from '@/libs/flagship/runReport';
import {
  ARCHIVED_REFORM_ID,
  CTC_TO_3600,
  LISTED_REFORM_ID,
  savedCtcReform,
} from '@/tests/fixtures/libs/flagship/reformMatchMocks';
import {
  CPI_INDEXING,
  HELD_IN_2028,
  INDEXED_CHANGE,
  INDEXED_PARAMETERS,
  INDEXED_POLICY_METADATA,
  METADATA_WITHOUT_INDEX,
  RESUMED_CHANGE,
  STANDARD_DEDUCTION_PATH,
} from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';
import type { Reform } from '@/types/ingredients/Reform';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { ValueIndexing, ValueInterval } from '@/types/subIngredients/valueInterval';

const CREDIT = 'gov.irs.credits.ctc.amount.base[0].amount';
const REFUNDABLE = 'gov.irs.credits.ctc.refundable.fully_refundable';
const STATES = 'gov.example.states_with_a_credit';
const ELASTICITY = 'gov.simulation.labor_supply_responses.elasticities.income';

const CURRENT_LAW = {
  [CREDIT]: { values: { '2025-01-01': 2200, '2029-01-01': 2400 } },
  [REFUNDABLE]: { values: { '2020-01-01': false } },
  [STATES]: { values: { '2020-01-01': ['CA', 'NY'] } },
} as unknown as ParameterMetadataCollection;

const from2026 = (
  value: unknown,
  endDate: string = FOREVER
): Omit<ValueInterval, 'value'> & { value: unknown } => ({
  startDate: '2026-01-01',
  endDate,
  value,
});

const sets = (name: string, ...values: ReturnType<typeof from2026>[]) =>
  ({ name, values }) as Reform['parameters'][number];

const same = (first: Reform['parameters'], second: Reform['parameters']) =>
  sameReformChanges(first, second, {
    currentLaw: CURRENT_LAW,
    countryId: 'us',
    isDynamic: (path) => path.startsWith('gov.simulation.'),
  });

describe('sameReformChanges with indexed values', () => {
  /** A policy's changes as a report of it holds them: an indexed one as its value in each year. */
  const reportChanges = (
    parameters: Reform['parameters'],
    metadata: ParameterMetadataCollection = INDEXED_POLICY_METADATA
  ) => provisionParameters(provisionsFromPolicy({ parameters }, metadata, '2028'));

  test('given a policy and the changes of a report of it then they are the same', () => {
    const source = { currentLaw: INDEXED_POLICY_METADATA, countryId: 'us' };

    expect(
      sameReformChanges(INDEXED_PARAMETERS, reportChanges(INDEXED_PARAMETERS), {
        ...source,
        isDynamic: () => false,
      })
    ).toBe(true);
    expect(
      findMatchingReform(
        [{ id: 'rf-indexed', parameters: INDEXED_PARAMETERS } as Reform],
        reportChanges(INDEXED_PARAMETERS),
        source
      )?.id
    ).toBe('rf-indexed');
  });

  test('given a value that another one interrupts then its overlapping and its separate ranges are the same', () => {
    const overlapping = [{ name: STANDARD_DEDUCTION_PATH, values: [INDEXED_CHANGE, HELD_IN_2028] }];
    const separate = [
      {
        name: STANDARD_DEDUCTION_PATH,
        values: [{ ...INDEXED_CHANGE, endDate: '2027-12-31' }, HELD_IN_2028, RESUMED_CHANGE],
      },
    ];

    expect(
      findMatchingReform([{ id: 'rf-separate', parameters: separate } as Reform], overlapping, {
        currentLaw: INDEXED_POLICY_METADATA,
        countryId: 'us',
      })?.id
    ).toBe('rf-separate');
  });

  test("given an indexed value that comes to current law's value in each year then it does not count", () => {
    const atCurrentLaw = {
      name: STANDARD_DEDUCTION_PATH,
      values: [
        {
          startDate: '2026-01-01',
          endDate: FOREVER,
          value: 16100,
          indexing: { rounding: { type: 'nearest' as const, interval: 1 } },
        },
      ],
    };

    expect(
      sameReformChanges([atCurrentLaw], [], {
        currentLaw: INDEXED_POLICY_METADATA,
        countryId: 'us',
        isDynamic: () => false,
      })
    ).toBe(true);
  });

  test("given the index's values are not loaded then a policy and the changes of a report of it are still the same", () => {
    const parameters = [{ name: STANDARD_DEDUCTION_PATH, values: [INDEXED_CHANGE, HELD_IN_2028] }];

    expect(
      sameReformChanges(parameters, reportChanges(parameters, METADATA_WITHOUT_INDEX), {
        currentLaw: METADATA_WITHOUT_INDEX,
        countryId: 'us',
        isDynamic: () => false,
      })
    ).toBe(true);
  });

  const indexed = (indexing: ValueIndexing) => sets(CREDIT, { ...from2026(3000), indexing });

  test('given the same indexing written in another order then they are the same', () => {
    const { index, grow_from, rounding } = CPI_INDEXING;

    expect(same([indexed(CPI_INDEXING)], [indexed({ rounding, grow_from, index })])).toBe(true);
  });

  test('given one is indexed and the other holds its value then they are not the same', () => {
    expect(same([indexed(CPI_INDEXING)], [sets(CREDIT, from2026(3000))])).toBe(false);
  });

  test("given an indexed value that starts at current law's then it still is a change", () => {
    const held = sets(REFUNDABLE, from2026(false));

    expect(
      same([sets(CREDIT, { ...from2026(2200, '2028-12-31'), indexing: CPI_INDEXING })], [held])
    ).toBe(false);
  });
});

describe('findMatchingReform', () => {
  test('given a saved reform with the same values then it is the match', () => {
    // Given
    const reforms = [savedCtcReform()];

    // When
    const match = findMatchingReform(reforms, CTC_TO_3600, {
      currentLaw: null,
      countryId: 'us',
    });

    // Then
    expect(match?.id).toBe(LISTED_REFORM_ID);
  });

  test('given only an archived reform with the same values then there is no match', () => {
    // Given
    const reforms = [savedCtcReform({ id: ARCHIVED_REFORM_ID, archived: true })];

    // When
    const match = findMatchingReform(reforms, CTC_TO_3600, {
      currentLaw: null,
      countryId: 'us',
    });

    // Then
    expect(match).toBeUndefined();
  });

  test('given an archived and a listed reform with the same values then the listed one is the match', () => {
    // Given
    const reforms = [
      savedCtcReform({ id: ARCHIVED_REFORM_ID, archived: true }),
      savedCtcReform({ id: LISTED_REFORM_ID, archived: false }),
    ];

    // When
    const match = findMatchingReform(reforms, CTC_TO_3600, {
      currentLaw: null,
      countryId: 'us',
    });

    // Then
    expect(match?.id).toBe(LISTED_REFORM_ID);
  });
});

describe('sameReformChanges', () => {
  test('given the same switches, lists and dated values in another order then they are the same', () => {
    const dated = [
      from2026(3000, '2027-12-31'),
      { startDate: '2028-01-01', endDate: FOREVER, value: 3500 },
    ];

    expect(
      same(
        [sets(CREDIT, ...dated), sets(REFUNDABLE, from2026(true)), sets(STATES, from2026(['CA']))],
        [sets(STATES, from2026(['CA'])), sets(CREDIT, ...dated), sets(REFUNDABLE, from2026(true))]
      )
    ).toBe(true);
  });

  test.each([
    ['a value', sets(CREDIT, from2026(3000)), sets(CREDIT, from2026(3500))],
    ['an end date', sets(CREDIT, from2026(3000)), sets(CREDIT, from2026(3000, '2027-12-31'))],
    ['a list', sets(STATES, from2026(['CA'])), sets(STATES, from2026(['NY']))],
  ])('given %s differs then they are not the same', (_difference, first, second) => {
    expect(same([first], [second])).toBe(false);
  });

  test("given one also holds current law's value or a dynamic parameter then they are the same", () => {
    const credit = sets(CREDIT, from2026(3000));

    expect(
      same([credit], [credit, sets(REFUNDABLE, from2026(false)), sets(ELASTICITY, from2026(-0.05))])
    ).toBe(true);
  });

  test('given one also holds a parameter the model no longer has then they are the same', () => {
    const credit = sets(CREDIT, from2026(3000));
    const removed = sets('gov.example.removed', from2026(1));

    expect(
      sameReformChanges([credit], [credit, removed], {
        currentLaw: CURRENT_LAW,
        countryId: 'us',
        isDynamic: () => false,
        missingFromModel: ['gov.example.removed'],
      })
    ).toBe(true);
    expect(same([credit], [credit, removed])).toBe(false);
  });

  test('given a value held where current law moves on then it counts as a change', () => {
    expect(same([], [sets(CREDIT, from2026(2200))])).toBe(false);
  });
});
