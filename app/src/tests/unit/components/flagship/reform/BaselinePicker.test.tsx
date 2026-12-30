import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useDraftBaseline } from '@/components/flagship/reform/BaselinePicker';
import type { DraftReform } from '@/libs/draftReform';
import { v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  ARCHIVED_REFORM_ID,
  LISTED_REFORM_ID,
  savedCtcReform,
} from '@/tests/fixtures/libs/flagship/reformMatchMocks';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1', so no parameter waits for a load. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const mockFindMine = vi.fn();

vi.mock('@/api/reformStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/reformStore')>();
  return { ...actual, getReformStore: () => ({ findMine: mockFindMine }) };
});

/** A draft in the US with no changes yet, compared with `baselineReformId` when given. */
function draftComparedWith(baselineReformId?: string): DraftReform {
  return {
    countryId: 'us',
    label: '',
    provisions: [],
    population: { scope: 'national' },
    source: 'manual',
    startedAt: 1,
    ...(baselineReformId ? { baselineReformId } : {}),
  };
}

/** Waits until the saved reforms' read has answered and the hook has drawn with it. */
async function readSavedReforms() {
  await waitFor(() => expect(mockFindMine).toHaveBeenCalled());
  await act(async () => {
    await mockFindMine.mock.results[0].value;
  });
}

describe('useDraftBaseline', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindMine.mockResolvedValue([
      savedCtcReform({ id: LISTED_REFORM_ID, label: 'Listed plan' }),
      savedCtcReform({ id: ARCHIVED_REFORM_ID, label: 'Archived plan', archived: true }),
    ]);
  });

  test('given an archived saved reform then it is not offered as a comparison', async () => {
    // When
    const { result } = renderHook(() => useDraftBaseline(draftComparedWith()), {
      wrapper: v3Wrapper(),
    });

    // Then
    await waitFor(() => expect(result.current.options).toHaveLength(1));
    expect(result.current.options.map((option) => option.id)).toEqual([LISTED_REFORM_ID]);
  });

  test('given a draft already compared with a reform archived since then it compares with current law', async () => {
    // When
    const { result } = renderHook(() => useDraftBaseline(draftComparedWith(ARCHIVED_REFORM_ID)), {
      wrapper: v3Wrapper(),
    });

    // Then
    await waitFor(() => expect(result.current.options).not.toHaveLength(0));
    expect(result.current.options.map((option) => option.id)).toEqual([LISTED_REFORM_ID]);
    expect(result.current.reform).toBeUndefined();
    expect(result.current.forRun).toBeUndefined();
  });

  test("given a report's comparison with a reform archived since then a run still names that reform", async () => {
    // Given: a draft opened from a report compared with it
    const draft: DraftReform = {
      ...draftComparedWith(ARCHIVED_REFORM_ID),
      comparison: { reformId: ARCHIVED_REFORM_ID, label: 'Archived plan', policyId: 2 },
    };

    // When
    const { result } = renderHook(() => useDraftBaseline(draft), { wrapper: v3Wrapper() });

    // Then
    await waitFor(() =>
      expect(result.current.forRun).toMatchObject({
        reformId: ARCHIVED_REFORM_ID,
        label: 'Archived plan',
        policyId: 2,
      })
    );
  });

  test('given only archived saved reforms then none is offered', async () => {
    // Given
    mockFindMine.mockResolvedValue([
      savedCtcReform({ id: ARCHIVED_REFORM_ID, label: 'Archived plan', archived: true }),
    ]);

    // When
    const { result } = renderHook(() => useDraftBaseline(draftComparedWith()), {
      wrapper: v3Wrapper(),
    });
    await readSavedReforms();

    // Then
    expect(result.current.options).toEqual([]);
  });

  test('given an edited comparison then neither historical policy ID reaches the run', async () => {
    const parameters = savedCtcReform({ id: LISTED_REFORM_ID }).parameters;
    const draft = {
      ...draftComparedWith('report-comparison'),
      comparison: {
        label: 'Edited plan',
        edited: true,
        policyId: 77,
        v2PolicyId: 'previous-policy',
        parameters,
      },
    };
    const { result } = renderHook(() => useDraftBaseline(draft), { wrapper: v3Wrapper() });

    await waitFor(() => expect(result.current.forRun).toBeDefined());
    expect(result.current.comparesAsReport).toBe(false);
    expect(result.current.forRun).toEqual({ label: 'Edited plan', reformId: null, parameters });
  });
});
