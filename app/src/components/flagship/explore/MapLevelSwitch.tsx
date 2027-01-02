import { colors, typography } from '@/designTokens';

export type MapLevel = 'states' | 'districts';

interface MapLevelSwitchProps {
  level: MapLevel;
  /** Why the map cannot show districts, where it cannot. */
  districtsOff?: string;
  onChange: (level: MapLevel) => void;
}

const OPTIONS: { key: MapLevel; label: string }[] = [
  { key: 'states', label: 'States' },
  { key: 'districts', label: 'Districts' },
];

/** The map's level: every state, or every congressional district. */
export default function MapLevelSwitch({ level, districtsOff, onChange }: MapLevelSwitchProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Map level"
      style={{
        display: 'flex',
        padding: 2,
        borderRadius: 999,
        background: `${colors.white}D9`,
        border: `1px solid ${colors.border.light}`,
      }}
    >
      {OPTIONS.map(({ key, label }) => {
        const active = key === level;
        const off = key === 'districts' ? districtsOff : undefined;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={active}
            // Not `disabled`: the button keeps the focus and its tooltip, and says why it is off.
            aria-disabled={off ? true : undefined}
            title={off}
            onClick={() => {
              if (!off && !active) {
                onChange(key);
              }
            }}
            className="tw:whitespace-nowrap tw:focus-visible:outline-2 tw:focus-visible:outline-offset-2 tw:focus-visible:outline-primary-600"
            style={{
              padding: '4px 10px',
              border: 0,
              borderRadius: 999,
              background: active ? colors.primary[50] : 'transparent',
              boxShadow: active ? `inset 0 0 0 1px ${colors.primary[600]}` : undefined,
              fontSize: typography.fontSize.xs,
              fontWeight: active ? typography.fontWeight.semibold : typography.fontWeight.medium,
              color: active ? colors.primary[800] : colors.gray[700],
              opacity: off ? 0.45 : 1,
              cursor: off ? 'not-allowed' : 'pointer',
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
