// Stub for the failing tests: replaced by the change in the next commit.
import type { ValueInterval } from '@/types/subIngredients/valueInterval';

export default function ListChangeText(_props: {
  path: string;
  intervals?: readonly ValueInterval[];
  value?: unknown;
  baselineValue?: unknown;
}) {
  return null;
}

export function ListText(_props: {
  path: string;
  list: readonly string[];
  reformLists?: unknown[];
}) {
  return null;
}
