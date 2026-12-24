import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
  isEditableCurrentLaw,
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
import { onwardLabel, provisionName, summarizeIntervals } from '@/libs/flagship/draftLabels';
import { blocksText, NO_CHANGE } from '@/libs/flagship/nameLabels';
import { nameListChangeStartYear } from '@/libs/flagship/nameList';
import {
  bracketColumnHeading,
  bracketRowName,
  ParameterGroup,
  parameterGroup,
} from '@/libs/flagship/parameterGroups';
import { growthOf, growthPhrase, setValueFromYear } from '@/libs/flagship/uprating';
import { getDateRange } from '@/libs/metadataUtils';
import { formatCurrentLaw, formatValue, isNameList, nameListCount } from '@/utils/parameterValues';
import { useDraftListEditor, useDraftListWords } from './draftListEditor';
import ParameterValueRows, {
  MANY_MEMBERS,
  type ParameterValueBlock,
  type ParameterValueRow,
} from './ParameterValueRows';
import ProvisionDetails from './ProvisionDetails';
import { NO_LIMIT } from './ValueInput';

interface DraftRow {
  /** The breakdown's path, or the lone parameter's own */
  key: string;
  group: ParameterGroup | null;
  provisions: DraftProvision[];
}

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
    const start = onwardLabel(intervals[0].startDate, countryId);
    return {
      value: formatValue(intervals[0].value, provision.unit, countryId),
      // Its column is narrow: "2026 onward · CPI-U", in full on hover.
      when: `${start} · ${growthPhrase(provision.growth, countryId, true)}`,
      whenFull: `${start}, ${growth}${timingNote(provision, Number(intervals[0].startDate.slice(0, 4)))}`,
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
  const words = useDraftListWords();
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

  /** A row's changes in brief: for each parameter changed, its new value and when it applies. */
  const changesIn = (row: DraftRow) =>
    row.provisions.filter(provisionChanged).map((provision) => {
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
        ...(startYear === null
          ? {}
          : { when: onwardLabel(`${startYear}-01-01`), whenFull: undefined }),
      };
    });

  /**
   * Whether a row's box can edit a value in place, from the report year on:
   * not one over several periods without a growth rule, nor one that
   * starts in another year. Those keep their summary, which opens the row.
   */
  const editsInPlace = (provision: DraftProvision) =>
    (!provisionVariesOverTime(provision) ||
      Boolean(growthPhrase(provision.growth, draft.countryId))) &&
    !startsInOtherYear(provision, year);

  type RowChange = ReturnType<typeof changesIn>[number];

  /** A parameter of its own: its current law, its box or its summary, and when it applies. */
  const loneRow = (
    row: DraftRow,
    { change, open }: { change?: RowChange; open: boolean }
  ): ParameterValueRow => {
    const [lone] = row.provisions;
    const name = provisionName(lone);
    const param = parameters?.[lone.path];
    const list = isList(lone);
    const value = valueInYear(lone);
    const editable = isEditableCurrentLaw(lone.baselineValue);
    // Open, its details edit it; a list's checklist is too tall for the row.
    const summarized = open || list || (editable && !(editsInPlace(lone) && param));
    return {
      path: lone.path,
      name,
      nameTitle: lone.breadcrumb || lone.path,
      label: `New value for ${name}`,
      param: editable ? param : undefined,
      value,
      baseline: currentLawInYear(lone),
      changed: Boolean(change),
      effective: change?.when,
      effectiveTitle: change?.whenFull ?? change?.when,
      summary: summarized && (
        <SummaryButton
          onClick={() => toggle(row.key, true)}
          title={change?.value || undefined}
          accent={Boolean(change)}
          bulleted={list && (Boolean(change) || !open)}
        >
          {!list ? (
            change?.value || formatRowValue(value, lone.unit, lone.path)
          ) : change ? (
            // What it removes and adds, an option a row, in full.
            <ListChangeText inButton lists={[changedList(lone)]} />
          ) : !isNameList(value) ? (
            formatRowValue(value, lone.unit, lone.path)
          ) : open ? (
            // Its options are in its details.
            nameListCount(value)
          ) : (
            <ListText path={lone.path} list={value} rest="text" />
          )}
        </SummaryButton>
      ),
      onChange: (next) =>
        setValueFromYear({
          countryId: draft.countryId,
          provision: lone,
          year,
          value: next,
          growth: growthOf(lone, param!),
          param: param!,
          parameters: parameters ?? {},
          lastYear,
          list: editor.list,
        }),
    };
  };

  /** A group's member in its closed row: as a parameter of its own reads. */
  const memberRow = (
    row: DraftRow,
    changed: RowChange[],
    { path, name, label }: { path: string; name: string; label: string }
  ): ParameterValueRow => {
    const provision = row.provisions.find((candidate) => candidate.path === path);
    const change = changed.find((candidate) => candidate.provision.path === path);
    const param = parameters?.[path];
    return {
      path,
      name,
      nameTitle: provision?.breadcrumb || path,
      label,
      param,
      value: memberValueInYear(path, provision),
      baseline: currentLawForYear(param?.values, year, draft.countryId),
      changed: Boolean(change),
      effective: change?.when,
      effectiveTitle: change?.whenFull ?? change?.when,
      onChange: (next) => setMemberValue(path, provision, next),
    };
  };

  /** A group's changes in its one row: each changed member, its new value and when they apply. */
  const groupSummary = (row: DraftRow, group: ParameterGroup, changed: RowChange[]) => {
    const memberLabel = (path: string) =>
      group.members.find((member) => member.path === path)?.label ?? path;
    // Its lists' changes go together, by date, each date's in the
    // group's order, as its details show them; a number has a row of its
    // own. A saved list the group no longer offers goes last.
    const memberIndex = (path: string) => {
      const index = group.members.findIndex((member) => member.path === path);
      return index === -1 ? Number.MAX_SAFE_INTEGER : index;
    };
    const changedLists = changed
      .filter(({ provision }) => isList(provision))
      .sort(
        (first, second) => memberIndex(first.provision.path) - memberIndex(second.provision.path)
      )
      .map(({ provision }) => changedList(provision, memberLabel(provision.path)));
    const changedNumbers = changed
      .filter(({ provision }) => !isList(provision))
      .map(({ provision, value }) => `${memberLabel(provision.path)} ${value}`);
    const holdsLists = changedLists.length > 0;
    const text = holdsLists
      ? [listChangeHoverText(changedLists), ...changedNumbers].filter(Boolean).join('\n')
      : changedNumbers.join(' · ');
    const whens = [...new Set(changed.map(({ when }) => when))];
    const [effective] = whens.length > 1 ? ['Mixed dates'] : whens;
    return {
      summary: (
        <SummaryButton
          onClick={() => toggle(row.key, true)}
          title={text || undefined}
          accent={changed.length > 0}
          bulleted={holdsLists}
        >
          {holdsLists ? (
            <span style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
              <ListChangeText inButton lists={changedLists} />
              {changedNumbers.map((change) => (
                <span key={change}>{change}</span>
              ))}
            </span>
          ) : (
            text || 'No values changed yet'
          )}
        </SummaryButton>
      ),
      effective,
      effectiveTitle: changed.find(({ when }) => when === effective)?.whenFull ?? effective,
    };
  };

  /**
   * Whether a closed row lists its group's values, each edited in place, as
   * a schedule's or a small breakdown's are. A list, a large breakdown or a
   * value its box can't edit in place keeps the group in one row.
   */
  const listsValues = (row: DraftRow, group: ParameterGroup) =>
    (Boolean(group.brackets) || group.members.length <= MANY_MEMBERS) &&
    !row.provisions.some(isList) &&
    row.provisions.every(editsInPlace) &&
    !group.members.some(({ path }) =>
      isNameList(currentLawForYear(parameters?.[path]?.values, year, draft.countryId))
    );

  /** A draft row as the table draws it: its own row, then its group's values while it is closed. */
  const blocksOf = (row: DraftRow): ParameterValueBlock[] => {
    const open = openKey === row.key;
    const { group } = row;
    const changed = changesIn(row);
    // A row is its name alone; where it sits in the tree is on hover.
    const name = group?.label ?? provisionName(row.provisions[0]);
    const block: ParameterValueBlock = {
      key: row.key,
      label: name,
      rows: [],
      open,
      onToggle: () => toggle(row.key),
      onRemove: () =>
        row.provisions.forEach((provision) => removeDraftProvision(provision.path, editor.list)),
      details: open && (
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
            group={group}
            focusPath={
              focus && row.provisions.some((provision) => provision.path === focus.path)
                ? focus.path
                : undefined
            }
          />
        </div>
      ),
    };
    if (!group) {
      return [{ ...block, rows: [loneRow(row, { change: changed[0], open })] }];
    }
    const title = row.provisions[0].breadcrumb || row.provisions[0].path;
    if (!listsValues(row, group)) {
      return [{ ...block, heading: { name, title, ...groupSummary(row, group, changed) } }];
    }
    const heading: ParameterValueBlock = {
      ...block,
      heading: {
        name,
        title,
        // The rows below say which values changed, and from when.
        summary: (
          <span style={{ fontSize: typography.fontSize.sm, color: colors.text.tertiary }}>
            {changed.length === 0
              ? 'No values changed yet'
              : `${changed.length} ${changed.length === 1 ? 'value' : 'values'} changed`}
          </span>
        ),
      },
    };
    if (open) {
      return [heading];
    }
    if (!group.brackets) {
      return [
        heading,
        {
          key: `${row.key} values`,
          indented: true,
          rows: group.members.map((member) =>
            memberRow(row, changed, {
              path: member.path,
              name: member.label,
              label: `New value for ${name}, ${member.label}`,
            })
          ),
        },
      ];
    }
    const { fields } = group.brackets;
    return [
      heading,
      ...group.brackets.rows.map((bracket) => {
        const bracketName = bracketRowName(bracket, name);
        return {
          key: `${row.key} bracket ${bracket.index}`,
          indented: true,
          heading: { name: bracketName },
          rows: fields
            .filter((field) => bracket.cells[field])
            .map((field) => {
              const path = bracket.cells[field];
              const fieldName = bracketColumnHeading(field, parameters?.[path]?.unit, path);
              return memberRow(row, changed, {
                path,
                name: fieldName,
                label: `New value for ${name}, ${bracketName}, ${fieldName.toLowerCase()}`,
              });
            }),
        };
      }),
    ];
  };

  const table = (
    <div
      ref={tableRef}
      style={{
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.feature,
        background: colors.background.primary,
        fontFamily: typography.fontFamily.primary,
      }}
    >
      <ParameterValueRows
        label={words.items}
        firstHeading={words.item}
        layout="page"
        ruledHeadings
        blocks={rows.flatMap(blocksOf)}
      />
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
    </div>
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
