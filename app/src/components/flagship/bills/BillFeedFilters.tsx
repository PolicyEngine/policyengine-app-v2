import { useMemo } from 'react';
import { STATE_NAMES, type TrackedBill } from '@/api/billFeed';
import OptionSelect, { type SelectOption } from '@/components/flagship/OptionSelect';
import ScopePicker, { type ScopeOption } from '@/components/flagship/ScopePicker';
import { stateBillCounts, type BillFilters } from '@/libs/flagship/billFilters';
import { BILL_STAGE_LABELS, billStage } from '@/libs/flagship/billStage';

const LEVEL_OPTIONS: SelectOption[] = [
  { value: 'all', label: 'All levels' },
  { value: 'federal', label: 'Federal' },
  { value: 'state', label: 'State' },
];

/** Its share of the row beside the other filters. */
const FILTER_WIDTHS =
  'tw:min-w-[140px] tw:max-sm:w-full tw:@min-[612px]:w-full tw:@min-[612px]:min-w-0';

const ALL_STATES: ScopeOption[] = [{ code: 'all', label: 'All states' }];

interface BillFeedFiltersProps {
  /** The country's whole feed: the states and stages there are to pick. */
  bills: TrackedBill[];
  /** The bills the search leaves, which the state picker counts. */
  searched: TrackedBill[];
  value: BillFilters;
  onChange: (next: BillFilters) => void;
  /** Trigger styling shared with the neighboring search box. */
  controlStyle: React.CSSProperties;
}

/**
 * The bill feed's filters in one row, as dropdowns: level (all, federal,
 * state), one state once the level is state, and stage (all, enacted,
 * proposed — and failed, when the feed holds a bill that failed).
 */
export default function BillFeedFilters({
  bills,
  searched,
  value,
  onChange,
  controlStyle,
}: BillFeedFiltersProps) {
  const states = useMemo(() => {
    const codes = new Set(bills.flatMap((bill) => (bill.state ? [bill.state.toUpperCase()] : [])));
    return [...codes]
      .map((code) => ({ code: code.toLowerCase(), label: STATE_NAMES[code] ?? code }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [bills]);

  const stageOptions = useMemo(() => {
    const options: SelectOption[] = [
      { value: 'all', label: 'All stages' },
      { value: 'enacted', label: BILL_STAGE_LABELS.enacted },
      { value: 'proposed', label: BILL_STAGE_LABELS.proposed },
    ];
    if (value.stage === 'failed' || bills.some((bill) => billStage(bill.status) === 'failed')) {
      options.push({ value: 'failed', label: BILL_STAGE_LABELS.failed });
    }
    return options;
  }, [bills, value.stage]);

  return (
    // On a phone the menus share a row, half each. So they do where the
    // reforms page's filter row, the container these widths refer to, is
    // two cards wide or more, and they take its last card's column.
    <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3 tw:max-sm:grid tw:max-sm:grid-cols-2 tw:max-sm:[&>*]:w-full tw:@min-[612px]:grid tw:@min-[612px]:grid-cols-2 tw:@min-[612px]:[&>*]:w-full">
      <OptionSelect
        label="Level"
        value={value.level}
        options={LEVEL_OPTIONS}
        // A new level starts from all its states.
        onChange={(level) =>
          onChange({ ...value, level: level as BillFilters['level'], state: 'all' })
        }
        className={FILTER_WIDTHS}
        style={controlStyle}
      />
      {value.level === 'state' && states.length > 1 && (
        <ScopePicker
          label="State"
          value={value.state}
          onChange={(state) => onChange({ ...value, state })}
          states={states}
          scopes={ALL_STATES}
          counts={stateBillCounts(
            searched,
            value,
            states.map((state) => state.code)
          )}
          // Under the level and the stage, across both, where they share a row.
          triggerStyle={{ ...controlStyle, order: 1, gridColumn: '1 / -1' }}
        />
      )}
      <OptionSelect
        label="Stage"
        value={value.stage}
        options={stageOptions}
        onChange={(stage) => onChange({ ...value, stage: stage as BillFilters['stage'] })}
        className={FILTER_WIDTHS}
        style={controlStyle}
      />
    </div>
  );
}
