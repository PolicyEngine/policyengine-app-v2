import { reportLink, type FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { CountryId } from '@/libs/countries';
import {
  getDraftReform,
  loadProvisionsIntoDraft,
  type DraftHouseholdChoice,
  type DraftProvision,
  type DraftSavedDynamic,
} from '@/libs/draftReform';
import { copyHouseholdToYear } from '@/libs/flagship/copyHouseholdToYear';
import { isUntitledReport } from '@/libs/flagship/draftLabels';
import type { ReportBaselineStatus } from '@/libs/flagship/reportBaseline';
import {
  provisionParameters,
  type RunReportBaseline,
  type RunReportProvision,
} from '@/libs/flagship/runReport';
import { Household, type HouseholdModelData } from '@/models/Household';
import { wouldStoreSameContent } from '@/models/household/v2DocumentCodec';
import type { Reform } from '@/types/ingredients/Reform';

/**
 * The reader's own saved report as a change of it finds it, from its
 * Modify reform panel or as Build opened it (useRecomputeReport).
 */
export interface ReportToChange {
  /** The record's ID: the user-report association, or this browser's record. */
  id: string;
  /** The ID in the report's link (see reportLink). */
  link: string;
  name: string;
  /** The saved reform it was run from; null when it names none. */
  reformId: string | null;
  /**
   * Its record holds that reform as the one it is compared with, as a
   * household report of one policy is stored: a change files the report
   * under the reform.
   */
  reformStoredAsComparison?: true;
  /** The state or congressional district it ran on; the whole country when unset. */
  region?: string;
  /** The household it ran on, for a household report, in place of a place. */
  household?: HouseholdModelData;
  /** The reform's changes as the report ran them, which its saved reform may no longer hold. */
  parameters: Reform['parameters'];
}

/** A report's own changes, as its page reads them from its policy. */
type ReportProvisions = Array<Pick<RunReportProvision, 'path' | 'value' | 'intervals'>>;

/**
 * The saved reform a report ran: its record's, or, for a household report
 * of one policy, the one its record holds as its comparison.
 */
const recordReformId = (record: FlagshipReportRecord, onePolicy: boolean): string | null =>
  (onePolicy ? record.baselineReformId : record.reformId) ?? null;

/** The reader's own record of a report, under the name its page shows. */
export function reportToChange(
  record: FlagshipReportRecord,
  {
    name,
    region,
    household,
    provisions,
    onePolicy = false,
  }: {
    name: string;
    region: string | undefined;
    household?: HouseholdModelData;
    provisions: ReportProvisions;
    /** The report runs one policy alone (see ReportForBuild). */
    onePolicy?: boolean;
  }
): ReportToChange {
  return {
    id: record.id,
    link: reportLink(record),
    name,
    reformId: recordReformId(record, onePolicy),
    ...(onePolicy && { reformStoredAsComparison: true }),
    ...(region && { region }),
    ...(household && { household }),
    parameters: provisionParameters(provisions),
  };
}

/**
 * Whether two household choices are of the same household, whatever its ID,
 * name and year: a change of the draft's year copies its household into it.
 */
function isSameHousehold(first?: HouseholdModelData, second?: HouseholdModelData): boolean {
  if (!first || !second) {
    return !first && !second;
  }
  const other = Household.fromAppInput(second);
  let household = Household.fromAppInput(first);
  if (household.year !== other.year) {
    try {
      household = copyHouseholdToYear(household, String(other.year));
    } catch {
      // One that can't be copied into the year isn't the one that is of it.
      return false;
    }
  }
  return wouldStoreSameContent(household, other);
}

/** Whether a draft runs on another population than the report did: another place, or another household. */
export function populationDiffers(
  report: Pick<ReportToChange, 'region' | 'household'>,
  runsOn: Pick<ReportToChange, 'region' | 'household'>
): boolean {
  return report.region !== runsOn.region || !isSameHousehold(report.household, runsOn.household);
}

/** A report as its page opens it in Build. */
export interface ReportForBuild {
  countryId: CountryId;
  /** The name its page shows. */
  title: string;
  /** The first year it covers; the current year when unknown. */
  year?: number;
  /** The state or congressional district it ran on; the whole country when unset. */
  region?: string;
  /** The household it ran on, for a household report, in place of a place. */
  household?: DraftHouseholdChoice;
  /** Its budget window's length in years; one year when unset. */
  windowYears?: number;
  /** The reform's changes as the report ran them. */
  provisions: DraftProvision[];
  /**
   * A household report without a reform, which runs one policy alone:
   * `provisions` are that policy's, and Build gets it as the reform.
   */
  onePolicy?: boolean;
  /** What the report is compared with; current law when unset. */
  baseline?: RunReportBaseline;
  /** What that comparison changes, against current law. */
  baselineProvisions?: ReportProvisions;
  /** Whether the policy it is compared with is read (see ownRecord). */
  baselineStatus: ReportBaselineStatus;
  /**
   * The reader's own record of the report, which Build can then update, as
   * it can the saved reform it was run from; none for anyone else's. While
   * its comparison isn't read, the draft lacks that comparison, and Build
   * would compare the report with something else: the draft then names
   * neither, and Build saves its changes as a new reform and a new report.
   */
  ownRecord: FlagshipReportRecord | null | undefined;
  /** Whether a parameter is a dynamic parameter (see loadProvisionsIntoDraft). */
  isDynamic?: (path: string) => boolean;
}

/** What the draft starts with, where Modify reform has changed it. */
export interface ReportDraftStart {
  editComparison?: boolean;
  /** The draft's name; an untitled one is left for Build to name. */
  name: string | undefined;
  dynamics?: DraftProvision[];
  savedDynamic?: DraftSavedDynamic;
  /** The settings as the panel has them; the report's own when unset. */
  changed?: { provisions: DraftProvision[]; region: string | undefined; windowYears: number };
}

// A one-time request for Build, never persisted with the draft.
let comparisonRequestedFor: number | undefined;

export function takeComparisonRequest(startedAt: number): boolean {
  const requested = comparisonRequestedFor === startedAt;
  comparisonRequestedFor = undefined;
  return requested;
}

/**
 * Opens a report in Build: its changes, year, population, years of budget,
 * comparison and dynamics as the draft, and with it the reader's own
 * record. The report pages' ways to Build are this one function: Edit in
 * Build in Modify reform, with what was changed there, after a failed
 * calculation, and on a household report's cover, with its household.
 */
export function loadReportIntoDraft(
  report: ReportForBuild,
  { name, dynamics, savedDynamic, changed, editComparison }: ReportDraftStart
): void {
  const { countryId, title, region, provisions, onePolicy = false, baseline } = report;
  const ownRecord = report.baselineStatus === 'ready' ? report.ownRecord : null;
  const settings = changed ?? report;
  const comparisonParameters = provisionParameters(report.baselineProvisions ?? []);
  loadProvisionsIntoDraft(countryId, settings.provisions, {
    label: name && !isUntitledReport(name, provisions.length > 0) ? name : '',
    year: report.year,
    region: settings.region,
    household: report.household,
    windowYears: settings.windowYears,
    reformId: ownRecord && recordReformId(ownRecord, onePolicy),
    report:
      ownRecord &&
      reportToChange(ownRecord, {
        name: title,
        region,
        household: report.household?.household,
        provisions,
        onePolicy,
      }),
    baselineReformId: baseline?.reformId,
    // Without its values it can't be checked against the model or the draft.
    ...(baseline &&
      comparisonParameters.length > 0 && {
        comparison: { ...baseline, parameters: comparisonParameters },
      }),
    dynamics,
    savedDynamic,
    isDynamic: report.isDynamic,
  });
  comparisonRequestedFor = editComparison ? getDraftReform()?.startedAt : undefined;
}
