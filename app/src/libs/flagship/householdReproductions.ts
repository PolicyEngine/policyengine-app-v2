import type { V2ReportSideValues } from '@/hooks/useV2ReportSideValues';
import type {
  FlagshipHouseholdRun,
  HouseholdCalculationProvenance,
} from '@/libs/flagship/householdRun';
import type { Household } from '@/models/Household';
import type { HouseholdReproduction } from '@/utils/reproducibilityCode';

/** A calculation's model versions, from its .py bundle, else its SPM receipt. */
function versionsOf(provenance: HouseholdCalculationProvenance, countryId: string) {
  const bundle = provenance.policyengineBundle;
  // Older runs carry only the two versions already represented below.
  const hasRelease =
    bundle &&
    Object.keys(bundle).some((key) => key !== 'policyengine_version' && key !== 'model_version');
  return {
    ...(hasRelease ? { policyengineBundle: bundle } : {}),
    policyengineVersion:
      provenance.policyengineBundle?.policyengine_version ??
      provenance.spmProvenance?.runtime_versions?.policyengine ??
      null,
    modelVersion:
      provenance.policyengineBundle?.model_version ??
      provenance.spmProvenance?.runtime_versions?.[`policyengine-${countryId}`] ??
      null,
  };
}

/**
 * The Python code blocks of an API v2 household report's run: one for the
 * baseline and, when the report has a reform, one for the reform. Each has
 * the household the run calculated, its side's SPM settings and receipt and
 * the versions the run recorded (`run.provenance`), the order the stored
 * household lists its people in (`personOrder`), which is the order the
 * simulation service took them in, and, once the side values are read
 * (`useV2ReportSideValues`), its side's policy and dynamic. Until then, or
 * when they could not be read, its policy is null, so the block gives its
 * reason in place of code.
 */
export function householdReproductions({
  countryId,
  run,
  household,
  sides,
  hasReform,
  personOrder,
}: {
  countryId: string;
  run: FlagshipHouseholdRun;
  household: Household;
  sides: V2ReportSideValues;
  hasReform: boolean;
  personOrder: readonly string[];
}): HouseholdReproduction[] {
  const roles: HouseholdReproduction['role'][] = hasReform ? ['baseline', 'reform'] : ['baseline'];
  return roles.map((role) => {
    const provenance = run.provenance[role];
    const values = sides.status === 'ready' ? sides[role] : null;
    return {
      role,
      household,
      policy: values ? values.policy : null,
      ...(values ? { dynamic: values.dynamic } : {}),
      ...(provenance.spmConfig ? { spmConfig: provenance.spmConfig } : {}),
      ...(provenance.spmProvenance ? { spmProvenance: provenance.spmProvenance } : {}),
      ...versionsOf(provenance, countryId),
      personOrder,
    };
  });
}
