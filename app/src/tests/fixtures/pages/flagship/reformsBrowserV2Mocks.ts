import { STANDARD_DEDUCTION_SINGLE_ID } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import { TEST_TAX_BENEFIT_MODEL_ID } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { STANDARD_DEDUCTION_SINGLE } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { REMOVED_US_PARAMETER } from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import { REMOVED_PARAMETER_CHANGE } from '@/tests/fixtures/libs/flagship/missingParameterTransferMocks';
import type { Reform } from '@/types/ingredients/Reform';
import type { Parameter } from '@/types/subIngredients/parameter';

/** The API v2 policy a reform kept in this browser was saved as. */
export const SAVED_V2_POLICY_ID = 'e1000000-0000-4000-8000-000000000001';
/** The API v2 policy its transfer makes, without the parameter the model no longer has. */
export const TRANSFERRED_V2_POLICY_ID = 'e1000000-0000-4000-8000-000000000002';

/** The catalog ID an older catalog version gave the parameter the model no longer has. */
const REMOVED_PARAMETER_ID = 'e1000000-0000-4000-8000-0000000000ff';

/** A change to a parameter the catalog version still has. */
export const KEPT_DEDUCTION_CHANGE: Parameter = {
  name: STANDARD_DEDUCTION_SINGLE,
  values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 20000 }],
};

/**
 * A reform kept only in this browser after the switch to API v2: it holds
 * its API v2 policy's ID and no API v1 policy, and changes a parameter the
 * model no longer has.
 */
export const BROWSER_REFORM_ON_V2_POLICY: Reform = {
  id: 'rf-removed',
  countryId: 'us',
  label: 'Reform with a removed parameter',
  policyId: null,
  v2PolicyId: SAVED_V2_POLICY_ID,
  parameters: [KEPT_DEDUCTION_CHANGE, REMOVED_PARAMETER_CHANGE],
  baseline: 'current-law',
  provenance: { source: 'manual' },
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

/** An API v2 policy setting `parameters`, as `GET /v2/policies/{id}` and `POST /v2/policies` answer it. */
export function v2PolicyItem(
  policyId: string,
  parameters: Parameter[],
  missingParameters: string[]
) {
  return {
    id: policyId,
    country_id: 'us',
    tax_benefit_model_id: TEST_TAX_BENEFIT_MODEL_ID,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    parameter_values: parameters.flatMap((parameter, parameterIndex) =>
      parameter.values.map((interval, valueIndex) => ({
        id: `e2000000-0000-4000-8000-0000000${parameterIndex}000${valueIndex}`,
        parameter_id:
          parameter.name === STANDARD_DEDUCTION_SINGLE
            ? STANDARD_DEDUCTION_SINGLE_ID
            : REMOVED_PARAMETER_ID,
        parameter_name: parameter.name,
        value: interval.value,
        start_date: `${interval.startDate}T00:00:00Z`,
        end_date: `${interval.endDate}T00:00:00Z`,
      }))
    ),
    missing_parameters: missingParameters,
  };
}

/** The saved reform's API v2 policy: the model no longer has one of its parameters. */
export const SAVED_V2_POLICY = v2PolicyItem(
  SAVED_V2_POLICY_ID,
  BROWSER_REFORM_ON_V2_POLICY.parameters,
  [REMOVED_US_PARAMETER]
);

/** The policy the transfer makes: only the change the model can still run. */
export const TRANSFERRED_V2_POLICY = v2PolicyItem(
  TRANSFERRED_V2_POLICY_ID,
  [KEPT_DEDUCTION_CHANGE],
  []
);
