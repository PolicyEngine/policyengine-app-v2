import { useState } from 'react';
import { readsV2Report, type FlagshipReportRecord } from '@/api/flagshipReportStore';
import { runsCurrentLawAlone } from '@/api/v2Reports';
import { useV2SavedReports } from '@/hooks/useV2Reports';

/** Which saved report this is, and what it shows: its v2 report, at which run. */
const shownKeyOf = ({ id, reportId, reportRunId }: FlagshipReportRecord) =>
  [id, reportId, reportRunId].join('/');

/**
 * The person's reports that name no saved reform, which Your library lists
 * under "Current law": household reports of current law alone, and reports
 * whose reform isn't saved, because it was deleted or because the report was
 * run straight from a tracked bill. A society-wide report of current law alone
 * isn't offered yet, so it is left out. Only a report's v2 report says what
 * it ran, so each is read while the library is open (`libraryOpen`). One
 * that couldn't be read, or that only API v1 holds, stays.
 *
 * `reports` are those listed when every read last had an answer: none before
 * the first time, so their count doesn't grow on screen as reads finish. A
 * report that arrives later joins them once it is read, and a listed one that
 * now shows another v2 report stays as it was until that one is read.
 * `waiting` says a read is still to answer.
 */
export function useReportsWithoutReform(
  countryId: string,
  savedReports: FlagshipReportRecord[] | undefined,
  libraryOpen: boolean
) {
  const namingNoReform = (savedReports ?? []).filter(
    (report) => !report.reformId && !report.archived
  );
  const { reportOf, allRead } = useV2SavedReports(
    countryId,
    libraryOpen ? namingNoReform.filter((report) => readsV2Report(report)) : []
  );
  const isListed = (report: FlagshipReportRecord) => {
    const v2Report = readsV2Report(report) ? reportOf(report) : undefined;
    return !v2Report || v2Report.kind === 'household' || !runsCurrentLawAlone(v2Report);
  };
  const [lastListed, setLastListed] = useState<FlagshipReportRecord[]>([]);
  if (libraryOpen && savedReports && allRead) {
    const nowListed = namingNoReform.filter(isListed);
    // Set while rendering, so the list before this answer is never drawn.
    if (nowListed.map(shownKeyOf).join() !== lastListed.map(shownKeyOf).join()) {
      setLastListed(nowListed);
    }
  }
  return {
    reports: namingNoReform.flatMap((report) => {
      const listed = lastListed.find(({ id }) => id === report.id);
      // Only its v2 report decides whether it is listed, not that report's run.
      return listed ? [listed.reportId === report.reportId ? report : listed] : [];
    }),
    waiting: !allRead,
  };
}
