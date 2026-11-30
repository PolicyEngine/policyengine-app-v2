import { useEffect } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSelector, useStore } from 'react-redux';
import type { Store } from 'redux';
import { fetchCatalogVariables } from '@/api/publicApi/catalogVariables';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useFlagshipMetadataStatus } from '@/hooks/useFlagshipMetadataStatus';
import { CatalogReloadedError } from '@/libs/flagship/catalogReloadedError';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import {
  catalogVariablesLoaded,
  holdsCatalogLoad,
  selectV2CatalogVersion,
  selectV2LoadId,
} from '@/reducers/metadataReducer';
import type { RootState } from '@/store';

/**
 * Whether every variable of the model is in the metadata store
 * (`state.metadata.variables`), for the v3 views that read them: the
 * household builder and its variable picker, the household breakdown,
 * provision and change lists that name variables, programme names and
 * calibration matches.
 *
 * On the v1 routes the whole metadata holds every variable, and the pages
 * handle its loading as before, so for these views the variables are always
 * 'ready'. On the v2 routes the store starts with none: all of the catalog
 * version's variables load once per model catalog load, in the background,
 * and views show their loading state while the status is 'loading' (with no
 * time limit), or on 'error' say so and offer `retry`. The names match
 * V3ParametersStatus and V3SearchCatalog.
 */
export interface V3VariablesStatus {
  status: 'ready' | 'loading' | 'error';
  /** The failure's message, when the status is 'error'. */
  message: string | null;
  retry: () => unknown;
}

/**
 * The query key of a catalog version's variables, under one load of the
 * model catalog: a new load (a retry, or a newer catalog) empties the store
 * and asks for them again.
 */
export function v2CatalogVariablesKey(
  countryId: string,
  policyengineVersion: string | null,
  loadId: string | null
) {
  return [V2_CATALOG_VARIABLES, countryId, policyengineVersion, loadId] as const;
}

const V2_CATALOG_VARIABLES = 'v2-catalog-variables';

/** What a variables load is for: the page's country and the store's current model catalog load. */
interface VariablesTarget {
  countryId: string;
  policyengineVersion: string | null;
  loadId: string | null;
  /** The store already holds the variables of this load. */
  inStore: boolean;
  /**
   * Whether to ask for them: not when the store holds them already, and not
   * for a model catalog of another country than the page's (a country
   * change in flight).
   */
  enabled: boolean;
}

function useV2VariablesTarget(): VariablesTarget {
  const countryId = useCurrentCountry();
  const storeCountry = useSelector((state: RootState) => state.metadata.currentCountry);
  const policyengineVersion = useSelector(selectV2CatalogVersion);
  const loadId = useSelector(selectV2LoadId);
  const loadedUnder = useSelector((state: RootState) => state.metadata.v2VariablesLoadId);
  const inStore = loadId !== null && loadedUnder === loadId;
  return {
    countryId,
    policyengineVersion,
    loadId,
    inStore,
    enabled:
      !inStore && policyengineVersion !== null && loadId !== null && storeCountry === countryId,
  };
}

/** react-query's own number of retries, when the query client sets none. */
const REACT_QUERY_DEFAULT_RETRIES = 3;

/**
 * How often a failed download is tried again: as often as the query
 * client's default says, or react-query's own three times when it sets
 * none. Set on the query itself, so the background load (`fetchQuery`,
 * which otherwise never retries) and the readers sharing its request retry
 * alike; a client that retries nothing (as tests use) still retries nothing.
 */
function retryAsTheClientDefault(queryClient: QueryClient) {
  const defaultRetry = queryClient.getDefaultOptions().queries?.retry;
  return (failureCount: number, error: Error): boolean => {
    if (typeof defaultRetry === 'function') {
      return defaultRetry(failureCount, error);
    }
    if (typeof defaultRetry === 'number') {
      return failureCount < defaultRetry;
    }
    if (typeof defaultRetry === 'boolean') {
      return defaultRetry;
    }
    return failureCount < REACT_QUERY_DEFAULT_RETRIES;
  };
}

/**
 * The one query both the readers and the background load use: it fetches
 * the catalog version's variables and puts them in the store, under the
 * load they were asked for. If the model catalog has loaded again
 * meanwhile, the store drops them and the query fails
 * (CatalogReloadedError), so its cached entry is never a success whose
 * variables are not in the store. A catalog version's variables never
 * change, so it is never stale, and the current load's entry is kept for
 * the session (`gcTime: Infinity`); an earlier load's entry is removed when
 * a new load starts (see useV2VariablesInBackground), so only one load's
 * variables stay cached.
 */
function catalogVariablesQuery(
  store: Store<RootState>,
  queryClient: QueryClient,
  target: VariablesTarget
) {
  const { countryId, policyengineVersion, loadId } = target;
  return {
    queryKey: v2CatalogVariablesKey(countryId, policyengineVersion, loadId),
    queryFn: async () => {
      const load = { countryId, policyengineVersion: policyengineVersion!, loadId: loadId! };
      const loaded = await fetchCatalogVariables(countryId, load.policyengineVersion);
      store.dispatch(catalogVariablesLoaded({ ...load, ...loaded }));
      if (!holdsCatalogLoad(store.getState().metadata, load)) {
        throw new CatalogReloadedError();
      }
      return loaded;
    },
    staleTime: Infinity,
    gcTime: Infinity,
    retry: retryAsTheClientDefault(queryClient),
  };
}

function useV1Variables(): V3VariablesStatus {
  const metadata = useFlagshipMetadataStatus();
  return { status: 'ready', message: null, retry: metadata.retry };
}

function useV2Variables(): V3VariablesStatus {
  const store = useStore<RootState>();
  const queryClient = useQueryClient();
  const metadata = useFlagshipMetadataStatus();
  const target = useV2VariablesTarget();
  const query = useQuery({
    ...catalogVariablesQuery(store, queryClient, target),
    enabled: target.enabled,
  });

  if (target.inStore) {
    return { status: 'ready', message: null, retry: query.refetch };
  }
  if (metadata.status === 'error') {
    return { status: 'error', message: metadata.message, retry: metadata.retry };
  }
  if (query.isError) {
    return {
      status: 'error',
      message: query.error instanceof Error ? query.error.message : null,
      retry: query.refetch,
    };
  }
  return { status: 'loading', message: null, retry: query.refetch };
}

/**
 * Whether the model's variables are in the metadata store for the routes v3
 * uses (V3_API_ROUTES, a constant, so every render calls the same hooks); on
 * the v2 routes, loads them if they are not.
 */
export const useV3Variables: () => V3VariablesStatus =
  V3_API_ROUTES === 'v2' ? useV2Variables : useV1Variables;

/**
 * Starts loading the catalog version's variables once a v3 page has
 * rendered, so they are in the store by the time a household is built or
 * broken down, also for views that read `state.metadata.variables` without
 * `useV3Variables`. An earlier model catalog load's query is removed first,
 * so only the current load's variables stay cached. Nothing when the store's
 * model catalog is for another country than the page's, and nothing on the
 * v1 routes, where the whole metadata holds the variables.
 */
function useV2VariablesInBackground(): void {
  const store = useStore<RootState>();
  const target = useV2VariablesTarget();
  const queryClient = useQueryClient();
  const { countryId, policyengineVersion, loadId, inStore, enabled } = target;
  useEffect(() => {
    if (!enabled) {
      return;
    }
    queryClient.removeQueries({
      queryKey: [V2_CATALOG_VARIABLES],
      predicate: (cached) => cached.queryKey[3] !== loadId,
    });
    // The query retries a failed download (see retryAsTheClientDefault); a
    // failure that remains stays in the query, where views waiting for the
    // variables report it.
    queryClient
      .fetchQuery(
        catalogVariablesQuery(store, queryClient, {
          countryId,
          policyengineVersion,
          loadId,
          inStore,
          enabled,
        })
      )
      .catch(() => undefined);
  }, [countryId, policyengineVersion, loadId, inStore, enabled, queryClient, store]);
}

function noBackgroundLoad(): void {}

export const useV3VariablesInBackground: () => void =
  V3_API_ROUTES === 'v2' ? useV2VariablesInBackground : noBackgroundLoad;
