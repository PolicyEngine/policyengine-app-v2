import { useId } from 'react';
import PublicationSection from '@/components/flagship/publishedReport/PublicationSection';
import { Checkbox, Label, Stack, Text } from '@/components/ui';
import { colors } from '@/designTokens';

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
 * A section of the settings (`PublicationSection`) that chooses authors or
 * tags, with a count of what is chosen. What is chosen is listed under the
 * heading, open or closed; open, the section lists the options as
 * checkboxes.
 */
export default function PublicationPicker({
  label,
  groups,
  selected,
  maximum,
  onChange,
}: PublicationPickerProps) {
  const idPrefix = useId();
  const full = selected.length >= maximum;
  const names = new Map(
    groups.flatMap((group) => group.options.map((option) => [option.key, option.name] as const))
  );
  const toggle = (key: string) =>
    onChange(
      selected.includes(key) ? selected.filter((chosen) => chosen !== key) : [...selected, key]
    );

  return (
    <PublicationSection
      label={label}
      summary={selected.length > 0 ? `${selected.length} chosen` : undefined}
      closedContent={
        selected.length > 0 && (
          <ul
            aria-label={`Chosen ${label.toLowerCase()}`}
            className="tw:m-0 tw:list-disc tw:pt-1 tw:pl-5 tw:text-sm"
            style={{ color: colors.text.secondary }}
          >
            {selected.map((key) => (
              <li key={key}>{names.get(key) ?? key}</li>
            ))}
          </ul>
        )
      }
    >
      {(contentId) => (
        <Stack id={contentId} gap="sm" className="tw:max-h-72 tw:overflow-y-auto tw:pt-2">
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
    </PublicationSection>
  );
}
