import { colors, spacing, typography } from '@/designTokens';

/** Which of several parameters a chart shows: a button for each, the chosen one tinted. */
export default function ValueChoices({
  label,
  choices,
  chosen,
  onChoose,
}: {
  /** What the choice is, for assistive technology. */
  label: string;
  choices: ReadonlyArray<{ path: string; label: string }>;
  /** The chosen parameter's path. */
  chosen: string;
  onChoose: (path: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.xs }}
    >
      {choices.map((choice) => {
        const pressed = choice.path === chosen;
        return (
          <button
            key={choice.path}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChoose(choice.path)}
            // Its border colour is a class, as an inline one would override the hover class.
            className={`tw:cursor-pointer tw:transition-colors tw:hover:border-primary-500 tw:max-sm:min-h-10 ${pressed ? 'tw:border-primary-500' : 'tw:border-border-light'}`}
            style={{
              padding: `2px ${spacing.sm}`,
              borderWidth: 1,
              borderStyle: 'solid',
              borderRadius: 999,
              background: pressed ? colors.primary[50] : colors.background.primary,
              fontSize: typography.fontSize.xs,
              fontWeight: pressed ? typography.fontWeight.medium : typography.fontWeight.normal,
              fontFamily: typography.fontFamily.primary,
              color: pressed ? colors.primary[700] : colors.text.secondary,
            }}
          >
            {choice.label}
          </button>
        );
      })}
    </div>
  );
}
