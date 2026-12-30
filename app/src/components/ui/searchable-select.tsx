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
  /** The ID of the text beside it that names it. */
  'aria-labelledby'?: string;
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
  /** As the shared Select's. */
  size?: 'sm' | 'default';
  className?: string;
  style?: React.CSSProperties;
  /** The rows' own classes, such as a height to tap. */
  optionClassName?: string;
}

/**
 * A text's words, in lower case, without punctuation, apostrophes or accents,
 * so a search typed on any keyboard finds them: "St. Louis, MO" gives st,
 * louis, mo; "Prince George's" gives prince, georges; "Doña Ana" gives dona,
 * ana. With `apostrophe` ' ', an apostrophe splits a word instead: "O'Brien"
 * gives o, brien.
 */
function wordsOf(text: string, apostrophe: '' | ' ' = ''): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['\u2019]/g, apostrophe)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * How well an option matches the search: the list shows the best first, in
 * the list's order among equals, and leaves out 0. The search's words are
 * read as `wordsOf` gives them, against the option's label and its other
 * keywords. From best to worst:
 * - the search starts the label, ending on a whole word ("king" for King
 *   County), or starts the value;
 * - the search starts the label, ending part way into a word ("king" for
 *   Kings County);
 * - every word is a whole word of the option, in any order ("harris tx",
 *   or "o brien" for O'Brien);
 * - every word starts one ("st louis" also finds Louisiana's parishes).
 * Within the first two, labels with fewer words after the search, before any
 * comma, come first, so a county named by the whole search leads whatever its
 * state's name. Not cmdk's fuzzy default, which matches scattered letters.
 */
function optionFilter(search: string, option: SearchableSelectOption): number {
  const { value, label, keywords: otherKeywords = [] } = option;
  const searchWords = wordsOf(search);
  if (searchWords.length === 0) {
    return 1;
  }
  const labelWords = wordsOf(label);
  if (value.startsWith(search.trim())) {
    return 1;
  }
  const lastIndex = searchWords.length - 1;
  const startsLabel = searchWords.every((word, index) =>
    index < lastIndex ? labelWords[index] === word : labelWords[index]?.startsWith(word)
  );
  if (startsLabel) {
    const wordsBeforeComma = wordsOf(label.split(',')[0]).length;
    const wordsAfterSearch =
      Math.min(Math.max(wordsBeforeComma - searchWords.length, 0), 50) / 1000;
    const endsOnWholeWord = labelWords[lastIndex] === searchWords[lastIndex];
    return (endsOnWholeWord ? 1 : 0.9) - wordsAfterSearch;
  }
  const optionWords = [
    ...labelWords,
    ...wordsOf(label, ' '),
    ...otherKeywords.flatMap((keyword) => wordsOf(keyword)),
  ];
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
  'aria-labelledby': ariaLabelledBy,
  value,
  onValueChange,
  options,
  placeholder = 'Select',
  searchPlaceholder,
  emptyMessage,
  disabled,
  size = 'default',
  className,
  style,
  optionClassName,
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);
  // Radix names the open list in aria-controls too; this states it here.
  const listId = React.useId();
  const chosen = value ? options.find((option) => option.value === value) : undefined;
  const [search, setSearch] = React.useState('');
  // The list filters and orders the options itself, not cmdk: cmdk leaves
  // options that a shorter search shows again unsorted, after the matches it
  // had sorted.
  const shownOptions = React.useMemo(() => {
    if (!search.trim()) {
      return options;
    }
    return options
      .map((option, place) => ({ option, place, score: optionFilter(search, option) }))
      .filter(({ score }) => score > 0)
      .sort((left, right) => right.score - left.score || left.place - right.place)
      .map(({ option }) => option);
  }, [options, search]);
  // Each new search shows its best match at the top, however far the list
  // was scrolled; cmdk highlights that match but doesn't scroll to it.
  const listRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = 0;
    }
  }, [search]);
  const setListOpen = (next: boolean) => {
    setOpen(next);
    // Clearing on close would remount every option during the exit animation.
    if (next) {
      setSearch('');
    }
  };
  return (
    <Popover open={open} onOpenChange={setListOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-expanded={open}
          aria-controls={listId}
          disabled={disabled}
          data-slot="select-trigger"
          data-size={size}
          data-placeholder={chosen ? undefined : ''}
          className={cn(selectTriggerClassName, className)}
          style={style}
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
        <Command shouldFilter={false} label={searchPlaceholder}>
          <CommandInput
            value={search}
            onValueChange={setSearch}
            placeholder={searchPlaceholder}
            // 16 px on a phone, so the browser does not zoom in to type.
            className="tw:max-sm:text-base"
          />
          <CommandList ref={listRef}>
            <CommandEmpty>{emptyMessage}</CommandEmpty>
            <CommandGroup>
              {/* Register only the first match for cmdk's initial highlight and empty state.
                  forceMount skips the selected-row lookup when each other match unmounts. */}
              {shownOptions.map((option, index) => (
                <CommandItem
                  key={option.value}
                  forceMount={index > 0}
                  value={option.value}
                  onSelect={() => {
                    onValueChange(option.value);
                    setListOpen(false);
                  }}
                  className={cn('tw:pr-8', optionClassName)}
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
