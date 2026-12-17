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
  /** Other words the search finds the option by, such as a county's state code. */
  keywords?: string[];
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
 * A text's words, in lower case, without punctuation, apostrophes or accents,
 * so a search typed on any keyboard finds them: "St. Louis, MO" gives st,
 * louis, mo; "Prince George's" gives prince, georges; "Doña Ana" gives dona,
 * ana.
 */
function wordsOf(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['\u2019]/g, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * How well an option matches the search, for cmdk, which lists the best
 * first, keeps the list's order among equals, and leaves out 0. The search's
 * words are read as `wordsOf` gives them, against the option's label (cmdk's
 * first keyword) and its other keywords. From best to worst:
 * - the search starts the label, ending on a whole word ("king" for King
 *   County), or starts the value;
 * - the search starts the label, ending part way into a word ("king" for
 *   Kings County);
 * - every word is a whole word of the option, in any order ("harris tx");
 * - every word starts one ("st louis" also finds Louisiana's parishes).
 * Within the first two, shorter labels come first, so a county named by the
 * whole search leads. Not cmdk's fuzzy default, which matches scattered
 * letters.
 */
function optionFilter(value: string, search: string, keywords?: string[]): number {
  const searchWords = wordsOf(search);
  if (searchWords.length === 0) {
    return 1;
  }
  const [label = '', ...otherKeywords] = keywords ?? [];
  const labelWords = wordsOf(label);
  if (value.startsWith(search.trim())) {
    return 1;
  }
  const lastIndex = searchWords.length - 1;
  const startsLabel = searchWords.every((word, index) =>
    index < lastIndex ? labelWords[index] === word : labelWords[index]?.startsWith(word)
  );
  if (startsLabel) {
    const wordsAfterSearch = Math.min(labelWords.length - searchWords.length, 50) / 1000;
    const endsOnWholeWord = labelWords[lastIndex] === searchWords[lastIndex];
    return (endsOnWholeWord ? 1 : 0.9) - wordsAfterSearch;
  }
  const optionWords = [...labelWords, ...otherKeywords.flatMap(wordsOf)];
  if (searchWords.every((word) => optionWords.includes(word))) {
    return 0.8;
  }
  return searchWords.every((word) => optionWords.some((part) => part.startsWith(word))) ? 0.6 : 0;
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
          <CommandInput
            placeholder={searchPlaceholder}
            // 16 px on a phone, so the browser does not zoom in to type.
            className="tw:max-sm:text-base"
          />
          <CommandList>
            <CommandEmpty>{emptyMessage}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  // The search reads the option's words as well as its value.
                  value={option.value}
                  keywords={[option.label, ...(option.keywords ?? [])]}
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
