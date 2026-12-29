import { useState } from 'react';
import { readsV2Report, type FlagshipReportRecord } from '@/api/flagshipReportStore';
import { runsCurrentLawAlone } from '@/api/v2Reports';
import { useV2SavedReports } from '@/hooks/useV2Reports';

/**
 * A saved report and the v2 report it shows, which decides whether it is
 * listed. A new run of the same report changes nothing about that.
 */
const listedKeyOf = (report: FlagshipReportRecord) => `${report.id}/${report.reportId ?? ''}`;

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
 * report that arrives later joins them once it is read. `waiting` says
 * a read is still to answer.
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
  const [listedKeys, setListedKeys] = useState<string[]>([]);
  if (libraryOpen && savedReports && allRead) {
    const readKeys = namingNoReform.filter(isListed).map(listedKeyOf);
    // Set while rendering, so the list before this answer is never drawn.
    if (readKeys.join() !== listedKeys.join()) {
      setListedKeys(readKeys);
    }
  }
  return {
    reports: namingNoReform.filter((report) => listedKeys.includes(listedKeyOf(report))),
    waiting: !allRead,
  };
}
