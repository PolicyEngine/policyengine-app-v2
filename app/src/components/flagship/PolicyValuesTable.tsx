import type { BillChange } from '@/api/billFeed';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import type { Policy } from '@/types/ingredients/Policy';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { Parameter } from '@/types/subIngredients/parameter';

/** One policy's values: a column of the table, under its heading. */
export interface PolicyValuesColumn {
  heading: string;
  parameters: Parameter[];
}

/** Whether the parameters' names, units and current law have loaded. */
export type PolicyValuesStatus = 'ready' | 'loading' | 'error';

/** Not built yet: the tests that describe it come first. */
export function provisionsColumn(
  _provisions: ReadonlyArray<Pick<RunReportProvision, 'path' | 'value' | 'intervals'>>,
  heading: string
): PolicyValuesColumn {
  return { heading, parameters: [] };
}

/** Not built yet: the tests that describe it come first. */
export function reportPolicyColumns(_report: {
  baselinePolicyId: string;
  reformPolicyId: string | null;
  currentLawPolicyId: string;
  policies: Array<Pick<Policy, 'id' | 'parameters'>>;
}): PolicyValuesColumn[] {
  return [];
}

/** Not built yet: the tests that describe it come first. */
export default function PolicyValuesTable(_props: {
  columns: PolicyValuesColumn[];
  parameters?: ParameterMetadataCollection;
  currentLawHeading?: string;
  year?: string | number;
  recorded?: RunReportProvision[];
  priorLawBaseline?: boolean;
  billChanges?: BillChange[];
  status?: PolicyValuesStatus;
  onRetry?: () => unknown;
  emptyText?: string;
  title?: string;
}) {
  return null;
}
