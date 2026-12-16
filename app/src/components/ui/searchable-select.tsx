import * as React from 'react';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { selectChevronClassName, selectTriggerClassName } from '@/components/ui/select';
import { cn } from '@/lib/utils';

export interface SearchableSelectOption {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  id?: string;
  'aria-label'?: string;
  /** The chosen option's value; '' when none is chosen. */
  value: string;
  onValueChange: (value: string) => void;
  options: SearchableSelectOption[];
  /** Shown while nothing is chosen, as the shared Select's placeholder. */
  placeholder?: string;
  searchPlaceholder: string;
  /** Shown when the search matches no option. */
  emptyMessage: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Matches an option whose words start with the search's words, in any order
 * ("los ang", "angeles"), or whose value starts with the search; not cmdk's
 * fuzzy default, which matches scattered letters.
 */
function optionFilter(value: string, search: string, keywords?: string[]): number {
  const query = search.trim().toLowerCase();
  if (!query) {
    return 1;
  }
  const label = (keywords?.[0] ?? '').toLowerCase();
  if (label.startsWith(query) || value.toLowerCase().startsWith(query)) {
    return 1;
  }
  const labelWords = label.split(/[\s,]+/);
  return query.split(/\s+/).every((word) => labelWords.some((part) => part.startsWith(word)))
    ? 0.8
    : 0;
}

/**
 * A drop-down list with a search box, for lists too long to scroll. Closed,
 * it is the shared Select's trigger: the same classes, placeholder style and
 * arrow. Open, it lists the options under a search box that narrows them.
 */
function SearchableSelect({
  id,
  'aria-label': ariaLabel,
  value,
  onValueChange,
  options,
  placeholder = 'Select',
  searchPlaceholder,
  emptyMessage,
  disabled,
  className,
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);
  // Radix names the open list in aria-controls too; this states it here.
  const listId = React.useId();
  const chosen = value ? options.find((option) => option.value === value) : undefined;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={listId}
          disabled={disabled}
          data-slot="select-trigger"
          data-size="default"
          data-placeholder={chosen ? undefined : ''}
          className={cn(selectTriggerClassName, className)}
        >
          <span data-slot="select-value">{chosen ? chosen.label : placeholder}</span>
          <ChevronDownIcon aria-hidden className={selectChevronClassName} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        id={listId}
        align="start"
        className="tw:w-(--radix-popover-trigger-width) tw:min-w-[8rem] tw:p-0"
      >
        <Command filter={optionFilter} label={searchPlaceholder}>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyMessage}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  // The search reads the option's words as well as its value.
                  value={option.value}
                  keywords={[option.label]}
                  onSelect={() => {
                    onValueChange(option.value);
                    setOpen(false);
                  }}
                  className="tw:pr-8"
                >
                  {option.label}
                  {option.value === value && (
                    <CheckIcon aria-hidden className="tw:absolute tw:right-2 tw:size-4" />
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export { SearchableSelect };
