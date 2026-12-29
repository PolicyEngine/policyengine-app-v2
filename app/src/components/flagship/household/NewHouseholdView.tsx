import type { SavedHousehold } from '@/api/savedHouseholdStore';

/** What a save that fails says under the bar. */
export const SAVE_FAILED_MESSAGE = 'Could not save the household. Try again.';

/** Not built yet: a new household's page. */
export default function NewHouseholdView(_props: {
  onDiscard: () => void;
  onSaved: (saved: SavedHousehold) => void;
}) {
  return null;
}
