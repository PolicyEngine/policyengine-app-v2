import {
  QueryObserver,
  type FetchQueryOptions,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import type { Store, UnknownAction } from 'redux';
import { UnsupportedCatalogFormatError } from '@/api/publicApi/catalogVariables';
import { holdsCatalogLoad } from '@/reducers/metadataReducer';
import type { RootState } from '@/store';
import type { V2CatalogLoad } from '@/types/metadata';

/**
 * Rules shared by app v3's on-demand loads of parameters and variables from
 * the v2 routes, which put what they load into the metadata store under one
 * load of the model catalog (see holdsCatalogLoad).
 */

/**
 * A load finished after the store's model catalog was replaced (a page of
 * the older report builder loaded v1's metadata, the catalog loaded again,
 * or the country changed), so the store dropped what it brought. The load
 * fails rather than reporting it in. Asking again cannot help under the
 * same catalog load, so it is not retried; a later load is made under the
 * store's current catalog load.
 */
export class CatalogReloadedError extends Error {
  constructor() {
    super('The model was reloaded before this finished loading. Try again.');
    this.name = 'CatalogReloadedError';
  }
}

/**
 * Puts a load's response into the store with `action`, and throws
 * CatalogReloadedError if the store dropped it because it no longer holds
 * the catalog load the response was asked for under.
 */
export function putUnderCatalogLoad(
  store: Store<RootState>,
  load: V2CatalogLoad,
  action: UnknownAction
): void {
  store.dispatch(action);
  if (!holdsCatalogLoad(store.getState().metadata, load)) {
    throw new CatalogReloadedError();
  }
}

/** react-query's own number of retries, when the query client sets none. */
const REACT_QUERY_DEFAULT_RETRIES = 3;

/**
 * How often a failed load is tried again: never for a failure that asking
 * again cannot change (CatalogReloadedError, or a catalog version published
 * before catalog format 2); otherwise as often as the query client's
 * default says, or react-query's own three times when it sets none. Set on
 * the query itself, so a request runs by the same rule whether a view
 * (`useQuery` or `useQueries`, which retry by default) or a load
 * (`fetchQuery`, which otherwise never retries) started it. A client that
 * retries nothing (as tests use) still retries nothing.
 */
export function retryCatalogLoad(queryClient: QueryClient) {
  const defaultRetry = queryClient.getDefaultOptions().queries?.retry;
  return (failureCount: number, error: Error): boolean => {
    if (error instanceof CatalogReloadedError || error instanceof UnsupportedCatalogFormatError) {
      return false;
    }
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
 * Fetches a query, or joins its request if one is out, and follows the
 * query until the request settles. react-query stops a request's retries
 * once the last view following it goes away, and a `fetchQuery` call does
 * not count as one: a load that joined a request a view started, or a
 * background download that readers joined, would lose its retries when
 * they unmount. Following the query keeps them to retryCatalogLoad's rule.
 */
export function fetchWhileFollowing<Data, Key extends QueryKey>(
  queryClient: QueryClient,
  options: FetchQueryOptions<Data, Error, Data, Key>
): Promise<Data> {
  const observer = new QueryObserver<Data, Error, Data, Data, Key>(queryClient, options);
  const stopFollowing = observer.subscribe(() => undefined);
  return queryClient.fetchQuery(options).finally(stopFollowing);
}
