import { useEffect, useRef } from 'react';
import { IconCheck } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import {
  savedHouseholdDescription,
  savedHouseholdName,
  savedHouseholdsNotice,
} from '@/components/flagship/household/savedHouseholdDisplay';
import { Command, CommandGroup, CommandItem, CommandList } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useSavedHouseholds } from '@/hooks/useSavedHouseholds';
import { householdCopyRefusal } from '@/libs/flagship/copyHouseholdToYear';
import type { RootState } from '@/store';
import type { AssociationCountryId } from '@/types/v2User';

/**
 * The session's saved households in a country as a menu's options, for
 * Build's "My saved households": each by its name, with who it describes.
 * One that cannot open, or that API v2 can't copy into the report's year
 * (`householdCopyRefusal`), is listed with the reason but cannot be
 * chosen. Without any to list, it says why. Arrow keys and Enter choose,
 * so it takes the focus as it opens.
 */
export default function SavedHouseholdOptions({
  countryId,
  year,
  selectedId,
  onSelect,
}: {
  countryId: AssociationCountryId;
  /** The report year a chosen household is calculated in (four digits). */
  year: string;
  /** The saved household the draft holds, marked as chosen. */
  selectedId?: string;
  onSelect: (saved: SavedHousehold) => void;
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
  const listed = notice === null;
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = listRef.current;
    if (!listed || !list) {
      return undefined;
    }
    // The menu is placed after this: scrolling to it now would move the page.
    list.focus({ preventScroll: true });
    // cmdk names the household the keys are on, for a screen reader to say,
    // only once a key moves it: not the one they start on, nor the one they
    // are on after the list changes. So the list is kept naming it here.
    const nameHighlighted = () => {
      const highlighted = list.querySelector('[role="option"][aria-selected="true"]');
      if (!highlighted) {
        list.removeAttribute('aria-activedescendant');
      } else if (list.getAttribute('aria-activedescendant') !== highlighted.id) {
        list.setAttribute('aria-activedescendant', highlighted.id);
      }
    };
    const changes = new MutationObserver(nameHighlighted);
    changes.observe(list, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['aria-selected', 'aria-activedescendant'],
    });
    return () => changes.disconnect();
  }, [listed]);

  if (notice) {
    return <div style={{ padding: `${spacing.sm} ${spacing.md}` }}>{notice}</div>;
  }
  return (
    <Command label="My saved households" style={{ fontFamily: typography.fontFamily.primary }}>
      {/* The list itself takes the focus: it says which household the keys are on. */}
      <CommandList ref={listRef} label="My saved households" className="tw:focus:outline-none">
        <CommandGroup>
          {households.map((saved) => {
            const refusal = saved.unavailable ? null : householdCopyRefusal(saved.household, year);
            return (
              <CommandItem
                key={saved.id}
                value={saved.id}
                disabled={saved.unavailable || refusal !== null}
                onSelect={() => {
                  if (!saved.unavailable) {
                    onSelect(saved);
                  }
                }}
                style={{ justifyContent: 'space-between', cursor: 'pointer' }}
              >
                <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span style={{ overflowWrap: 'anywhere' }}>{savedHouseholdName(saved)}</span>
                  <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
                    {refusal ?? savedHouseholdDescription(saved, variables)}
                  </span>
                </span>
                <IconCheck
                  size={14}
                  aria-hidden
                  style={{
                    color: colors.primary[600],
                    visibility: saved.id === selectedId ? 'visible' : 'hidden',
                  }}
                />
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
