import { act, renderHook } from '@test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useParameterSearch, type ParameterSearcher } from '@/hooks/useParameterSearch';
import type { SearchCatalogWorker } from '@/libs/flagship/searchCatalogWorker';
import {
  buildParameterSearchEntries,
  createParameterSearchIndex,
  DEFAULT_SEARCH_FILTERS,
} from '@/libs/parameterSearch';
import { MockSearchWorker } from '@/tests/fixtures/hooks/parameterSearchWorker';
import { buildSearchQualityParameterCollection } from '@/tests/fixtures/libs/parameterSearchMocks';

const index = createParameterSearchIndex(
  buildParameterSearchEntries(buildSearchQualityParameterCollection())
);
/** A search over an index on the page, as the model assumptions' search is. */
const indexSearcher: ParameterSearcher = { kind: 'index', index };
beforeEach(() => {
  vi.useFakeTimers();
  MockSearchWorker.reset();
  vi.stubGlobal('Worker', MockSearchWorker);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('given rapid typing then searches only the latest query and ignores obsolete replies', () => {
  const { result, rerender, unmount } = renderHook(
    ({ query }) => useParameterSearch(indexSearcher, query, DEFAULT_SEARCH_FILTERS, 20, true),
    { initialProps: { query: 'child' } }
  );
  const worker = MockSearchWorker.instances[0];
  act(() => vi.advanceTimersByTime(80));
  const oldId = worker.postMessage.mock.calls.at(-1)![0].id;
  rerender({ query: 'child tax' });
  rerender({ query: 'child tax credit' });
  act(() => vi.advanceTimersByTime(80));
  const latest = worker.postMessage.mock.calls.at(-1)![0];
  expect(worker.postMessage).toHaveBeenCalledTimes(3); // init + two settled searches
  expect(latest.query).toBe('child tax credit');
  act(() => worker.reply({ id: oldId, entries: [index.entries[0]] }));
  expect(result.current.pending).toBe(true);
  expect(result.current.entries).toEqual([]);
  act(() => worker.reply({ id: latest.id, entries: [index.entries[0]] }));
  expect(result.current.pending).toBe(false);
  expect(result.current.entries).toEqual([index.entries[0]]);
  rerender({ query: '' });
  expect(result.current.entries).toEqual([]);
  unmount();
  expect(worker.terminate).toHaveBeenCalled();
});

test('given a failed worker then search falls back to the existing matcher', () => {
  const { result } = renderHook(() =>
    useParameterSearch(indexSearcher, 'child', DEFAULT_SEARCH_FILTERS, 20, true)
  );
  act(() => MockSearchWorker.instances[0].onerror?.());
  expect(result.current.pending).toBe(false);
  expect(result.current.entries.length).toBeGreaterThan(0);
});

test('given a filter change on the same query then held results narrow at once and stay pickable', () => {
  const utah = index.entries.find((entry) => entry.stateCode !== null && !entry.isContrib)!;
  const federal = index.entries.find((entry) => entry.stateCode === null && !entry.isContrib)!;
  const scoped = { ...DEFAULT_SEARCH_FILTERS, stateScope: utah.stateCode! };
  const { result, rerender } = renderHook(
    ({ filters }) => useParameterSearch(indexSearcher, 'credit', filters, 20, true),
    { initialProps: { filters: DEFAULT_SEARCH_FILTERS } }
  );
  const worker = MockSearchWorker.instances[0];
  act(() => vi.advanceTimersByTime(80));
  const first = worker.postMessage.mock.calls.at(-1)![0];
  act(() => worker.reply({ id: first.id, entries: [federal, utah] }));

  // When — only the filters change
  rerender({ filters: scoped });

  // Then — narrowed before the worker answers, and not stale
  expect(result.current.pending).toBe(true);
  expect(result.current.stale).toBe(false);
  expect(result.current.entries).toEqual([utah]);

  // And the full reply replaces it, sent without the typing delay
  act(() => vi.advanceTimersByTime(0));
  const second = worker.postMessage.mock.calls.at(-1)![0];
  expect(second.filters).toBe(scoped);
  act(() => worker.reply({ id: second.id, entries: [utah] }));
  expect(result.current.pending).toBe(false);
  expect(result.current.entries).toEqual([utah]);
});

test('given the worker widened the filters then the hook reports what they were', () => {
  const widened = { ...DEFAULT_SEARCH_FILTERS, includeContrib: true };
  const { result } = renderHook(() =>
    useParameterSearch(indexSearcher, 'credit', DEFAULT_SEARCH_FILTERS, 20, true)
  );
  const worker = MockSearchWorker.instances[0];
  act(() => vi.advanceTimersByTime(80));
  const request = worker.postMessage.mock.calls.at(-1)![0];

  act(() => worker.reply({ id: request.id, entries: [index.entries[0]], widenedFilters: widened }));

  expect(result.current.widenedFilters).toBe(widened);
});

test('given an index that ranks no path lower then the worker builds its index the same way', () => {
  // Given: an index over model assumptions alone.
  const assumptionIndex = createParameterSearchIndex(index.entries, [], undefined, undefined, {
    ranksPathsLower: false,
  });

  // When
  renderHook(() =>
    useParameterSearch(
      { kind: 'index', index: assumptionIndex },
      'child',
      DEFAULT_SEARCH_FILTERS,
      20,
      true
    )
  );

  // Then
  const worker = MockSearchWorker.instances[0];
  expect(worker.postMessage.mock.calls[0][0]).toMatchObject({
    type: 'init',
    ranksPathsLower: false,
  });
});

test("given the catalog's worker then a search goes to it and no other worker starts", async () => {
  // Given: Build's catalog, whose worker holds the index
  const catalogWorker: SearchCatalogWorker = {
    buildCatalog: vi.fn(),
    search: vi.fn().mockResolvedValue({ entries: [index.entries[0]] }),
  };
  const searcher: ParameterSearcher = { kind: 'worker', worker: catalogWorker };

  // When
  const { result } = renderHook(() =>
    useParameterSearch(searcher, 'child', DEFAULT_SEARCH_FILTERS, 20, true)
  );
  expect(result.current.pending).toBe(true);
  await act(async () => {
    vi.advanceTimersByTime(80);
  });

  // Then
  expect(catalogWorker.search).toHaveBeenCalledTimes(1);
  expect(catalogWorker.search).toHaveBeenCalledWith(
    expect.objectContaining({ query: 'child', filters: DEFAULT_SEARCH_FILTERS, limit: 20 })
  );
  expect(result.current.pending).toBe(false);
  expect(result.current.entries).toEqual([index.entries[0]]);
  expect(MockSearchWorker.instances).toHaveLength(0);
});
