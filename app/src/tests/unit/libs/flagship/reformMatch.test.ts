import { describe, expect, test } from 'vitest';
import { FOREVER } from '@/constants';
import { findMatchingReform, sameReformChanges } from '@/libs/flagship/reformMatch';
import {
  ARCHIVED_REFORM_ID,
  CTC_TO_3600,
  LISTED_REFORM_ID,
  savedCtcReform,
} from '@/tests/fixtures/libs/flagship/reformMatchMocks';
import type { Reform } from '@/types/ingredients/Reform';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

const CREDIT = 'gov.irs.credits.ctc.amount.base[0].amount';
const REFUNDABLE = 'gov.irs.credits.ctc.refundable.fully_refundable';
const STATES = 'gov.example.states_with_a_credit';
const ELASTICITY = 'gov.simulation.labor_supply_responses.elasticities.income';

const CURRENT_LAW = {
  [CREDIT]: { values: { '2025-01-01': 2200, '2029-01-01': 2400 } },
  [REFUNDABLE]: { values: { '2020-01-01': false } },
  [STATES]: { values: { '2020-01-01': ['CA', 'NY'] } },
} as unknown as ParameterMetadataCollection;

const from2026 = (value: unknown, endDate: string = FOREVER) => ({
  startDate: '2026-01-01',
  endDate,
  value,
});

const sets = (name: string, ...values: ReturnType<typeof from2026>[]) =>
  ({ name, values }) as Reform['parameters'][number];

const same = (first: Reform['parameters'], second: Reform['parameters']) =>
  sameReformChanges(first, second, {
    currentLaw: CURRENT_LAW,
    isDynamic: (path) => path.startsWith('gov.simulation.'),
  });

describe('findMatchingReform', () => {
  test('given a saved reform with the same values then it is the match', () => {
    // Given
    const reforms = [savedCtcReform()];

    // When
    const match = findMatchingReform(reforms, CTC_TO_3600);

    // Then
    expect(match?.id).toBe(LISTED_REFORM_ID);
  });

  test('given only an archived reform with the same values then there is no match', () => {
    // Given
    const reforms = [savedCtcReform({ id: ARCHIVED_REFORM_ID, archived: true })];

    // When
    const match = findMatchingReform(reforms, CTC_TO_3600);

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
    const match = findMatchingReform(reforms, CTC_TO_3600);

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
