import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { usePageCatalogVersion } from '@/contexts/PageCatalogVersionContext';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { fetchMetadataThunk, metadataRequest } from '@/reducers/metadataReducer';
import type { AppDispatch, RootState } from '@/store';
import { reloadPage } from '@/utils/reloadPage';

export type FlagshipMetadataStatus = 'loading' | 'error' | 'ready';

/**
 * Where the model's metadata stands for the current country, for app v3
 * views that wait on it: still loading, failed, or ready. A failed fetch
 * is not tried again on its own (the loader runs once per country), so
 * `retry` asks for it again: the model catalog of the page's version, or,
 * on the v2 routes when the page has no version (its server could not read
 * it), the whole page again, so its server reads the version again.
 */
export function useFlagshipMetadataStatus(): {
  status: FlagshipMetadataStatus;
  /** The fetch's error message, when it failed. */
  message: string | null;
  retry: () => unknown;
} {
  const countryId = useCurrentCountry();
  const pageCatalogVersion = usePageCatalogVersion();
  const dispatch = useDispatch<AppDispatch>();
  const loading = useSelector((state: RootState) => state.metadata.loading);
  const error = useSelector((state: RootState) => state.metadata.error);
  // Ready only with metadata from the routes v3 uses (see v3ApiRoutes): on
  // the v2 routes that is the small model catalog, and v3 loads parameters
  // on demand behind it.
  const ready = useSelector(
    (state: RootState) =>
      state.metadata.version !== null &&
      state.metadata.currentCountry === countryId &&
      (state.metadata.routes ?? 'v1') === V3_API_ROUTES
  );

  const retry = useCallback(() => {
    if (V3_API_ROUTES === 'v2' && pageCatalogVersion === null) {
      reloadPage();
      return undefined;
    }
    return dispatch(
      fetchMetadataThunk(metadataRequest(countryId, V3_API_ROUTES, pageCatalogVersion ?? undefined))
    );
  }, [dispatch, countryId, pageCatalogVersion]);

  const status: FlagshipMetadataStatus =
    !loading && error ? 'error' : ready && !loading ? 'ready' : 'loading';
  return { status, message: status === 'error' ? error : null, retry };
}
