import { useId, useState } from 'react';
import { IconChevronDown, IconChevronRight } from '@tabler/icons-react';
import { Checkbox, Label, Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';

export interface PickerOption {
  key: string;
  name: string;
}

export interface PickerGroup {
  /** Shown above the options when the picker has more than one group. */
  heading?: string;
  options: PickerOption[];
}

interface PublicationPickerProps {
  /** What is chosen: "Authors" or "Tags". */
  label: string;
  groups: PickerGroup[];
  /** The chosen keys, in the order they were chosen. */
  selected: string[];
  /** Once this many are chosen, no other can be. */
  maximum: number;
  onChange: (selected: string[]) => void;
}

/**
 * An expandable section of the settings, as app v3's panels draw one
 * (Anthony's request of 2026-12-22, for the authors and tags): a heading
 * that opens and closes it, with a chevron that points right while it is
 * closed and down while it is open, and a count of what is chosen. What is
 * chosen is listed under the heading, open or closed; open, the section
 * lists the options as checkboxes. It starts closed. It draws the rule
 * above it; the list that holds the sections draws the one below the last.
 * Its heading darkens to gray-200 on hover, as the settings panel is
 * gray-100; its resting background is a class, since an inline one would
 * override the hover class.
 */
export default function PublicationPicker({
  label,
  groups,
  selected,
  maximum,
  onChange,
}: PublicationPickerProps) {
  const idPrefix = useId();
  const headingId = `${idPrefix}-heading`;
  const optionsId = `${idPrefix}-options`;
  const [open, setOpen] = useState(false);
  const full = selected.length >= maximum;
  const names = new Map(
    groups.flatMap((group) => group.options.map((option) => [option.key, option.name] as const))
  );
  const toggle = (key: string) =>
    onChange(
      selected.includes(key) ? selected.filter((chosen) => chosen !== key) : [...selected, key]
    );
  const Chevron = open ? IconChevronDown : IconChevronRight;

  return (
    <section
      aria-labelledby={headingId}
      style={{ borderTop: `1px solid ${colors.border.light}`, paddingBottom: spacing.sm }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
          paddingTop: spacing.sm,
        }}
      >
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-controls={open ? optionsId : undefined}
          className="tw:cursor-pointer tw:rounded-md tw:bg-transparent tw:hover:bg-gray-200 tw:max-sm:min-h-10"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: spacing.xs,
            marginLeft: `-${spacing.xs}`,
            padding: `2px ${spacing.xs}`,
            border: 'none',
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.semibold,
            fontFamily: typography.fontFamily.primary,
            color: colors.text.primary,
          }}
        >
          <Chevron size={16} aria-hidden style={{ color: colors.text.secondary }} />
          <span id={headingId}>{label}</span>
        </button>
        {selected.length > 0 && (
          <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            {`${selected.length} chosen`}
          </span>
        )}
      </div>
      {selected.length > 0 && (
        <ul
          aria-label={`Chosen ${label.toLowerCase()}`}
          className="tw:m-0 tw:list-disc tw:pt-1 tw:pl-5 tw:text-sm"
          style={{ color: colors.text.secondary }}
        >
          {selected.map((key) => (
            <li key={key}>{names.get(key) ?? key}</li>
          ))}
        </ul>
      )}
      {open && (
        <Stack id={optionsId} gap="sm" className="tw:max-h-72 tw:overflow-y-auto tw:pt-2">
          {full && (
            <Text size="xs" style={{ margin: 0, color: colors.text.secondary }}>
              {`${maximum} chosen, the most a page can have.`}
            </Text>
          )}
          {groups.map((group, groupIndex) => (
            <Stack
              key={group.heading ?? groupIndex}
              gap="sm"
              role="group"
              aria-label={group.heading ?? label}
            >
              {group.heading && (
                <Text size="xs" weight="semibold" style={{ margin: 0 }}>
                  {group.heading}
                </Text>
              )}
              {group.options.map((option) => {
                const checked = selected.includes(option.key);
                const id = `${idPrefix}-${option.key}`;
                return (
                  <div key={option.key} className="tw:flex tw:items-center tw:gap-2">
                    <Checkbox
                      id={id}
                      checked={checked}
                      disabled={full && !checked}
                      onCheckedChange={() => toggle(option.key)}
                    />
                    <Label htmlFor={id}>{option.name}</Label>
                  </div>
                );
              })}
            </Stack>
          ))}
        </Stack>
      )}
    </section>
  );
}
