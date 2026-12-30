import { useState } from 'react';
import { IconCheck, IconChevronDown, IconMapPin } from '@tabler/icons-react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { cn } from '@/lib/utils';

export interface ScopeOption {
  code: string;
  label: string;
}

interface ScopePickerProps {
  /** 'all', 'federal', or a lowercase state code */
  value: string;
  onChange: (value: string) => void;
  states: ScopeOption[];
  /** Trigger styling shared with the neighboring filter controls */
  triggerStyle: React.CSSProperties;
  /** Classes shared with the neighboring filter controls, such as their height */
  triggerClassName?: string;
  /** How many items each option holds, keyed by option code, e.g. bills per state */
  counts?: Record<string, number>;
  /** The trigger's accessible name before its value, e.g. "State scope" */
  label?: string;
  /** The options above the states; all jurisdictions and federal only unless set */
  scopes?: ScopeOption[];
}

const JURISDICTIONS: ScopeOption[] = [
  { code: 'all', label: 'All jurisdictions' },
  { code: 'federal', label: 'Federal only' },
];

/**
 * Word-start matching rather than cmdk's fuzzy default, which finds a
 * "u" and a "t" in "All jurisdictions" and puts it above Utah. A state's
 * code matches exactly: "ut" is Utah, not Kentucky.
 */
export function scopeFilter(value: string, search: string, keywords?: string[]): number {
  const query = search.trim().toLowerCase();
  if (!query) {
    return 1;
  }
  if (keywords?.some((keyword) => keyword.toLowerCase() === query)) {
    return 1;
  }
  const label = value.toLowerCase();
  if (label.startsWith(query)) {
    return 0.9;
  }
  // A word starts after a space, a slash or a bracket, so "europe" finds
  // "Armed Forces Africa/Canada/Europe/Middle East". The match runs on from
  // there through the rest of the label, so "africa/canada" finds it too.
  const matchesFromAWord = [...label].some(
    (character, index) => /[\s/()]/.test(character) && label.startsWith(query, index + 1)
  );
  return matchesFromAWord ? 0.8 : 0;
}

/**
 * A name with a line break allowed after each slash: a browser doesn't
 * break "Africa/Canada/Europe/Middle" there by itself, so on a phone the
 * word would run past the button.
 */
function breakableAfterSlashes(name: string): React.ReactNode[] {
  const parts = name.split('/');
  // Text and break points side by side, so the name stays one run of text.
  return parts.flatMap((part, index) =>
    index < parts.length - 1 ? [`${part}/`, <wbr key={index} />] : [part]
  );
}

/**
 * The search scope as a filterable list: fifty-odd states are too many to
 * scan in a native select, so typing narrows them by name or code.
 */
export default function ScopePicker({
  value,
  onChange,
  states,
  triggerStyle,
  triggerClassName,
  counts,
  label = 'State scope',
  scopes = JURISDICTIONS,
}: ScopePickerProps) {
  const [open, setOpen] = useState(false);
  const current =
    scopes.find((option) => option.code === value) ??
    states.find((option) => option.code === value);
  const currentLabel = current?.label ?? value.toUpperCase();

  const choose = (code: string) => {
    onChange(code);
    setOpen(false);
  };

  const renderItem = (option: ScopeOption, showCode: boolean) => (
    <CommandItem
      key={option.code}
      // Filtered on label and code, so "ca" and "calif" both find California.
      value={option.label}
      keywords={showCode ? [option.code] : undefined}
      onSelect={() => choose(option.code)}
      style={{ justifyContent: 'space-between', cursor: 'pointer' }}
    >
      <span>{option.label}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}>
        {counts?.[option.code] !== undefined && (
          <span
            style={{
              minWidth: 18,
              textAlign: 'right',
              fontSize: typography.fontSize.xs,
              color: colors.text.secondary,
            }}
          >
            {counts[option.code]}
          </span>
        )}
        {showCode && (
          <span
            style={{
              fontFamily: typography.fontFamily.mono,
              fontSize: typography.fontSize.xs,
              color: colors.text.tertiary,
            }}
          >
            {option.code.toUpperCase()}
          </span>
        )}
        <IconCheck
          size={14}
          aria-hidden
          style={{
            color: colors.primary[600],
            visibility: option.code === value ? 'visible' : 'hidden',
          }}
        />
      </span>
    </CommandItem>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${label}: ${currentLabel}`}
          className={cn(
            'tw:min-w-0 tw:border-border-light tw:hover:border-border-medium',
            triggerClassName
          )}
          style={{ ...triggerStyle, cursor: 'pointer' }}
        >
          <IconMapPin size={13} aria-hidden style={{ flexShrink: 0 }} />
          {/* On a phone a long name, such as "Armed Forces Africa/Canada/
              Europe/Middle East", wraps within its half of the row, and a
              word too long for it breaks rather than running past. */}
          <span
            className="tw:whitespace-nowrap tw:max-sm:whitespace-normal tw:max-sm:wrap-break-word tw:max-sm:text-left tw:max-sm:leading-tight"
            style={{ color: colors.text.primary, minWidth: 0 }}
          >
            {breakableAfterSlashes(currentLabel)}
          </span>
          <IconChevronDown
            size={12}
            aria-hidden
            style={{
              flexShrink: 0,
              transform: open ? 'rotate(180deg)' : undefined,
              transition: 'transform 160ms ease',
            }}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        // On a phone each choice is a fingertip tall.
        className="tw:max-sm:[&_[data-slot=command-item]]:min-h-10"
        style={{ width: 260, padding: 0 }}
      >
        <Command filter={scopeFilter} label="Find a state">
          {/* 16px on a phone, so the browser does not zoom in to type. */}
          <CommandInput className="tw:max-sm:text-base" placeholder="Find a state…" />
          <CommandList>
            <CommandEmpty>No matching state</CommandEmpty>
            <CommandGroup>{scopes.map((option) => renderItem(option, false))}</CommandGroup>
            {states.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="States">
                  {states.map((option) => renderItem(option, true))}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
