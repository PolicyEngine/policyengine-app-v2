import type { ComponentType } from 'react';
import { Button, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import type { AssociationCountryId } from '@/types/v2User';

/**
 * A saved household picked to add: its user-household association's ID
 * and name, and what the picker says adding it in the year shown (the
 * report's Household tab's, or Build's report year) needs. The picker
 * fills it, since neither imports the saved household modules
 * (`ReportHouseholdsSource.SavedHouseholdPicker`).
 */
export interface PickedSavedHousehold {
  id: string;
  label: string | null;
  /** The name the picker showed for it: "Untitled household" without a label. */
  displayName: string;
  /**
   * Calculating it in the year shown needs a copy moved into that year
   * (`householdMatchesReportYear`, the rule API v2 applies), which the
   * owner confirms before it is added.
   */
  needsCopyIntoYear: boolean;
  /** The year it is set up for; null when it names none. */
  householdYear: string | null;
}

/** The saved household picker shown to add one: `SavedHouseholdPicker`. */
export type SavedHouseholdPickerComponent = ComponentType<{
  countryId: AssociationCountryId;
  /**
   * The year shown. Saved households of every year are offered;
   * one API v2 can't copy into it is listed but cannot be chosen.
   */
  year: string;
  onSelect: (saved: PickedSavedHousehold) => void;
}>;

/**
 * The owner's saved households, to add one: to an economy report's
 * Household tab, or to Build's household section. One set up for another
 * year is added as a copy moved into the year, once the owner confirms it
 * in `CopyHouseholdIntoYearDialog`.
 */
export default function SavedHouseholdChoice({
  Picker,
  countryId,
  year,
  onSelect,
  onClose,
}: {
  Picker: SavedHouseholdPickerComponent;
  countryId: AssociationCountryId;
  /** The year the household is calculated in: the report's, or the year a budget window shows. */
  year: string;
  onSelect: (saved: PickedSavedHousehold) => void;
  onClose: () => void;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.sm,
        padding: spacing.md,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.container,
        background: colors.background.primary,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
        }}
      >
        <Text
          style={{
            margin: 0,
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.medium,
            color: colors.text.primary,
          }}
        >
          Choose a saved household
        </Text>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      <Picker countryId={countryId} year={year} onSelect={onSelect} />
    </div>
  );
}
