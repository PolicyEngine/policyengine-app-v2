import { render, screen, userEvent } from '@test-utils';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import BaselinePicker, { useDraftBaseline } from '@/components/flagship/reform/BaselinePicker';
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

  test('given a draft already compared with a reform archived since then it is still offered and chosen', async () => {
    // When
    const { result } = renderHook(() => useDraftBaseline(draftComparedWith(ARCHIVED_REFORM_ID)), {
      wrapper: v3Wrapper(),
    });

    // Then
    await waitFor(() => expect(result.current.reform?.id).toBe(ARCHIVED_REFORM_ID));
    expect(result.current.options.map((option) => option.id)).toEqual([
      LISTED_REFORM_ID,
      ARCHIVED_REFORM_ID,
    ]);
    expect(result.current.forRun?.reformId).toBe(ARCHIVED_REFORM_ID);
  });

  test('given only archived saved reforms then none is offered, and it says archived ones were left out', async () => {
    // Given
    mockFindMine.mockResolvedValue([
      savedCtcReform({ id: ARCHIVED_REFORM_ID, label: 'Archived plan', archived: true }),
    ]);

    // When
    const { result } = renderHook(() => useDraftBaseline(draftComparedWith()), {
      wrapper: v3Wrapper(),
    });

    // Then
    await waitFor(() => expect(result.current.archivedLeftOut).toBe(true));
    expect(result.current.options).toEqual([]);
  });

  test('given no saved reform at all then it says no archived one was left out', async () => {
    // Given
    mockFindMine.mockResolvedValue([]);

    // When
    const { result } = renderHook(() => useDraftBaseline(draftComparedWith()), {
      wrapper: v3Wrapper(),
    });
    await readSavedReforms();

    // Then
    expect(result.current.archivedLeftOut).toBe(false);
  });

  test('given the only archived saved reform is the one the draft edits then it says no archived one was left out', async () => {
    // Given
    mockFindMine.mockResolvedValue([
      savedCtcReform({ id: ARCHIVED_REFORM_ID, label: 'Archived plan', archived: true }),
    ]);
    const draft: DraftReform = { ...draftComparedWith(), editingReformId: ARCHIVED_REFORM_ID };

    // When
    const { result } = renderHook(() => useDraftBaseline(draft), { wrapper: v3Wrapper() });
    await readSavedReforms();

    // Then
    expect(result.current.options).toEqual([]);
    expect(result.current.archivedLeftOut).toBe(false);
  });
});

describe('BaselinePicker', () => {
  test('given no reform on offer because the saved ones are archived then it says archived reforms are not listed', async () => {
    // Given
    const user = userEvent.setup();
    render(<BaselinePicker value={undefined} onChange={vi.fn()} reforms={[]} archivedLeftOut />);

    // When
    await user.click(screen.getByRole('button', { name: /Compared with/ }));

    // Then
    expect(await screen.findByText('Archived reforms are not listed')).toBeInTheDocument();
    expect(screen.queryByText('No saved reforms yet')).not.toBeInTheDocument();
  });
});
