import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { IconDeviceFloppy } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import { SAVED_HOUSEHOLDS_UNAVAILABLE } from '@/components/flagship/household/savedHouseholdDisplay';
import { Button, Input, Label, Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import {
  useSavedHouseholdStore,
  useSaveHousehold,
  useSaveHouseholdChanges,
} from '@/hooks/useSavedHouseholds';
import type { Household } from '@/models/Household';
import { haveSameStoredContent, wouldStoreSameContent } from '@/models/household/v2DocumentCodec';
import { copyHouseholdToYear } from '@/pages/reportBuilder/utils/changeReportYear';
import type { RootState } from '@/store';
import { householdAsSent } from '@/utils/householdAsSent';

/**
 * A saved household as the builder holds it in `year`: a report moves a
 * household it opens into its own year, and that move alone is not an
 * edit. A household that cannot move is compared as it is.
 */
function inYear(household: Household, year: number | null): Household {
  if (year === null || household.year === year) {
    return household;
  }
  try {
    return copyHouseholdToYear(household, String(year));
  } catch {
    return household;
  }
}

/**
 * A label field and a Save button for the household in the builder. A new
 * household is saved under the label. A saved household's changes are
 * saved to it, keeping its id: an edit is stored as a new household
 * (stored households never change) and the saved household pointed at
 * it; a new label alone only renames it. The household is stored as every
 * v3 household is sent (householdAsSent), and compared in that form.
 */
export default function SaveHouseholdForm({
  household,
  saved,
  onSaved,
}: {
  /** The household as the builder holds it. */
  household: Household;
  /**
   * The saved household the builder is editing; a new one is saved without
   * it. Once the form saves one, it edits that one, whether or not the
   * caller passes it back.
   */
  saved?: SavedHousehold | null;
  /**
   * The saved household after the save. Not called for a save that
   * finishes after the form has gone: when the page opens another saved
   * household (which gives the form a new key) while it runs, or when the
   * page stops showing the form, as the standalone report does while the
   * model's variables load.
   */
  onSaved?: (saved: SavedHousehold) => void;
}) {
  const labelId = useId();
  const metadata = useSelector((state: RootState) => state.metadata);
  // The household as it is stored: as it is sent, with its UK roles.
  const householdToStore = useMemo(
    () => householdAsSent(household, metadata),
    [household, metadata]
  );
  const { store } = useSavedHouseholdStore();
  const saveHousehold = useSaveHousehold();
  const saveChanges = useSaveHouseholdChanges();
  const [label, setLabel] = useState(saved?.label ?? '');
  const [saving, setSaving] = useState(false);
  // The saved household this form's last successful save made or changed.
  const [savedByThisForm, setSavedByThisForm] = useState<SavedHousehold | null>(null);
  const editing = saved ?? savedByThisForm;
  // What the last save was given: "Saved" shows only while the household
  // and label on screen are still what it saved. The household is compared
  // as it is sent now, as the one on screen is, so model information that
  // loads after the save changes neither.
  const [lastSaved, setLastSaved] = useState<{ household: Household; label: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const savedInBuilderYear = useMemo(
    () => (editing ? householdAsSent(inYear(editing.household, household.year), metadata) : null),
    [editing, household.year, metadata]
  );
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  if (!store) {
    return (
      <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
        {SAVED_HOUSEHOLDS_UNAVAILABLE}
      </Text>
    );
  }

  const contentChanged =
    !savedInBuilderYear || !haveSameStoredContent(householdToStore, savedInBuilderYear);
  const labelChanged = !editing || label.trim() !== (editing.label ?? '');
  const nothingToSave = !!editing && !contentChanged && !labelChanged;
  // The two comparisons differ. contentChanged compares the draft with a
  // stored household as it holds its values, so correcting a geography id
  // stored as a number to its code is a change to save, while an unedited
  // draft that v2 can store is not. "Saved" compares the draft with the
  // draft the last save was given, as held or as the codec would send both,
  // so a draft that a save sent as codes still shows as saved.
  const showsSaved =
    !!lastSaved &&
    lastSaved.label === label.trim() &&
    wouldStoreSameContent(householdToStore, householdAsSent(lastSaved.household, metadata));

  const save = async () => {
    setSaving(true);
    setErrorMessage(null);
    try {
      const result = editing
        ? await saveChanges.mutateAsync({
            saved: editing,
            changes: {
              ...(contentChanged ? { household: householdToStore } : {}),
              ...(labelChanged ? { label } : {}),
            },
          })
        : await saveHousehold.mutateAsync({ household: householdToStore, label });
      if (!shown.current) {
        return;
      }
      setSavedByThisForm(result);
      setLastSaved({ household, label: label.trim() });
      onSaved?.(result);
    } catch (error) {
      setLastSaved(null);
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack style={{ gap: spacing.sm }}>
      <Label htmlFor={labelId}>Household label</Label>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
        <Input
          id={labelId}
          value={label}
          placeholder="For example, our family"
          maxLength={255}
          onChange={(event) => setLabel(event.target.value)}
          className="tw:max-w-xs"
        />
        <Button size="sm" onClick={save} disabled={saving || nothingToSave}>
          <IconDeviceFloppy size={16} aria-hidden />
          {editing ? 'Save changes' : 'Save household'}
        </Button>
        {showsSaved && (
          <span
            role="status"
            style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}
          >
            Saved
          </span>
        )}
      </div>
      {errorMessage && (
        <Text
          role="alert"
          style={{
            margin: 0,
            fontSize: typography.fontSize.xs,
            color: colors.error,
            overflowWrap: 'anywhere',
          }}
        >
          {errorMessage}
        </Text>
      )}
    </Stack>
  );
}
