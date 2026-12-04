import { describe, expect, test } from 'vitest';
import { modelAssumptionsFromResult } from '@/api/publicApi/catalogDynamicParameters';
import {
  buildModelAssumptionCatalog,
  dynamicParameterName,
  filterModelAssumptions,
  isDynamicParameter,
} from '@/libs/flagship/modelAssumptionCatalog';
import {
  catalogAssumption,
  UK_DYNAMIC_PARAMETERS_RESULT,
  UK_INCOME_ELASTICITY,
  UK_MARGINAL_RATE_DELTA,
  UK_OBR_LABOUR_SUPPLY,
  US_DYNAMIC_PARAMETERS_RESULT,
  US_INCOME_ELASTICITY,
  US_INCOME_ELASTICITY_ID,
  US_ITEMIZATION_BRANCH,
  US_MARGINAL_RATE_DELTA,
  US_SETTABLE_ASSUMPTIONS,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import { STANDARD_DEDUCTION_SINGLE } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import type { ParameterTreeNode } from '@/types/metadata';

const usCatalog = () =>
  buildModelAssumptionCatalog(modelAssumptionsFromResult(US_DYNAMIC_PARAMETERS_RESULT));
const ukCatalog = () =>
  buildModelAssumptionCatalog(modelAssumptionsFromResult(UK_DYNAMIC_PARAMETERS_RESULT));

/** The tree node at `path`, searching depth first. */
function nodeAt(tree: ParameterTreeNode, path: string): ParameterTreeNode | undefined {
  if (tree.name === path) {
    return tree;
  }
  for (const child of tree.children ?? []) {
    const found = nodeAt(child, path);
    if (found) {
      return found;
    }
  }
  return undefined;
}

const childNames = (node: ParameterTreeNode | undefined) =>
  (node?.children ?? []).map((child) => child.name).sort();

describe('buildModelAssumptionCatalog', () => {
  test('given US assumptions then the top folders are gov.simulation and the top-level simulation folder', () => {
    // When
    const catalog = usCatalog();

    // Then
    expect(childNames(catalog.tree)).toEqual(['gov.simulation', 'simulation']);
  });

  test('given UK assumptions then gov.simulation and gov.dynamic are the top folders', () => {
    const catalog = ukCatalog();

    expect(childNames(catalog.tree)).toEqual(['gov.dynamic', 'gov.simulation']);
    expect(childNames(nodeAt(catalog.tree, 'gov.dynamic'))).toEqual([UK_OBR_LABOUR_SUPPLY]);
  });

  test('given a folder then it holds its subfolders and assumptions, labelled', () => {
    const catalog = usCatalog();

    expect(childNames(nodeAt(catalog.tree, 'gov.simulation'))).toEqual([
      'gov.simulation.capital_gains_responses',
      'gov.simulation.labor_supply_responses',
    ]);
    expect(nodeAt(catalog.tree, 'gov.simulation.labor_supply_responses')?.label).toBe(
      'Labor supply responses'
    );
    expect(nodeAt(catalog.tree, US_INCOME_ELASTICITY)).toMatchObject({
      type: 'parameter',
      label: 'Income elasticity of labor supply',
    });
    expect(nodeAt(catalog.tree, US_ITEMIZATION_BRANCH)).toBeUndefined();
  });

  test('given every assumption under one folder then that folder is the one top folder, holding its own assumptions', () => {
    // Given: a UK version without gov.dynamic.
    const result = {
      ...UK_DYNAMIC_PARAMETERS_RESULT,
      parameters: UK_DYNAMIC_PARAMETERS_RESULT.parameters.filter(
        (parameter) => parameter.name !== UK_OBR_LABOUR_SUPPLY
      ),
    };

    // When
    const catalog = buildModelAssumptionCatalog(modelAssumptionsFromResult(result));

    // Then
    expect(childNames(catalog.tree)).toEqual(['gov.simulation']);
    expect(childNames(nodeAt(catalog.tree, 'gov.simulation'))).toEqual([
      'gov.simulation.labour_supply_responses',
      UK_MARGINAL_RATE_DELTA,
    ]);
  });

  test('given a US top-level simulation assumption then its breadcrumb starts with its top folder', () => {
    const catalog = usCatalog();

    expect(catalog.entriesByPath.get(US_MARGINAL_RATE_DELTA)?.breadcrumb).toBe(
      'Simulation → Marginal tax rate earnings increase'
    );
    expect(catalog.entriesByPath.get(US_INCOME_ELASTICITY)?.breadcrumb).toMatch(
      /^Simulation → Labor supply responses → /
    );
  });

  test('given settable assumptions whose current value a draft can edit then each can be added', () => {
    const catalog = usCatalog();

    expect([...catalog.addablePaths].sort()).toEqual([...US_SETTABLE_ASSUMPTIONS].sort());
    expect(catalog.parameterIds[US_INCOME_ELASTICITY]).toBe(US_INCOME_ELASTICITY_ID);
  });
});

describe('filterModelAssumptions', () => {
  test('given a query then the matching assumptions are listed, the best match first', () => {
    // Given
    const catalog = usCatalog();

    // When
    const matches = filterModelAssumptions(catalog, 'income elasticity').map((entry) => entry.path);

    // Then
    expect(matches[0]).toBe(US_INCOME_ELASTICITY);
    expect(matches).not.toContain(US_MARGINAL_RATE_DELTA);
  });

  test('given a query naming a US top-level simulation parameter then it is found', () => {
    const catalog = usCatalog();

    const matches = filterModelAssumptions(catalog, 'marginal tax rate').map((entry) => entry.path);

    expect(matches[0]).toBe(US_MARGINAL_RATE_DELTA);
  });

  test('given more matches than policy search lists then every match is listed', () => {
    // Given: twelve elasticities, more than the ten policy search lists.
    const elasticityCount = 12;
    const catalog = buildModelAssumptionCatalog(
      modelAssumptionsFromResult({
        ...US_DYNAMIC_PARAMETERS_RESULT,
        parameters: Array.from({ length: elasticityCount }, (_, position) =>
          catalogAssumption(
            `00000000-0000-4000-8000-${String(position).padStart(12, '0')}`,
            `gov.simulation.responses.elasticity_${position}`,
            { label: `Elasticity of response ${position}` }
          )
        ),
        node_labels: {},
      })
    );

    // When
    const matches = filterModelAssumptions(catalog, 'elasticity');

    // Then
    expect(matches).toHaveLength(elasticityCount);
  });

  test('given assumptions in different top folders then the folder does not lower one below another', () => {
    // Given: the exact match under gov.simulation, a looser one under the US top-level simulation.
    const exactMatch = 'gov.simulation.labor_supply_responses.income_elasticity';
    const looserMatch = 'simulation.income_elasticity_of_hours_worked';
    const catalog = buildModelAssumptionCatalog(
      modelAssumptionsFromResult({
        ...US_DYNAMIC_PARAMETERS_RESULT,
        parameters: [
          catalogAssumption('c284e0a6-93b5-41d7-b28a-05e6f7193c40', exactMatch, {
            label: 'Income elasticity',
          }),
          catalogAssumption('d395f1b7-a4c6-42e8-839b-16f708a24d51', looserMatch, {
            label: 'Income elasticity of hours worked',
          }),
        ],
        node_labels: {},
      })
    );

    // When
    const matches = filterModelAssumptions(catalog, 'income elasticity').map((entry) => entry.path);

    // Then
    expect(matches).toEqual([exactMatch, looserMatch]);
  });

  test('given an empty query then every assumption is listed', () => {
    const catalog = ukCatalog();

    const listed = filterModelAssumptions(catalog, '  ').map((entry) => entry.path);

    expect(listed.sort()).toEqual(
      [UK_OBR_LABOUR_SUPPLY, UK_INCOME_ELASTICITY, UK_MARGINAL_RATE_DELTA].sort()
    );
  });
});

describe('isDynamicParameter', () => {
  test('given a parameter from the dynamics category then it is dynamic', () => {
    expect(isDynamicParameter(usCatalog(), US_INCOME_ELASTICITY)).toBe(true);
  });

  test('given a policy parameter then it is not dynamic', () => {
    expect(isDynamicParameter(usCatalog(), STANDARD_DEDUCTION_SINGLE)).toBe(false);
  });

  test('given a folder of the category then it is not a dynamic parameter', () => {
    expect(isDynamicParameter(usCatalog(), 'gov.simulation.labor_supply_responses')).toBe(false);
  });
});

describe('dynamicParameterName', () => {
  test('given a US gov.simulation parameter then its name starts below the top folder', () => {
    expect(dynamicParameterName(usCatalog(), US_INCOME_ELASTICITY)).toBe(
      'Labor supply responses → Elasticities → Income elasticity of labor supply'
    );
  });

  test('given a US top-level simulation parameter then its name starts below the top folder', () => {
    expect(dynamicParameterName(usCatalog(), US_MARGINAL_RATE_DELTA)).toBe(
      'Marginal tax rate earnings increase'
    );
  });

  test('given a UK gov.dynamic parameter then its name is its own label', () => {
    expect(dynamicParameterName(ukCatalog(), UK_OBR_LABOUR_SUPPLY)).toBe(
      'Follow OBR labour supply response assumptions'
    );
  });

  test('given a path the category does not have then its name is the path', () => {
    expect(dynamicParameterName(usCatalog(), 'gov.simulation.unknown')).toBe(
      'gov.simulation.unknown'
    );
  });
});
