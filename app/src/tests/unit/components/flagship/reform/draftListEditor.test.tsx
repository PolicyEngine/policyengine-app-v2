import { act, renderHook } from '@test-utils';
import { beforeEach, describe, expect, test } from 'vitest';
import { useDraftInState } from '@/components/flagship/reform/draftListEditor';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import {
  CTC_RAISED_FROM_2027,
  HELD_CTC_PROVISION,
  HELD_DRAFT,
  HELD_SNAP_PROVISION,
} from '@/tests/fixtures/components/flagship/reform/draftListEditorMocks';

describe('useDraftInState', () => {
  beforeEach(() => {
    clearDraftReform();
  });

  test('given setIntervals then the draft in state takes the dates and the browser draft stays as it was', () => {
    // Given
    const { result } = renderHook(() => useDraftInState(HELD_DRAFT));

    // When
    act(() => result.current.writer.setIntervals('us', HELD_CTC_PROVISION, CTC_RAISED_FROM_2027));

    // Then
    expect(result.current.draft.provisions[0]).toMatchObject({
      intervals: CTC_RAISED_FROM_2027,
      value: 3000,
    });
    expect(getDraftReform()).toBeNull();
  });

  test('given remove then the provision leaves the draft in state', () => {
    // Given
    const { result } = renderHook(() => useDraftInState(HELD_DRAFT));

    // When
    act(() => result.current.writer.remove(HELD_SNAP_PROVISION.path));

    // Then
    expect(result.current.draft.provisions.map((provision) => provision.path)).toEqual([
      HELD_CTC_PROVISION.path,
    ]);
  });

  test('given two writes in one event then both are kept', () => {
    // Given
    const { result } = renderHook(() => useDraftInState(HELD_DRAFT));

    // When: as a breakdown's × removes each member, or its details set each member's growth.
    act(() => {
      result.current.writer.setIntervals('us', HELD_CTC_PROVISION, CTC_RAISED_FROM_2027);
      result.current.writer.remove(HELD_SNAP_PROVISION.path);
    });

    // Then
    expect(result.current.draft.provisions).toEqual([
      expect.objectContaining({ path: HELD_CTC_PROVISION.path, intervals: CTC_RAISED_FROM_2027 }),
    ]);
  });

  test('given the setter then it replaces the draft in state', () => {
    // Given
    const { result } = renderHook(() => useDraftInState(HELD_DRAFT));

    // When
    act(() => result.current.setDraft((latest) => ({ ...latest, provisions: [] })));

    // Then
    expect(result.current.draft.provisions).toEqual([]);
  });
});
