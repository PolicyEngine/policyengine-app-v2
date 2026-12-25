import { useMemo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useStore } from 'react-redux';
import { getSavedDynamicStore, type SavedDynamicStore } from '@/api/savedDynamicStore';
import { createV2DynamicItem, fetchV2DynamicItem } from '@/api/v2Dynamics';
import { useV3SavedWork } from '@/hooks/useFlagshipStores';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { V2_POLICY_GC_TIME, v2DynamicKey } from '@/libs/queryKeys';
import { selectV2Catalog } from '@/reducers/metadataReducer';
import type { RootState } from '@/store';

/** The query keys saved dynamics are read under. */
export const savedDynamicQueryKeys = {
  all: ['saved-dynamics'] as const,
  /** This session's saved dynamics in a country (`scope` as useV3SavedWork gives it). */
  mine: (scope: string, countryId: string) => ['saved-dynamics', scope, countryId] as const,
};

/**
 * The saved-dynamic store for this session: the account's
 * `/v2/user-dynamics` rows wherever accounts exist (signed in, or signed
 * out as this browser's unauthenticated user), else this browser's list.
 * A save makes its values an API v2 dynamic of the loaded catalog
 * version, naming each dynamic parameter by the catalog ID the
 * dynamic-parameter category gives it (useV3ModelAssumptions).
 */
export function useSavedDynamicStore(): SavedDynamicStore {
  const { account } = useV3SavedWork();
  const { status, catalog } = useV3ModelAssumptions();
  const reduxStore = useStore<RootState>();
  const queryClient = useQueryClient();

  // Read when the store asks for them, so the category arriving later does
  // not rebuild the store.
  const dynamicParameters = useRef<typeof catalog | null>(null);
  dynamicParameters.current = status === 'ready' ? catalog : null;

  return useMemo(
    () =>
      getSavedDynamicStore(account, {
        getV2Catalog: () => selectV2Catalog(reduxStore.getState()),
        getDynamicParameters: () => dynamicParameters.current,
        // Dynamics never change, so each is read once per session rather
        // than on every list of the saved dynamics.
        fetchV2Dynamic: (countryId, dynamicId) =>
          queryClient.fetchQuery({
            queryKey: v2DynamicKey(countryId, dynamicId),
            queryFn: () => fetchV2DynamicItem(countryId, dynamicId),
            staleTime: Infinity,
            gcTime: V2_POLICY_GC_TIME,
            // A save lists the dynamics too: offline, it fails rather than waits.
            networkMode: 'always',
          }),
        // The dynamic a save makes goes where later reads look for it.
        createV2Dynamic: async (countryId, parameters, catalogVersion, parameterIds, metadata) => {
          const dynamic = await createV2DynamicItem(
            countryId,
            parameters,
            catalogVersion,
            parameterIds,
            metadata
          );
          queryClient.setQueryData(v2DynamicKey(countryId, dynamic.id), dynamic);
          return dynamic;
        },
      }),
    [account, queryClient, reduxStore]
  );
}
