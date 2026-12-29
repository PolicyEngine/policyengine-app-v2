import type { RunReportProvision } from '@/libs/flagship/runReport';
import type { Reform } from '@/types/ingredients/Reform';

/** What a saved reform's run sends, and whether it can run. */
export function useSavedReformRunInputs(_reform: Reform | null | undefined) {
  return {
    ready: false,
    waiting: false,
    failed: false,
    retry: () => undefined,
    dynamicsLoading: false,
    policy: null as Reform | null,
    missingParameters: [] as string[],
    changesNothingIn: (_year: number) => false,
    inputsIn: (_year: number) => ({
      provisions: [] as RunReportProvision[],
      dynamics: [] as RunReportProvision[],
    }),
  };
}
