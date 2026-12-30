import type { components } from '@/api/publicApi/schema';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';

type Schemas = components['schemas'];
type CatalogParameter = Schemas['MetadataCatalogParameter'];
type DynamicParametersResult = Schemas['MetadataCatalogDynamicParametersResult'];

/** The US income elasticity of labor supply: settable by a dynamic (both flags set). */
export const US_INCOME_ELASTICITY = 'gov.simulation.labor_supply_responses.elasticities.income';
export const US_INCOME_ELASTICITY_ID = '5b1d7f39-2c4e-4a60-8b13-9e7f0a2c4d51';
/** Settable through its economy flag alone. */
export const US_SUBSTITUTION_ELASTICITY =
  'gov.simulation.labor_supply_responses.elasticities.substitution.all';
export const US_SUBSTITUTION_ELASTICITY_ID = '6c2e8a40-3d5f-4b71-9c24-af80b13d5e62';
/** Settable through its household flag alone. */
export const US_CAPITAL_GAINS_ELASTICITY = 'gov.simulation.capital_gains_responses.elasticity';
export const US_CAPITAL_GAINS_ELASTICITY_ID = '7d3f9b51-4e60-4c82-ad35-b091c24e6f73';
/** One of the US's top-level `simulation.*` parameters, outside `gov`. */
export const US_MARGINAL_RATE_DELTA = 'simulation.marginal_tax_rate_delta';
export const US_MARGINAL_RATE_DELTA_ID = '8e40ac62-5f71-4d93-be46-c1a2d35f7084';
/** Both flags off: a dynamic may not set it. */
export const US_ITEMIZATION_BRANCH = 'gov.simulation.branch_to_determine_itemization';
/** Stored before catalog format 2, so its flags are null: not settable. */
export const US_AIME_LOOKBACK_YEARS = 'gov.simulation.aime_lookback_years';

/** Every US parameter a dynamic may set, in name order. */
export const US_SETTABLE_ASSUMPTIONS = [
  US_CAPITAL_GAINS_ELASTICITY,
  US_INCOME_ELASTICITY,
  US_SUBSTITUTION_ELASTICITY,
  US_MARGINAL_RATE_DELTA,
];

/** One catalog parameter as the route lists it: settable, unitless, zero at current law, unless `fields` say otherwise. */
export function catalogAssumption(
  id: string,
  name: string,
  fields: Partial<CatalogParameter> = {}
): CatalogParameter {
  return {
    id,
    name,
    label: null,
    description: null,
    period: null,
    data_type: 'float',
    unit: '/1',
    economy: true,
    household: true,
    values: [{ start_date: '0001-01-01T00:00:00', end_date: null, value: 0 }],
    ...fields,
  };
}

/** What `GET /v2/model-catalog/dynamic-parameters` answers for the US: in name order. */
export const US_DYNAMIC_PARAMETERS_RESULT: DynamicParametersResult = {
  policyengine_version: TEST_POLICYENGINE_VERSION,
  catalog_format: 2,
  parameters: [
    catalogAssumption('0a1b2c3d-1111-4a5b-8c6d-7e8f9a0b1c2d', US_AIME_LOOKBACK_YEARS, {
      data_type: 'int',
      unit: 'year',
      economy: null,
      household: null,
      values: [{ start_date: '0001-01-01T00:00:00', end_date: null, value: 35 }],
    }),
    catalogAssumption('1b2c3d4e-2222-4b6c-9d7e-8f9a0b1c2d3e', US_ITEMIZATION_BRANCH, {
      data_type: 'bool',
      unit: 'bool',
      economy: false,
      household: false,
      values: [{ start_date: '0001-01-01T00:00:00', end_date: null, value: true }],
    }),
    catalogAssumption(US_CAPITAL_GAINS_ELASTICITY_ID, US_CAPITAL_GAINS_ELASTICITY, {
      label: 'Capital gains elasticity',
      economy: false,
      household: true,
      values: [
        { start_date: '0001-01-01T00:00:00', end_date: null, value: 0 },
        { start_date: '2024-01-01T00:00:00', end_date: null, value: -0.62 },
      ],
    }),
    catalogAssumption(US_INCOME_ELASTICITY_ID, US_INCOME_ELASTICITY, {
      label: 'Income elasticity of labor supply',
      description: 'Percent change in hours worked for a 1% change in income.',
    }),
    catalogAssumption(US_SUBSTITUTION_ELASTICITY_ID, US_SUBSTITUTION_ELASTICITY, {
      label: 'Substitution elasticity of labor supply',
      economy: true,
      household: false,
    }),
    catalogAssumption(US_MARGINAL_RATE_DELTA_ID, US_MARGINAL_RATE_DELTA, {
      label: 'Marginal tax rate earnings increase',
      unit: 'currency-USD',
      values: [{ start_date: '0001-01-01T00:00:00', end_date: null, value: 1000 }],
    }),
  ],
  node_labels: {
    gov: 'Government',
    'gov.simulation': null,
    'gov.simulation.capital_gains_responses': 'Capital gains responses',
    'gov.simulation.labor_supply_responses': 'Labor supply responses',
    'gov.simulation.labor_supply_responses.elasticities': 'Elasticities',
    'gov.simulation.labor_supply_responses.elasticities.substitution': null,
    simulation: null,
  },
  node_descriptions: {
    gov: null,
    'gov.simulation': null,
    'gov.simulation.capital_gains_responses': null,
    'gov.simulation.labor_supply_responses': null,
    'gov.simulation.labor_supply_responses.elasticities': null,
    'gov.simulation.labor_supply_responses.elasticities.substitution': null,
    simulation: null,
  },
};

/** The UK's income elasticity of labour supply. */
export const UK_INCOME_ELASTICITY = 'gov.simulation.labour_supply_responses.income_elasticity';
/** Directly in the UK's `gov.simulation`, beside its folders, as in policyengine-uk. */
export const UK_MARGINAL_RATE_DELTA = 'gov.simulation.marginal_tax_rate_delta';
/** The UK's one `gov.dynamic` parameter, a yes/no switch. */
export const UK_OBR_LABOUR_SUPPLY = 'gov.dynamic.obr_labour_supply_assumptions';

/** What `GET /v2/model-catalog/dynamic-parameters` answers for the UK: in name order. */
export const UK_DYNAMIC_PARAMETERS_RESULT: DynamicParametersResult = {
  policyengine_version: TEST_POLICYENGINE_VERSION,
  catalog_format: 2,
  parameters: [
    catalogAssumption('9f51bd73-6082-4ea4-8f57-d2b3e4608195', UK_OBR_LABOUR_SUPPLY, {
      label: 'Follow OBR labour supply response assumptions',
      data_type: 'bool',
      unit: 'bool',
      values: [{ start_date: '0001-01-01T00:00:00', end_date: null, value: true }],
    }),
    catalogAssumption('b173df95-82a4-40c6-a179-f4d5068203b7', UK_MARGINAL_RATE_DELTA, {
      label: 'Marginal tax rate earnings increase',
      unit: 'currency-GBP',
      values: [{ start_date: '0001-01-01T00:00:00', end_date: null, value: 1000 }],
    }),
    catalogAssumption('a062ce84-7193-4fb5-9068-e3c4f57192a6', UK_INCOME_ELASTICITY, {
      label: 'Income elasticity',
    }),
  ],
  node_labels: {
    gov: 'Government',
    'gov.dynamic': null,
    'gov.simulation': null,
    'gov.simulation.labour_supply_responses': 'Labour supply responses',
  },
  node_descriptions: {
    gov: null,
    'gov.dynamic': null,
    'gov.simulation': null,
    'gov.simulation.labour_supply_responses': null,
  },
};

/** The API's envelope around a result. */
export function dynamicParametersBody(result: DynamicParametersResult) {
  return { status: 'ok', message: null, result };
}
