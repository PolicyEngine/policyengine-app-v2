/**
 * The words of every button that makes another report: in Modify reform,
 * in Build, and on a saved reform or tracked bill that has no report. While
 * the report is being made it says so. In Build, a draft on a household
 * that changes nothing makes a report of current law alone, and the words
 * say that.
 */
export function createReportLabel(working: boolean, currentLawAlone = false): string {
  const report = currentLawAlone ? 'current-law report' : 'new report';
  return working ? `Creating ${report}…` : `Create ${report}`;
}
