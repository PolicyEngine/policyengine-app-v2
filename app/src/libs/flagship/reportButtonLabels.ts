/**
 * The words of every button that makes another report: in Modify reform,
 * in Build, and on a saved reform or tracked bill that has no report. While
 * the report is being made it says so. A run of current law alone, from a
 * saved household's page or a new household's, says that.
 */
export function createReportLabel(working: boolean, currentLawAlone = false): string {
  const report = currentLawAlone ? 'current-law report' : 'new report';
  return working ? `Creating ${report}…` : `Create ${report}`;
}
