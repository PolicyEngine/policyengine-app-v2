import type { ApiStoreContext } from '@/api/v2Associations';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import type { CountryId } from '@/libs/countries';
import type { RunReportProvision } from '@/libs/flagship/runReport';

export interface SocietyWideReportSectionProps {
  countryId: CountryId;
  /** The owner's account, where the new report and the household's link are saved. */
  account: ApiStoreContext;
  /** The household report's title: the new report's, and a new saved household's name. */
  title: string;
  /** The household report's source note, which the new report keeps. */
  sourceNote: string;
  /** The household report's year. */
  year: number;
  /** The household report's two sides and its stored household, as API v2 answers it. */
  report: Pick<V2HouseholdReportItem, 'baseline_simulation' | 'reform_simulation' | 'household_id'>;
  /** What the reform policy changes; null until it has been read. */
  provisions: RunReportProvision[] | null;
  /** The reform policy, or its parameters, could not be read. */
  provisionsFailed: boolean;
  /** The household report's saved reform (a user-policy association), if any. */
  reformId: string | null;
  /** The saved reform the household report is compared with, if any. */
  baselineReformId: string | null;
  /** The compared reform's name, for the new report's labels. */
  baselineLabel: string;
  /** The variables the new report's Household tab reads (householdTabVariables). */
  variables: readonly string[];
}

/** Placeholder: the society-wide run from a household report (built in the next commit). */
export default function SocietyWideReportSection(_props: SocietyWideReportSectionProps) {
  return null;
}
