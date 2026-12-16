// Stub for the failing tests: replaced by the change in the next commit.
import type { ValuesList } from '@/types/subIngredients/valueInterval';

export interface ListWords {
  label: (name: string) => string;
  listText: (list: readonly string[]) => string;
  changeText: (baseline: unknown, value: unknown) => string;
}

export function namesOfList(
  _values: ValuesList | undefined | null,
  ..._lists: unknown[]
): string[] {
  return [];
}

export function nameLabeler(_variables: unknown, _names: readonly string[]) {
  return (name: string) => name;
}

export function listWords(
  _variables: unknown,
  _values: ValuesList | undefined | null,
  ..._reformLists: unknown[]
): ListWords {
  return { label: (name) => name, listText: (list) => list.join(', '), changeText: () => '' };
}
