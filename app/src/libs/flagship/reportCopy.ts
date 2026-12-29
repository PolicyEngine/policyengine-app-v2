import type {
  FlagshipReportRecord,
  FlagshipReportStore,
  NewFlagshipReport,
} from '@/api/flagshipReportStore';
import type { ReformStore } from '@/api/reformStore';
import { isAccountId } from '@/api/v2Associations';
import type { SharedReport } from '@/hooks/useFlagshipStores';
import type { CountryId } from '@/libs/countries';
import { UNTITLED_REFORM } from '@/libs/flagship/draftLabels';
import { findMatchingReform, type IndexedValuesSource } from '@/libs/flagship/reformMatch';
import type { Policy } from '@/types/ingredients/Policy';
import type { Reform, ReformProvenance } from '@/types/ingredients/Reform';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { Parameter } from '@/types/subIngredients/parameter';

/**
 * A reader's copy of a report someone shared ("Save to my reports"): a new
 * user-report association of the reader's, with its own ID, naming the
 * same report and run as the shared one. Like a run from Build, it links
 * to user-policy associations of the reader's own for the reform and for a
 * baseline that isn't current law, so Your reforms lists the copy under its
 * reform; the shared read leaves out the owner's.
 */

/** The results a report page shows, which a reader's copy names. */
export interface ReportCopyTarget {
  /** The API v1 report's number, when the page shows an API v1 report. */
  apiReportId: string | null;
  /** The `/v2/reports` record, when the page shows an API v2 report. */
  reportId: string | null;
  /** The run of `reportId` the page shows. */
  reportRunId: string | null;
  /**
   * The budget window's size in years; null for a single year. On the API
   * v1 routes a single year and a budget window from the same year can name
   * the same API v1 report, so a copy must also match this.
   */
  budgetWindowYears: number | null;
}

/** A policy the report ran, which a user-policy association of the reader's names. */
export interface ReportCopyPolicy {
  /** An API v1 policy's number on the API v1 routes, a `/v2/policies` ID on the API v2 routes. */
  policyId: string;
  /**
   * Its parameters, once loaded: a user-policy association of the reader's
   * that sets the same ones is reused, as a run from Build reuses one. Null
   * when they are not known; only one naming the same policy is reused then.
   */
  parameters: Parameter[] | null;
  /** The name a new user-policy association for it gets. */
  label: string;
}

/** What a reader's copy of a shared report is made from, as its page knows it. */
export interface ReportCopySource {
  countryId: CountryId;
  target: ReportCopyTarget;
  /** The owner's user-report association, as the shared read gives it. */
  shared: FlagshipReportRecord;
  /** The reform policy; null when the reform runs current law. */
  reform: ReportCopyPolicy | null;
  /** The baseline policy; null for current law. */
  baseline: ReportCopyPolicy | null;
}

export interface ReportCopyStores {
  reportStore: FlagshipReportStore;
  reformStore: ReformStore;
  /** The parameters loaded, to compare a policy's indexed values with the same by year. */
  currentLaw?: ParameterMetadataCollection | null;
}

export interface SavedReportCopy {
  /** The reader's new user-report association. */
  copy: FlagshipReportRecord;
  /**
   * The reader's user-policy association for the reform, under which Your
   * reforms lists the copy; null when the reform runs current law.
   */
  reform: Reform | null;
}

/** A shared report's policies as its page reads them. */
export interface ReportCopyPolicyIds {
  reformPolicyId: string;
  baselinePolicyId: string;
  /**
   * The ID current law has on the page's routes: the country's current-law
   * policy number on the API v1 routes, `current-law` on the API v2 routes.
   */
  currentLawId: string;
  /** The policies, once loaded; undefined when one failed or is current law. */
  reformPolicy: Policy | undefined;
  baselinePolicy: Policy | undefined;
  /** The page's title for the report, for a shared report with none. */
  title: string;
}

/**
 * The reform and baseline a reader's copy of a shared report names, none
 * for current law, on either routes. A user-policy association the copy
 * creates for the reform is named with the report's title; one for the
 * baseline, with the name its owner gave the baseline.
 */
export function reportCopyPolicies(
  shared: SharedReport,
  {
    reformPolicyId,
    baselinePolicyId,
    currentLawId,
    reformPolicy,
    baselinePolicy,
    title,
  }: ReportCopyPolicyIds
): Pick<ReportCopySource, 'reform' | 'baseline'> {
  return {
    reform:
      reformPolicyId === currentLawId
        ? null
        : {
            policyId: reformPolicyId,
            parameters: reformPolicy?.parameters ?? null,
            label: shared.record.title || title,
          },
    baseline:
      baselinePolicyId === currentLawId
        ? null
        : {
            policyId: baselinePolicyId,
            parameters: baselinePolicy?.parameters ?? null,
            label: shared.baselineReform?.name || baselinePolicy?.label || UNTITLED_REFORM,
          },
  };
}

/** Where a user-policy association a copy creates came from. */
const COPY_PROVENANCE: ReformProvenance = { source: 'manual', ref: 'shared-report' };

/**
 * Whether a user-report association is a copy of the report the page
 * shows (Anthony's decisions of 2026-12-09). On the API v2 routes: one
 * naming the same `/v2/reports` record, whatever its run, since a copy
 * moves to other runs: by itself when its run is out of date, or, for a
 * copy whose owner chooses its current run, when the reader makes another
 * run current. On the API v1 routes: one
 * naming the same API v1 report with a budget window of the same size, as
 * API v1 reuses a base report with the same simulations, year and cache
 * version, so a single year and a budget window from that year can name
 * the same number.
 */
function namesSameReport(record: FlagshipReportRecord, target: ReportCopyTarget): boolean {
  if (target.reportId) {
    return record.reportId === target.reportId;
  }
  return (
    !!target.apiReportId &&
    record.apiReportId === target.apiReportId &&
    windowSize(record.budgetWindowYears) === windowSize(target.budgetWindowYears)
  );
}

/** A budget window's size in years, a single year counting as a 1-year window. */
function windowSize(budgetWindowYears: number | null | undefined): number {
  return budgetWindowYears && budgetWindowYears > 1 ? budgetWindowYears : 1;
}

/**
 * The reader's copy of the report the page shows, among the reader's
 * user-report associations; null when they have none. An archived copy
 * isn't one: app v3 lists it nowhere, so the reader can save the report
 * again, as a new user-report association (API v2 lets a person save more
 * than one naming the same report), and the archived one stays archived.
 */
export function findReportCopy(
  records: FlagshipReportRecord[],
  target: ReportCopyTarget
): FlagshipReportRecord | null {
  return records.find((record) => !record.archived && namesSameReport(record, target)) ?? null;
}

/**
 * The reader's user-policy association to reuse for a policy: one naming
 * the same policy, else one that sets the same parameters. One whose
 * changes could not be loaded is compared by its policy only, and an
 * archived one is never reused, so the copy isn't filed out of sight.
 */
function reusableAssociation(
  reforms: Reform[],
  policy: ReportCopyPolicy,
  source: IndexedValuesSource
): Reform | undefined {
  const saved = reforms.filter((reform) => !!reform.id && !reform.archived);
  const samePolicy = saved.find(
    (reform) => reform.policyId === policy.policyId || reform.v2PolicyId === policy.policyId
  );
  if (samePolicy || !policy.parameters?.length) {
    return samePolicy;
  }
  return findMatchingReform(
    saved.filter((reform) => !reform.parametersUnavailable),
    policy.parameters,
    source
  );
}

/** The reader's user-policy association for a policy: reused, else created naming the policy. */
async function associationFor(
  countryId: CountryId,
  policy: ReportCopyPolicy,
  reforms: Reform[],
  { reformStore, currentLaw }: Pick<ReportCopyStores, 'reformStore' | 'currentLaw'>,
  provenance: ReformProvenance = COPY_PROVENANCE
): Promise<Reform> {
  const reused = reusableAssociation(reforms, policy, { currentLaw, countryId });
  if (reused) {
    return reused;
  }
  return reformStore.create({
    countryId,
    label: policy.label,
    // The policy itself, so no new one is made: a `/v2/policies` ID on
    // the API v2 routes, an API v1 policy's number on the API v1 routes.
    ...(isAccountId(policy.policyId)
      ? { v2PolicyId: policy.policyId }
      : { policyId: policy.policyId }),
    parameters: policy.parameters ?? [],
    baseline: 'current-law',
    provenance,
  });
}

/** Where a saved reform made for a report run from a household report came from. */
const HOUSEHOLD_REPORT_PROVENANCE: ReformProvenance = { source: 'manual', ref: 'household-report' };

/**
 * The saved reform to file a society-wide report under when it is run from
 * a household report: that report's own (`reformId`), unless it names none,
 * as once the reform was deleted, or the person archived it. The library
 * lists a report only under its reform, and no archived one, so the new
 * report then goes under a saved reform that has the same policy (reused,
 * else created), as a copy does. `currentLaw` is the parameters loaded, to
 * compare indexed values with the same by year.
 */
export async function listedReformId(
  countryId: CountryId,
  reformId: string | null,
  policy: ReportCopyPolicy,
  reformStore: ReformStore,
  currentLaw?: ReportCopyStores['currentLaw']
): Promise<string | null> {
  if (reformId && !(await reformStore.isArchived(reformId))) {
    return reformId;
  }
  const reforms = await reformStore.findMine(countryId);
  const listed = await associationFor(
    countryId,
    policy,
    reforms,
    { reformStore, currentLaw },
    HOUSEHOLD_REPORT_PROVENANCE
  );
  return listed.id ?? null;
}

/**
 * Saves the reader's copy of a shared report: their user-policy
 * associations for its reform and its baseline (reused, else created),
 * then a new user-report association naming the same report and run, with
 * the shared report's title, source note, budget window, growth settings
 * and validation pin, and naming the owner's user-report association it
 * is made from. A pin that cannot be saved is left for the copy's
 * page to pin, as it pins any report of its owner's without one.
 */
export async function saveReportCopy(
  source: ReportCopySource,
  { reportStore, reformStore, currentLaw }: ReportCopyStores
): Promise<SavedReportCopy> {
  const { countryId, target, shared } = source;
  const reforms = source.reform || source.baseline ? await reformStore.findMine(countryId) : [];
  const reform = source.reform
    ? await associationFor(countryId, source.reform, reforms, { reformStore, currentLaw })
    : null;
  const baseline = source.baseline
    ? await associationFor(countryId, source.baseline, reforms, { reformStore, currentLaw })
    : null;
  const report: NewFlagshipReport = {
    countryId,
    apiReportId: target.apiReportId,
    reportId: target.reportId,
    reportRunId: target.reportRunId,
    title: shared.title,
    sourceNote: shared.sourceNote,
    reformId: reform?.id ?? null,
    baselineReformId: baseline?.id ?? null,
    budgetWindowYears: shared.budgetWindowYears ?? null,
    ...(shared.growthSettings && { growthSettings: shared.growthSettings }),
    // The owner's user-report association, from which API v2 copies whether
    // the owner chooses the report's runs.
    copiedFrom: shared.id,
  };
  const copy = await reportStore.create(report);
  if (!shared.validation) {
    return { copy, reform };
  }
  try {
    return { copy: await reportStore.saveValidation(copy.id, shared.validation), reform };
  } catch {
    return { copy, reform };
  }
}
