// Stub for the failing tests: replaced by the change in the next commit.
import { listWords, type ListWords } from '@/libs/flagship/nameLabels';

export type { ListWords } from '@/libs/flagship/nameLabels';

export interface NameLabels {
  status: 'ready' | 'loading' | 'error';
  retry: () => unknown;
  forList: (path: string | undefined, ...reformLists: unknown[]) => ListWords;
}

export function useNameLabels(): NameLabels {
  return {
    status: 'ready',
    retry: () => undefined,
    forList: () => listWords(undefined, undefined),
  };
}
