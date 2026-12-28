/**
 * The words of every button that makes another report: in Modify reform,
 * in Build, and on a saved reform or tracked bill that has no report. While
 * the report is being made it says so.
 */
export function createReportLabel(working: boolean): string {
  return working ? 'Creating new report…' : 'Create new report';
}
