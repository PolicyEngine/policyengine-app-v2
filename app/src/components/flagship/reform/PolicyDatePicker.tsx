import dayjs, { Dayjs } from 'dayjs';
import { useState } from 'react';
import {
  IconCalendarEvent,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
} from '@tabler/icons-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui';
import { FOREVER } from '@/constants';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { dayLabel } from '@/libs/flagship/draftLabels';

export interface DatePreset {
  label: string;
  /** YYYY-MM-DD, or FOREVER for no end. */
  value: string;
}

interface PolicyDatePickerProps {
  /** "From" or "To": names the trigger for screen readers. */
  label: string;
  /** YYYY-MM-DD, or FOREVER for no end. */
  value: string;
  onChange: (value: string) => void;
  minDate: string;
  maxDate: string;
  /** The range being set, shaded on the calendar so both ends read together. */
  rangeStart: string;
  rangeEnd: string;
  /** The dates policies most often turn on, a click away. */
  presets: DatePreset[];
  /** What the box reads in place of `value`: what is set is no date. */
  text?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/** Countries whose calendars start the week on Monday; the rest start on Sunday, as the US does. */
const MONDAY_FIRST = new Set(['uk']);

/** The first day of a calendar week, as dayjs numbers it: 0 Sunday, 1 Monday. */
export const weekStartFor = (countryId: string): 0 | 1 => (MONDAY_FIRST.has(countryId) ? 1 : 0);
const MONTHS = Array.from({ length: 12 }, (_, month) => dayjs().month(month).format('MMMM'));

/** A policy date as the country writes it: "Jan 1, 2026" in the US, "1 Jan 2026" in the UK. */
export const formatPolicyDate = (value: string, countryId: string = 'us') =>
  value === FOREVER ? 'No end date' : dayLabel(value, countryId);

/**
 * The month and year menus draw their own downward arrow, like the month
 * arrows beside them, in place of the browser's. Hiding the browser's arrow
 * also drops the 4px the browser put before the words, so the words' own
 * padding is 8px, where the browser's menu had them. The arrow's ink fills
 * the middle of its 16px box, leaving about 3px either side, so the box sits
 * 6px inside the menu's right end: its ink is then about as far from that end
 * as the words' ink from the left one (10px in Chrome). The menu's right
 * padding holds the box with 4px to spare, so the longest month stays clear.
 */
const MENU_BORDER = 1;
const MENU_WORDS_PADDING = 8;
const MENU_ARROW_SIZE = 16;
const MENU_ARROW_INSET = 6;
const MENU_ARROW_ROOM = MENU_ARROW_INSET + MENU_ARROW_SIZE + 4 - MENU_BORDER;

const selectStyle: React.CSSProperties = {
  width: '100%',
  height: 28,
  padding: `0 ${MENU_ARROW_ROOM}px 0 ${MENU_WORDS_PADDING}px`,
  appearance: 'none',
  cursor: 'pointer',
  border: `${MENU_BORDER}px solid ${colors.border.light}`,
  borderRadius: spacing.radius.element,
  background: colors.background.primary,
  fontSize: typography.fontSize.sm,
  fontWeight: typography.fontWeight.medium,
  fontFamily: typography.fontFamily.primary,
  color: colors.text.primary,
};

const menuArrow: React.CSSProperties = {
  position: 'absolute',
  top: '50%',
  right: MENU_ARROW_INSET,
  transform: 'translateY(-50%)',
  color: colors.text.secondary,
  pointerEvents: 'none',
};

/** A month or year menu with its arrow; `grow` lets it take the row's spare width. */
function MenuWithArrow({
  grow = false,
  ...menu
}: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'style'> & { grow?: boolean }) {
  return (
    <span style={{ position: 'relative', display: 'inline-flex', flex: grow ? 1 : undefined }}>
      <select {...menu} style={selectStyle} />
      <IconChevronDown size={MENU_ARROW_SIZE} aria-hidden style={menuArrow} />
    </span>
  );
}

const navButton: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 28,
  height: 28,
  border: 'none',
  borderRadius: spacing.radius.element,
  color: colors.text.secondary,
};

/**
 * A date for a policy change. Policy dates sit years apart, so the month
 * and year are menus rather than a month-by-month walk; the range being
 * set is shaded; and the dates changes usually take — the start of a
 * year, mid-year, no end — are one click.
 */
export default function PolicyDatePicker({
  label,
  value,
  onChange,
  minDate,
  maxDate,
  rangeStart,
  rangeEnd,
  presets,
  text,
}: PolicyDatePickerProps) {
  const countryId = useCurrentCountry();
  const shownText = text ?? formatPolicyDate(value, countryId);
  const [open, setOpen] = useState(false);
  const anchor = value === FOREVER ? rangeStart : value;
  const [view, setView] = useState<Dayjs>(dayjs(anchor).startOf('month'));

  const min = dayjs(minDate);
  const max = dayjs(maxDate);
  const years = Array.from({ length: max.year() - min.year() + 1 }, (_, i) => min.year() + i);
  const shadeEnd = rangeEnd === FOREVER ? max : dayjs(rangeEnd);
  const start = dayjs(rangeStart);

  const weekStart = weekStartFor(countryId);
  const weekdays = [...WEEKDAYS.slice(weekStart), ...WEEKDAYS.slice(0, weekStart)];
  const first = view.startOf('month');
  // Days shown before the 1st: back to the week's first day.
  const lead = (first.day() - weekStart + 7) % 7;
  const days = Array.from({ length: 42 }, (_, i) => first.subtract(lead, 'day').add(i, 'day'));
  const canBack = view.isAfter(min, 'month');
  const canForward = view.isBefore(max, 'month');

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        // Open on the month of the date being set.
        if (next) {
          setView(dayjs(anchor).startOf('month'));
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${label}: ${shownText}`}
          // Its height a class, so a row of taller boxes can match it; its space inside
          // too, as a phone's box is only just as wide as a date.
          data-slot="date-picker"
          // Resting colours are classes, as inline ones would override the hover class.
          className={`tw:h-9 tw:gap-2 tw:px-3 tw:@max-[480px]:gap-1.5 tw:@max-[480px]:px-2 tw:cursor-pointer tw:transition-colors tw:hover:border-primary-500 ${open ? 'tw:border-primary-500' : 'tw:border-border-light'}`}
          style={{
            display: 'flex',
            alignItems: 'center',
            width: '100%',
            borderWidth: 1,
            borderStyle: 'solid',
            borderRadius: spacing.radius.container,
            background: colors.background.primary,
            fontSize: typography.fontSize.sm,
            fontFamily: typography.fontFamily.primary,
            color: colors.text.primary,
            textAlign: 'left',
          }}
        >
          <IconCalendarEvent size={16} color={colors.text.tertiary} aria-hidden />
          <span style={{ flex: 1 }}>{shownText}</span>
          <IconChevronDown size={14} color={colors.text.tertiary} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" style={{ width: 300, padding: spacing.md }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: spacing.xs,
            marginBottom: spacing.sm,
          }}
        >
          <button
            type="button"
            aria-label="Previous month"
            disabled={!canBack}
            onClick={() => setView((current) => current.subtract(1, 'month'))}
            className="tw:cursor-pointer tw:bg-transparent tw:enabled:hover:bg-gray-100 tw:disabled:cursor-default tw:disabled:opacity-30"
            style={navButton}
          >
            <IconChevronLeft size={16} />
          </button>
          <MenuWithArrow
            grow
            aria-label="Month"
            value={view.month()}
            onChange={(event) => setView((current) => current.month(Number(event.target.value)))}
          >
            {MONTHS.map((name, month) => (
              <option key={name} value={month}>
                {name}
              </option>
            ))}
          </MenuWithArrow>
          <MenuWithArrow
            aria-label="Year"
            value={view.year()}
            onChange={(event) => setView((current) => current.year(Number(event.target.value)))}
          >
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </MenuWithArrow>
          <button
            type="button"
            aria-label="Next month"
            disabled={!canForward}
            onClick={() => setView((current) => current.add(1, 'month'))}
            className="tw:cursor-pointer tw:bg-transparent tw:enabled:hover:bg-gray-100 tw:disabled:cursor-default tw:disabled:opacity-30"
            style={navButton}
          >
            <IconChevronRight size={16} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', rowGap: 2 }}>
          {weekdays.map((day) => (
            <span
              key={day}
              style={{
                padding: `${spacing.xs} 0`,
                textAlign: 'center',
                fontSize: typography.fontSize.xs,
                fontWeight: typography.fontWeight.medium,
                color: colors.text.tertiary,
              }}
            >
              {day}
            </span>
          ))}
          {days.map((day) => {
            const iso = day.format('YYYY-MM-DD');
            const inMonth = day.month() === view.month();
            const disabled = day.isBefore(min, 'day') || day.isAfter(max, 'day');
            const selected = iso === value;
            const isEnd = iso === rangeStart || iso === rangeEnd;
            const inRange = !day.isBefore(start, 'day') && !day.isAfter(shadeEnd, 'day');
            return (
              <div
                key={iso}
                // The range reads as one band across the week.
                style={{ background: inRange && inMonth ? colors.primary[50] : undefined }}
              >
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={dayLabel(day, countryId, { long: true })}
                  aria-pressed={selected}
                  onClick={() => choose(iso)}
                  className={
                    selected
                      ? undefined
                      : 'tw:cursor-pointer tw:bg-transparent tw:enabled:hover:bg-primary-100'
                  }
                  style={{
                    width: '100%',
                    height: 32,
                    border: isEnd && !selected ? `1px solid ${colors.primary[500]}` : 'none',
                    borderRadius: spacing.radius.element,
                    background: selected ? colors.primary[600] : undefined,
                    fontSize: typography.fontSize.sm,
                    fontWeight: selected || isEnd ? typography.fontWeight.semibold : undefined,
                    fontFamily: typography.fontFamily.primary,
                    color: selected
                      ? colors.white
                      : !inMonth || disabled
                        ? colors.gray[300]
                        : inRange
                          ? colors.primary[800]
                          : colors.text.primary,
                    cursor: disabled ? 'default' : undefined,
                  }}
                >
                  {day.date()}
                </button>
              </div>
            );
          })}
        </div>

        {presets.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: spacing.xs,
              marginTop: spacing.md,
              paddingTop: spacing.md,
              borderTop: `1px solid ${colors.border.light}`,
            }}
          >
            {presets.map((preset) => {
              const chosen = preset.value === value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => choose(preset.value)}
                  className={`tw:cursor-pointer tw:transition-colors tw:hover:border-primary-500 ${chosen ? 'tw:border-primary-500' : 'tw:border-border-light'}`}
                  style={{
                    padding: `2px ${spacing.sm}`,
                    borderWidth: 1,
                    borderStyle: 'solid',
                    borderRadius: 999,
                    background: chosen ? colors.primary[50] : colors.background.primary,
                    fontSize: typography.fontSize.xs,
                    fontFamily: typography.fontFamily.primary,
                    color: chosen ? colors.primary[700] : colors.text.secondary,
                  }}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
