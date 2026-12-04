import { useCallback, useMemo } from 'react';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { fetchCatalogDynamicParameters } from '@/api/publicApi/catalogDynamicParameters';
import { V2CatalogUnavailableError } from '@/api/reformStore';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useFlagshipMetadataStatus } from '@/hooks/useFlagshipMetadataStatus';
import {
  buildModelAssumptionCatalog,
  EMPTY_MODEL_ASSUMPTION_CATALOG,
  type ModelAssumptionCatalog,
} from '@/libs/flagship/modelAssumptionCatalog';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { selectV2CatalogVersion } from '@/reducers/metadataReducer';

/**
 * App v3's model assumptions, apart from policy parameters, for a
 * Build's model assumptions panel: each assumption a dynamic may set, with its
 * label, current-law values and catalog ID, as their own tree and search.
 *
 * On the v2 routes they load once per catalog version, in one request
 * (`GET /v2/model-catalog/dynamic-parameters`), once the model catalog has
 * loaded; until they arrive the status is 'loading' and the catalog is
 * empty. On the v1 routes there is no such category: model assumptions are
 * ordinary parameters of the whole metadata, which the policy editor
 * offers, so the catalog is empty and nothing is requested.
 */
export interface V3ModelAssumptions {
  status: 'loading' | 'error' | 'ready';
  /** The failure's message, when the status is 'error'. */
  message: string | null;
  retry: () => unknown;
  catalog: ModelAssumptionCatalog;
}

/** The query key of a catalog version's model assumptions. */
export function modelAssumptionsKey(
  countryId: string,
  policyengineVersion: string | null | undefined
) {
  return ['v2-model-assumptions', countryId, policyengineVersion] as const;
}

/** A catalog version's category never changes, so it is fetched once per session. */
const CATEGORY_QUERY_OPTIONS = { staleTime: Infinity, gcTime: Infinity } as const;

/**
 * A catalog version's category, read outside a render (a run making its
 * dynamic) through the query `useV3ModelAssumptions` uses, so it is
 * requested once per session whichever reads it first. Rejects before the
 * model catalog names a version.
 */
export async function fetchModelAssumptionCatalog(
  queryClient: QueryClient,
  countryId: string,
  policyengineVersion: string | null | undefined
): Promise<ModelAssumptionCatalog> {
  if (!policyengineVersion) {
    throw new V2CatalogUnavailableError('dynamic');
  }
  const category = await queryClient.fetchQuery({
    queryKey: modelAssumptionsKey(countryId, policyengineVersion),
    queryFn: () => fetchCatalogDynamicParameters(countryId, policyengineVersion),
    ...CATEGORY_QUERY_OPTIONS,
  });
  return buildModelAssumptionCatalog(category);
}

function useV2ModelAssumptions(): V3ModelAssumptions {
  const countryId = useCurrentCountry();
  const metadata = useFlagshipMetadataStatus();
  const policyengineVersion = useSelector(selectV2CatalogVersion);
  const query = useQuery({
    queryKey: modelAssumptionsKey(countryId, policyengineVersion),
    queryFn: () => fetchCatalogDynamicParameters(countryId, policyengineVersion!),
    enabled: policyengineVersion !== null,
    ...CATEGORY_QUERY_OPTIONS,
  });
  const catalog = useMemo(
    () => (query.data ? buildModelAssumptionCatalog(query.data) : null),
    [query.data]
  );

  // Without the model catalog there is no version to ask for.
  if (metadata.status === 'error') {
    return {
      status: 'error',
      message: metadata.message,
      retry: metadata.retry,
      catalog: EMPTY_MODEL_ASSUMPTION_CATALOG,
    };
  }
  if (query.isError) {
    return {
      status: 'error',
      message: query.error instanceof Error ? query.error.message : null,
      retry: query.refetch,
      catalog: EMPTY_MODEL_ASSUMPTION_CATALOG,
    };
  }
  if (!catalog) {
    return {
      status: 'loading',
      message: null,
      retry: query.refetch,
      catalog: EMPTY_MODEL_ASSUMPTION_CATALOG,
    };
  }
  return { status: 'ready', message: null, retry: query.refetch, catalog };
}

function useV1ModelAssumptions(): V3ModelAssumptions {
  const retry = useCallback(() => undefined, []);
  return { status: 'ready', message: null, retry, catalog: EMPTY_MODEL_ASSUMPTION_CATALOG };
}

/**
 * The model assumptions for the routes v3 uses (V3_API_ROUTES, a constant,
 * so every render calls the same hooks).
 */
export const useV3ModelAssumptions: () => V3ModelAssumptions =
  V3_API_ROUTES === 'v2' ? useV2ModelAssumptions : useV1ModelAssumptions;
