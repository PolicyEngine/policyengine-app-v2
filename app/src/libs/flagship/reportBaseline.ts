import type {
  FlagshipReportMeta,
  RunReportBaseline,
  RunReportProvision,
} from '@/libs/flagship/runReport';
import type { Policy } from '@/types/ingredients/Policy';

/** The name of a comparison whose record and policy name none. */
const UNNAMED_BASELINE_LABEL = 'Custom baseline policy';

/**
 * What a report's results are compared with, by name: null for current
 * law. The run's own record names it; a shared link, which has no
 * record, reads the name of the baseline policy when it changes anything.
 * Reports run before a baseline could be chosen read as current law; one
 * whose record names its baseline with no text does not.
 */
export function reportBaselineLabel(
  meta: Pick<FlagshipReportMeta, 'baseline'> | null | undefined,
  baselinePolicy: Pick<Policy, 'label' | 'parameters'> | undefined
): string | null {
  if (meta?.baseline) {
    return meta.baseline.label || baselinePolicy?.label || UNNAMED_BASELINE_LABEL;
  }
  return baselinePolicy?.parameters?.length ? baselinePolicy.label || UNNAMED_BASELINE_LABEL : null;
}

/** What a report compares with when its baseline policy could not be loaded. */
export const UNKNOWN_BASELINE_LABEL = 'a baseline policy that could not be loaded';

/**
 * Whether what the report's baseline policy sets has been read. Current
 * law, which sets nothing, is always 'ready'. Until another policy is, a
 * new run could compare with a parameter the model no longer has, whether
 * or not the run's record names the comparison.
 */
export type ReportBaselineStatus = 'loading' | 'error' | 'ready';

export function reportBaselineStatus(
  baselinePolicyId: string | undefined,
  {
    currentLawId,
    baselinePolicy,
    failedPolicyIds,
  }: {
    currentLawId: number | string;
    baselinePolicy: Pick<Policy, 'id'> | undefined;
    failedPolicyIds: string[];
  }
): ReportBaselineStatus {
  if (!baselinePolicyId || baselinePolicyId === String(currentLawId) || baselinePolicy) {
    return 'ready';
  }
  return failedPolicyIds.includes(baselinePolicyId) ? 'error' : 'loading';
}

/**
 * Whether what the report compares with is unknown: no record of the
 * run's baseline (a shared link), and a baseline policy that failed to
 * load. Read as current law, the report would claim a comparison that it
 * cannot show.
 */
export function reportBaselineUnknown(
  meta: Pick<FlagshipReportMeta, 'baseline'> | null | undefined,
  baselineStatus: ReportBaselineStatus
): boolean {
  return !meta?.baseline && baselineStatus === 'error';
}

/** What the page says is missing when the baseline policy failed to load. */
export function baselineLoadErrorDescription(baselineUnknown: boolean): string {
  return baselineUnknown
    ? 'The results compare with it, but its name and values are missing.'
    : 'The results compare with it, but its values are missing.';
}

/**
 * What a new run from this report compares with: the same baseline
 * policy when it is not current law, so an adjusted report keeps its
 * comparison. Current law when unset.
 */
export function reportRunBaseline(
  meta: Pick<FlagshipReportMeta, 'baseline'> | null | undefined,
  baselinePolicyId: string | undefined,
  baselineLabel: string | null
): RunReportBaseline | undefined {
  if (!baselineLabel || !baselinePolicyId || !Number.isFinite(Number(baselinePolicyId))) {
    return undefined;
  }
  return {
    reformId: meta?.baseline?.reformId ?? null,
    label: baselineLabel,
    policyId: Number(baselinePolicyId),
  };
}

/** A baseline that names a policy other than current law, or none. */
export function customBaseline(
  baseline: RunReportBaseline | undefined,
  currentLawId: number
): RunReportBaseline | undefined {
  if (!baseline) {
    return undefined;
  }
  if (baseline.policyId !== undefined) {
    return baseline.policyId === currentLawId ? undefined : baseline;
  }
  return baseline.parameters && baseline.parameters.length > 0 ? baseline : undefined;
}

/** A saved reform's parameters as the provisions its baseline policy is made from. */
export function baselineProvisions(
  baseline: Pick<RunReportBaseline, 'parameters'>
): Array<Pick<RunReportProvision, 'path' | 'value' | 'intervals'>> {
  return (baseline.parameters ?? []).map((parameter) => ({
    path: parameter.name,
    value: parameter.values[0]?.value,
    intervals: parameter.values,
  }));
}
