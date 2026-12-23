import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { ArchiveReport } from '@/hooks/useArchiveReport';
import type { CountryId } from '@/libs/countries';

/** Stub: lists nothing yet. */
export default function ArchivedSection(_props: {
  countryId: CountryId;
  query: string;
  reports: FlagshipReportRecord[];
  reformName: (reformId: string) => string | null | undefined;
  archive: ArchiveReport;
}) {
  return null;
}
