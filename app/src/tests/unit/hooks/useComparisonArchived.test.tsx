import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { useComparisonArchived } from '@/hooks/useComparisonArchived';
import { saveComparedReform } from '@/tests/fixtures/hooks/comparedReformMocks';
import { testQueryClient, v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';

function renderComparisonArchived(reformId: string | null | undefined) {
  const queryClient = testQueryClient();
  const hook = renderHook(() => useComparisonArchived(reformId), {
    wrapper: v3Wrapper(queryClient),
  });
  return { ...hook, queryClient };
}

describe('useComparisonArchived', () => {
  afterEach(() => localStorage.clear());

  test("given a comparison with a reform the reader archived then it's archived", async () => {
    // Given
    const reformId = saveComparedReform({ archived: true });

    // When
    const { result } = renderComparisonArchived(reformId);

    // Then
    await waitFor(() => expect(result.current).toBe(true));
  });

  test("given a comparison with a reform the reader still has, or one that isn't theirs, then it isn't archived", async () => {
    // Given
    const listedReformId = saveComparedReform({ archived: false });

    for (const reformId of [listedReformId, 'rf-of-another-reader']) {
      // When
      const { result, queryClient, unmount } = renderComparisonArchived(reformId);

      // Then: once the reform has been looked for
      await waitFor(() =>
        expect(
          queryClient
            .getQueryCache()
            .getAll()
            .map((query) => query.state.status)
        ).toEqual(['success'])
      );
      expect(result.current).toBe(false);
      unmount();
    }
  });

  test('given a report that names no saved reform then none is looked for', () => {
    // When
    const { result, queryClient } = renderComparisonArchived(null);

    // Then
    expect(result.current).toBe(false);
    expect(queryClient.isFetching()).toBe(0);
  });
});
