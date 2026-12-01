import { reportLink, type FlagshipReportRecord } from '@/api/flagshipReportStore';
import { parametersFromPolicyJson } from '@/api/reformStore';
import { fetchReportById } from '@/api/report';
import { fetchSimulationById } from '@/api/simulation';
import type { CountryId } from '@/libs/countries';
import { provisionIntervals } from '@/libs/draftReform';
import { ranAgainstReform, UNNAMED_COMPARISON } from '@/libs/flagship/reportComparison';
import { restoreReportInfinities } from '@/libs/flagship/reportProvenance';
import {
  readReportMeta,
  type RunReportBaseline,
  type RunReportProvision,
} from '@/libs/flagship/runReport';
import type { Reform } from '@/types/ingredients/Reform';
import type { V1PolicyContent } from '@/types/metadata/policyMetadata';

function containsNull(value: unknown): boolean {
  return value === null || (typeof value === 'object' && Object.values(value).some(containsNull));
}

/** Check potentially lossy values against the actual reform simulation before a repeat run. */
export async function recoverRerunProvisions(
  countryId: CountryId,
  report: FlagshipReportRecord,
  year: number | undefined,
  readPolicy: (countryId: CountryId, policyId: string) => Promise<V1PolicyContent>,
  provisions: RunReportProvision[] = report.provisions
): Promise<RunReportProvision[]> {
  const nullable = provisions.map((provision) =>
    provisionIntervals(provision).filter(({ value }) => containsNull(value))
  );
  if (!nullable.some((intervals) => intervals.length > 0)) {
    return provisions;
  }

  const { simulation_2_id: reformSimulationId } = await fetchReportById(
    countryId,
    report.apiReportId
  );
  if (reformSimulationId == null) {
    throw new Error('The original reform simulation could not be read');
  }
  const { policy_id: policyId } = await fetchSimulationById(countryId, reformSimulationId);
  if (policyId == null) {
    throw new Error('The original reform policy could not be read');
  }
  const { policy_json: policyJson } = await readPolicy(countryId, String(policyId));
  const policy = { parameters: parametersFromPolicyJson(policyJson) };

  const dated = provisions.map((provision, i) => {
    const periods = nullable[i];
    if (periods.length === 0) {
      return provision;
    }
    if (!provision.intervals) {
      // An old single value began in the then-current year. Use its original dates.
      const actual = policy.parameters.find(({ name }) => name === provision.path)?.values;
      if (actual?.length !== 1 || !actual[0].startDate || !actual[0].endDate) {
        throw new Error('The original reform policy has no single period for the stored value');
      }
      return { ...provision, intervals: [{ ...actual[0], value: provision.value }] };
    }
    const originals = policyJson?.[provision.path] ?? {};
    if (
      periods.some(({ startDate, endDate }) => !Object.hasOwn(originals, `${startDate}.${endDate}`))
    ) {
      throw new Error('The original reform policy is missing a stored period');
    }
    return provision;
  });
  const restored = restoreReportInfinities(
    {
      title: report.title ?? '',
      sourceNote: report.sourceNote ?? '',
      createdAt: report.createdAt,
      provisions: dated,
    },
    policy,
    year?.toString(),
    countryId
  );
  return restored.provisions.map((provision, i) => {
    const original = provisions[i];
    if (dated[i] === original) {
      return provision;
    }
    const period = provision.intervals![0];
    const implicit = nullable[i][0];
    if (period.startDate !== implicit.startDate || period.endDate !== implicit.endDate) {
      return provision;
    }
    return period.value === original.value ? original : { ...original, value: period.value };
  });
}

/** What a report ran with, beyond its reform, to run it again. */
export interface RerunSettings {
  /** The year it simulated; unknown when neither its record nor the API's says. */
  year?: number;
  /** A state or district; absent for the whole country. */
  region?: string;
  windowYears?: number;
  baseline?: RunReportBaseline;
}

export interface RerunSettingsOptions {
  /** This session's saved reform by its ID, to name the reform a report was compared with. */
  savedReform?: (reformId: string) => Reform | undefined;
  /** The current-law policy, to tell a report compared with a reform from one against current law. */
  currentLawPolicyId?: number;
  /**
   * Fail, rather than fall back, when the API's record of the report or
   * its baseline simulation cannot be read or no year is known: a
   * transfer replaces the saved report's run, so it must not guess them.
   */
  requireRun?: boolean;
}

/**
 * The settings a report ran with. Its year (when its record keeps none)
 * and population come from the API's record: the report and its baseline
 * simulation. Its budget window and comparison come from the run's
 * details, which this session keeps under the report's link; otherwise
 * from the report's own record, which keeps its window and the saved
 * reform it was compared with (an account report run elsewhere, or
 * before a reload). That comparison is the baseline policy the report
 * ran, named from the saved reform. A population that cannot be read
 * runs nationwide, as the report would without one; a comparison whose
 * policy cannot be read throws rather than run against current law.
 */
export async function rerunSettings(
  countryId: CountryId,
  report: FlagshipReportRecord,
  { savedReform, currentLawPolicyId, requireRun = false }: RerunSettingsOptions = {}
): Promise<RerunSettings> {
  const meta = readReportMeta(reportLink(report));
  let year = report.year;
  let region: string | undefined;
  let baselinePolicyId: number | undefined;
  try {
    const apiReport = await fetchReportById(countryId, report.apiReportId);
    year = year || apiReport.year || undefined;
    const simulation = await fetchSimulationById(countryId, apiReport.simulation_1_id);
    const population = simulation.population_type === 'geography' ? simulation.population_id : '';
    region = population && population !== countryId ? population : undefined;
    baselinePolicyId = Number(simulation.policy_id) || undefined;
  } catch (error) {
    if (requireRun) {
      throw error;
    }
    region = undefined;
  }
  if (requireRun && !Number(year)) {
    throw new Error('The report’s year could not be read');
  }
  const recordWindow =
    report.budgetWindowYears && report.budgetWindowYears > 1 ? report.budgetWindowYears : undefined;
  return {
    year: Number(year) || undefined,
    region,
    windowYears: meta?.budgetWindow?.windowSize ?? recordWindow,
    baseline: meta?.baseline
      ? {
          reformId: meta.baseline.reformId,
          label: meta.baseline.label,
          policyId: Number(meta.baseline.policyId),
        }
      : savedBaseline(report, baselinePolicyId, savedReform, currentLawPolicyId),
  };
}

/**
 * The saved reform a report's record says it was compared with, as the
 * baseline to run again: the policy the report ran as its baseline, or,
 * when that can't be read, the saved reform's own policy. A record that no
 * longer names one (the reform was deleted, or the report recomputed
 * someone else's) keeps the comparison its baseline policy shows. None for
 * a report compared with current law.
 */
function savedBaseline(
  report: FlagshipReportRecord,
  baselinePolicyId: number | undefined,
  savedReform: RerunSettingsOptions['savedReform'],
  currentLawPolicyId: number | undefined
): RunReportBaseline | undefined {
  if (!report.baselineReformId) {
    return baselinePolicyId && ranAgainstReform(baselinePolicyId, currentLawPolicyId)
      ? { reformId: null, label: UNNAMED_COMPARISON, policyId: baselinePolicyId }
      : undefined;
  }
  const reform = savedReform?.(report.baselineReformId);
  const label = reform?.label || 'Untitled reform';
  // The saved reform's own v1 policy; one saved only as a v2 policy has
  // none, so the run makes one from its parameters, as Build's runs do.
  const policyId = baselinePolicyId ?? (Number(reform?.policyId) || undefined);
  if (policyId) {
    return { reformId: report.baselineReformId, label, policyId };
  }
  if (reform && !reform.parametersUnavailable && reform.parameters.length > 0) {
    return { reformId: report.baselineReformId, label, parameters: reform.parameters };
  }
  throw new Error('The report’s comparison could not be read');
}
