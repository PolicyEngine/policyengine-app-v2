import { useEffect, useRef, useState } from 'react';
import { IconCheck } from '@tabler/icons-react';
import { Input, Switch } from '@/components/ui';
import { colors, spacing } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { cn } from '@/lib/utils';
import { isUnlimitedValue } from '@/libs/draftReform';
import type { NameListWindow } from '@/libs/flagship/nameList';
import { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import {
  CURRENCY_UNIT_SYMBOLS,
  dateValueToIso,
  displayValue,
  formatValue,
  getCurrentValue,
  isNameList,
  isoToDateValue,
  isPercentageUnit,
  moneyDigits,
  SET_BY_FORMULA_SHORT,
  yesNoText,
} from '@/utils/parameterValues';
import { coerceByUnit } from '@/utils/valueCoercion';
import ListValueInput, { type BesideLayout } from './ListValueInput';
import PolicyDatePicker from './PolicyDatePicker';

interface ValueInputProps {
  param: ParameterMetadata;
  value: any;
  onChange: (value: any) => void;
  /** The box's name, where no labelled wrapper names it. */
  ariaLabel?: string;
  /** Current law for the value's year, which a list's checklist leads with. */
  baseline?: unknown;
  /** For a list: the list it came in with, which a checklist gives back (see ListValueInput). */
  original?: unknown;
  /** For a list: other names it has held, which set a name's count in its checklist. */
  listNames?: readonly string[];
  /** For a list: the dates its change applies to, whose locks its checklist keeps. */
  dates?: NameListWindow;
  /** For a list: its checklist sits beside current law's list (see ListsSideBySide). */
  beside?: BesideLayout;
}

/** What a value with no limit reads as, in place of "Infinity". */
export const NO_LIMIT = 'No limit';

/**
 * A stored value as the box shows it: rates as percentages, amounts of
 * money to the penny, without float noise. An uprated amount such as
 * 346.366589511 shows as 346.37; the stored value changes only when typed.
 */
function displayText(value: unknown, percentage: boolean, money: boolean): string {
  if (typeof value !== 'number') {
    return '';
  }
  const shown = Number((percentage ? value * 100 : value).toPrecision(12));
  return String(money ? Math.round(shown * 100) / 100 : shown);
}

/**
 * A number box for a reform value. It looks like the policy editor's
 * box, but the field can be emptied while typing — the editor's box
 * refuses an empty field, so the last digit can't be deleted — and an
 * empty field left behind means 0. Finishing an edit (leaving the box,
 * or Enter) shows a check that the new value is kept. A yes/no value gets
 * a switch, and a list of names a checklist.
 */
export default function ValueInput({
  param,
  value,
  onChange,
  ariaLabel,
  baseline,
  original,
  listNames,
  dates,
  beside,
}: ValueInputProps) {
  if (isNameList(value) || isNameList(baseline) || isNameList(getCurrentValue(param.values))) {
    return (
      <ListValueInput
        param={param}
        value={value}
        onChange={onChange}
        baseline={baseline}
        ariaLabel={ariaLabel}
        original={original}
        listNames={listNames}
        dates={dates}
        beside={beside}
      />
    );
  }
  if (isYesNoValue(param, value) || isYesNoValue(param, baseline)) {
    return <YesNoInput value={value} onChange={onChange} ariaLabel={ariaLabel} />;
  }
  if (param.unit === 'date') {
    return <DateValueInput param={param} value={value} onChange={onChange} ariaLabel={ariaLabel} />;
  }
  return <NumberInput param={param} value={value} onChange={onChange} ariaLabel={ariaLabel} />;
}

/**
 * Whether a value is set as yes or no: its unit says so, or it is true or
 * false under another unit (a few of Massachusetts' are, as money).
 */
export function isYesNoValue(
  param: Pick<ParameterMetadata, 'unit'> | undefined,
  value: unknown
): boolean {
  return param?.unit === 'bool' || typeof value === 'boolean';
}

/** Some models store yes and no as 1 and 0. */
export const asYes = (value: unknown): boolean => value === true || value === 1;

/** A yes/no value: a switch between its two words, in a box like the others. */
function YesNoInput({
  value,
  onChange,
  ariaLabel,
}: Pick<ValueInputProps, 'value' | 'onChange' | 'ariaLabel'>) {
  const checked = asYes(value);
  const word = (stands: boolean) => (
    <span
      className={`tw:text-sm ${checked === stands ? 'tw:font-semibold tw:text-gray-900' : 'tw:text-gray-400'}`}
    >
      {yesNoText(stands)}
    </span>
  );
  return (
    <div
      data-slot="yes-no"
      className="tw:flex tw:h-9 tw:w-full tw:items-center tw:justify-between tw:gap-1 tw:bg-white tw:px-2 tw:max-sm:min-h-10 tw:@min-[480px]:px-3"
      style={{
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.element,
      }}
    >
      {word(false)}
      <Switch checked={checked} onCheckedChange={onChange} aria-label={ariaLabel} />
      {word(true)}
    </div>
  );
}

/** The first and last days a date value's calendar offers. */
const DATE_VALUE_FIRST_DAY = '1900-01-01';
const DATE_VALUE_LAST_DAY = '2100-12-31';

/**
 * A value whose unit is a date (20210401), set with the calendar Build's
 * custom dates use, as the country writes dates, rather than typed as
 * eight digits. A day picked is stored as eight digits again.
 */
function DateValueInput({ param, value, onChange, ariaLabel }: ValueInputProps) {
  const setDate = dateValueToIso(value);
  // A value that is no date, such as a first bracket's 0, reads as it is and
  // opens the calendar on current law's, or today.
  const isoDate =
    setDate ??
    dateValueToIso(getCurrentValue(param.values)) ??
    new Date().toISOString().slice(0, 10);
  return (
    <div className="tw:min-w-0 tw:flex-1">
      <PolicyDatePicker
        label={ariaLabel ?? 'Date'}
        value={isoDate}
        onChange={(next) => onChange(isoToDateValue(next))}
        minDate={DATE_VALUE_FIRST_DAY}
        maxDate={DATE_VALUE_LAST_DAY}
        rangeStart={isoDate}
        rangeEnd={isoDate}
        presets={[]}
        text={setDate ? undefined : formatValue(value, param.unit ?? null)}
      />
    </div>
  );
}

/**
 * A value laid out as the number box lays it out — its "$" at the same
 * place, its digits where the box's digits sit, its "%" after them — so
 * a column of read-only values lines up with the box above or beside it.
 * `boxed` matches the box's height too, for a cell in the box's row.
 */
export function ValueDisplay({
  param,
  value,
  boxed = false,
  style,
}: {
  param: ParameterMetadata;
  value: unknown;
  boxed?: boolean;
  style?: React.CSSProperties;
}) {
  // Build's page: a date is written as its country writes dates.
  const countryId = useCurrentCountry();
  const percentage = isPercentageUnit(param.unit);
  const prefix = CURRENCY_UNIT_SYMBOLS[String(param.unit)] ?? '';
  // A date is stored as a number (20210401), but reads as a date, not an amount.
  const numeric = typeof value === 'number' && Number.isFinite(value) && param.unit !== 'date';
  // A negative amount reads as formatValue writes it, "−£5", not "£ -5":
  // the sign goes before the symbol, so the symbol leaves its column.
  const signedAmount = numeric && Boolean(prefix) && value < 0;
  const magnitude = numeric
    ? Number((percentage ? value * 100 : value).toPrecision(12)).toLocaleString(
        'en-US',
        // Money shows pence or cents, as formatValue does.
        prefix ? moneyDigits(value) : { maximumFractionDigits: 6 }
      )
    : '';
  const digits = signedAmount
    ? `−${prefix}${magnitude.replace(/^-/, '')}`
    : numeric
      ? magnitude
      : isUnlimitedValue(value)
        ? NO_LIMIT
        : // Null: an amount current law leaves to a formula.
          value === null
          ? SET_BY_FORMULA_SHORT
          : displayValue(value, param.unit ?? null, countryId);
  const prefixed = numeric && Boolean(prefix) && !signedAmount;
  return (
    <div
      className="tw:relative tw:flex tw:items-center tw:text-sm"
      style={{ height: boxed ? 36 : undefined, whiteSpace: 'nowrap', ...style }}
    >
      {prefixed && (
        <span className="tw:pointer-events-none tw:absolute tw:left-3 tw:text-gray-500">
          {prefix}
        </span>
      )}
      {/* The box's digits sit inside its 1px border. */}
      <span className={prefixed ? 'tw:pl-7' : 'tw:pl-3'} style={{ marginLeft: 1 }}>
        {digits}
      </span>
      {numeric && percentage && <span className="tw:ml-1 tw:text-gray-500">%</span>}
    </div>
  );
}

function NumberInput({ param, value, onChange, ariaLabel }: ValueInputProps) {
  const percentage = isPercentageUnit(param.unit);
  const prefix = CURRENCY_UNIT_SYMBOLS[String(param.unit)] ?? '';
  // No limit reads as an empty box that says so; typing a number sets one.
  const unlimited = isUnlimitedValue(value);
  // So does an amount current law leaves to a formula (null).
  const byFormula = value === null;
  // While focused, the box shows what is typed, even an empty field;
  // otherwise, the value it stands for.
  const [typed, setTyped] = useState<string | null>(null);
  // The value when editing began, so finishing can tell whether it changed.
  const startValue = useRef<unknown>(null);
  const [saved, setSaved] = useState(false);
  // A click's mouseup would put the cursor where the click landed, inside
  // the digits; the first one after focus keeps the whole number selected.
  const keepSelection = useRef(false);
  const savedTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(savedTimer.current), []);

  const commit = (text: string) => {
    const number = coerceByUnit(text, param.unit) as number;
    const next = percentage ? number / 100 : number;
    onChange(next);
    return next;
  };

  const confirmSaved = () => {
    setSaved(true);
    window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setSaved(false), 1600);
  };

  return (
    <div className="tw:relative tw:flex tw:flex-1 tw:items-center">
      {prefix && (
        <span className="tw:pointer-events-none tw:absolute tw:left-3 tw:text-sm tw:text-gray-500">
          {prefix}
        </span>
      )}
      <Input
        type="number"
        min={0}
        aria-label={ariaLabel}
        placeholder={unlimited ? NO_LIMIT : byFormula ? SET_BY_FORMULA_SHORT : undefined}
        value={typed ?? displayText(value, percentage, Boolean(prefix))}
        onFocus={(event) => {
          startValue.current = value;
          setSaved(false);
          setTyped(displayText(value, percentage, Boolean(prefix)));
          // Typing replaces the whole number, not digits inside it.
          event.currentTarget.select();
          keepSelection.current = true;
        }}
        onMouseUp={(event) => {
          if (keepSelection.current) {
            keepSelection.current = false;
            event.preventDefault();
            event.currentTarget.select();
          }
        }}
        onKeyDown={(event) => {
          // Enter finishes the edit, as leaving the box does.
          if (event.key === 'Enter') {
            event.currentTarget.blur();
          }
        }}
        onChange={(event) => {
          const text = event.target.value;
          // Only a focused box holds typed text; a change from elsewhere commits as is.
          if (typed !== null) {
            setTyped(text);
          }
          // An empty field waits for the next digit, or for leaving.
          if (text !== '') {
            commit(text);
          }
        }}
        onBlur={(event) => {
          let final = value;
          // "1." or "-" reads as empty to a number box but is not. Left
          // empty, no limit stays no limit and a formula stays a formula;
          // any other box means 0.
          if (
            event.target.value === '' &&
            !event.target.validity.badInput &&
            !unlimited &&
            !byFormula
          ) {
            final = commit('0');
          }
          if (
            typeof final === 'number' &&
            !(
              typeof startValue.current === 'number' && Math.abs(final - startValue.current) < 1e-12
            )
          ) {
            confirmSaved();
          }
          keepSelection.current = false;
          setTyped(null);
        }}
        className={cn(
          // Words too long for the box, as "Set by formula" may be, end with
          // "…". A number never does: its size would be lost.
          'tw:placeholder-shown:text-ellipsis',
          prefix && 'tw:pl-7',
          // Room on the right for the % sign, the check, or both.
          percentage && saved ? 'tw:pr-12' : (percentage || saved) && 'tw:pr-7'
        )}
        style={{
          flex: 1,
          // The ring flashes as the check appears, then settles.
          boxShadow: saved ? `0 0 0 2px ${colors.primary[300]}` : undefined,
          transition: 'box-shadow 300ms ease',
        }}
      />
      <span
        aria-hidden
        className="tw:pointer-events-none tw:absolute"
        style={{
          right: percentage ? 28 : 10,
          display: 'inline-flex',
          color: colors.primary[600],
          opacity: saved ? 1 : 0,
          transform: saved ? 'scale(1)' : 'scale(0.6)',
          transition: 'opacity 200ms ease, transform 200ms ease',
        }}
      >
        <IconCheck size={14} stroke={2.5} />
      </span>
      <span role="status" className="tw:sr-only">
        {saved ? 'Saved' : ''}
      </span>
      {percentage && (
        <span className="tw:pointer-events-none tw:absolute tw:right-3 tw:text-sm tw:text-gray-500">
          %
        </span>
      )}
    </div>
  );
}
