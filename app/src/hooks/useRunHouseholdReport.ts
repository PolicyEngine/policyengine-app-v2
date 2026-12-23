/** Placeholder: a household report run from Build (built in the next commit). */
export function useRunHouseholdReport() {
  return {
    run: async (_request: unknown): Promise<string | null> => null,
    isRunning: false,
    error: null,
  };
}
