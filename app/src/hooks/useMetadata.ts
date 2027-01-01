import { useEffect, useRef } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';
import {
  fetchMetadataThunk,
  isMetadataLoadRunning,
  metadataRequest,
  selectV2CatalogVersion,
} from '@/reducers/metadataReducer';
import { AppDispatch, RootState } from '@/store';
import type { MetadataRoutes } from '@/types/metadata';

/**
 * Hook that ensures metadata is fetched for the current country.
 *
 * This hook triggers a metadata fetch when:
 * - Component mounts and no metadata exists
 * - countryId parameter changes (e.g., when URL route changes)
 * - Current country in state differs from requested country
 * - The metadata in state came from other routes than `routes` (v1's
 *   whole-model route, or v2's small model catalog; see v3ApiRoutes)
 * - On the v2 routes, the model catalog in state is of another version than
 *   `policyengineVersion`, as after the page's server names a newer one,
 *   once for each page version
 *
 * On the v2 routes it reads the model catalog of `policyengineVersion`, the
 * version the page's server read; without one the load fails (see
 * MetadataRequest).
 *
 * Components should use useSelector to read metadata from Redux state
 */
export function useFetchMetadata(
  countryId: string,
  routes: MetadataRoutes = 'v1',
  policyengineVersion?: string
): void {
  const dispatch = useDispatch<AppDispatch>();
  const reduxStore = useStore<RootState>();
  const metadata = useSelector((state: RootState) => state.metadata);
  const loadedRoutes = metadata.routes ?? 'v1';
  const loadedCatalogVersion = useSelector(selectV2CatalogVersion);
  // The version this hook last started a read of: a model catalog whose
  // answer names another version is not read again for the same page version.
  const requestedCatalogVersion = useRef<string | undefined>(undefined);

  useEffect(() => {
    const otherCatalogVersion =
      routes === 'v2' &&
      policyengineVersion !== undefined &&
      loadedCatalogVersion !== null &&
      loadedCatalogVersion !== policyengineVersion &&
      requestedCatalogVersion.current !== policyengineVersion;
    // Only fetch if we don't already have metadata for this country, from
    // these routes and of the page's version
    if (
      !metadata.version ||
      countryId !== metadata.currentCountry ||
      loadedRoutes !== routes ||
      otherCatalogVersion
    ) {
      // While a load of this country runs, the thunk refuses this one, so the
      // version isn't recorded: once that load ends, the catalog version in
      // state changes and this asks for it again. (The effect doesn't depend
      // on a load running: then every failed load would start another.)
      if (!isMetadataLoadRunning(reduxStore.getState().metadata, countryId, routes)) {
        requestedCatalogVersion.current = policyengineVersion;
      }
      dispatch(fetchMetadataThunk(metadataRequest(countryId, routes, policyengineVersion)));
    }
  }, [
    countryId,
    routes,
    policyengineVersion,
    loadedRoutes,
    loadedCatalogVersion,
    metadata.currentCountry,
    metadata.version,
    dispatch,
    reduxStore,
  ]);
}
