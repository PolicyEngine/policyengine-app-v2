import type { ReactNode } from 'react';
import { Spinner, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';

/** Small parts of app v3's household results. Their money formatting is in householdMoney.ts. */

/** A short wait the page names, such as reading the household. */
export function LoadingStatus({ children }: { children: ReactNode }) {
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}>
      <Spinner size="sm" />
      <Text style={{ margin: 0, fontSize: typography.fontSize.sm }}>{children}</Text>
    </div>
  );
}

/** A tab per household output, under the result's headline. */
export function HouseholdOutputTabs<View extends string>({
  options,
  selected,
  onSelect,
}: {
  options: ReadonlyArray<{ value: View; label: string }>;
  selected: View;
  onSelect: (view: View) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Household outputs"
      style={{
        display: 'flex',
        gap: spacing.lg,
        overflowX: 'auto',
        borderBottom: `1px solid ${colors.border.light}`,
      }}
    >
      {options.map((option) => {
        const isSelected = option.value === selected;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onSelect(option.value)}
            // The text color comes from classes, so the hover color can apply.
            className={`tw:cursor-pointer ${
              isSelected ? 'tw:text-text-primary' : 'tw:text-text-secondary tw:hover:text-gray-900'
            }`}
            style={{
              border: 'none',
              background: 'none',
              padding: `${spacing.sm} 0`,
              marginBottom: -1,
              borderBottom: `2px solid ${isSelected ? colors.primary[600] : 'transparent'}`,
              whiteSpace: 'nowrap',
              fontSize: typography.fontSize.sm,
              fontFamily: typography.fontFamily.primary,
              fontWeight: isSelected
                ? typography.fontWeight.semibold
                : typography.fontWeight.normal,
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
