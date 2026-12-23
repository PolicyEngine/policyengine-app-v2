import { useEffect, useState } from 'react';
import { colors, spacing, typography } from '@/designTokens';

/**
 * A household's name, edited in place: a plain heading until hovered or
 * focused. An emptied name goes back to `fallbackName`.
 */
export default function HouseholdNameInput({
  name,
  fallbackName,
  onRename,
}: {
  name: string;
  /** The name an emptied field falls back to, such as "Household 2". */
  fallbackName: string;
  onRename: (name: string) => void;
}) {
  const [draft, setDraft] = useState(name);
  useEffect(() => setDraft(name), [name]);
  const commit = () => {
    const next = draft.trim() || fallbackName;
    setDraft(next);
    if (next !== name) {
      onRename(next);
    }
  };
  return (
    <input
      aria-label="Household name"
      value={draft}
      maxLength={60}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur();
        }
      }}
      className="tw:rounded-md tw:border tw:border-transparent tw:hover:border-gray-200 tw:focus:border-primary-500 tw:focus:outline-none"
      style={{
        minWidth: 0,
        width: '100%',
        maxWidth: 360,
        padding: `2px ${spacing.xs}`,
        marginLeft: `-${spacing.xs}`,
        background: 'transparent',
        fontFamily: typography.fontFamily.primary,
        fontSize: typography.fontSize.lg,
        fontWeight: typography.fontWeight.semibold,
        color: colors.text.primary,
      }}
    />
  );
}
