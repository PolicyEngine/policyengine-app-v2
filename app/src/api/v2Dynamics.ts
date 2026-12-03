import type { PublicApiClient } from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import type { V2CatalogReference } from '@/types/metadata';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { Parameter } from '@/types/subIngredients/parameter';

export type V2DynamicItem = components['schemas']['DynamicItem'];

export type CreateV2Dynamic = (
  countryId: string,
  parameters: Parameter[],
  catalog: V2CatalogReference,
  parameterIds: Record<string, string>,
  metadata?: ParameterMetadataCollection
) => Promise<V2DynamicItem>;

export async function createV2DynamicItem(
  _countryId: string,
  _parameters: Parameter[],
  _catalog: V2CatalogReference,
  _parameterIds: Record<string, string>,
  _metadata?: ParameterMetadataCollection,
  _client?: PublicApiClient
): Promise<V2DynamicItem> {
  return { id: '' } as V2DynamicItem;
}

export async function fetchV2DynamicItem(
  _countryId: string,
  _dynamicId: string,
  _client?: PublicApiClient
): Promise<V2DynamicItem> {
  return { id: '' } as V2DynamicItem;
}

export function parametersFromV2Dynamic(_dynamic: Pick<V2DynamicItem, 'parameter_values'>): Parameter[] {
  return [];
}
