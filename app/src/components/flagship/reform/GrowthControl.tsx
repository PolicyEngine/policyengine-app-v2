import { useRef, useState, type KeyboardEvent } from 'react';
import IndexedTo, { IndexLink } from '@/components/flagship/IndexedTo';
import { InfoIconButton, type ExplainedChoice } from '@/components/flagship/InfoIconButton';
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import type {
  Growth,
  GrowthOption,
  GrowthRounding,
  Indexing,
  RoundMode,
} from '@/libs/flagship/uprating';

interface GrowthControlProps {
  /** The year the value is set from */
  year: number;
  lastYear: number;
  /** The value's name, for assistive technology: each value has a link of its own. */
  valueName: string;
  /** How the value moves now. */
  indexing: Indexing;
  options: GrowthOption[];
  /** Years a series has a level for, to offer as base years: the pop-up's choice, not the applied one */
  seriesYearsFor: (growth: Growth) => number[];
  /** The amount as the hint quotes it, e.g. "$2,500" */
  amountText: string;
  /** "$" or "£", for the rounding steps */
  currency: string;
  /** Whether it is one of several values, which can all be indexed alike. */
  several: boolean;
  onChange: (indexing: Indexing, toAll: boolean) => void;
}

/** Which values the pop-up changes. */
const SCOPES = [
  { value: 'one', label: 'This value', explanation: 'Only the amount whose link you clicked.' },
  {
    value: 'all',
    label: 'All values',
    explanation: 'Every amount of this parameter, changed or not.',
  },
];

/** Steps laws round indexed amounts to. */
const ROUND_STEPS = [1, 5, 10, 25, 50, 100, 500, 1000, 5000];

const ROUND_MODES: Array<{ value: RoundMode; label: string }> = [
  { value: 'down', label: 'down to' },
  { value: 'nearest', label: 'to the nearest' },
  { value: 'up', label: 'up to' },
];

const money = (currency: string, step: number) =>
  `${currency}${step < 1 ? step.toFixed(2) : step.toLocaleString('en-US')}`;

function MiniSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        aria-label={label}
        size="sm"
        className="tw:w-auto tw:cursor-pointer tw:bg-white tw:hover:border-primary-500"
        style={{ fontFamily: typography.fontFamily.primary }}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} className="tw:cursor-pointer">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** ", rounded down to a multiple of $50" — or nothing, for whole units to the nearest. */
function roundingPhrase({ roundTo, round }: GrowthRounding, currency: string): string {
  if (round === 'nearest') {
    return roundTo === 1 || roundTo === 0.01 ? '' : `, to the nearest ${money(currency, roundTo)}`;
  }
  return `, rounded ${round} to a multiple of ${money(currency, roundTo)}`;
}

/** What an indexing does to an amount, as the formula it applies. */
function hint(
  { growth, timing, rounding }: Indexing,
  amountText: string,
  { year, options, currency }: GrowthControlProps
): string {
  if (growth === 'fixed') {
    return options.some((option) => option.value === 'current_law')
      ? `Every later year keeps the ${year} value. Current law would index it.`
      : `Every later year keeps the ${year} value.`;
  }
  const rounded = roundingPhrase(rounding, currency);
  if (growth === 'current_law') {
    return `From ${timing.start}, ${amountText} grows at current law's rate from ${timing.base}${rounded}.`;
  }
  const index = options.find((option) => option.value === growth)?.label;
  return `From ${timing.start}: ${amountText} × ${index} that year ÷ ${index} in ${timing.base}${rounded}.`;
}

/** The name of one of the pop-up's choices, with an icon that explains it. */
function FieldLabel({
  label,
  explanation,
  choices,
}: {
  label: string;
  explanation: string;
  choices?: ExplainedChoice[];
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: spacing.xs }}>
      <span
        style={{
          fontSize: typography.fontSize.xs,
          color: colors.text.secondary,
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
      <InfoIconButton
        explanation={explanation}
        choices={choices}
        tooltipMaxWidth={choices ? 300 : undefined}
      />
    </div>
  );
}

/**
 * What one value is indexed to, as a link in its row. It opens a pop-up that
 * holds every choice at once: the index, from which year, against which base
 * year, how it rounds, and whether the parameter's other values move alike.
 * Nothing changes until Apply, and then the later years show the indexed values.
 */
export default function GrowthControl(props: GrowthControlProps) {
  const {
    year,
    lastYear,
    valueName,
    indexing,
    options,
    seriesYearsFor,
    amountText,
    currency,
    several,
    onChange,
  } = props;
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(indexing);
  const [scope, setScope] = useState('one');
  const popUp = useRef<HTMLDivElement>(null);

  const steps = ROUND_STEPS.includes(pending.rounding.roundTo)
    ? ROUND_STEPS
    : [pending.rounding.roundTo, ...ROUND_STEPS].sort((a, b) => a - b);
  const starts = Array.from({ length: Math.max(lastYear - year, 0) }, (_, i) => year + 1 + i);
  const bases = seriesYearsFor(pending.growth).filter(
    (candidate) => candidate < pending.timing.start && candidate >= year - 10
  );
  const names = options
    .filter((option) => option.value === indexing.growth)
    .map((option) => option.label);

  const openWith = (next: boolean) => {
    // Each opening starts from what applies now, or from the first way offered.
    if (next) {
      const offered = options.some((option) => option.value === indexing.growth);
      setPending(offered ? indexing : { ...indexing, growth: options[0]?.value ?? 'fixed' });
      setScope('one');
    }
    setOpen(next);
  };

  // From the last control to the first, and back. The pop-up stops doing this
  // itself while an explanation, a pop-up of its own, is open.
  const keepTabInside = (event: KeyboardEvent<HTMLDivElement>) => {
    const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button')];
    const [end, start] = event.shiftKey
      ? [controls[0], controls.at(-1)]
      : [controls.at(-1), controls[0]];
    if (event.key === 'Tab' && document.activeElement === end) {
      event.preventDefault();
      start?.focus();
    }
  };

  const apply = () => {
    onChange(pending, scope === 'all');
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={openWith}>
      <PopoverTrigger asChild>
        <IndexLink aria-label={`${names.join(', ') || 'None'}: edit indexing of ${valueName}`}>
          {names.length > 0 ? <IndexedTo names={names} /> : 'None'}
        </IndexLink>
      </PopoverTrigger>
      <PopoverContent
        ref={popUp}
        align="start"
        // On its first menu: an icon that opened focused would open its explanation too.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          popUp.current?.querySelector<HTMLElement>('[role="combobox"]')?.focus();
        }}
        onKeyDown={keepTabInside}
        // Half of what its width leaves free on a phone, so it keeps off both edges.
        collisionPadding={16}
        aria-label="Indexing"
        style={{
          // Never wider than a phone's screen, less its edges.
          width: `min(360px, calc(100vw - ${spacing['3xl']}))`,
          // Scrolls where the screen is too low for it, as on a phone held sideways.
          maxHeight: 'var(--radix-popover-content-available-height)',
          overflowY: 'auto',
          padding: spacing.lg,
          fontFamily: typography.fontFamily.primary,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
          <span
            style={{
              fontSize: typography.fontSize.sm,
              fontWeight: typography.fontWeight.semibold,
              color: colors.text.primary,
            }}
          >
            Indexing
          </span>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'auto 1fr',
              alignItems: 'center',
              columnGap: spacing.md,
              rowGap: spacing.sm,
            }}
          >
            <FieldLabel
              label="Grow with"
              explanation={`What makes the amount change after ${year}.`}
              choices={options.flatMap(({ label, explanation }) =>
                explanation ? [{ label, explanation }] : []
              )}
            />
            <div>
              <MiniSelect
                label="Indexing"
                value={pending.growth}
                options={options}
                onChange={(next) => setPending((current) => ({ ...current, growth: next }))}
              />
            </div>
            {pending.growth !== 'fixed' && starts.length > 0 && (
              <>
                <FieldLabel
                  label="Starting"
                  explanation={`The first year the amount changes. Until then it stays at the ${year} value.`}
                />
                <div>
                  <MiniSelect
                    label="Indexing starts"
                    value={String(pending.timing.start)}
                    options={starts.map((start) => ({
                      value: String(start),
                      label: String(start),
                    }))}
                    // A later start keeps its base before it.
                    onChange={(next) =>
                      setPending((current) => ({
                        ...current,
                        timing: {
                          start: Number(next),
                          base: Math.min(current.timing.base, Number(next) - 1),
                        },
                      }))
                    }
                  />
                </div>
                {bases.length > 0 && (
                  <>
                    <FieldLabel
                      label="Base year"
                      explanation={`The year growth is measured from. In a year when ${pending.growth === 'current_law' ? "current law's amount" : 'the index'} is 5% higher than in ${pending.timing.base}, this amount is 5% above its ${year} value, before rounding.`}
                    />
                    <div>
                      <MiniSelect
                        label="Base year"
                        value={String(pending.timing.base)}
                        options={bases.map((base) => ({
                          value: String(base),
                          label: String(base),
                        }))}
                        onChange={(next) =>
                          setPending((current) => ({
                            ...current,
                            timing: { ...current.timing, base: Number(next) },
                          }))
                        }
                      />
                    </div>
                  </>
                )}
                <FieldLabel
                  label="Rounding"
                  explanation={`How each indexed amount is rounded. Rounded down to ${currency}50, ${currency}18,349 becomes ${currency}18,300.`}
                />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.xs }}>
                  <MiniSelect
                    label="Rounding"
                    value={pending.rounding.round}
                    options={ROUND_MODES}
                    onChange={(next) =>
                      setPending((current) => ({
                        ...current,
                        rounding: { ...current.rounding, round: next as RoundMode },
                      }))
                    }
                  />
                  <MiniSelect
                    label="Rounding step"
                    value={String(pending.rounding.roundTo)}
                    options={steps.map((step) => ({
                      value: String(step),
                      label: money(currency, step),
                    }))}
                    onChange={(next) =>
                      setPending((current) => ({
                        ...current,
                        rounding: { ...current.rounding, roundTo: Number(next) },
                      }))
                    }
                  />
                </div>
              </>
            )}
            {several && (
              <>
                <FieldLabel
                  label="Apply to"
                  explanation="Which amounts get this indexing."
                  choices={SCOPES}
                />
                <div>
                  <MiniSelect label="Apply to" value={scope} options={SCOPES} onChange={setScope} />
                </div>
              </>
            )}
          </div>
          <span
            style={{
              fontSize: typography.fontSize.xs,
              lineHeight: typography.lineHeight.relaxed,
              color: colors.text.tertiary,
            }}
          >
            {hint(pending, scope === 'all' ? 'each amount' : amountText, props)}
          </span>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: spacing.sm }}>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={apply}>
              Apply
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
