import { getSavedDynamicStore, type SavedDynamicStore } from '@/api/savedDynamicStore';

/** The query keys saved dynamics are read under. */
export const savedDynamicQueryKeys = {
  all: ['saved-dynamics'] as const,
  mine: (scope: string, countryId: string) => ['saved-dynamics', scope, countryId] as const,
};

export function useSavedDynamicStore(): SavedDynamicStore {
  return getSavedDynamicStore(null);
}
