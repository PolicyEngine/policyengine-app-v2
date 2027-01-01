import { useCallback, useEffect, useMemo, useState } from 'react';
import { queryOptions, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { fetchParameterSearchFileBytes } from '@/api/publicApi/searchFile';
import { usePageCatalogVersion } from '@/contexts/PageCatalogVersionContext';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useFlagshipMetadataStatus } from '@/hooks/useFlagshipMetadataStatus';
import type { ParameterSearcher } from '@/hooks/useParameterSearch';
import {
  searchCatalogWorkerFor,
  type SearchCatalogReply,
} from '@/libs/flagship/searchCatalogWorker';
import { buildV2SearchCatalogFromBytes, todayIsoDate } from '@/libs/flagship/v2ParameterSearch';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import {
  createParameterSearchIndex,
  selectAddableParameterPaths,
  selectParameterEntriesByPath,
  selectParameterSearchEntries,
  selectParameterSearchIndex,
  type ParameterSearchEntry,
} from '@/libs/parameterSearch';
import type { RootState } from '@/store';

/**
 * What v3's parameter search, add bar and draft editor read about which
 * parameters a reform can take: search entries and how to search them, the
 * addable paths, and each folder's label.
 *
 * On the v1 routes these come from the whole metadata (as before). On the
 * v2 routes they come from the search file of the version the page's server
 * read (PageCatalogVersionContext), which starts loading as soon as the page
 * renders, without waiting for the model catalog; until it arrives the
 * status is 'loading' and nothing is offered. Build's catalog is built in
 * the search worker, which keeps the index and answers its searches.
 */
export interface V3SearchCatalog {
  status: 'loading' | 'error' | 'ready';
  /** The failure's message, when the status is 'error'. */
  message: string | null;
  retry: () => unknown;
  entries: ParameterSearchEntry[];
  /**
   * How the entries are searched: an index on the page (the v1 routes and
   * Ask), or the search worker that holds Build's index.
   */
  searcher: ParameterSearcher;
  entriesByPath: Map<string, ParameterSearchEntry>;
  addablePaths: Set<string>;
  /** A folder's own label, or null when it has none. */
  labelFor: (path: string) => string | null;
}

export interface V3SearchCatalogOptions {
  /**
   * Build the catalog and its index on the page instead of in the search
   * worker: for Ask, whose searches run on the page.
   */
  onMainThread?: boolean;
}

const NO_ENTRIES: ParameterSearchEntry[] = [];
const NO_SEARCHER: ParameterSearcher = { kind: 'index', index: createParameterSearchIndex([]) };
const NO_ENTRIES_BY_PATH = new Map<string, ParameterSearchEntry>();
const NO_PATHS = new Set<string>();

/** The query key of a catalog version's search file, as the bytes the server sent. */
export function v2SearchFileBytesKey(
  countryId: string,
  policyengineVersion: string | null | undefined
) {
  return ['v2-parameter-search-file-bytes', countryId, policyengineVersion] as const;
}

/** The first part of every key of Build's search catalogs. */
const SEARCH_CATALOG_KEY_NAME = 'v2-parameter-search-catalog';

/** The query key of Build's search catalogs for a catalog version, of every date. */
function v2SearchCatalogVersionKey(
  countryId: string,
  policyengineVersion: string | null | undefined
) {
  return [SEARCH_CATALOG_KEY_NAME, countryId, policyengineVersion] as const;
}

/**
 * The query key of Build's search catalog for a catalog version on a date
 * (which parameters can change from then on), built in the search worker.
 */
export function v2SearchCatalogKey(
  countryId: string,
  policyengineVersion: string | null | undefined,
  date: string
) {
  return [...v2SearchCatalogVersionKey(countryId, policyengineVersion), date] as const;
}

/**
 * A catalog version's file never changes, so it is fetched once per session.
 * `normalize: false` keeps the calculator app's query normalizer
 * (`@normy/react-query`) from walking the catalog's tens of thousands of
 * entries on the main thread when it arrives: they hold no IDs to normalize.
 */
const SEARCH_FILE_QUERY_OPTIONS = {
  staleTime: Infinity,
  gcTime: Infinity,
  meta: { normalize: false },
} as const;

/**
 * The one query that reads a catalog version's search file: its bytes,
 * which every workspace page downloads in the background and keeps, and
 * which Build's catalog and Ask read from it.
 */
export function searchFileBytesQuery(countryId: string, policyengineVersion: string | null) {
  return queryOptions({
    queryKey: v2SearchFileBytesKey(countryId, policyengineVersion),
    queryFn: () => {
      if (policyengineVersion === null) {
        throw new Error('The catalog version is not known yet.');
      }
      return fetchParameterSearchFileBytes(countryId, policyengineVersion);
    },
    ...SEARCH_FILE_QUERY_OPTIONS,
  });
}

/** What Build's catalog query keeps: the worker's reply, as the lookups the page reads. */
interface V2WorkerCatalog {
  entries: ParameterSearchEntry[];
  entriesByPath: Map<string, ParameterSearchEntry>;
  addablePaths: Set<string>;
  folderLabels: Map<string, string>;
  searcher: ParameterSearcher;
}

/**
 * The date of a country's Build catalog that a component on the page still
 * reads, if there is one.
 */
function shownCatalogDate(queryClient: QueryClient, countryId: string): string | null {
  const shown = queryClient
    .getQueryCache()
    .findAll({ queryKey: [SEARCH_CATALOG_KEY_NAME, countryId] })
    .find((query) => query.getObserversCount() > 0);
  const date = shown?.queryKey[3];
  return typeof date === 'string' ? date : null;
}

/**
 * Build's catalog on a date: the search worker starts first, so it starts
 * while the bytes are read; the bytes come from the bytes query (the
 * background download's, joined if it is still running, or started), so the
 * page makes one request for the file; the worker gets a copy of them. A
 * catalog of another date that nothing shows any more is dropped. If no
 * catalog can be built from the bytes (the worker refused them, or both the
 * worker and the page's own build failed), they are dropped too, so each
 * retry, React Query's own included, downloads the file again.
 */
async function buildCatalogInWorker(
  queryClient: QueryClient,
  countryId: string,
  policyengineVersion: string,
  date: string
): Promise<V2WorkerCatalog> {
  const queryCache = queryClient.getQueryCache();
  for (const query of queryCache.findAll({
    queryKey: v2SearchCatalogVersionKey(countryId, policyengineVersion),
  })) {
    if (query.queryKey[3] !== date && query.getObserversCount() === 0) {
      queryCache.remove(query);
    }
  }
  const worker = searchCatalogWorkerFor(countryId, policyengineVersion);
  const bytesQuery = searchFileBytesQuery(countryId, policyengineVersion);
  const keptBytes = await queryClient.fetchQuery(bytesQuery);
  let reply: SearchCatalogReply;
  try {
    reply = await worker.buildCatalog(keptBytes, date);
  } catch (error) {
    queryClient.removeQueries({ queryKey: bytesQuery.queryKey, exact: true });
    throw error;
  }
  return {
    entries: reply.entries,
    entriesByPath: new Map(reply.entries.map((entry) => [entry.path, entry])),
    addablePaths: new Set(reply.entries.map((entry) => entry.path)),
    folderLabels: new Map(reply.folderLabels),
    searcher: { kind: 'worker', worker },
  };
}

function useV1SearchCatalog(): V3SearchCatalog {
  const metadata = useFlagshipMetadataStatus();
  const entries = useSelector(selectParameterSearchEntries);
  const index = useSelector(selectParameterSearchIndex);
  const entriesByPath = useSelector(selectParameterEntriesByPath);
  const addablePaths = useSelector(selectAddableParameterPaths);
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const labelFor = useCallback((path: string) => parameters?.[path]?.label ?? null, [parameters]);
  const searcher = useMemo<ParameterSearcher>(() => ({ kind: 'index', index }), [index]);
  const status = entries.length > 0 ? 'ready' : metadata.status === 'error' ? 'error' : 'loading';
  return {
    status,
    message: status === 'error' ? metadata.message : null,
    retry: metadata.retry,
    entries,
    searcher,
    entriesByPath,
    addablePaths,
    labelFor,
  };
}

function errorMessage(error: unknown): string | null {
  return error instanceof Error ? error.message : null;
}

function useV2SearchCatalog({
  onMainThread = false,
}: V3SearchCatalogOptions = {}): V3SearchCatalog {
  const countryId = useCurrentCountry();
  const metadata = useFlagshipMetadataStatus();
  const policyengineVersion = usePageCatalogVersion();
  const queryClient = useQueryClient();
  // The date of the catalog the page already shows, so every component of
  // one Build visit reads one catalog, even one that mounts after midnight;
  // otherwise today's, so a later visit, on another day, builds that day's.
  const [catalogDate] = useState(() => shownCatalogDate(queryClient, countryId) ?? todayIsoDate());
  // Build: the catalog, built in the search worker from a copy of the bytes.
  const workerQuery = useQuery({
    queryKey: v2SearchCatalogKey(countryId, policyengineVersion, catalogDate),
    queryFn: () => buildCatalogInWorker(queryClient, countryId, policyengineVersion!, catalogDate),
    enabled: !onMainThread && policyengineVersion !== null,
    ...SEARCH_FILE_QUERY_OPTIONS,
  });
  // Ask: the bytes, which the page builds from itself.
  const bytesQuery = useQuery({
    ...searchFileBytesQuery(countryId, policyengineVersion),
    enabled: onMainThread && policyengineVersion !== null,
  });
  // A disabled query still receives the bytes the background download
  // keeps, so Build never builds from them here.
  const mainThreadBytes = onMainThread ? bytesQuery.data : undefined;
  const mainThreadBuild = useMemo(() => {
    if (!mainThreadBytes) {
      return null;
    }
    try {
      return { catalog: buildV2SearchCatalogFromBytes(mainThreadBytes, catalogDate), error: null };
    } catch (error) {
      return { catalog: null, error };
    }
  }, [mainThreadBytes, catalogDate]);
  const mainThreadCatalog = mainThreadBuild?.catalog ?? null;
  const mainThreadSearcher = useMemo<ParameterSearcher | null>(
    () => (mainThreadCatalog ? { kind: 'index', index: mainThreadCatalog.index } : null),
    [mainThreadCatalog]
  );
  const workerCatalog = workerQuery.data ?? null;
  const labelFor = useCallback(
    (path: string) =>
      (onMainThread
        ? mainThreadCatalog?.collection[path]?.label
        : workerCatalog?.folderLabels.get(path)) ?? null,
    [onMainThread, mainThreadCatalog, workerCatalog]
  );

  if (metadata.status === 'error') {
    return emptyCatalog('error', metadata.message, metadata.retry, labelFor);
  }
  if (onMainThread) {
    if (bytesQuery.isError) {
      return emptyCatalog('error', errorMessage(bytesQuery.error), bytesQuery.refetch, labelFor);
    }
    if (mainThreadBuild?.error) {
      return emptyCatalog(
        'error',
        errorMessage(mainThreadBuild.error),
        bytesQuery.refetch,
        labelFor
      );
    }
    if (!mainThreadCatalog || !mainThreadSearcher) {
      return emptyCatalog('loading', null, bytesQuery.refetch, labelFor);
    }
    return {
      status: 'ready',
      message: null,
      retry: bytesQuery.refetch,
      entries: mainThreadCatalog.entries,
      searcher: mainThreadSearcher,
      entriesByPath: mainThreadCatalog.entriesByPath,
      addablePaths: mainThreadCatalog.addablePaths,
      labelFor,
    };
  }
  if (workerQuery.isError) {
    return emptyCatalog('error', errorMessage(workerQuery.error), workerQuery.refetch, labelFor);
  }
  if (!workerCatalog) {
    return emptyCatalog('loading', null, workerQuery.refetch, labelFor);
  }
  return {
    status: 'ready',
    message: null,
    retry: workerQuery.refetch,
    entries: workerCatalog.entries,
    searcher: workerCatalog.searcher,
    entriesByPath: workerCatalog.entriesByPath,
    addablePaths: workerCatalog.addablePaths,
    labelFor,
  };
}

function emptyCatalog(
  status: 'loading' | 'error',
  message: string | null,
  retry: () => unknown,
  labelFor: (path: string) => string | null
): V3SearchCatalog {
  return {
    status,
    message,
    retry,
    entries: NO_ENTRIES,
    searcher: NO_SEARCHER,
    entriesByPath: NO_ENTRIES_BY_PATH,
    addablePaths: NO_PATHS,
    labelFor,
  };
}

/**
 * The search catalog for the routes v3 uses (V3_API_ROUTES, a constant, so
 * every render calls the same hooks). On the v2 routes it is built in the
 * search worker, unless `onMainThread` asks for it on the page.
 */
export const useV3SearchCatalog: (options?: V3SearchCatalogOptions) => V3SearchCatalog =
  V3_API_ROUTES === 'v2' ? useV2SearchCatalog : useV1SearchCatalog;

/**
 * Starts the search file's download once a v3 page has rendered, so it is
 * in by the time someone searches: the file of the version the page's
 * server read, without waiting for the model catalog. Build, Reforms and
 * Households have already preloaded it in their HTML, and this read uses
 * that download. It keeps only the file's bytes: a page that shows no
 * search (Reforms, the households pages, Bills) starts no worker and
 * builds no catalog. Nothing on the v1 routes, where the whole metadata
 * already holds what search reads.
 */
function useV2SearchFileInBackground(): void {
  const countryId = useCurrentCountry();
  const policyengineVersion = usePageCatalogVersion();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (policyengineVersion === null) {
      return;
    }
    void queryClient.prefetchQuery(searchFileBytesQuery(countryId, policyengineVersion));
  }, [countryId, policyengineVersion, queryClient]);
}

function noBackgroundLoad(): void {}

export const useV3SearchFileInBackground: () => void =
  V3_API_ROUTES === 'v2' ? useV2SearchFileInBackground : noBackgroundLoad;
