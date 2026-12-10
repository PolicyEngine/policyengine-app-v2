import { IconHome } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import type { ListedSavedHousehold, SavedHousehold } from '@/api/savedHouseholdStore';
import {
  savedHouseholdDescription,
  savedHouseholdName,
  savedHouseholdsNotice,
} from '@/components/flagship/household/savedHouseholdDisplay';
import { colors, spacing, typography } from '@/designTokens';
import { useSavedHouseholds } from '@/hooks/useSavedHouseholds';
import { householdMatchesReportYear } from '@/pages/reportBuilder/utils/changeReportYear';
import type { RootState } from '@/store';
import type { AssociationCountryId } from '@/types/v2User';

/**
 * The session's saved households in a country, to open one: each by its
 * label, with who it describes. One that cannot open (saved before
 * households moved to API v1's v2 routes, or failing to load) is
 * listed but cannot be chosen. Given a year, only the saved households
 * set up for that year are listed: those a calculation in the year uses
 * as they are, without a copy into the year.
 */
export default function SavedHouseholdPicker({
  countryId,
  year,
  selectedId,
  onSelect,
  disabled = false,
}: {
  countryId: AssociationCountryId;
  /** Lists only the saved households set up for this year (four digits). */
  year?: string;
  /** The saved household the builder holds, marked as chosen. */
  selectedId?: string;
  onSelect: (saved: SavedHousehold) => void;
  /** No saved household can be chosen, as while the builder's household is calculating. */
  disabled?: boolean;
}) {
  const variables = useSelector((state: RootState) => state.metadata?.variables);
  const { available, savedHouseholds, isLoading, error } = useSavedHouseholds();
  const households = savedHouseholds.filter(
    (saved) => saved.countryId === countryId && (year === undefined || isSetUpFor(saved, year))
  );
  const notice = savedHouseholdsNotice({
    available,
    isLoading,
    error,
    count: households.length,
    ...(year === undefined ? {} : { year }),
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
        return (
          <li key={saved.id}>
            <button
              type="button"
              disabled={disabled || saved.unavailable}
              aria-pressed={selected}
              onClick={() => {
                if (!disabled && !saved.unavailable) {
                  onSelect(saved);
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
                  {savedHouseholdDescription(saved, variables)}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Whether a saved household is set up for the year: it opens, its year is
 * the year, and every input it dates is dated in the year.
 */
function isSetUpFor(saved: ListedSavedHousehold, year: string): boolean {
  return !saved.unavailable && householdMatchesReportYear(saved.household, year);
}
