import { modelAssumptionsFromResult } from '@/api/publicApi/catalogDynamicParameters';
import type { V3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import {
  buildModelAssumptionCatalog,
  EMPTY_MODEL_ASSUMPTION_CATALOG,
} from '@/libs/flagship/modelAssumptionCatalog';
import {
  US_DYNAMIC_PARAMETERS_RESULT,
  US_INCOME_ELASTICITY,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';

/** The US dynamics category, loaded: what `useV3ModelAssumptions` answers once it is in. */
export function loadedUsModelAssumptions(): V3ModelAssumptions {
  return {
    status: 'ready',
    message: null,
    retry: () => undefined,
    catalog: buildModelAssumptionCatalog(modelAssumptionsFromResult(US_DYNAMIC_PARAMETERS_RESULT)),
  };
}

/** The dynamics category while it loads, on the v2 routes: nothing is known to be dynamic yet. */
export function loadingModelAssumptions(): V3ModelAssumptions {
  return {
    status: 'loading',
    message: null,
    retry: () => undefined,
    catalog: EMPTY_MODEL_ASSUMPTION_CATALOG,
  };
}

/** The dynamics category after its request failed: nothing is known to be dynamic. */
export function failedModelAssumptions(): V3ModelAssumptions {
  return {
    status: 'error',
    message: 'Could not load the model assumptions',
    retry: () => undefined,
    catalog: EMPTY_MODEL_ASSUMPTION_CATALOG,
  };
}

/** The US income elasticity's breadcrumb in the model assumptions tree: below its top folder. */
export const US_INCOME_ELASTICITY_NAME =
  'Labor supply responses → Elasticities → Income elasticity of labor supply';

/** The US income elasticity set to -0.1, as a draft or the Adjust panel holds it. */
export const US_INCOME_ELASTICITY_SET = {
  path: US_INCOME_ELASTICITY,
  breadcrumb: US_INCOME_ELASTICITY_NAME,
  unit: '/1',
  baselineValue: 0,
  value: -0.1,
};
