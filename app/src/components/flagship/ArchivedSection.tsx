import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { CountryId } from '@/libs/countries';
import type { Reform } from '@/types/ingredients/Reform';

/** Stub: lists nothing yet. */
export default function ArchivedSection(_props: {
  countryId: CountryId;
  query: string;
  reforms: Reform[];
  reportsFor: (reformId: string) => FlagshipReportRecord[];
  reformName: (reformId: string) => string | null | undefined;
  onOpenReform: (reform: Reform) => void;
  onBringBackReform: (reform: Reform) => void;
  pendingReformId: string | null | undefined;
  failedReformId: string | null | undefined;
  withDynamics: boolean;
}) {
  return null;
}
