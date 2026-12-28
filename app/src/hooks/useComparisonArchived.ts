import { useQuery } from '@tanstack/react-query';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useReformStore, useV3SavedWork } from '@/hooks/useFlagshipStores';

/**
 * Whether the saved reform a report is compared with was archived since:
 * the report keeps the comparison, and its cover says so (Anthony,
 * 2026-12-28). Only the reform's owner can read that. For any other reader,
 * a report that names no saved reform, or a reform that can't be read, it
 * is false. Read again when the reader's saved reforms change.
 */
export function useComparisonArchived(reformId: string | null | undefined): boolean {
  const countryId = useCurrentCountry();
  const reformStore = useReformStore();
  const { scope } = useV3SavedWork();
  const { data: archived } = useQuery({
    queryKey: ['reforms', scope, countryId, reformId, 'archived'],
    queryFn: () => reformStore.isArchived(reformId!),
    enabled: !!reformId,
  });
  return !!archived;
}
