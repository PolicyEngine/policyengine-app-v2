import {
  buildV2SearchEntries,
  buildV2SearchIndex,
  parseV2SearchFile,
  v2FolderLabels,
} from './flagship/v2ParameterSearch';
import {
  createParameterSearchIndex,
  searchParametersWidening,
  type ParameterSearchEntry,
  type ParameterSearchFilters,
  type ParameterSearchIndex,
} from './parameterSearch';
import { restoreUsageCounts } from './searchPriors';

/** What the page sends the search worker (`parameterSearch.worker.ts`). */
export type SearchWorkerRequest =
  | {
      /** An index built on the page, such as the model assumptions', for the worker to copy. */
      type: 'init';
      entries: ParameterSearchEntry[];
      clusters: string[][];
      aliases: Map<string, string>;
      stateNames: Map<string, string>;
      /** The index's `ranksPathsLower`, so the worker's copy ranks paths the same way. */
      ranksPathsLower: boolean;
    }
  | {
      /**
       * Build's catalog, built in the worker from a copy of the search file's
       * bytes, which the page transfers (so they are not copied again).
       */
      type: 'build-catalog';
      fileBytes: ArrayBuffer;
      /** The date (YYYY-MM-DD) whose editable parameters the entries hold. */
      date: string;
    }
  | {
      type: 'search';
      usageCounts: Map<string, number>;
      id: number;
      query: string;
      filters: ParameterSearchFilters;
      limit: number;
    };

/** The worker's answer to a `'search'`. */
export interface SearchWorkerResponse {
  id: number;
  entries: ParameterSearchEntry[];
  /** Filters the entries satisfy, when wider than requested. */
  widenedFilters?: ParameterSearchFilters;
}

/**
 * The worker's answer to `'build-catalog'`, sent as soon as the entries
 * exist and before it builds the index: what the page reads besides
 * searching. `catalog-failed` carries the reason a file could not be read,
 * such as a format this app doesn't read.
 */
export type CatalogWorkerReply =
  | {
      type: 'catalog';
      entries: ParameterSearchEntry[];
      /** Each folder's path and label (`v2FolderLabels`). */
      folderLabels: [string, string][];
    }
  | { type: 'catalog-failed'; message: string };

/** Everything the search worker sends the page. */
export type SearchWorkerMessage = SearchWorkerResponse | CatalogWorkerReply;

/**
 * The search worker's message handler, with the one index it holds. The
 * worker (`parameterSearch.worker.ts`) passes it `self.postMessage`; tests
 * run it in their own thread. It handles one message at a time, so a
 * search that arrives while `'build-catalog'` builds the index waits for
 * that index.
 */
export function createSearchWorkerHandler(
  post: (message: SearchWorkerMessage) => void
): (request: SearchWorkerRequest) => void {
  let index: ParameterSearchIndex | null = null;
  return (request) => {
    if (request.type === 'init') {
      index = createParameterSearchIndex(
        request.entries,
        request.clusters,
        request.aliases,
        request.stateNames,
        { ranksPathsLower: request.ranksPathsLower }
      );
      return;
    }
    if (request.type === 'build-catalog') {
      let file;
      try {
        file = parseV2SearchFile(request.fileBytes);
      } catch (error) {
        post({
          type: 'catalog-failed',
          message: error instanceof Error ? error.message : String(error),
        });
        return;
      }
      const { collection, entries } = buildV2SearchEntries(file, request.date);
      post({ type: 'catalog', entries, folderLabels: v2FolderLabels(collection) });
      index = buildV2SearchIndex(collection, entries).index;
      return;
    }
    if (!index) {
      throw new Error('The search worker was asked to search before it had an index.');
    }
    restoreUsageCounts(request.usageCounts);
    const result = searchParametersWidening(index, request.query, request.limit, request.filters);
    post({
      id: request.id,
      entries: result.entries,
      widenedFilters: result.filters === request.filters ? undefined : result.filters,
    });
  };
}
