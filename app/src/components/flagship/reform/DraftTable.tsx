import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { IconChevronDown, IconX } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import ListChangeText, {
  listChangeBlocks,
  ListText,
  type ChangedList,
} from '@/components/flagship/ListChangeText';
import { colors, spacing, typography } from '@/designTokens';
import { useNameLabels } from '@/hooks/useNameLabels';
import {
  currentLawForYear,
  draftListOf,
  DraftProvision,
  DraftReform,
  draftYear,
  isEditableValue,
  isUnlimitedValue,
  provisionChanged,
  provisionFromSearchEntry,
  provisionIntervals,
  provisionValueInYear,
  provisionVariesOverTime,
  removeDraftProvision,
  yearReadDate,
} from '@/libs/draftReform';
import { clearProvisionFocus, useProvisionFocus } from '@/libs/flagship/draftEditorFocus';
import { provisionName, summarizeIntervals } from '@/libs/flagship/draftLabels';
import { blocksText, NO_CHANGE } from '@/libs/flagship/nameLabels';
import { nameListChangeStartYear } from '@/libs/flagship/nameList';
import { ParameterGroup, parameterGroup } from '@/libs/flagship/parameterGroups';
import { growthOf, growthPhrase, setValueFromYear } from '@/libs/flagship/uprating';
import { getDateRange } from '@/libs/metadataUtils';
import { formatCurrentLaw, formatValue, isNameList, nameListCount } from '@/utils/parameterValues';
import { bracketColumnHeading, bracketRowName } from './BracketTable';
import { useDraftListEditor, useDraftListWords } from './draftListEditor';
import { SECTION_BOX } from './DraftSection';
import ProvisionDetails from './ProvisionDetails';
import ValueInput, { NO_LIMIT } from './ValueInput';

interface DraftRow {
  /** The breakdown's path, or the lone parameter's own */
  key: string;
  group: ParameterGroup | null;
  provisions: DraftProvision[];
}

// Narrow tables drop the current-law and when columns; the row's
// details still have both. A phone's table puts the new value on a line
// of its own under the name, so the name keeps the row's width.
export const ROW_GRID =
  'tw:grid tw:items-center tw:gap-3 tw:@max-[480px]:gap-y-2 tw:grid-cols-[minmax(0,1fr)_auto] tw:@min-[480px]:grid-cols-[minmax(0,1fr)_150px_64px] tw:@min-[640px]:grid-cols-[minmax(0,1fr)_110px_150px_136px_64px]';
/**
 * The same columns for a table that holds a list, whose options show a
 * row each: current law and the new value take a share of its width, so
 * most options fit on one row.
 */
const MIXED_ROW_GRID =
  'tw:grid tw:gap-3 tw:@max-[480px]:gap-y-2 tw:grid-cols-[minmax(0,1fr)_auto] tw:@min-[480px]:grid-cols-[minmax(0,1fr)_45%_64px] tw:@min-[640px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.2fr)_136px_64px] tw:@min-[800px]:grid-cols-[minmax(0,1fr)_22%_26%_136px_64px]';
/**
 * Where every row is a list, "Effective" gives them more room below
 * 800 px: a list's change already says when it applies, which a number's
 * says nowhere else.
 */
const LIST_ROW_GRID =
  'tw:grid tw:gap-3 tw:@max-[480px]:gap-y-2 tw:grid-cols-[minmax(0,1fr)_auto] tw:@min-[480px]:grid-cols-[minmax(0,1fr)_45%_64px] tw:@min-[640px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.2fr)_88px_64px] tw:@min-[800px]:grid-cols-[minmax(0,1fr)_22%_26%_136px_64px]';
export const WIDE_ONLY = 'tw:hidden tw:@min-[640px]:block';
/** The value cell, under the name across the row on a phone's table. */
export const VALUE_CELL = 'tw:min-w-0 tw:@max-[480px]:col-span-2 tw:@max-[480px]:row-start-2';
/** The row's own buttons, beside the name on a phone's table, a fingertip each. */
export const ACTIONS_CELL = 'tw:@max-[480px]:col-start-2 tw:@max-[480px]:row-start-1';
/** In a table that holds a list, a number's or switch's box keeps the size it has in any other. */
const VALUE_BOX_SIZE = 'tw:@min-[480px]:max-w-[150px]';
const ROW_BUTTON =
  'tw:@max-[480px]:size-10 tw:@max-[480px]:items-center tw:@max-[480px]:justify-center';

/** A schedule's bracket rows sit in from its name, under it. */
const BRACKET_INDENT = `calc(${spacing.lg} + 20px)`;

/** One row of text, ending with an ellipsis where it doesn't fit. */
const truncate: React.CSSProperties = {
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

/** When a change takes effect, as a small pill: Build's Effective column, and the Adjust panel's. */
export function Chip({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <span
      title={title}
      style={{
        ...truncate,
        display: 'inline-block',
        maxWidth: '100%',
        verticalAlign: 'middle',
        padding: `1px ${spacing.sm}`,
        borderRadius: 999,
        background: colors.primary[50],
        fontSize: typography.fontSize.xs,
        color: colors.primary[700],
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </span>
  );
}

/**
 * The table's white box and its column headings, in the words of the list
 * it edits: the table itself, and the placeholder that loads in its place.
 */
export function DraftTableFrame({
  grid,
  ref,
  children,
}: {
  /** The columns the headings share with the rows (ROW_GRID, or a list's). */
  grid: string;
  ref?: React.Ref<HTMLDivElement>;
  children: React.ReactNode;
}) {
  const words = useDraftListWords();
  const headerCell: React.CSSProperties = {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.medium,
    color: colors.text.secondary,
  };
  return (
    <div
      ref={ref}
      className="tw:@container"
      style={{ ...SECTION_BOX, fontFamily: typography.fontFamily.primary }}
    >
      <div
        className={`${grid} tw:items-center`}
        style={{
          padding: `${spacing.sm} ${spacing.lg}`,
          borderBottom: `1px solid ${colors.border.light}`,
        }}
      >
        <span style={headerCell}>{words.item}</span>
        <span className={WIDE_ONLY} style={headerCell}>
          {words.baseline}
        </span>
        <span className="tw:@max-[480px]:hidden" style={headerCell}>
          New value
        </span>
        <span className={WIDE_ONLY} style={headerCell}>
          Effective
        </span>
        <span />
      </div>
      {children}
    </div>
  );
}

/** A provision's change in brief: its new value and when it applies. */
/** ", from 2028 on a 2026 base" — only when growth doesn't start the year after, from that year. */
function timingNote(provision: DraftProvision, startYear: number): string {
  const { growthStart, growthBase } = provision;
  if (!growthStart || (growthStart === startYear + 1 && growthBase === startYear)) {
    return '';
  }
  return `, from ${growthStart} on a ${growthBase} base`;
}

/** A provision's change in brief: its new value and when it applies — and how it grows. */
const summarize = (
  provision: DraftProvision,
  countryId: string
): { value: string; when: string; whenFull?: string } => {
  const intervals = provisionIntervals(provision);
  const growth = growthPhrase(provision.growth, countryId);
  if (growth && intervals.length > 0) {
    const from = `from ${intervals[0].startDate.slice(0, 4)}`;
    return {
      value: formatValue(intervals[0].value, provision.unit, countryId),
      // The chip is narrow: "from 2026 · CPI-U", in full on hover.
      when: `${from} · ${growthPhrase(provision.growth, countryId, true)}`,
      whenFull: `${from}, ${growth}${timingNote(provision, Number(intervals[0].startDate.slice(0, 4)))}`,
    };
  }
  return summarizeIntervals(
    intervals,
    (value) => formatValue(value, provision.unit, countryId),
    countryId
  );
};

/**
 * A change that starts in another year than the report's: the row's box
 * edits from the report year, so it would split the change in two. Its
 * summary opens the editor, which keeps the start. A single value with
 * no dates starts in the current year.
 */
const startsInOtherYear = (provision: DraftProvision, year: number) => {
  const start = provisionChanged(provision)
    ? provisionIntervals(provision)[0]?.startDate
    : undefined;
  return !!start && Number(start.slice(0, 4)) !== year;
};

/** A row's value as text that opens the row: a schedule, or a breakdown's changes. */
function SummaryButton({
  children,
  title,
  accent,
  bulleted = false,
  onClick,
}: {
  children: React.ReactNode;
  title?: string;
  accent: boolean;
  /** It shows lists, an option a row: it takes the rows they need. */
  bulleted?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="tw:cursor-pointer tw:underline-offset-2 tw:hover:underline"
      style={{
        ...(bulleted ? undefined : truncate),
        display: 'block',
        maxWidth: '100%',
        padding: 0,
        border: 'none',
        background: 'transparent',
        textAlign: 'left',
        fontSize: typography.fontSize.sm,
        fontWeight: accent ? typography.fontWeight.medium : typography.fontWeight.normal,
        fontFamily: typography.fontFamily.primary,
        color: accent ? colors.primary[700] : colors.text.tertiary,
      }}
    >
      {children}
    </button>
  );
}

/**
 * The reform as a table: one row per parameter — or per breakdown, its
 * members together — with current law, the new value typed in place,
 * and when it applies. A pick opens its row — one open at a time — to
 * the ways of setting its value, with the value focused.
 */
export default function DraftTable({
  draft,
  addRow,
}: {
  draft: DraftReform;
  /** Where the next parameter is added: its own block, after the table. */
  addRow?: React.ReactNode;
}) {
  // The reform's changes, or the run's model assumptions: the same table edits either.
  const editor = useDraftListEditor();
  const { parameters } = editor;
  const changes = draftListOf(draft, editor.list);
  // The parameters the list can take: their groups show as one table row.
  const draftable = editor.catalog.addablePaths;
  const lastYear = Number(useSelector(getDateRange).maxDate.slice(0, 4));
  const focus = useProvisionFocus();
  // One row open at a time: the one being worked on.
  const [openKey, setOpenKey] = useState<string | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const year = draftYear(draft);
  // A row reads as the report year stands, as its details do: current law
  // then, and the reform's value then — not the values on the day it was added.
  const currentLawInYear = (provision: DraftProvision) => {
    // Null is current law too: an amount it leaves to a formula.
    const value = currentLawForYear(parameters?.[provision.path]?.values, year, draft.countryId);
    return value === undefined ? provision.baselineValue : value;
  };
  const valueInYear = (provision: DraftProvision) =>
    (provisionChanged(provision) ? provisionValueInYear(provision, year, draft.countryId) : null) ??
    currentLawInYear(provision);
  /** A schedule member's value in the report year: the reform's where it changes it. */
  const memberValueInYear = (path: string, provision: DraftProvision | undefined) =>
    (provision && provisionChanged(provision)
      ? provisionValueInYear(provision, year, draft.countryId)
      : null) ?? currentLawForYear(parameters?.[path]?.values, year, draft.countryId);
  /**
   * Sets a schedule member from the report year on, as its details do. A
   * member the reform leaves out joins it, as its search entry adds it.
   */
  const setMemberValue = (path: string, provision: DraftProvision | undefined, value: unknown) => {
    const param = parameters?.[path];
    const entry = editor.catalog.entriesByPath.get(path);
    const base = provision ?? (entry ? provisionFromSearchEntry(entry, param?.values) : null);
    if (!base || !param) {
      return;
    }
    setValueFromYear({
      countryId: draft.countryId,
      provision: base,
      year,
      value,
      growth: growthOf(base, param),
      param,
      parameters: parameters ?? {},
      lastYear,
      list: editor.list,
    });
  };
  const nameLabels = useNameLabels();
  // A value as text: one with no limit reads as such, not as "Infinity",
  // and a list, for hover text, an option a row by label.
  const formatRowValue = (value: unknown, unit: string | null, path?: string) =>
    isNameList(value)
      ? nameLabels.status === 'ready'
        ? blocksText([{ labels: nameLabels.forList(path, value).labels(value) }])
        : ''
      : isUnlimitedValue(value)
        ? NO_LIMIT
        : formatCurrentLaw(value, unit, draft.countryId);
  /** A list the reform changes, named where its row holds several. */
  const changedList = (provision: DraftProvision, name?: string): ChangedList => ({
    path: provision.path,
    name,
    intervals: provisionIntervals(provision),
    baselineValue: provision.baselineValue,
  });
  /** Lists' changes as hover text (see ListChangeText), once the labels are in. */
  const listChangeHoverText = (lists: readonly ChangedList[]): string => {
    if (nameLabels.status !== 'ready') {
      return '';
    }
    const blocks = listChangeBlocks(lists, parameters, nameLabels, draft.countryId);
    return blocks.length > 0 ? blocksText(blocks) : NO_CHANGE;
  };
  /**
   * A list, an option a row by label; in an open row, whose details show
   * its options, how many there are.
   */
  const listOptions = (provision: DraftProvision, value: unknown, open: boolean) =>
    !isNameList(value) ? (
      formatRowValue(value, provision.unit, provision.path)
    ) : open ? (
      nameListCount(value)
    ) : (
      <ListText path={provision.path} list={value} rest="text" />
    );

  // Groups depend only on which parameters are in the draft — not on
  // their values — so typing a value never re-scans the index.
  const pathsKey = changes.map((provision) => provision.path).join('|');
  const groupFor = useMemo(() => {
    const groups = new Map<string, ParameterGroup | null>();
    for (const path of pathsKey ? pathsKey.split('|') : []) {
      groups.set(path, parameters ? parameterGroup(path, parameters, draftable) : null);
    }
    return groups;
  }, [pathsKey, parameters, draftable]);

  const rows = useMemo(() => {
    const byKey = new Map<string, DraftRow>();
    for (const provision of changes) {
      const group = groupFor.get(provision.path) ?? null;
      const key = group?.key ?? provision.path;
      const row = byKey.get(key);
      if (row) {
        row.provisions.push(provision);
      } else {
        byKey.set(key, { key, group, provisions: [provision] });
      }
    }
    return [...byKey.values()];
  }, [changes, groupFor]);

  const toggle = (key: string, open?: boolean) =>
    setOpenKey((current) => ((open ?? current !== key) ? key : null));

  /**
   * A click anywhere on a row opens or closes it — its name, its current
   * law, the space between — except on a control, which keeps its own job:
   * the value box, the switch, the summary, the row's own buttons.
   */
  const onRowClick = (key: string) => (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    // A click in something the row opened elsewhere on the page, such as a
    // date box's calendar, reaches the row through React, not the page.
    if (!event.currentTarget.contains(target)) {
      return;
    }
    if (
      target.closest(
        'button, input, select, textarea, a, label, [role="switch"], [role="combobox"]'
      )
    ) {
      return;
    }
    // A drag to select text is not a click on the row.
    if (window.getSelection()?.toString()) {
      return;
    }
    toggle(key);
  };

  // Focus the pending pick's value, selected so typing replaces it — or
  // the switch a yes/no parameter shows instead, or a date's calendar
  // button. False while its control has not rendered yet (an opening row's grid).
  const applyPendingFocus = () => {
    const path = pendingFocus.current;
    if (!path) {
      return;
    }
    const controls = Array.from(
      tableRef.current?.querySelectorAll<HTMLInputElement | HTMLButtonElement>(
        `[data-path="${CSS.escape(path)}"] :is(input, button[role="switch"], button[role="checkbox"], button[data-slot="date-picker"])`
      ) ?? []
    );
    if (controls.length === 0) {
      return;
    }
    pendingFocus.current = null;
    // Used: a table mounted later (the assumptions panel expanded, Build
    // opened again) must not reopen the row.
    clearProvisionFocus();
    // A list whose every box is locked (one name it must keep) has nothing
    // to focus: the row is open, and the pick is done.
    const control = controls.find((el) => !el.disabled);
    if (!control) {
      controls[0].scrollIntoView?.({ block: 'nearest' });
      return;
    }
    control.focus();
    control.scrollIntoView?.({ block: 'nearest' });
    if (control instanceof HTMLInputElement) {
      control.select();
    }
  };

  // A pick lands on its row, opened to its ways of setting the value.
  useEffect(() => {
    if (!focus) {
      return;
    }
    const row = rows.find((candidate) =>
      candidate.provisions.some((provision) => provision.path === focus.path)
    );
    if (!row) {
      return;
    }
    pendingFocus.current = focus.path;
    if (openKey === row.key) {
      applyPendingFocus();
    } else {
      // Its grid lands on the next render, below. Focusing now would
      // take the closed row's own input, which opening removes.
      toggle(row.key, true);
    }
    // Only a new pick should move focus, not every draft change.
  }, [focus?.nonce]);

  useLayoutEffect(applyPendingFocus);

  const isList = (provision: DraftProvision) =>
    isNameList(provision.baselineValue) || isNameList(provision.value);
  const holdsLists = changes.some(isList);
  const rowGrid = !holdsLists ? ROW_GRID : changes.every(isList) ? LIST_ROW_GRID : MIXED_ROW_GRID;

  const table = (
    <DraftTableFrame ref={tableRef} grid={rowGrid}>
      {rows.length === 0 && (
        <p
          style={{
            margin: 0,
            padding: spacing.xl,
            textAlign: 'center',
            fontSize: typography.fontSize.sm,
            color: colors.text.secondary,
          }}
        >
          {editor.noun === 'assumption' ? 'No assumptions yet.' : 'No parameters yet.'}
        </p>
      )}

      {rows.map((row, index) => {
        const open = openKey === row.key;
        const lone = row.group ? null : row.provisions[0];
        // A row is its name alone; where it sits in the tree is on hover.
        const name = lone ? provisionName(lone) : row.group!.label;
        const param = lone ? parameters?.[lone.path] : undefined;
        const changed = row.provisions.filter(provisionChanged).map((provision) => {
          const summary = summarize(provision, draft.countryId);
          if (!isList(provision)) {
            return { provision, ...summary };
          }
          // A list reads as what it removes and adds, by label; a change
          // from one year on, as from that year (see listsFromYear).
          const startYear = nameListChangeStartYear(
            provisionIntervals(provision),
            parameters?.[provision.path]?.values,
            (at) => yearReadDate(at, draft.countryId),
            provision.baselineValue
          );
          return {
            provision,
            ...summary,
            value: listChangeHoverText([changedList(provision)]),
            ...(startYear === null ? {} : { when: `from ${startYear}`, whenFull: undefined }),
          };
        });
        const list = lone ? isList(lone) : false;
        // Its changes are to lists: they show an option a row, not in one row of text.
        const listChanges = changed.some(({ provision }) => isList(provision));
        // An open list's options are in its details; its row keeps only a change.
        const bulleted = listChanges || (list && !open);
        // A breakdown names each changed member and its new value.
        const memberLabel = (path: string) =>
          row.group?.members.find((member) => member.path === path)?.label ?? path;
        // Its lists' changes go together, by date, each date's in the
        // group's order, as its details show them; a number has a row of its
        // own. A saved list the group no longer offers goes last.
        const memberIndex = (path: string) => {
          const index = row.group?.members.findIndex((member) => member.path === path) ?? -1;
          return index === -1 ? Number.MAX_SAFE_INTEGER : index;
        };
        const changedLists = changed
          .filter(({ provision }) => isList(provision))
          .sort(
            (first, second) =>
              memberIndex(first.provision.path) - memberIndex(second.provision.path)
          )
          .map(({ provision }) => changedList(provision, memberLabel(provision.path)));
        const changedNumbers = changed
          .filter(({ provision }) => !isList(provision))
          .map(({ provision, value }) => `${memberLabel(provision.path)} ${value}`);
        const groupSummary = listChanges
          ? [listChangeHoverText(changedLists), ...changedNumbers].filter(Boolean).join('\n')
          : changedNumbers.join(' · ');
        const listGroupSummary = listChanges && (
          <span style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
            <ListChangeText inButton lists={changedLists} />
            {changedNumbers.map((change) => (
              <span key={change}>{change}</span>
            ))}
          </span>
        );
        const whens = [...new Set(changed.map(({ when }) => when))];
        const when = whens.length === 1 ? whens[0] : whens.length > 1 ? 'mixed dates' : '';
        const whenTitle =
          whens.length === 1 ? (changed.find((c) => c.when === when)?.whenFull ?? when) : when;
        const baselineText = lone
          ? formatRowValue(currentLawInYear(lone), lone.unit, lone.path)
          : '';
        // A schedule lists every bracket in its row, each field with current
        // law, its box and when it changes, as a lone parameter reads. One
        // whose values change over several periods without a growth rule,
        // start in another year or hold lists keeps its summary.
        const brackets =
          row.group?.brackets &&
          !row.provisions.some(isList) &&
          row.provisions.every(
            (provision) =>
              (!provisionVariesOverTime(provision) ||
                growthPhrase(provision.growth, draft.countryId)) &&
              !startsInOtherYear(provision, year)
          )
            ? row.group.brackets
            : null;

        return (
          <Fragment key={row.key}>
            {/* A mouse shortcut: the name and the arrow are the row's keyboard controls. */}
            {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
            <div
              className={`${rowGrid} ${bulleted ? 'tw:items-start' : 'tw:items-center'} tw:cursor-pointer ${open ? '' : 'tw:hover:bg-gray-50'}`}
              onClick={onRowClick(row.key)}
              style={{
                padding: `${spacing.sm} ${spacing.lg}`,
                borderTop: index > 0 ? `1px solid ${colors.border.light}` : undefined,
                background: open ? colors.gray[50] : undefined,
              }}
            >
              <button
                type="button"
                onClick={() => toggle(row.key)}
                aria-expanded={open}
                aria-label={`${open ? 'Close' : 'Open'} ${name}`}
                className="tw:cursor-pointer"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                  minWidth: 0,
                  padding: 0,
                  border: 'none',
                  background: 'transparent',
                  textAlign: 'left',
                  fontFamily: typography.fontFamily.primary,
                }}
              >
                <span
                  title={row.provisions[0].breadcrumb || row.provisions[0].path}
                  style={{
                    fontSize: typography.fontSize.sm,
                    fontWeight: typography.fontWeight.medium,
                    color: colors.text.primary,
                  }}
                >
                  {name}
                </span>
              </button>

              {/* Open, the row keeps its columns, read-only: the details below edit them. */}
              {lone ? (
                <>
                  <span
                    className={WIDE_ONLY}
                    title={baselineText}
                    style={{
                      ...(list ? { minWidth: 0 } : truncate),
                      fontSize: typography.fontSize.sm,
                      color: colors.text.secondary,
                    }}
                  >
                    {list ? listOptions(lone, currentLawInYear(lone), open) : baselineText}
                  </span>

                  <div
                    className={holdsLists && !list ? `${VALUE_CELL} ${VALUE_BOX_SIZE}` : VALUE_CELL}
                  >
                    {open || list ? (
                      // A list's checklist is too tall for the row: its details edit it.
                      <SummaryButton
                        onClick={() => toggle(row.key, true)}
                        title={changed[0]?.value || undefined}
                        accent={changed.length > 0}
                        bulleted={bulleted}
                      >
                        {!list ? (
                          changed[0]?.value ||
                          formatRowValue(valueInYear(lone), lone.unit, lone.path)
                        ) : changed.length > 0 ? (
                          // What it removes and adds, an option a row, in full.
                          <ListChangeText inButton lists={[changedList(lone)]} />
                        ) : (
                          listOptions(lone, valueInYear(lone), open)
                        )}
                      </SummaryButton>
                    ) : !isEditableValue(lone.baselineValue) ? (
                      // Only numbers, switches and lists of names can be offered;
                      // this one came from an older saved reform.
                      <span
                        title={baselineText}
                        style={{
                          ...truncate,
                          display: 'block',
                          fontSize: typography.fontSize.xs,
                          color: colors.text.tertiary,
                        }}
                      >
                        Can&apos;t be changed here
                      </span>
                    ) : // A value that grows still edits in place: the box sets
                    // where it starts — unless it starts in another year.
                    (!provisionVariesOverTime(lone) ||
                        growthPhrase(lone.growth, draft.countryId)) &&
                      !startsInOtherYear(lone, year) &&
                      param ? (
                      <div
                        data-path={lone.path}
                        // Changed reads tinted, as in the grid; current law reads quieter.
                        className={
                          provisionChanged(lone) ? undefined : 'tw:[&_input]:text-gray-500'
                        }
                        style={{
                          borderRadius: spacing.radius.container,
                          boxShadow: provisionChanged(lone)
                            ? `0 0 0 2px ${colors.primary[200]}`
                            : undefined,
                          background: provisionChanged(lone) ? colors.primary[50] : undefined,
                        }}
                      >
                        <ValueInput
                          param={param}
                          value={valueInYear(lone)}
                          onChange={(next) =>
                            setValueFromYear({
                              countryId: draft.countryId,
                              provision: lone,
                              year,
                              value: next,
                              growth: growthOf(lone, param),
                              param,
                              parameters: parameters ?? {},
                              lastYear,
                              list: editor.list,
                            })
                          }
                          ariaLabel={`New value for ${name}`}
                        />
                      </div>
                    ) : (
                      // A schedule, or a value before metadata loads: its
                      // summary, which opens the row.
                      <SummaryButton
                        onClick={() => toggle(row.key, true)}
                        title={changed[0]?.value}
                        accent={changed.length > 0}
                      >
                        {changed[0]?.value ||
                          formatRowValue(valueInYear(lone), lone.unit, lone.path)}
                      </SummaryButton>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* A breakdown has a value for each member: its details list them. */}
                  <span className={WIDE_ONLY} />
                  <div className={VALUE_CELL}>
                    {brackets ? (
                      // Its brackets below say which values changed.
                      <span
                        style={{
                          fontSize: typography.fontSize.sm,
                          color: colors.text.tertiary,
                        }}
                      >
                        {changed.length === 0
                          ? 'No values changed yet'
                          : `${changed.length} ${changed.length === 1 ? 'value' : 'values'} changed`}
                      </span>
                    ) : (
                      <SummaryButton
                        onClick={() => toggle(row.key, true)}
                        title={groupSummary || undefined}
                        accent={changed.length > 0}
                        bulleted={bulleted}
                      >
                        {listGroupSummary || groupSummary || 'No values changed yet'}
                      </SummaryButton>
                    )}
                  </div>
                </>
              )}

              {/* A schedule's dates are its fields' own, below. */}
              <span className={WIDE_ONLY}>
                {when && !brackets ? <Chip title={whenTitle}>{when}</Chip> : null}
              </span>

              <span
                className={ACTIONS_CELL}
                style={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }}
              >
                <button
                  type="button"
                  onClick={() => toggle(row.key)}
                  aria-label={open ? `Hide ${name} details` : `Show ${name} details`}
                  className={`tw:cursor-pointer tw:bg-transparent tw:text-gray-500 tw:hover:bg-gray-100 ${ROW_BUTTON}`}
                  style={{
                    display: 'inline-flex',
                    padding: spacing.xs,
                    border: 'none',
                    borderRadius: spacing.radius.container,
                  }}
                >
                  <IconChevronDown
                    size={16}
                    style={{
                      transform: open ? 'rotate(180deg)' : undefined,
                      transition: 'transform 160ms ease',
                    }}
                  />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    row.provisions.forEach((p) => removeDraftProvision(p.path, editor.list))
                  }
                  aria-label={`Remove ${name}`}
                  className={`tw:cursor-pointer tw:bg-transparent tw:text-gray-400 tw:hover:bg-gray-100 tw:hover:text-gray-700 ${ROW_BUTTON}`}
                  style={{
                    display: 'inline-flex',
                    padding: spacing.xs,
                    border: 'none',
                    borderRadius: spacing.radius.container,
                  }}
                >
                  <IconX size={16} />
                </button>
              </span>
            </div>

            {/* Open, its details' table edits the schedule instead. */}
            {brackets &&
              !open &&
              brackets.rows.map((bracket) => {
                const bracketName = bracketRowName(bracket, name);
                const fields = brackets.fields.filter((field) => bracket.cells[field]);
                return (
                  <Fragment key={bracket.index}>
                    {/* Below 800px the bracket's name heads its fields; from there, where
                        the name column holds it beside a field's heading, it leads the first. */}
                    <div
                      className="tw:@min-[800px]:hidden"
                      style={{
                        padding: `${spacing.sm} ${spacing.lg} 0 ${BRACKET_INDENT}`,
                        borderTop: `1px solid ${colors.border.light}`,
                        fontSize: typography.fontSize.sm,
                        fontWeight: typography.fontWeight.medium,
                        color: colors.text.primary,
                      }}
                    >
                      {bracketName}
                    </div>
                    {fields.map((field, fieldIndex) => {
                      const path = bracket.cells[field];
                      const memberParam = parameters?.[path];
                      const provision = row.provisions.find((candidate) => candidate.path === path);
                      const memberChanged = provision ? provisionChanged(provision) : false;
                      const memberChange = memberChanged
                        ? changed.find((change) => change.provision.path === path)
                        : undefined;
                      const heading = bracketColumnHeading(field, memberParam?.unit, path);
                      return (
                        <div
                          key={path}
                          data-bracket-field={path}
                          className={`${rowGrid} tw:items-center ${fieldIndex === 0 ? 'tw:@min-[800px]:border-t tw:border-border-light' : ''}`}
                          style={{
                            padding: `${fieldIndex === 0 ? spacing.sm : spacing.xs} ${spacing.lg} ${spacing.sm} ${BRACKET_INDENT}`,
                          }}
                        >
                          <span
                            style={{
                              display: 'flex',
                              alignItems: 'baseline',
                              gap: spacing.md,
                              minWidth: 0,
                            }}
                          >
                            <span
                              className="tw:hidden tw:@min-[800px]:block"
                              style={{
                                flex: '0 0 9.5rem',
                                fontSize: typography.fontSize.sm,
                                fontWeight: typography.fontWeight.medium,
                                color: colors.text.primary,
                                // The name leads its first field; the rest keep its column.
                                visibility: fieldIndex === 0 ? 'visible' : 'hidden',
                              }}
                            >
                              {bracketName}
                            </span>
                            <span
                              title={provision?.breadcrumb || path}
                              style={{
                                fontSize: typography.fontSize.sm,
                                color: colors.text.secondary,
                              }}
                            >
                              {heading}
                            </span>
                          </span>
                          <span
                            className={WIDE_ONLY}
                            style={{
                              ...truncate,
                              fontSize: typography.fontSize.sm,
                              color: colors.text.secondary,
                            }}
                          >
                            {formatRowValue(
                              currentLawForYear(memberParam?.values, year, draft.countryId),
                              memberParam?.unit ?? null,
                              path
                            )}
                          </span>
                          <div
                            className={holdsLists ? `${VALUE_CELL} ${VALUE_BOX_SIZE}` : VALUE_CELL}
                          >
                            {memberParam ? (
                              <div
                                data-path={path}
                                // Changed reads tinted, as a lone parameter's box does.
                                className={memberChanged ? undefined : 'tw:[&_input]:text-gray-500'}
                                style={{
                                  borderRadius: spacing.radius.container,
                                  boxShadow: memberChanged
                                    ? `0 0 0 2px ${colors.primary[200]}`
                                    : undefined,
                                  background: memberChanged ? colors.primary[50] : undefined,
                                }}
                              >
                                <ValueInput
                                  param={memberParam}
                                  value={memberValueInYear(path, provision)}
                                  onChange={(next) => setMemberValue(path, provision, next)}
                                  ariaLabel={`New value for ${name}, ${bracketName}, ${heading.toLowerCase()}`}
                                />
                              </div>
                            ) : null}
                          </div>
                          <span className={WIDE_ONLY}>
                            {memberChange?.when ? (
                              <Chip title={memberChange.whenFull ?? memberChange.when}>
                                {memberChange.when}
                              </Chip>
                            ) : null}
                          </span>
                          <span className={ACTIONS_CELL} />
                        </div>
                      );
                    })}
                  </Fragment>
                );
              })}

            {open && (
              <div
                style={{
                  padding: `${spacing.sm} ${spacing.lg} ${spacing.lg}`,
                  background: colors.gray[50],
                  borderTop: `1px solid ${colors.border.light}`,
                }}
              >
                <ProvisionDetails
                  draft={draft}
                  path={row.provisions[0].path}
                  group={row.group}
                  focusPath={
                    focus && row.provisions.some((p) => p.path === focus.path)
                      ? focus.path
                      : undefined
                  }
                />
              </div>
            )}
          </Fragment>
        );
      })}
    </DraftTableFrame>
  );

  return addRow ? (
    <div className="tw:flex tw:flex-col" style={{ gap: spacing.md }}>
      {table}
      {addRow}
    </div>
  ) : (
    table
  );
}
