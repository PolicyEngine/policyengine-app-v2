import { useCallback, useMemo } from 'react';
import { useQueries, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSelector, useStore } from 'react-redux';
import type { Store } from 'redux';
import { fetchCatalogParameters } from '@/api/publicApi/catalogParameters';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useFlagshipMetadataStatus } from '@/hooks/useFlagshipMetadataStatus';
import {
  fetchWhileFollowing,
  putUnderCatalogLoad,
  retryCatalogLoad,
} from '@/libs/flagship/catalogLoad';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import {
  catalogParametersLoaded,
  selectV2CatalogVersion,
  selectV2LoadId,
} from '@/reducers/metadataReducer';
import type { RootState } from '@/store';
import type { V2CatalogLoad } from '@/types/metadata';

/**
 * Parameters with their current-law values, for the v3 views that read
 * them from the metadata store (`state.metadata.parameters`).
 *
 * On the v1 routes the whole metadata holds every parameter, so they are
 * ready once it is. On the v2 routes the store starts with none: a view
 * names what it shows (a reform's parameters, a report's changes) and
 * those load together, with the labels of the nodes above them; the view
 * shows its loading state until they are in. A name already being
 * requested (by this view earlier, another view, or a load) is not asked
 * for again: the view waits on that request too, and asks for the rest in
 * one new request. Names the catalog version does not have count as
 * loaded, so nothing asks for them again.
 */
export interface V3ParametersStatus {
  status: 'loading' | 'error' | 'ready';
  /**
   * Whether the names are being loaded on demand right now: only ever on
   * the v2 routes. On v1, 'loading' means the whole metadata is not in
   * yet, which views that never waited for it before can ignore.
   */
  waiting: boolean;
  /** The failure's message, when the status is 'error'. */
  message: string | null;
  retry: () => unknown;
}

/** How long a request's query stays cached without a reader; its parameters stay in the store. */
const PARAMETER_QUERY_GC_TIME = 5 * 60 * 1000;

const V2_CATALOG_PARAMETERS = 'v2-catalog-parameters';

/**
 * A request's query key: the model catalog load it is made under, then the
 * names it asks for. It names the load as well as the version: the
 * parameters live in the store, which a new load empties, so a name loaded
 * under an earlier load is asked for again.
 */
function catalogParametersKey(load: V2CatalogLoad, names: readonly string[]) {
  return [
    V2_CATALOG_PARAMETERS,
    load.countryId,
    load.policyengineVersion,
    load.loadId,
    ...names,
  ] as const;
}

/** Where the names start in a request's query key. */
const KEY_NAMES_START = catalogParametersKey(
  { countryId: '', policyengineVersion: '', loadId: '' },
  []
).length;

/** Which of `names` the store lacks values for, sorted, each once. */
function namesToLoad(
  parameters: RootState['metadata']['parameters'],
  missingNames: readonly string[] | undefined,
  names: readonly string[]
): string[] {
  const missing = new Set(missingNames ?? []);
  return [...new Set(names)]
    .filter((name) => parameters[name]?.values === undefined && !missing.has(name))
    .sort();
}

/**
 * Requests the names under `load` and puts them in the store. If the
 * store's model catalog was replaced meanwhile, the store drops them, and
 * this fails (CatalogReloadedError) rather than reporting them in.
 */
async function loadIntoStore(
  store: Store<RootState>,
  load: V2CatalogLoad,
  names: readonly string[]
): Promise<true> {
  const loaded = await fetchCatalogParameters(load.countryId, load.policyengineVersion, names);
  putUnderCatalogLoad(store, load, catalogParametersLoaded({ ...load, ...loaded }));
  return true;
}

/**
 * One request's query. Its retries are set here (retryCatalogLoad), so a
 * request retries alike whether a view or a load started it; a load
 * follows the requests it joins (fetchWhileFollowing), so they keep
 * retrying if the views that started them go away.
 */
function catalogParametersQuery(
  store: Store<RootState>,
  queryClient: QueryClient,
  load: V2CatalogLoad,
  names: readonly string[]
) {
  return {
    queryKey: catalogParametersKey(load, names),
    queryFn: () => loadIntoStore(store, load, names),
    staleTime: Infinity,
    gcTime: PARAMETER_QUERY_GC_TIME,
    retry: retryCatalogLoad(queryClient),
  };
}

/**
 * The requests that load `toLoad` (names not in the store) under `load`,
 * asking for each name once: every request already made under this load
 * that asks for some of them and has not succeeded (still out, not started
 * yet, or failed and to be asked again), joined as it is, then one new
 * request for the names none of them asks for.
 */
function requestsFor(
  queryClient: QueryClient,
  load: V2CatalogLoad,
  toLoad: readonly string[]
): string[][] {
  const unrequested = new Set(toLoad);
  const requests: string[][] = [];
  const earlier = queryClient.getQueryCache().findAll({ queryKey: catalogParametersKey(load, []) });
  for (const query of earlier) {
    if (query.state.status === 'success') {
      continue;
    }
    const names = query.queryKey.slice(KEY_NAMES_START) as string[];
    if (names.some((name) => unrequested.has(name))) {
      requests.push(names);
      names.forEach((name) => unrequested.delete(name));
    }
  }
  if (unrequested.size > 0) {
    requests.push([...unrequested]);
  }
  return requests;
}

function useV1EnsureParameters(_names: readonly string[]): V3ParametersStatus {
  const metadata = useFlagshipMetadataStatus();
  return {
    status: metadata.status,
    waiting: false,
    message: metadata.message,
    retry: metadata.retry,
  };
}

function useV2EnsureParameters(names: readonly string[]): V3ParametersStatus {
  const countryId = useCurrentCountry();
  const store = useStore<RootState>();
  const queryClient = useQueryClient();
  const metadata = useFlagshipMetadataStatus();
  const policyengineVersion = useSelector(selectV2CatalogVersion);
  const loadId = useSelector(selectV2LoadId);
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const missingNames = useSelector((state: RootState) => state.metadata.v2MissingParameterNames);
  const toLoad = useMemo(
    () => namesToLoad(parameters, missingNames, names),
    [names, parameters, missingNames]
  );
  const load =
    policyengineVersion !== null && loadId !== null
      ? { countryId, policyengineVersion, loadId }
      : null;
  // Read from the query cache on each render, so the view also follows
  // requests other views or loads made since its last render. The view
  // re-renders as the store fills and as the requests it follows change.
  const requests =
    load && toLoad.length > 0
      ? requestsFor(queryClient, load, toLoad).map((requestNames) =>
          catalogParametersQuery(store, queryClient, load, requestNames)
        )
      : [];
  const queries = useQueries({ queries: requests });

  if (toLoad.length === 0) {
    return { status: 'ready', waiting: false, message: null, retry: metadata.retry };
  }
  if (metadata.status === 'error') {
    return { status: 'error', waiting: false, message: metadata.message, retry: metadata.retry };
  }
  const failed = queries.filter((query) => query.isError);
  const retry = () =>
    Promise.all((failed.length > 0 ? failed : queries).map((query) => query.refetch()));
  if (failed.length > 0) {
    const { error } = failed[0];
    return {
      status: 'error',
      waiting: false,
      message: error instanceof Error ? error.message : null,
      retry,
    };
  }
  return { status: 'loading', waiting: true, message: null, retry };
}

/**
 * Whether the named parameters, with their values, are in the metadata
 * store for the routes v3 uses (V3_API_ROUTES, a constant, so every render
 * calls the same hooks); on the v2 routes, loads those that are not.
 */
export const useEnsureV3Parameters: (names: readonly string[]) => V3ParametersStatus =
  V3_API_ROUTES === 'v2' ? useV2EnsureParameters : useV1EnsureParameters;

/** Loads names, or answers null when they are all in already (so callers can act at once). */
export type LoadV3Parameters = (names: readonly string[]) => Promise<void> | null;

function useV1LoadParameters(): LoadV3Parameters {
  return useCallback(() => null, []);
}

function useV2LoadParameters(): LoadV3Parameters {
  const countryId = useCurrentCountry();
  const store = useStore<RootState>();
  const queryClient = useQueryClient();
  return useCallback(
    (names: readonly string[]) => {
      const state = store.getState();
      const policyengineVersion = selectV2CatalogVersion(state);
      const loadId = selectV2LoadId(state);
      const toLoad = namesToLoad(
        state.metadata.parameters,
        state.metadata.v2MissingParameterNames,
        names
      );
      if (toLoad.length === 0) {
        return null;
      }
      if (policyengineVersion === null || loadId === null) {
        return Promise.reject(new Error('The model catalog has not loaded yet.'));
      }
      const load = { countryId, policyengineVersion, loadId };
      return Promise.all(
        requestsFor(queryClient, load, toLoad).map((requestNames) =>
          fetchWhileFollowing(
            queryClient,
            catalogParametersQuery(store, queryClient, load, requestNames)
          )
        )
      ).then(() => undefined);
    },
    [countryId, store, queryClient]
  );
}

/**
 * A function that loads the named parameters into the store and resolves
 * once they are in, for actions such as adding a parameter to a draft. It
 * answers null when they are in already, always so on the v1 routes, so
 * the action can go ahead at once. It joins requests already out for some
 * of the names rather than asking for them again, and fails if the model
 * catalog loads again before they are in (CatalogReloadedError), so the
 * action does not go ahead without them.
 */
export const useLoadV3Parameters: () => LoadV3Parameters =
  V3_API_ROUTES === 'v2' ? useV2LoadParameters : useV1LoadParameters;
