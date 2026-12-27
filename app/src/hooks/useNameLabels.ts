import { useSelector } from 'react-redux';
import { useV3Variables } from '@/hooks/useV3Variables';
import { listWords, type ListWords } from '@/libs/flagship/nameLabels';
import type { RootState } from '@/store';

export type { ListWords } from '@/libs/flagship/nameLabels';

/** The words for the names in lists, wherever a list shows (see libs/flagship/nameLabels). */
export interface NameLabels {
  /**
   * Whether the labels are loaded: on API v2 the variables load in the
   * background, and a list's names wait for them. Always 'ready' on a page
   * that loaded API v1's metadata, which holds every variable.
   */
  status: 'ready' | 'loading' | 'error';
  /** Asks for the variables again, after an error. */
  retry: () => unknown;
  /**
   * The words for one list's names: the parameter's path, whose current
   * law on every date the rule reads, and the lists a reform gives it.
   */
  forList: (path: string | undefined, ...reformLists: unknown[]) => ListWords;
}

/**
 * The one source of words for the names in a list: each name's label, a
 * list's options, and what a change removes and adds. BulletedLists shows
 * them, an option a row.
 *
 * It waits on `useV3Variables` only once API v2's metadata has loaded
 * (`state.metadata.routes` is 'v2'): that holds no variables, so their
 * labels come in a request of their own. API v1's metadata holds every
 * variable, so there the labels are in `state.metadata.variables` already.
 */
export function useNameLabels(): NameLabels {
  const routes = useSelector((state: RootState) => state.metadata.routes);
  const variables = useSelector((state: RootState) => state.metadata.variables);
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const v3Variables = useV3Variables();
  const waits = routes === 'v2';
  return {
    status: waits ? v3Variables.status : 'ready',
    retry: v3Variables.retry,
    forList: (path, ...reformLists) =>
      listWords(variables, path ? parameters?.[path]?.values : undefined, ...reformLists),
  };
}
