import { describe, expect, test } from 'vitest';
import { findMatchingReform } from '@/libs/flagship/reformMatch';
import {
  ARCHIVED_REFORM_ID,
  CTC_TO_3600,
  LISTED_REFORM_ID,
  savedCtcReform,
} from '@/tests/fixtures/libs/flagship/reformMatchMocks';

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
