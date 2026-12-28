import type { QueryClient } from '@tanstack/react-query';
import type { PublicApiClient } from '@/api/publicApi/client';
import type { OwnedReportHousehold } from '@/api/reportHouseholdStore';
import {
  RerunNamedRunError,
  rerunV2HouseholdReport,
  rerunV2Report,
  type V2PackageVersions,
} from '@/api/v2ReportRuns';
import type { V2ReportItem } from '@/api/v2Reports';
import { v2ReportQueryKeys } from '@/hooks/useV2Reports';
import { householdTabVariables } from '@/libs/flagship/householdTabVariables';
import type { MetadataState } from '@/types/metadata';

/**
 * A household report linked to an economy report (a household on its
 * Household tab), which the report's re-run runs again with it.
 */
export interface LinkedHouseholdReport {
  reportId: string;
  /** The variables its new run calculates (none listed: every variable). */
  variables: readonly string[];
}

/** The runs a re-run's requests were answered with. */
export interface StartedV2Rerun {
  /** Each report's new run, by report ID. */
  runs: Record<string, string>;
  /** When they started (epoch ms). */
  startedAt: number;
  /** The versions they calculate on; unknown when no answer gave them. */
  versions: V2PackageVersions | undefined;
}

/** When a run started, for the progress clock: a joined run's own start, not the request's. */
export function runStart(run: { started_at: string | null; created_at: string } | null): number {
  const started = Date.parse(run?.started_at ?? run?.created_at ?? '');
  return Number.isFinite(started) ? started : Date.now();
}

/**
 * Asks API v2 to run each of these reports again, together: those with an
 * entry in `variablesByReport` are household reports, the others economy
 * reports or budget windows. Each request ends on a new run, or joins the
 * one already on the current versions. Each answer is put where a page
 * reads the report at that run. Fails when a request is refused without
 * naming a run; some may have started runs before that.
 *
 * A report page's re-run (useV2PageRerun) and the library's (useV2LibraryRerun)
 * start this way.
 */
export async function startV2Rerun({
  countryId,
  reportIds,
  variablesByReport,
  force,
  client,
  queryClient,
}: {
  countryId: string;
  reportIds: readonly string[];
  variablesByReport: Readonly<Record<string, readonly string[]>>;
  force: boolean;
  client: PublicApiClient;
  queryClient: QueryClient;
}): Promise<StartedV2Rerun> {
  const settled = await Promise.allSettled(
    reportIds.map((reportId): Promise<V2ReportItem> => {
      const variables = variablesByReport[reportId];
      return variables
        ? rerunV2HouseholdReport(countryId, reportId, { force, variables }, client)
        : rerunV2Report(countryId, reportId, { force }, client);
    })
  );
  // A refusal that names no run fails the re-run; one that names a
  // run (under way, or started but not answered) is followed.
  const refusal = settled.find(
    (outcome): outcome is PromiseRejectedResult =>
      outcome.status === 'rejected' && !(outcome.reason instanceof RerunNamedRunError)
  );
  if (refusal) {
    throw refusal.reason;
  }
  const runs: Record<string, string> = {};
  let firstAnswer: V2ReportItem | undefined;
  settled.forEach((outcome, index) => {
    const reportId = reportIds[index];
    if (outcome.status === 'rejected') {
      runs[reportId] = (outcome.reason as RerunNamedRunError).runId;
      return;
    }
    const answer = outcome.value;
    if (!answer.run) {
      throw new Error('API v2 answered the re-run without naming its run.');
    }
    runs[reportId] = answer.run.id;
    firstAnswer = firstAnswer ?? answer;
    // The answer is the report read by its new run, under the key the
    // page reads it by once it switches: no need to read it again.
    queryClient.setQueryData(v2ReportQueryKeys.report(countryId, reportId, answer.run.id), answer);
  });
  return {
    runs,
    startedAt: firstAnswer ? runStart(firstAnswer.run) : Date.now(),
    versions: firstAnswer?.current_versions,
  };
}

/**
 * The household reports of a saved report's households, for its re-run:
 * each new run calculates what the Household tab reads, in the household's
 * year; with the model's variables not loaded yet, it calculates every
 * variable. Households sharing a household report run it once.
 */
export function linkedHouseholdReports(
  countryId: string,
  households: readonly OwnedReportHousehold[],
  metadata: MetadataState
): LinkedHouseholdReport[] {
  const variablesByReport = new Map<string, readonly string[]>();
  for (const household of households) {
    if (!variablesByReport.has(household.reportId)) {
      variablesByReport.set(
        household.reportId,
        householdTabVariables(countryId, String(household.year), metadata)
      );
    }
  }
  return [...variablesByReport].map(([reportId, variables]) => ({ reportId, variables }));
}
