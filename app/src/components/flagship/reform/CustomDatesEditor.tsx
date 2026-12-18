import dayjs from 'dayjs';
import { useState } from 'react';
import BulletedLists from '@/components/flagship/BulletedLists';
import { Button } from '@/components/ui';
import { FOREVER } from '@/constants';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useNameLabels } from '@/hooks/useNameLabels';
import { isEditableCurrentLaw } from '@/libs/draftReform';
import { nameListChange, nameListChangeLock } from '@/libs/flagship/nameList';
import { BracketLayout } from '@/libs/flagship/parameterGroups';
import { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import { isNameList } from '@/utils/parameterValues';
import BracketTable from './BracketTable';
import { lockReason } from './ListValueInput';
import PolicyDatePicker, { DatePreset, formatPolicyDate } from './PolicyDatePicker';
import ValueGrid, { ValueGridMember } from './ValueGrid';

interface CustomDatesEditorProps {
  members: ValueGridMember[];
  parameters: ParameterMetadataCollection;
  /** The first day the report year covers, where the range starts out. */
  defaultStart: string;
  minDate: string;
  maxDate: string;
  /** What is in effect on a date: the reform's value, or current law. */
  valueOn: (path: string, date: string) => any;
  baselineOn: (path: string, date: string) => any;
  onAdd: (startDate: string, endDate: string, values: Record<string, any>) => void;
  focusedPath: string;
  onFocus: (path: string) => void;
  /** A schedule's brackets, shown as its table rather than a list. */
  brackets?: BracketLayout;
}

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
  onAdd,
  focusedPath,
  onFocus,
  brackets,
}: CustomDatesEditorProps) {
  const countryId = useCurrentCountry();
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(dayjs(defaultStart).endOf('year').format('YYYY-MM-DD'));
  const [typed, setTyped] = useState<Record<string, any>>({});

  // A list's checklist gives back the list it came in with on the range's start.
  const gridMembers = members.map((member) =>
    member.listOrigin
      ? {
          ...member,
          listOrigin: { ...member.listOrigin, at: () => member.listOrigin!.on(startDate) },
        }
      : member
  );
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
    setStartDate(next);
    // A range that would run backwards ends with its start's year instead.
    if (endDate < next) {
      setEndDate(dayjs(next).endOf('year').format('YYYY-MM-DD'));
    }
  };

  // The dates changes usually take: the start of a year, mid-year, or
  // no end at all. Only those inside the model's years are offered.
  const startYear = Number(startDate.slice(0, 4));
  const inRange = (preset: DatePreset) =>
    preset.value === FOREVER || (preset.value >= minDate && preset.value <= maxDate);
  const fromPresets = [
    { label: `Jan 1, ${startYear}`, value: `${startYear}-01-01` },
    { label: `Jul 1, ${startYear}`, value: `${startYear}-07-01` },
    { label: `Jan 1, ${startYear + 1}`, value: `${startYear + 1}-01-01` },
  ].filter(inRange);
  const yearLater = dayjs(startDate).add(1, 'year').subtract(1, 'day');
  const toPresets = [
    { label: `Dec 31, ${startYear}`, value: `${startYear}-12-31` },
    {
      label: `One year (${yearLater.format('MMM D, YYYY')})`,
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
      onChange={setEndDate}
      minDate={startDate}
      maxDate={maxDate}
      rangeStart={startDate}
      rangeEnd={endDate}
      presets={toPresets}
    />
  );
  // A lone list whose current law is a list reads as New value does: the
  // dates where "Applies from" stands, then current law's options beside
  // the checklist. Anything else keeps the dates above its table.
  const lone = members.length === 1 ? members[0] : undefined;
  const loneLaw = lone ? baselineOn(lone.path, startDate) : undefined;
  const listBeside =
    !brackets &&
    lone !== undefined &&
    Boolean(parameters[lone.path]) &&
    isNameList(loneLaw) &&
    isEditableCurrentLaw(loneLaw);
  const gridProps = {
    members: gridMembers,
    years: [Number(startDate.slice(0, 4))],
    openEnded: false,
    parameters,
    valueAt: (path: string) => (path in typed ? typed[path] : valueOn(path, startDate)),
    baselineAt: (path: string) => baselineOn(path, startDate),
    onChange: (path: string, _year: number, value: any) =>
      setTyped((current) => ({ ...current, [path]: value })),
    focusedPath,
    onFocus,
    // A list's change runs over the range (see listsFromYear).
    listDates: () => ({ from: startDate, to: endDate }),
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
      {!listBeside && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.sm }}>
          <div style={{ flex: '1 1 180px' }}>
            <span style={fieldLabel}>From</span>
            {fromPicker}
          </div>
          <div style={{ flex: '1 1 180px' }}>
            <span style={fieldLabel}>To</span>
            {toPicker}
          </div>
        </div>
      )}

      {listBeside ? (
        <ValueGrid
          {...gridProps}
          inline
          leadStack={[
            { label: 'From', content: fromPicker },
            { label: 'To', content: toPicker },
          ]}
        />
      ) : brackets ? (
        <BracketTable
          brackets={brackets}
          members={members}
          period={rangeLabel}
          parameters={parameters}
          valueAt={(path) => (path in typed ? typed[path] : valueOn(path, startDate))}
          baselineAt={(path) => baselineOn(path, startDate)}
          onChange={(path, value) => setTyped((current) => ({ ...current, [path]: value }))}
          onFocus={onFocus}
        />
      ) : (
        <ValueGrid {...gridProps} headers={[rangeLabel]} />
      )}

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
