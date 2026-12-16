import { getParamDefinitionDate } from '@/constants';
import { Policy } from '@/types/ingredients/Policy';
import { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import { ValueIntervalCollection } from '@/types/subIngredients/valueInterval';
import { formatNameList, isNameList } from './parameterValues';

export { determinePolicyColumns } from './policyComparison';
export type { PolicyColumn } from './policyComparison';

/**
 * Extract baseline and reform policies from a policies array
 * Assumes policies array is [baseline, reform] for both economy and household reports
 */
export function extractPoliciesFromArray(policies: Policy[]): {
  baseline: Policy | undefined;
  reform: Policy | undefined;
} {
  return {
    baseline: policies[0],
    reform: policies[1],
  };
}

/**
 * Collect all unique parameter names across all policies and return sorted
 */
export function collectUniqueParameterNames(policies: Policy[]): string[] {
  const allParamNames = new Set<string>();
  policies.forEach((policy) => {
    policy.parameters?.forEach((param) => allParamNames.add(param.name));
  });
  return Array.from(allParamNames).sort();
}

/**
 * Get a formatted parameter value from a policy at a specific date
 * Returns em dash if parameter not found or no values
 * @param policy - The policy to query
 * @param paramName - The parameter name
 * @param parameters - Parameter metadata collection
 * @param date - ISO date string (YYYY-MM-DD) to query, defaults to current year via getParamDefinitionDate()
 * @param formatList - How a list of names reads, such as by its labels; its codes without it
 */
export function getParameterValueFromPolicy(
  policy: Policy | undefined,
  paramName: string,
  parameters: Record<string, ParameterMetadata>,
  date: string = getParamDefinitionDate(),
  formatList?: ListFormatter
): string {
  if (!policy) {
    return '—';
  }

  const param = policy.parameters?.find((p) => p.name === paramName);
  if (!param || !param.values || param.values.length === 0) {
    return '—';
  }

  // Use ValueIntervalCollection to get value at specific date
  const intervalCollection = new ValueIntervalCollection(param.values);
  const value = intervalCollection.getValueAtDate(date);

  if (value === undefined) {
    return '—';
  }

  const metadata = parameters[paramName];
  const unit = metadata?.unit || '';

  return formatList && isNameList(value)
    ? formatList(paramName, value)
    : formatParameterValue(value, unit);
}

/** How a list of names reads in a table: the parameter's path, and the list. */
export type ListFormatter = (paramName: string, list: string[]) => string;

/**
 * Format a parameter value with appropriate unit formatting
 * Always uses 1 decimal place for consistency across all columns
 */
export function formatParameterValue(value: any, unit?: string | null): string {
  if (typeof value === 'number') {
    const DECIMAL_PRECISION = 1;

    if (unit === '/1') {
      const percentValue = value * 100;
      return `${percentValue.toFixed(DECIMAL_PRECISION)}%`;
    }
    if (unit === 'currency-USD') {
      return value.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: DECIMAL_PRECISION,
        maximumFractionDigits: DECIMAL_PRECISION,
      });
    }
    if (unit === 'currency-GBP') {
      return value.toLocaleString('en-GB', {
        style: 'currency',
        currency: 'GBP',
        minimumFractionDigits: DECIMAL_PRECISION,
        maximumFractionDigits: DECIMAL_PRECISION,
      });
    }
    return value.toLocaleString('en-US', {
      minimumFractionDigits: DECIMAL_PRECISION,
      maximumFractionDigits: DECIMAL_PRECISION,
    });
  }
  if (isNameList(value)) {
    return formatNameList(value);
  }
  return String(value);
}

/**
 * Gets the current law parameter value for a given parameter on a specific date
 * @param paramName - The parameter identifier (e.g., "gov.hmrc.income_tax.rates.uk[0].rate")
 * @param parameters - The parameter metadata collection
 * @param date - ISO date string (YYYY-MM-DD) to query, defaults to current year via getParamDefinitionDate()
 * @param formatList - How a list of names reads, such as by its labels; its codes without it
 * @returns Formatted string value or '—' if not found
 */
export function getCurrentLawParameterValue(
  paramName: string,
  parameters: Record<string, ParameterMetadata>,
  date: string = getParamDefinitionDate(),
  formatList?: ListFormatter
): string {
  const metadata = parameters[paramName];

  // If parameter doesn't exist in metadata, return dash
  if (!metadata) {
    return '—';
  }

  // If no values defined, return dash
  if (!metadata.values) {
    return '—';
  }

  // Create ValueIntervalCollection from the values list
  const intervalCollection = new ValueIntervalCollection(metadata.values);

  // Use getValueAtDate to find the value at the target date
  const value = intervalCollection.getValueAtDate(date);

  // If no matching value found, return dash
  if (value === undefined) {
    return '—';
  }

  // Format the value using existing formatter
  const unit = metadata.unit || '';
  return formatList && isNameList(value)
    ? formatList(paramName, value)
    : formatParameterValue(value, unit);
}

/**
 * Checks if any policy in the list is the current law policy
 * @param policies - Array of policies to check
 * @param currentLawId - The ID that represents current law (from metadata)
 * @returns True if any policy matches current law ID
 */
export function hasCurrentLawPolicy(policies: Policy[], currentLawId: number): boolean {
  // Convert numeric current law ID to string for comparison with policy IDs (which are strings)
  const currentLawIdString = String(currentLawId);
  return policies.some((policy) => policy.id === currentLawIdString);
}

/**
 * Calculate column widths for table layout
 * Label column gets 45%, remaining width split among value columns
 */
export function calculateColumnWidths(numValueColumns: number): {
  labelColumnWidth: number;
  valueColumnWidth: number;
} {
  const labelColumnWidth = 45;
  const valueColumnWidth = (100 - labelColumnWidth) / numValueColumns;
  return { labelColumnWidth, valueColumnWidth };
}
