import {
  buildModelAssumptionCatalog,
  type ModelAssumptionCatalog,
} from '@/libs/flagship/modelAssumptionCatalog';

/** Placeholder: the change that follows loads the category on the v2 routes. */

export interface V3ModelAssumptions {
  status: 'loading' | 'error' | 'ready';
  message: string | null;
  retry: () => unknown;
  catalog: ModelAssumptionCatalog;
}

const NO_CATALOG = buildModelAssumptionCatalog({
  policyengineVersion: '',
  parameters: {},
  parameterIds: {},
});

export function useV3ModelAssumptions(): V3ModelAssumptions {
  return { status: 'loading', message: null, retry: () => undefined, catalog: NO_CATALOG };
}
