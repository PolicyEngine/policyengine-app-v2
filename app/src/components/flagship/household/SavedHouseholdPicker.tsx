import { IconHome } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import {
  savedHouseholdDescription,
  savedHouseholdName,
  savedHouseholdsNotice,
} from '@/components/flagship/household/savedHouseholdDisplay';
import { colors, spacing, typography } from '@/designTokens';
import { useSavedHouseholds } from '@/hooks/useSavedHouseholds';
import {
  householdCopyRefusal,
  householdMatchesReportYear,
  householdSetUpYear,
} from '@/pages/reportBuilder/utils/changeReportYear';
import type { RootState } from '@/store';
import type { AssociationCountryId } from '@/types/v2User';

/** A saved household chosen in the picker, with what adding it to a report needs. */
export interface ChosenSavedHousehold extends SavedHousehold {
  /** The name the picker showed for it: "Untitled household" without a label. */
  displayName: string;
  /**
   * Calculating it in the picker's year needs a copy moved into that year
   * (`householdMatchesReportYear`, the rule API v2 applies to a report's
   * link). Without a year, none is needed.
   */
  needsCopyIntoYear: boolean;
  /** The year it is set up for (`householdSetUpYear`); null when it names none. */
  householdYear: string | null;
}

/**
 * The session's saved households in a country, to open one: each by its
 * label, with who it describes. One that cannot open (saved before
 * households moved to API v1's v2 routes, or failing to load) is
 * listed but cannot be chosen. Given a year, one that API v2 can't copy
 * into the year (`householdCopyRefusal`) is listed the same way, with the
 * reason in place of who it describes; every other one can be chosen,
 * whatever year it is set up for, and is handed on saying whether the
 * year needs a copy of it.
 */
export default function SavedHouseholdPicker({
  countryId,
  year,
  selectedId,
  onSelect,
  disabled = false,
}: {
  countryId: AssociationCountryId;
  /** The report year a chosen household is calculated in (four digits). */
  year?: string;
  /** The saved household the builder holds, marked as chosen. */
  selectedId?: string;
  onSelect: (saved: ChosenSavedHousehold) => void;
  /** No saved household can be chosen, as while the builder's household is calculating. */
  disabled?: boolean;
}) {
  const variables = useSelector((state: RootState) => state.metadata?.variables);
  const { available, savedHouseholds, isLoading, error } = useSavedHouseholds();
  const households = savedHouseholds.filter((saved) => saved.countryId === countryId);
  const notice = savedHouseholdsNotice({
    available,
    isLoading,
    error,
    count: households.length,
  });
  if (notice) {
    return notice;
  }

  return (
    <ul
      aria-label="Saved households"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.xs,
        margin: 0,
        padding: 0,
        listStyle: 'none',
      }}
    >
      {households.map((saved) => {
        const selected = saved.id === selectedId;
        const copyRefusal =
          year === undefined || saved.unavailable
            ? null
            : householdCopyRefusal(saved.household, year);
        return (
          <li key={saved.id}>
            <button
              type="button"
              disabled={disabled || saved.unavailable || copyRefusal !== null}
              aria-pressed={selected}
              onClick={() => {
                if (!disabled && !saved.unavailable && copyRefusal === null) {
                  onSelect({
                    ...saved,
                    displayName: savedHouseholdName(saved),
                    needsCopyIntoYear:
                      year !== undefined && !householdMatchesReportYear(saved.household, year),
                    householdYear: householdSetUpYear(saved.household),
                  });
                }
              }}
              // The border color comes from classes, so the hover color can apply.
              className={`tw:w-full tw:cursor-pointer tw:rounded-md tw:border tw:text-left tw:transition-colors tw:disabled:cursor-not-allowed tw:disabled:opacity-60 ${
                selected
                  ? 'tw:border-primary-500'
                  : 'tw:border-border-light tw:hover:border-primary-500'
              }`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: spacing.sm,
                padding: `${spacing.sm} ${spacing.md}`,
                background: selected ? colors.primary[50] : colors.background.primary,
                fontFamily: typography.fontFamily.primary,
              }}
            >
              <IconHome size={16} aria-hidden style={{ color: colors.text.tertiary }} />
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <span
                  style={{
                    fontSize: typography.fontSize.sm,
                    fontWeight: typography.fontWeight.medium,
                    color: colors.text.primary,
                  }}
                >
                  {savedHouseholdName(saved)}
                </span>
                <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
                  {copyRefusal ?? savedHouseholdDescription(saved, variables)}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
