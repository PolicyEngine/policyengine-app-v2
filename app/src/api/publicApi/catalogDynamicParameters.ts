import type { PublicApiClient } from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

/** Placeholder: the change that follows loads API v1's model-assumption category. */

export interface LoadedModelAssumptions {
  policyengineVersion: string;
  parameters: ParameterMetadataCollection;
  parameterIds: Record<string, string>;
}

export function modelAssumptionsFromResult(
  result: components['schemas']['MetadataCatalogDynamicParametersResult']
): LoadedModelAssumptions {
  return { policyengineVersion: result.policyengine_version, parameters: {}, parameterIds: {} };
}

export async function fetchCatalogDynamicParameters(
  _countryId: string,
  policyengineVersion: string,
  _client?: PublicApiClient
): Promise<LoadedModelAssumptions> {
  return { policyengineVersion, parameters: {}, parameterIds: {} };
}
