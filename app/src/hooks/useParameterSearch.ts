import { useEffect, useMemo, useRef, useState } from 'react';
import type { SearchCatalogWorker } from '@/libs/flagship/searchCatalogWorker';
import {
  matchesFilters,
  searchParametersWidening,
  type ParameterSearchEntry,
  type ParameterSearchFilters,
  type ParameterSearchIndex,
} from '@/libs/parameterSearch';
import type { SearchWorkerMessage, SearchWorkerRequest } from '@/libs/parameterSearchWorkerHandler';
import { snapshotUsageCounts } from '@/libs/searchPriors';

/**
 * What a search box searches: an index on the page (copied to a worker of
 * the hook's own when the search runs in the background), or Build's
 * catalog worker, which holds the catalog's one index.
 */
export type ParameterSearcher =
  | { kind: 'index'; index: ParameterSearchIndex }
  | { kind: 'worker'; worker: SearchCatalogWorker };

/** Keep full-index fuzzy matching off the typing/painting thread. */
export function useParameterSearch(
  searcher: ParameterSearcher,
  query: string,
  filters: ParameterSearchFilters,
  limit: number,
  background: boolean
) {
  const index = searcher.kind === 'index' ? searcher.index : null;
  const catalogWorker = searcher.kind === 'worker' ? searcher.worker : null;
  const [failed, setFailed] = useState(false);
  // An index on the page goes to a worker of the hook's own; Build's catalog
  // worker answers by itself (and falls back to the page itself if it fails).
  const ownWorker = index !== null && background && typeof Worker !== 'undefined' && !failed;
  const asynchronous = catalogWorker !== null || ownWorker;
  const worker = useRef<Worker | null>(null);
  const requestId = useRef(0);
  const lastPostedQuery = useRef<string | null>(null);
  const [result, setResult] = useState<{
    query: string;
    filters: ParameterSearchFilters;
    searcher: ParameterSearcher;
    entries: ParameterSearchEntry[];
    widenedFilters: ParameterSearchFilters | null;
  } | null>(null);

  useEffect(() => {
    if (!ownWorker || index === null) {
      return;
    }
    try {
      const instance = new Worker(new URL('../libs/parameterSearch.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.current = instance;
      instance.onerror = () => setFailed(true);
      instance.postMessage({
        type: 'init',
        entries: index.entries,
        clusters: index.clusters,
        aliases: index.aliases,
        stateNames: index.stateNames,
        ranksPathsLower: index.ranksPathsLower,
      } satisfies SearchWorkerRequest);
      return () => {
        instance.terminate();
        worker.current = null;
      };
    } catch {
      setFailed(true);
    }
  }, [index, ownWorker]);

  useEffect(() => {
    const id = ++requestId.current;
    if (!asynchronous) {
      return;
    }
    const answer = (entries: ParameterSearchEntry[], widenedFilters?: ParameterSearchFilters) => {
      if (id === requestId.current) {
        setResult({ query, filters, searcher, entries, widenedFilters: widenedFilters ?? null });
      }
    };
    const instance = catalogWorker ? null : worker.current;
    if (!catalogWorker && !instance) {
      return;
    }
    if (instance) {
      instance.onmessage = ({ data }: MessageEvent<SearchWorkerMessage>) => {
        // A late answer to an older search carries that search's id.
        if (!('type' in data) && data.id === id) {
          answer(data.entries, data.widenedFilters);
        }
      };
    }
    // Coalesce rapid keystrokes instead of queueing expensive obsolete
    // queries; a filter change on the same query is one click, so it goes
    // straight away.
    const delay = query === lastPostedQuery.current ? 0 : 80;
    let current = true;
    const timer = setTimeout(() => {
      lastPostedQuery.current = query;
      const usageCounts = snapshotUsageCounts();
      if (catalogWorker) {
        // `answer` drops the reply to a search that a newer one has replaced.
        void catalogWorker.search({ query, filters, limit, usageCounts }).then(
          (reply) => {
            if (current) {
              answer(reply.entries, reply.widenedFilters);
            }
          },
          () => {
            if (current) {
              answer([]);
            }
          }
        );
        return;
      }
      instance?.postMessage({
        type: 'search',
        usageCounts,
        id,
        query,
        filters,
        limit,
      } satisfies SearchWorkerRequest);
    }, delay);
    return () => {
      current = false;
      clearTimeout(timer);
      if (instance) {
        instance.onmessage = null;
      }
    };
  }, [searcher, catalogWorker, query, filters, limit, asynchronous]);

  const synchronous = useMemo(
    () =>
      asynchronous || index === null
        ? null
        : searchParametersWidening(index, query, limit, filters),
    [asynchronous, index, query, limit, filters]
  );
  const empty = query.trim().length < 2;
  // A filter change keeps the query, so the results already in hand can be
  // narrowed at once: the list answers the click while the full search —
  // which can surface entries the old top results did not hold — runs
  // behind it. These are real matches under the new filters, so they
  // stay pickable. When none of them survive, the old list stays up
  // (unpickable) until the reply rather than flashing empty.
  const narrowed =
    asynchronous &&
    result &&
    result.query === query &&
    result.searcher === searcher &&
    result.filters !== filters
      ? result.entries.filter((entry) => matchesFilters(entry, filters))
      : null;
  const provisional = narrowed && narrowed.length > 0 ? narrowed : null;
  const pending =
    !empty &&
    asynchronous &&
    (result?.query !== query || result?.filters !== filters || result?.searcher !== searcher);

  let entries: ParameterSearchEntry[];
  let widenedFilters: ParameterSearchFilters | null;
  if (empty) {
    entries = [];
    widenedFilters = null;
  } else if (!asynchronous) {
    entries = synchronous?.entries ?? [];
    widenedFilters = synchronous && synchronous.filters !== filters ? synchronous.filters : null;
  } else if (provisional) {
    entries = provisional;
    widenedFilters = null;
  } else {
    entries = result?.entries ?? [];
    widenedFilters = result?.widenedFilters ?? null;
  }

  return {
    entries,
    pending,
    /** Results on screen belong to an older query: shown, but not pickable. */
    stale: pending && provisional === null,
    /**
     * Set when nothing matched the filters and the entries come from a
     * wider search instead: the filters they do satisfy.
     */
    widenedFilters,
  };
}
