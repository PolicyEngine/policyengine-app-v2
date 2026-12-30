import dayjs from 'dayjs';
import { useState } from 'react';
import BulletedLists from '@/components/flagship/BulletedLists';
import { Button } from '@/components/ui';
import { FOREVER } from '@/constants';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useNameLabels } from '@/hooks/useNameLabels';
import { dayLabel, periodLabel } from '@/libs/flagship/draftLabels';
import { nameListChange, nameListChangeLock } from '@/libs/flagship/nameList';
import type { ParameterGroup, ParameterGroupMember } from '@/libs/flagship/parameterGroups';
import { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import { isNameList } from '@/utils/parameterValues';
import { useDraftListWords } from './draftListEditor';
import { groupBlocks } from './groupBlocks';
import { lockReason } from './ListValueInput';
import ParameterValueRows, { type ParameterValueRow } from './ParameterValueRows';
import PolicyDatePicker, { DatePreset, formatPolicyDate } from './PolicyDatePicker';

/** A value the row's details edit, with the lists it came into the draft with. */
export interface EditedMember extends ParameterGroupMember {
  /**
   * For a list the reform changed when it came into the draft (see
   * DraftProvision.listOrigin): each year's list, which that year's
   * checklist gives back.
   */
  listOrigin?: {
    /** Every name any of its lists held, for the checklist to offer. */
    names: readonly string[];
    /** The list for a year. */
    at: (year: number) => unknown;
    /** The list on a date. */
    on: (date: string) => unknown;
  };
}

interface CustomDatesEditorProps {
  members: EditedMember[];
  parameters: ParameterMetadataCollection;
  /** The first day the report year covers, where the range starts out. */
  defaultStart: string;
  minDate: string;
  maxDate: string;
  /** What is in effect on a date: the reform's value, or current law. */
  valueOn: (path: string, date: string) => any;
  baselineOn: (path: string, date: string) => any;
  /** When the change in effect on a date applies, as a row's "Effective" says it. */
  effectiveOn: (
    path: string,
    date: string
  ) => Pick<ParameterValueRow, 'effective' | 'effectiveTitle'>;
  onAdd: (startDate: string, endDate: string, values: Record<string, any>) => void;
  focusedPath: string;
  onFocus: (path: string) => void;
  /** The schedule or breakdown the members make up; none for one value. */
  group: ParameterGroup | null;
}

/** One of the range's two dates, wide enough for "Sep 30, 2026" with its icons. */
const dateField: React.CSSProperties = { width: 200, maxWidth: '100%' };

const fieldLabel: React.CSSProperties = {
  display: 'block',
  marginBottom: spacing.xs,
  fontSize: typography.fontSize.xs,
  color: colors.text.secondary,
};

/**
 * One date range, a value for each member: a breakdown's members are
 * set over the same dates together, as the other modes set them over
 * years. Only the values typed here are added.
 */
export default function CustomDatesEditor({
  members,
  parameters,
  defaultStart,
  minDate,
  maxDate,
  valueOn,
  baselineOn,
  effectiveOn,
  onAdd,
  focusedPath,
  onFocus,
  group,
}: CustomDatesEditorProps) {
  const countryId = useCurrentCountry();
  // The reform's words, or the model assumptions': the editor around it says which.
  const words = useDraftListWords();
  // Follow the report year until either picker fixes the whole range.
  const [range, setRange] = useState<{ startDate: string; endDate: string } | null>(null);
  const { startDate, endDate } = range ?? {
    startDate: defaultStart,
    endDate: dayjs(defaultStart).endOf('year').format('YYYY-MM-DD'),
  };
  const [typed, setTyped] = useState<Record<string, any>>({});

  const lone = members.length === 1;
  // Dated values span two days at least: a range of one day can't be held.
  const ordered = startDate < endDate;
  const count = Object.keys(typed).length;
  // A list's checklist locks names for the dates it had; dates widened
  // after unticking can reach a year whose list the model can't calculate.
  const labels = useNameLabels();
  const listLock = Object.entries(typed)
    .filter(([, value]) => isNameList(value))
    .map(([path, value]) => {
      const baseline = baselineOn(path, startDate);
      const lock = nameListChangeLock(
        parameters[path],
        nameListChange(baseline, value),
        { from: startDate, to: endDate },
        baseline
      );
      if (!lock) {
        return null;
      }
      const reason = lockReason(lock.reason, labels.forList(path, value, baseline));
      const from = formatPolicyDate(lock.date, countryId);
      return {
        ...reason,
        heading: `From ${from} this change leaves a list the model can't calculate. ${reason.heading}`,
      };
    })
    .find((reason) => reason !== null);
  const rangeLabel =
    endDate === FOREVER
      ? `${formatPolicyDate(startDate, countryId)} onward`
      : `${formatPolicyDate(startDate, countryId)} – ${formatPolicyDate(endDate, countryId)}`;

  const changeStart = (next: string) => {
    // A range that would run backwards ends with its start's year instead.
    setRange({
      startDate: next,
      endDate: endDate < next ? dayjs(next).endOf('year').format('YYYY-MM-DD') : endDate,
    });
  };

  // The dates changes usually take: the start of a year, mid-year, or
  // no end at all. Only those inside the model's years are offered.
  const startYear = Number(startDate.slice(0, 4));
  const inRange = (preset: DatePreset) =>
    preset.value === FOREVER || (preset.value >= minDate && preset.value <= maxDate);
  // Each shortcut written as the country writes dates ("1 Jul 2026" in the UK).
  const preset = (date: string) => ({ label: dayLabel(date, countryId), value: date });
  const fromPresets = [
    preset(`${startYear}-01-01`),
    preset(`${startYear}-07-01`),
    preset(`${startYear + 1}-01-01`),
  ].filter(inRange);
  const yearLater = dayjs(startDate).add(1, 'year').subtract(1, 'day');
  const toPresets = [
    preset(`${startYear}-12-31`),
    {
      label: `One year (${dayLabel(yearLater, countryId)})`,
      value: yearLater.format('YYYY-MM-DD'),
    },
    { label: 'No end date', value: FOREVER },
  ]
    .filter(inRange)
    .filter((preset) => preset.value >= startDate)
    // A Jan 1 start's year runs to Dec 31: offer that once.
    .filter(
      (preset, index, all) => all.findIndex((other) => other.value === preset.value) === index
    );

  const fromPicker = (
    <PolicyDatePicker
      label="From"
      value={startDate}
      onChange={changeStart}
      minDate={minDate}
      maxDate={maxDate}
      rangeStart={startDate}
      rangeEnd={endDate}
      presets={fromPresets}
    />
  );
  const toPicker = (
    <PolicyDatePicker
      label="To"
      value={endDate}
      onChange={(next) => setRange({ startDate, endDate: next })}
      minDate={startDate}
      maxDate={maxDate}
      rangeStart={startDate}
      rangeEnd={endDate}
      presets={toPresets}
    />
  );
  /** A value on the range's first day, beside current law then, or what was typed for the range. */
  const valueRow = (member: EditedMember): ParameterValueRow => ({
    path: member.path,
    label: `${member.label}, ${rangeLabel}`,
    param: parameters[member.path],
    value: member.path in typed ? typed[member.path] : valueOn(member.path, startDate),
    baseline: baselineOn(member.path, startDate),
    onChange: (value) => setTyped((current) => ({ ...current, [member.path]: value })),
    list: {
      // A list's checklist gives back the list it came in with on the range's start.
      original: member.listOrigin?.on(startDate),
      names: member.listOrigin?.names,
      // A list's change runs over the range (see listsFromYear).
      dates: { from: startDate, to: endDate },
    },
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
      <ParameterValueRows
        label={group?.label ?? members[0]?.label ?? ''}
        firstHeading={lone ? 'From' : words.item}
        above={
          !lone && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.md }}>
              <div style={dateField}>
                <span style={fieldLabel}>From</span>
                {fromPicker}
              </div>
              <div style={dateField}>
                <span style={fieldLabel}>To</span>
                {toPicker}
              </div>
            </div>
          )
        }
        filterable
        blocks={
          group
            ? groupBlocks(group, parameters, ({ path, name, boxName }) => ({
                ...valueRow(members.find((member) => member.path === path)!),
                name,
                label: `${boxName}, ${rangeLabel}`,
                ...(path in typed
                  ? { effective: periodLabel({ startDate, endDate }, countryId) }
                  : effectiveOn(path, startDate)),
              }))
            : members.map((member) => ({
                key: member.path,
                rows: [
                  {
                    ...valueRow(member),
                    // One value: the dates stand where "Applies from" does, "From" under its heading.
                    control: (
                      <div style={dateField}>
                        {fromPicker}
                        <span style={{ ...fieldLabel, marginTop: spacing.sm }}>To</span>
                        {toPicker}
                      </div>
                    ),
                  },
                ],
              }))
        }
        focusedPath={focusedPath}
        onFocus={onFocus}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: spacing.md }}>
        <Button
          size="sm"
          disabled={count === 0 || !ordered || Boolean(listLock)}
          onClick={() => {
            onAdd(startDate, endDate, typed);
            setTyped({});
          }}
        >
          Add change{members.length > 1 && count > 1 ? ` to ${count} values` : ''}
        </Button>
        {count === 0 && (
          <span style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
            Type {members.length > 1 ? 'the values' : 'a value'} for these dates.
          </span>
        )}
        {listLock && (
          <span
            role="status"
            style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}
          >
            <BulletedLists blocks={[listLock]} />
          </span>
        )}
      </div>
    </div>
  );
}
