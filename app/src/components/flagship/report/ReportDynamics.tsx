/** The dynamics a report ran with: each value each side set, beside its default. */
export default function ReportDynamics(_properties: {
  countryId: string;
  /** The report's year: each value is the one in force in it. */
  year: string;
  baselineDynamicId?: string | null;
  /** Left out for a report that runs no reform, which has no "Reform" column. */
  reformDynamicId?: string | null;
}) {
  return null;
}
