import { FOREVER } from '@/constants';
import {
  US_INCOME_ELASTICITY,
  US_INCOME_ELASTICITY_ID,
  US_SUBSTITUTION_ELASTICITY,
  US_SUBSTITUTION_ELASTICITY_ID,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  TEST_POLICYENGINE_VERSION,
  TEST_TAX_BENEFIT_MODEL_ID,
} from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { TIMESTAMPS } from '@/tests/fixtures/api/v2UserMocks';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';
import type { V2CatalogReference } from '@/types/metadata';
import type { Parameter } from '@/types/subIngredients/parameter';
import type { UserDynamicItem } from '@/types/v2User';

/** An API v2 dynamic: a `/v2/dynamics` UUID. */
export const V2_DYNAMIC_ID = 'e1000000-0000-4000-8000-000000000001';
/** Another dynamic, made from changed values. */
export const REPLACEMENT_V2_DYNAMIC_ID = 'e1000000-0000-4000-8000-000000000002';
/** A saved dynamic in the account: a `/v2/user-dynamics` row. */
export const SAVED_DYNAMIC_ROW_ID = '77777777-7777-4777-8777-777777777777';
export const OTHER_SAVED_DYNAMIC_ROW_ID = '88888888-8888-4888-8888-888888888888';

export const DYNAMIC_CATALOG: V2CatalogReference = {
  policyengineVersion: TEST_POLICYENGINE_VERSION,
  taxBenefitModelId: TEST_TAX_BENEFIT_MODEL_ID,
};

/** Each dynamic parameter's catalog ID, as the model-assumption category lists it. */
export const DYNAMIC_PARAMETER_IDS: Record<string, string> = {
  [US_INCOME_ELASTICITY]: US_INCOME_ELASTICITY_ID,
  [US_SUBSTITUTION_ELASTICITY]: US_SUBSTITUTION_ELASTICITY_ID,
};

/** An income elasticity of -0.05 from 2026 on. */
export const INCOME_ELASTICITY_CHANGE: Parameter = {
  name: US_INCOME_ELASTICITY,
  values: [{ startDate: '2026-01-01', endDate: FOREVER, value: -0.05 }],
};

/** A substitution elasticity of 0.25 from 2026 on. */
export const SUBSTITUTION_ELASTICITY_CHANGE: Parameter = {
  name: US_SUBSTITUTION_ELASTICITY,
  values: [{ startDate: '2026-01-01', endDate: FOREVER, value: 0.25 }],
};

/** The dynamic as `GET /v2/dynamics/{id}` and `POST /v2/dynamics` answer it. */
export function v2DynamicItem(
  dynamicId = V2_DYNAMIC_ID,
  values: { parameterId: string; parameterName: string; value: unknown }[] = [
    {
      parameterId: US_INCOME_ELASTICITY_ID,
      parameterName: US_INCOME_ELASTICITY,
      value: -0.05,
    },
  ]
) {
  return {
    id: dynamicId,
    country_id: 'us',
    tax_benefit_model_id: TEST_TAX_BENEFIT_MODEL_ID,
    created_at: TIMESTAMPS.CREATED,
    updated_at: TIMESTAMPS.CREATED,
    parameter_values: values.map((entry, index) => ({
      id: `f1000000-0000-4000-8000-00000000000${index + 1}`,
      parameter_id: entry.parameterId,
      parameter_name: entry.parameterName,
      value: entry.value,
      start_date: '2026-01-01T00:00:00Z',
      end_date: '2100-12-31T00:00:00Z',
    })),
    missing_parameters: null,
  };
}

/** A `/v2/user-dynamics` row as the API answers it. */
export function userDynamicItem(overrides: Partial<UserDynamicItem> = {}): UserDynamicItem {
  return {
    id: SAVED_DYNAMIC_ROW_ID,
    country_id: 'us',
    user_id: '7c1e5a8e-2b1f-4c55-9a3e-1f2d3c4b5a69',
    dynamic_id: V2_DYNAMIC_ID,
    name: 'Short-run elasticities',
    description: null,
    archived: false,
    created_at: TIMESTAMPS.CREATED,
    updated_at: TIMESTAMPS.UPDATED,
    ...overrides,
  };
}

/** A saved dynamic as a store lists it: named, setting the income elasticity. */
export function savedDynamic(overrides: Partial<SavedDynamic> = {}): SavedDynamic {
  return {
    id: SAVED_DYNAMIC_ROW_ID,
    countryId: 'us',
    label: 'Short-run elasticities',
    dynamicId: V2_DYNAMIC_ID,
    parameters: [INCOME_ELASTICITY_CHANGE],
    createdAt: TIMESTAMPS.CREATED,
    updatedAt: TIMESTAMPS.UPDATED,
    ...overrides,
  };
}

/** A saved dynamic without a name, setting the substitution elasticity. */
export const UNNAMED_SAVED_DYNAMIC: SavedDynamic = savedDynamic({
  id: OTHER_SAVED_DYNAMIC_ROW_ID,
  label: null,
  dynamicId: REPLACEMENT_V2_DYNAMIC_ID,
  parameters: [SUBSTITUTION_ELASTICITY_CHANGE],
});
