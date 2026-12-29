import { useQueryClient } from '@tanstack/react-query';
import { SavedDynamicNotFoundError, type SavedDynamicUpdates } from '@/api/savedDynamicStore';
import { BrowserOnlyIdError } from '@/api/v2Associations';
import { isV2ApiError } from '@/api/v2UserClient';
import { savedDynamicQueryKeys, useSavedDynamicStore } from '@/hooks/useSavedDynamicStore';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import type { CountryId } from '@/libs/countries';
import type { DraftProvision, DraftSavedDynamic } from '@/libs/draftReform';
import { dynamicValues, holdsDynamicValues } from '@/libs/flagship/dynamicMatch';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';

/** The saved dynamic is not in this session's store: deleted, or saved in the other sign-in state. */
export function isMissingSavedDynamic(error: unknown): boolean {
  return (
    error instanceof SavedDynamicNotFoundError ||
    error instanceof BrowserOnlyIdError ||
    isV2ApiError(error, 404)
  );
}

/** Dynamics could not be saved: a run that saves them first does not start. */
export class DynamicSaveError extends Error {
  constructor() {
    super('Could not save the dynamic');
    this.name = 'DynamicSaveError';
  }
}

/** What dynamics were saved as: the saved dynamic, and whether this save wrote it. */
export interface DynamicSave {
  savedDynamic: SavedDynamic;
  /** False when an existing saved dynamic already held the values, and was used as it is. */
  saved: boolean;
}

/** What to save, and how. */
export interface DynamicSaveRequest {
  countryId: CountryId;
  /** The run's first year: a value set with no dates holds from 1 January of it. */
  year: number;
  dynamics: DraftProvision[];
  /** The saved dynamic the values came from, and the name typed. */
  savedDynamic?: DraftSavedDynamic;
  /** Always a new saved dynamic. */
  asNew?: boolean;
}

/**
 * Saves dynamic-parameter values as a saved dynamic. A run saves them
 * before it runs, as Build saves the run's reform, so the report names
 * a dynamic the user can find again; Build's Save saves them too:
 *
 * - With the saved dynamic the values came from (`savedDynamic.id`), that
 *   saved dynamic, changed if its values or name differ (or saved anew if
 *   it is no longer in this store). Build's Save does this for model
 *   assumptions the draft has saved before.
 * - Otherwise a saved dynamic with the same values, used as it is. With a
 *   name typed, only one saved under that name is used as it is; one saved
 *   unnamed takes the name, so the name is never dropped.
 * - Otherwise a new saved dynamic, under the name typed or none. An
 *   archived one is neither used nor changed, even when the values came
 *   from it; one archived as the change arrives has the values saved anew
 *   too.
 *
 * With `asNew`, always a new saved dynamic: Build's Save for model
 * assumptions the draft hasn't saved before, as for a reform. Values equal
 * to current law are left out, so with none that differ there is nothing
 * to save and it answers null: a run names no dynamic. Any failure is a
 * DynamicSaveError.
 */
export function useSaveDynamics(): (request: DynamicSaveRequest) => Promise<DynamicSave | null> {
  const store = useSavedDynamicStore();
  const { catalog } = useV3ModelAssumptions();
  const queryClient = useQueryClient();

  return async ({ countryId, year, dynamics, savedDynamic, asNew = false }) => {
    const currentLaw = (path: string) => catalog.parameters[path]?.values;
    const values = dynamicValues(dynamics, currentLaw, year);
    if (values.length === 0) {
      return null;
    }
    const label = savedDynamic?.label.trim() || null;
    const written = (saved: SavedDynamic): DynamicSave => {
      void queryClient.invalidateQueries({ queryKey: savedDynamicQueryKeys.all });
      return { savedDynamic: saved, saved: true };
    };
    const saveAsNew = async () =>
      written(await store.create({ countryId, label, parameters: values }));
    // One no longer in this store, or archived by the time the change
    // arrives, would list the values nowhere: they save as a new one.
    const saveInto = async (id: string, changes: SavedDynamicUpdates) => {
      try {
        const updated = await store.update(id, changes);
        if (!updated.archived) {
          return written(updated);
        }
      } catch (error) {
        if (!isMissingSavedDynamic(error)) {
          throw error;
        }
      }
      return saveAsNew();
    };
    try {
      if (asNew) {
        return await saveAsNew();
      }
      const mine = await store.findMine(countryId);
      if (savedDynamic?.id) {
        const chosen = mine.find((saved) => saved.id === savedDynamic.id);
        if (chosen?.archived) {
          return await saveAsNew();
        }
        const sameValues = !!chosen && holdsDynamicValues(chosen, values, currentLaw);
        if (chosen && sameValues && (chosen.label?.trim() || null) === label) {
          return { savedDynamic: chosen, saved: false };
        }
        // New values are a new dynamic; a rename alone keeps the dynamic.
        return await saveInto(savedDynamic.id, {
          label,
          ...(sameValues ? {} : { parameters: values }),
        });
      }
      const sameValues = mine.filter(
        (saved) => !saved.archived && holdsDynamicValues(saved, values, currentLaw)
      );
      const reused = label
        ? sameValues.find((saved) => (saved.label?.trim() || null) === label)
        : sameValues[0];
      if (reused) {
        return { savedDynamic: reused, saved: false };
      }
      const unnamed = label ? sameValues.find((saved) => !saved.label?.trim()) : undefined;
      return unnamed?.id ? await saveInto(unnamed.id, { label }) : await saveAsNew();
    } catch {
      throw new DynamicSaveError();
    }
  };
}
