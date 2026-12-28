import type { CSSProperties } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui';
import { cn } from '@/lib/utils';

export interface SelectOption<Value extends string = string> {
  value: Value;
  label: string;
}

/** The look of every such menu, closed: also of one with a search (SearchableSelect). */
export const OPTION_MENU_CLASS =
  'tw:cursor-pointer tw:hover:border-primary-500 tw:max-sm:min-h-10 tw:max-sm:min-w-0';
/** The look of its rows. */
export const OPTION_ROW_CLASS = 'tw:cursor-pointer tw:max-sm:min-h-10';

interface OptionSelectProps<Value extends string> {
  /** Its name for a screen reader, where no text beside it names it. */
  label?: string;
  /** The ID of the text beside it that names it. */
  labelledBy?: string;
  value: Value;
  options: readonly SelectOption<Value>[];
  onChange: (value: Value) => void;
  size?: 'sm' | 'default';
  /** How wide it is among its neighbors. */
  className?: string;
  style?: CSSProperties;
}

/** A choice among a few options as a dropdown, tall enough to tap on a phone. */
export default function OptionSelect<Value extends string>({
  label,
  labelledBy,
  value,
  options,
  onChange,
  size,
  className,
  style,
}: OptionSelectProps<Value>) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as Value)}>
      <SelectTrigger
        aria-label={label}
        aria-labelledby={labelledBy}
        size={size}
        className={cn('tw:w-auto', OPTION_MENU_CLASS, className)}
        style={style}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} className={OPTION_ROW_CLASS}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
