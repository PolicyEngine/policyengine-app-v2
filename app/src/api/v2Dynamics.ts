import {
  createPublicApiClient,
  publicApiCountryId,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import { parametersFromV2Policy, v2ParameterValueInputs } from '@/api/reformStore';
import type { V2CatalogReference } from '@/types/metadata';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { Parameter } from '@/types/subIngredients/parameter';

/**
 * API v2's dynamics: the values a simulation takes for dynamic parameters
 * (`gov.simulation`, the US's top-level `simulation` and the UK's
 * `gov.dynamic`), which policies may not hold. A dynamic has no name or
 * owner and never changes: API v2 stores identical values once, per
 * catalog version, and a report names one on each side (`dynamic_id`).
 * Users name them as saved dynamics (`api/savedDynamicStore`).
 */
export type V2DynamicItem = components['schemas']['DynamicItem'];
type V2DynamicCreateBody = components['schemas']['DynamicCreateRequest'];

/** Creates (or, as API v2 deduplicates, finds) a dynamic; answers it. */
export type CreateV2Dynamic = (
  countryId: string,
  parameters: Parameter[],
  catalog: V2CatalogReference,
  parameterIds: Record<string, string>,
  metadata?: ParameterMetadataCollection
) => Promise<V2DynamicItem>;

/** No values: API v2 refuses an empty dynamic, which is no dynamic at all. */
export class EmptyDynamicError extends Error {
  constructor() {
    super('A dynamic needs at least one value; with none, a report sends no dynamic.');
    this.name = 'EmptyDynamicError';
  }
}

/**
 * The `POST /v2/dynamics` body for dynamic-parameter values: each dated
 * value names its parameter's catalog UUID, from the catalog version's
 * dynamic parameters (`useV3ModelAssumptions`' `parameterIds`), as a
 * policy's body does.
 */
export function v2DynamicBody(
  countryId: string,
  parameters: Parameter[],
  catalog: V2CatalogReference,
  parameterIds: Record<string, string>,
  metadata?: ParameterMetadataCollection
): V2DynamicCreateBody {
  if (parameters.every((parameter) => parameter.values.length === 0)) {
    throw new EmptyDynamicError();
  }
  return {
    country_id: publicApiCountryId(countryId),
    tax_benefit_model_id: catalog.taxBenefitModelId,
    parameter_values: v2ParameterValueInputs(
      parameters,
      parameterIds,
      metadata,
      (name) =>
        `${name} is not a dynamic parameter of the PolicyEngine model ${catalog.policyengineVersion}`
    ),
  };
}

export async function createV2DynamicItem(
  countryId: string,
  parameters: Parameter[],
  catalog: V2CatalogReference,
  parameterIds: Record<string, string>,
  metadata?: ParameterMetadataCollection,
  client: PublicApiClient = createPublicApiClient()
): Promise<V2DynamicItem> {
  const body = v2DynamicBody(countryId, parameters, catalog, parameterIds, metadata);
  const result = await requireResult(
    client.POST('/v2/dynamics', {
      params: {
        query: {
          country_id: body.country_id,
          policyengine_version: catalog.policyengineVersion,
        },
      },
      body,
    })
  );
  return result.item;
}

/** A dynamic of the country. Dynamics never change, so callers may cache them. */
export async function fetchV2DynamicItem(
  countryId: string,
  dynamicId: string,
  client: PublicApiClient = createPublicApiClient()
): Promise<V2DynamicItem> {
  const result = await requireResult(
    client.GET('/v2/dynamics/{dynamic_id}', {
      params: {
        path: { dynamic_id: dynamicId },
        query: { country_id: publicApiCountryId(countryId) },
      },
    })
  );
  return result.item;
}

/** A dynamic's values as parameters, each with its dated values, oldest first. */
export function parametersFromV2Dynamic(
  dynamic: Pick<V2DynamicItem, 'parameter_values'>
): Parameter[] {
  return parametersFromV2Policy(dynamic);
}
