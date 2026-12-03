import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';
import type { Parameter } from '@/types/subIngredients/parameter';

export function parameterAdjusts(
  _parameter: Parameter,
  _currentLaw: Record<string, unknown> | undefined
): boolean {
  return false;
}

export function findMatchingSavedDynamic(
  _savedDynamics: SavedDynamic[],
  _parameters: Parameter[],
  _currentLaw?: (path: string) => Record<string, unknown> | undefined
): SavedDynamic | undefined {
  return undefined;
}
