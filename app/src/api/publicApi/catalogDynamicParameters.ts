import {
  createPublicApiClient,
  publicApiCountryId,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import { v1DatedValues } from '@/api/publicApi/datedValues';
import type { components } from '@/api/publicApi/schema';
import { v1FallbackLabel } from '@/libs/flagship/v2ParameterSearch';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

/**
 * A catalog version's model assumptions, from API v1's own category for
 * them: `GET /v2/model-catalog/dynamic-parameters`, which returns the whole
 * category in one response (about a hundred parameters). API v1 decides
 * which parameters are model assumptions (the ones a dynamic sets, apart
 * from policy parameters); app v3 keeps no list of its own and treats a
 * parameter as a model assumption only because it came from this route.
 *
 * Only the assumptions a dynamic may set are kept: those whose economy or
 * household flag is true, as API v1's `is_dynamic_settable` decides. A null
 * flag (a parameter stored before catalog format 2) counts as false.
 */

type Schemas = components['schemas'];
type CatalogParameter = Schemas['MetadataCatalogParameter'];
export type DynamicParametersResult = Schemas['MetadataCatalogDynamicParametersResult'];

export interface LoadedModelAssumptions {
  /** The catalog version the assumptions belong to. */
  policyengineVersion: string;
  /**
   * The settable assumptions, with their current-law values, and every node
   * above them, in the shape v1's metadata gave each parameter.
   */
  parameters: ParameterMetadataCollection;
  /** Each settable assumption's catalog ID, which `POST /v2/dynamics` takes. */
  parameterIds: Record<string, string>;
}

/** Whether a dynamic may set the parameter: its economy or household flag is true. */
export function isSettableByDynamic(parameter: Pick<CatalogParameter, 'economy' | 'household'>) {
  return parameter.economy === true || parameter.household === true;
}

/** Every node above `path`: `a.b[0].c` has `a`, `a.b` and `a.b[0]`. */
function ancestorPaths(path: string): string[] {
  const ancestors: string[] = [];
  for (let index = 1; index < path.length; index += 1) {
    if (path[index] === '.' || path[index] === '[') {
      ancestors.push(path.slice(0, index));
    }
  }
  return ancestors;
}

/**
 * The settable assumptions of one response, with every node above them
 * labelled: the label API v1 stores, or v1's fallback label when it stores
 * none or does not list the node.
 */
export function modelAssumptionsFromResult(
  result: DynamicParametersResult
): LoadedModelAssumptions {
  const loaded: LoadedModelAssumptions = {
    policyengineVersion: result.policyengine_version,
    parameters: {},
    parameterIds: {},
  };
  for (const parameter of result.parameters.filter(isSettableByDynamic)) {
    for (const ancestor of ancestorPaths(parameter.name)) {
      loaded.parameters[ancestor] ??= {
        type: 'parameterNode',
        parameter: ancestor,
        label: result.node_labels[ancestor] ?? v1FallbackLabel(ancestor),
      };
    }
    loaded.parameters[parameter.name] = {
      type: 'parameter',
      parameter: parameter.name,
      label: parameter.label ?? v1FallbackLabel(parameter.name),
      description: parameter.description,
      unit: parameter.unit,
      values: v1DatedValues(parameter.name, parameter.values),
      economy: parameter.economy === true,
      household: parameter.household === true,
    };
    loaded.parameterIds[parameter.name] = parameter.id;
  }
  return loaded;
}

/** A catalog version's settable model assumptions, in one request. */
export async function fetchCatalogDynamicParameters(
  countryId: string,
  policyengineVersion: string,
  client: PublicApiClient = createPublicApiClient()
): Promise<LoadedModelAssumptions> {
  const result = await requireResult(
    client.GET('/v2/model-catalog/dynamic-parameters', {
      params: {
        query: {
          country_id: publicApiCountryId(countryId),
          policyengine_version: policyengineVersion,
        },
      },
    })
  );
  return modelAssumptionsFromResult(result);
}
