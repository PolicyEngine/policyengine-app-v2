import { Fragment, useMemo, useState } from 'react';
import { STATE_NAMES } from '@/api/billFeed';
import { Switch } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { isEditableCurrentLaw, sameParameterValue } from '@/libs/draftReform';
import type { NameListWindow } from '@/libs/flagship/nameList';
import { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import { formatCurrentLaw, isNameList } from '@/utils/parameterValues';
import { useDraftListWords } from './draftListEditor';
import {
  besideBoxWidth,
  besidePairWidth,
  BesideRow,
  CurrentLawNameList,
  ListsSideBySide,
  type BesideLayout,
} from './ListValueInput';
import ValueInput, { ValueDisplay } from './ValueInput';

export interface ValueGridMember {
  path: string;
  label: string;
  /**
   * For a list: what it came into the draft with (see
   * DraftProvision.listOrigin): each year's list, which that year's
   * checklist gives back, and every name its lists held.
   */
  listOrigin?: {
    names: readonly string[];
    /** The list for a column's year. */
    at: (year: number) => unknown;
    /** The list on a date. */
    on: (date: string) => unknown;
  };
}

interface ValueGridProps {
  members: ValueGridMember[];
  /** One column per year; with `openEnded`, the last runs on from its year. */
  years: number[];
  /** Column headings in place of the years, e.g. a date range. */
  headers?: string[];
  openEnded: boolean;
  parameters: ParameterMetadataCollection;
  /** The value in effect: the reform's where it sets one, current law otherwise. */
  valueAt: (path: string, year: number) => any;
  baselineAt: (path: string, year: number) => any;
  onChange: (path: string, year: number, value: any) => void;
  focusedPath: string;
  onFocus: (path: string) => void;
  /** Later years shown read-only after the edited ones: what a growth makes of the value. */
  previewYears?: number[];
  /** A row under the values, aligned to the grid, e.g. how a value grows after its year. */
  footer?: { label: string; content: React.ReactNode };
  /** A row above the values, aligned to the grid, e.g. the year a value starts. */
  lead?: { label: string; content: React.ReactNode };
  /**
   * In the layout of boxes (`inline`), fields stacked in one column before
   * current law, in place of `lead`: Custom dates' From and To.
   */
  leadStack?: { label: string; content: React.ReactNode }[];
  /** Year headings over the columns; off where the lead row already says the year. */
  showYearHeadings?: boolean;
  /**
   * A lone parameter's one value on one line — the lead, current law and
   * the box side by side — rather than a table of rows; and lists of names
   * likewise, however many (see ValueBoxes). Ignored for a breakdown of
   * other values, or more than one year.
   */
  inline?: boolean;
  /** Set by the many-members wrapper: its members come named, sorted and filtered. */
  prepared?: boolean;
  /**
   * For a list of names: the dates a column's change applies to, whose
   * locks its checklist keeps (see ListValueInput).
   */
  listDates?: (year: number) => NameListWindow | undefined;
}

/** Past this many members, one year's values lay out as a filterable grid, not a table. */
const MANY_MEMBERS = 12;

/** The jurisdictions a federal parameter keys by that are not states. */
const OTHER_JURISDICTIONS: Record<string, string> = {
  PR: 'Puerto Rico',
  GU: 'Guam',
  VI: 'U.S. Virgin Islands',
  AS: 'American Samoa',
  MP: 'Northern Mariana Islands',
  FM: 'Micronesia',
  MH: 'Marshall Islands',
  PW: 'Palau',
  AA: 'Armed Forces Americas',
  AE: 'Armed Forces Europe',
  AP: 'Armed Forces Pacific',
};

/**
 * A member as a reader names it: a state-keyed member by its state's
 * name ("Alaska", not "Ak"), anything else by its own label. States sort
 * first, then the territories and military codes.
 */
function memberName(member: ValueGridMember): { name: string; rank: number | null } {
  const key = member.path.split('.').pop() ?? '';
  if (STATE_NAMES[key]) {
    return { name: STATE_NAMES[key], rank: 0 };
  }
  if (OTHER_JURISDICTIONS[key]) {
    return { name: OTHER_JURISDICTIONS[key], rank: 1 };
  }
  // A part of a state ("NY_NYC", "NY_NAS"): the state's name, then the part.
  const part = /^([A-Z]{2})_([A-Z0-9_]+)$/.exec(key);
  if (part && STATE_NAMES[part[1]]) {
    return { name: `${STATE_NAMES[part[1]]} (${part[2].replaceAll('_', ' ')})`, rank: 0 };
  }
  return { name: member.label, rank: null };
}

/** Yes or no, from a yes/no value: some are stored as 0 and 1. */
const asYes = (value: unknown) => value === true || value === 1;

/** A yes/no value as a switch and the one word it means. */
function YesNoSwitch({
  value,
  label,
  onChange,
}: {
  value: unknown;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <label
      style={{ display: 'inline-flex', alignItems: 'center', gap: spacing.sm, cursor: 'pointer' }}
    >
      <Switch checked={asYes(value)} onCheckedChange={onChange} aria-label={label} />
      <span
        style={{
          width: 34,
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.medium,
          color: asYes(value) ? colors.primary[700] : colors.text.secondary,
        }}
      >
        {asYes(value) ? 'True' : 'False'}
      </span>
    </label>
  );
}

/**
 * The members as a reader finds them: named (a state's by its name),
 * a jurisdiction breakdown sorted by name, then filtered by a typed
 * name and, optionally, to those changed in any of `years`.
 */
function useNamedMembers(
  members: ValueGridMember[],
  parameters: ParameterMetadataCollection,
  years: number[],
  valueAt: (path: string, year: number) => any,
  baselineAt: (path: string, year: number) => any
) {
  const [filter, setFilter] = useState('');
  const [changedOnly, setChangedOnly] = useState(false);
  const named = useMemo(() => {
    const list = members
      .filter((member) => parameters[member.path])
      .map((member) => ({ member, ...memberName(member) }));
    // A breakdown by jurisdiction sorts by name; any other keeps its own order (age bands, brackets).
    return list.every((entry) => entry.rank !== null)
      ? [...list].sort((a, b) => a.rank! - b.rank! || a.name.localeCompare(b.name))
      : list;
  }, [members, parameters]);
  const differs = (path: string, value: unknown, baseline: unknown) =>
    parameters[path]?.unit === 'bool'
      ? asYes(value) !== asYes(baseline)
      : !sameValue(value, baseline);
  const isChanged = (path: string) =>
    years.some((year) => differs(path, valueAt(path, year), baselineAt(path, year)));
  const changedCount = named.filter(({ member }) => isChanged(member.path)).length;
  const query = filter.trim().toLowerCase();
  const shown = named.filter(
    ({ member, name }) =>
      (!changedOnly || isChanged(member.path)) &&
      (!query || name.toLowerCase().includes(query) || member.label.toLowerCase().includes(query))
  );
  const toolbar = (lead?: { label: string; content: React.ReactNode }) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md }}>
      {lead && (
        <span style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}>
          <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            {lead.label}
          </span>
          {lead.content}
        </span>
      )}
      <input
        type="search"
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
        placeholder={`Filter ${named.length} values…`}
        aria-label="Filter the values"
        className="tw:h-9 tw:w-56 tw:rounded-md tw:border tw:border-gray-300 tw:bg-white tw:px-3 tw:text-sm tw:outline-none tw:focus:border-primary-500"
      />
      <label
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: spacing.xs,
          fontSize: typography.fontSize.xs,
          color: colors.text.secondary,
          cursor: 'pointer',
        }}
      >
        <input
          type="checkbox"
          checked={changedOnly}
          onChange={(event) => setChangedOnly(event.target.checked)}
        />
        Changed only ({changedCount})
      </label>
    </div>
  );
  const emptyText = changedOnly && !query ? 'No value changed yet.' : 'No value matches.';
  return { shown, toolbar, emptyText, differs };
}

/**
 * Several years of a breakdown with many members (a value per state):
 * the table, under the same names, filter and "Changed only" switch as
 * a single year's grid.
 */
function ManyMembersTable(props: Omit<ValueGridProps, 'prepared' | 'inline'>) {
  const { members, parameters, years, valueAt, baselineAt, lead } = props;
  const { shown, toolbar, emptyText } = useNamedMembers(
    members,
    parameters,
    years,
    valueAt,
    baselineAt
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
      {toolbar(lead)}
      {shown.length === 0 ? (
        <span style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
          {emptyText}
        </span>
      ) : (
        <ValueGrid
          {...props}
          lead={undefined}
          members={shown.map(({ member, name }) => ({ ...member, label: name }))}
          prepared
        />
      )}
    </div>
  );
}

const sameValue = (a: any, b: any) =>
  typeof a === 'number' && typeof b === 'number'
    ? Math.abs(a - b) < 1e-9
    : sameParameterValue(a, b);

const labelCell: React.CSSProperties = {
  textAlign: 'left',
  fontWeight: typography.fontWeight.normal,
  whiteSpace: 'nowrap',
  verticalAlign: 'top',
};

const cellPadding = `${spacing.xs} ${spacing.xs}`;
/**
 * Custom dates' From and To beside a list: the narrowest that holds a date,
 * so that two 320 px boxes still fit beside them in a 1,024 px window, if
 * the page's scrollbar takes no width (with one that does, they stack).
 */
const LEAD_STACK_WIDTH = 164;

/** A lone year's box: its own size, narrower on a phone so a breakdown fits its card. */
const LONE_BOX = 'tw:w-[200px] tw:max-sm:w-[150px]';

/** A box under its label: when a value applies, current law, or the reform's value. */
function LabelledBox({
  label,
  list = false,
  children,
}: {
  label: string;
  /** It holds a list, and may shrink below its width, so it fits a phone's row. */
  list?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      data-list-field={list || undefined}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        minWidth: list ? 0 : undefined,
      }}
    >
      <span
        style={{
          fontSize: typography.fontSize.xs,
          color: colors.text.secondary,
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
      {children}
    </div>
  );
}

/** The separator that leads one list of several: its name over a rule as wide as its boxes. */
function ListSeparator({ name, beside }: { name: string; beside: BesideLayout }) {
  return (
    <div
      style={{
        width: besidePairWidth(beside),
        maxWidth: '100%',
        boxSizing: 'border-box',
        marginBottom: spacing.sm,
        paddingBottom: spacing.xs,
        borderBottom: `1px solid ${colors.border.light}`,
        fontWeight: typography.fontWeight.medium,
        color: colors.text.primary,
      }}
    >
      {name}
    </div>
  );
}

/**
 * Values over one stretch of dates, as labelled boxes: when they apply,
 * then current law (read-only, a quiet box) beside the reform's value. A
 * list's two boxes hold its options, a row each, every option level with
 * its own. Several lists, one for each region say, lay out as one does:
 * the dates they share once, then each list's two boxes under a separator
 * with its name.
 */
function ValueBoxes({
  members,
  year,
  parameters,
  valueAt,
  baselineAt,
  onChange,
  onFocus,
  lead,
  leadStack,
  listDates,
}: Pick<
  ValueGridProps,
  | 'members'
  | 'parameters'
  | 'valueAt'
  | 'baselineAt'
  | 'onChange'
  | 'onFocus'
  | 'lead'
  | 'leadStack'
  | 'listDates'
> & { year: number }) {
  // The reform's words, or the model assumptions': the editor around it says which.
  const words = useDraftListWords();
  // Dates in current law's text, as the page's country writes them.
  const countryId = useCurrentCountry();
  const rows = members.map((member) => ({
    member,
    param: parameters[member.path],
    value: valueAt(member.path, year),
    baseline: baselineAt(member.path, year),
    original: member.listOrigin?.at(year),
  }));
  const holdsLists = rows.some(({ value, baseline }) => isNameList(value) || isNameList(baseline));

  const lawBox = (
    { member, param, value, baseline, original }: (typeof rows)[number],
    beside?: BesideLayout
  ) => (
    <LabelledBox label={words.baseline} list={Boolean(beside)}>
      {beside && isNameList(baseline) ? (
        <CurrentLawNameList
          path={member.path}
          list={baseline}
          value={value}
          original={original}
          label={words.baseline}
          beside={beside}
        />
      ) : (
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            height: 36,
            minWidth: 96,
            padding: `0 ${spacing.md}`,
            borderRadius: spacing.radius.container,
            background: colors.gray[100],
            color: colors.text.secondary,
            whiteSpace: 'nowrap',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {formatCurrentLaw(baseline, param.unit ?? null, countryId)}
        </span>
      )}
    </LabelledBox>
  );

  const reformBox = (
    { member, param, value, baseline, original }: (typeof rows)[number],
    beside?: BesideLayout
  ) => {
    const changed = !sameValue(value, baseline);
    const baselineText = formatCurrentLaw(baseline, param.unit ?? null, countryId);
    return (
      <LabelledBox label={words.changedValue} list={Boolean(beside)}>
        <div
          aria-label={`${member.label}, ${year}`}
          data-path={member.path}
          // A list's options say their own codes on hover; current law's stand beside them.
          title={beside ? undefined : `${words.baseline}: ${baselineText}`}
          onFocusCapture={() => onFocus(member.path)}
          // Current law reads quieter, so a change stands out.
          className={changed ? undefined : 'tw:[&_input]:text-gray-500'}
          style={{
            // A checklist and the tint around a changed one take the width of
            // current law's list, stacked as well.
            width: beside ? besideBoxWidth(beside) : 180,
            maxWidth: beside ? '100%' : undefined,
            borderRadius: spacing.radius.container,
            boxShadow: changed ? `0 0 0 2px ${colors.primary[200]}` : undefined,
            background: changed ? colors.primary[50] : undefined,
          }}
        >
          {isEditableCurrentLaw(baseline) ? (
            <ValueInput
              // A new year starts the checklist again, on that year's value.
              key={year}
              param={param}
              value={value}
              baseline={baseline}
              original={original}
              listNames={member.listOrigin?.names}
              dates={listDates?.(year)}
              beside={beside}
              onChange={(next) => onChange(member.path, year, next)}
            />
          ) : (
            <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
              {baselineText}
            </span>
          )}
        </div>
      </LabelledBox>
    );
  };

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        // A checklist is taller than a box: its fields line up at the top.
        alignItems: holdsLists ? 'flex-start' : 'flex-end',
        gap: `${spacing.md} ${spacing.lg}`,
        fontFamily: typography.fontFamily.primary,
        fontSize: typography.fontSize.sm,
      }}
    >
      {leadStack ? (
        <div
          data-lead-stack
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: spacing.sm,
            width: LEAD_STACK_WIDTH,
            maxWidth: '100%',
          }}
        >
          {leadStack.map(({ label, content }) => (
            <LabelledBox key={label} label={label}>
              {content}
            </LabelledBox>
          ))}
        </div>
      ) : (
        lead && <LabelledBox label={lead.label}>{lead.content}</LabelledBox>
      )}
      {holdsLists ? (
        <ListsSideBySide
          shown={rows.map(({ member, value, baseline, original }) => ({
            path: member.path,
            lists: [value, baseline, original],
          }))}
        >
          {(beside) => {
            const pair = (row: (typeof rows)[number]) => (
              <BesideRow beside={beside}>
                {lawBox(row, beside)}
                {reformBox(row, beside)}
              </BesideRow>
            );
            return rows.length === 1 ? (
              pair(rows[0])
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xl }}>
                {rows.map((row) => (
                  <div key={row.member.path} role="group" aria-label={row.member.label}>
                    <ListSeparator name={row.member.label} beside={beside} />
                    {pair(row)}
                  </div>
                ))}
              </div>
            );
          }}
        </ListsSideBySide>
      ) : (
        rows.map((row) => (
          <Fragment key={row.member.path}>
            {lawBox(row)}
            {reformBox(row)}
          </Fragment>
        ))
      )}
    </div>
  );
}

/**
 * Years across, values down, edited in place. Every cell starts at what
 * is in effect, so the grid reads as the schedule itself, and changed
 * cells are tinted. A lone parameter shows current law as its own row
 * above; a breakdown has a row per member, so each changed cell says
 * what it was underneath instead. Preview years follow read-only — what
 * the value becomes later — and a footer row can say how it gets there.
 */
export default function ValueGrid({
  members,
  years,
  headers,
  openEnded,
  parameters,
  valueAt,
  baselineAt,
  onChange,
  focusedPath,
  onFocus,
  previewYears = [],
  footer,
  lead,
  leadStack,
  showYearHeadings = true,
  inline = false,
  prepared = false,
  listDates,
}: ValueGridProps) {
  // The reform's words, or the model assumptions': the editor around it says which.
  const words = useDraftListWords();
  // Dates in current law's text, as the page's country writes them.
  const countryId = useCurrentCountry();
  const lone = members.length === 1;
  const allYears = [...years, ...previewYears];

  const shownMembers = members.filter((member) => parameters[member.path]);
  // A list of names is a checklist beside current law's options: one or
  // several, they lay out as boxes, never as a table's cells. (Lists reach
  // here only from "New value" and Custom dates, both one date range:
  // ProvisionDetails offers no "By year" for lists, and no breakdown of lists
  // in the model holds an amount that could be indexed.)
  const holdsLists = shownMembers.some((member) =>
    years.some((year) => [baselineAt, valueAt].some((read) => isNameList(read(member.path, year))))
  );
  if (inline && allYears.length === 1 && shownMembers.length > 0 && (lone || holdsLists)) {
    return (
      <ValueBoxes
        members={shownMembers}
        year={years[0]}
        parameters={parameters}
        valueAt={valueAt}
        baselineAt={baselineAt}
        onChange={onChange}
        onFocus={onFocus}
        lead={lead}
        leadStack={leadStack}
        listDates={listDates}
      />
    );
  }

  if (!prepared && members.length > MANY_MEMBERS && (years.length > 1 || previewYears.length > 0)) {
    return (
      <ManyMembersTable
        members={members}
        years={years}
        headers={headers}
        openEnded={openEnded}
        parameters={parameters}
        valueAt={valueAt}
        baselineAt={baselineAt}
        onChange={onChange}
        focusedPath={focusedPath}
        onFocus={onFocus}
        previewYears={previewYears}
        footer={footer}
        lead={lead}
        showYearHeadings={showYearHeadings}
      />
    );
  }

  if (members.length > MANY_MEMBERS && years.length === 1 && previewYears.length === 0) {
    return (
      <MemberValueCards
        members={members}
        year={years[0]}
        parameters={parameters}
        valueAt={valueAt}
        baselineAt={baselineAt}
        onChange={onChange}
        onFocus={onFocus}
        lead={lead}
        footer={footer}
      />
    );
  }

  const lastIndex = allYears.length - 1;
  // A jump in the years (2030, then 2035) gets a narrow "…" column, so
  // the years left out read as left out, not as the next year.
  const gapBefore = (year: number) => {
    const index = allYears.indexOf(year);
    return index > 0 && year - allYears[index - 1] > 1;
  };
  const gapCount = allYears.filter(gapBefore).length;
  const gapCell = (key: string, header = false) => {
    const style: React.CSSProperties = {
      padding: cellPadding,
      textAlign: 'center',
      verticalAlign: header ? 'bottom' : 'middle',
      fontSize: typography.fontSize.xs,
      color: colors.text.tertiary,
    };
    return header ? (
      <th key={key} aria-hidden style={style}>
        …
      </th>
    ) : (
      <td key={key} aria-hidden style={style}>
        …
      </td>
    );
  };
  const spanned = allYears.length + gapCount;
  // The last column runs on from its year; the hover says so, the heading stays a year.
  const header = (year: number, index: number) => headers?.[index] ?? String(year);
  const wide = allYears.length > 1;
  const previewCell: React.CSSProperties = {
    padding: cellPadding,
    verticalAlign: 'top',
  };

  return (
    <div style={{ overflowX: 'auto' }}>
      <table
        style={{
          // One column stays input-sized rather than spanning the card.
          width: wide ? '100%' : 'auto',
          // Year columns share the width evenly, not by what each holds: an
          // input would otherwise take twice its share.
          tableLayout: wide ? 'fixed' : 'auto',
          // Even columns, but never narrower than a box: a narrow screen scrolls.
          minWidth: wide ? (lone ? 96 : 160) + allYears.length * 104 + gapCount * 28 : undefined,
          borderCollapse: 'collapse',
          fontSize: typography.fontSize.sm,
          fontFamily: typography.fontFamily.primary,
        }}
      >
        {/* Widths set here, not by the first row: the lead row spans the years. */}
        <colgroup>
          <col style={{ width: lone ? 96 : wide ? '22%' : undefined }} />
          {allYears.map((year) => (
            <Fragment key={year}>
              {gapBefore(year) && <col style={{ width: 28 }} />}
              <col />
            </Fragment>
          ))}
        </colgroup>
        <thead>
          {/* The start leads, above the years it starts. */}
          {lead && (
            <tr>
              <th
                scope="row"
                style={{
                  ...labelCell,
                  verticalAlign: 'middle',
                  padding: `${spacing.xs} ${spacing.md} ${spacing.sm} 0`,
                  fontSize: typography.fontSize.xs,
                  fontWeight: typography.fontWeight.normal,
                  color: colors.text.secondary,
                }}
              >
                {lead.label}
              </th>
              <td
                colSpan={spanned}
                style={{ padding: `${spacing.xs} ${spacing.xs} ${spacing.sm}` }}
              >
                {lead.content}
              </td>
            </tr>
          )}
          {showYearHeadings && (
            <tr>
              <th />
              {allYears.map((year, index) => [
                gapBefore(year) ? gapCell(`gap-${year}`, true) : null,
                <th
                  key={year}
                  scope="col"
                  title={
                    (openEnded || previewYears.length > 0) && index === lastIndex
                      ? `${year} and later`
                      : undefined
                  }
                  style={{
                    // In from the cell's edge as far as the box's text is, so a
                    // year heads its "$" and digits rather than the box's border.
                    padding: `0 ${spacing.xs} ${spacing.xs} calc(${spacing.xs} + 12px)`,
                    textAlign: 'left',
                    fontSize: typography.fontSize.xs,
                    fontWeight: typography.fontWeight.medium,
                    color: colors.text.secondary,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {header(year, index)}
                </th>,
              ])}
            </tr>
          )}
        </thead>
        <tbody>
          {lone && parameters[members[0].path] && (
            <tr>
              <th
                scope="row"
                style={{
                  ...labelCell,
                  padding: `${spacing.xs} ${spacing.md} ${spacing.sm} 0`,
                  fontSize: typography.fontSize.xs,
                  color: colors.text.secondary,
                }}
              >
                {words.baseline}
              </th>
              {allYears.map((year) => [
                gapBefore(year) ? gapCell(`gap-${year}`) : null,
                <td
                  key={year}
                  style={{
                    padding: `${spacing.xs} ${spacing.xs} ${spacing.sm}`,
                    color: colors.text.secondary,
                  }}
                >
                  {/* Laid out as the box below lays out its value, so the columns line up. */}
                  <ValueDisplay
                    param={parameters[members[0].path]}
                    value={baselineAt(members[0].path, year)}
                  />
                </td>,
              ])}
            </tr>
          )}
          {members.map((member) => {
            const param = parameters[member.path];
            if (!param) {
              return null;
            }
            const focused = member.path === focusedPath;
            return (
              <tr
                key={member.path}
                style={{
                  borderTop: lone ? undefined : `1px solid ${colors.border.light}`,
                }}
              >
                <th
                  scope="row"
                  // A member's name wraps on a phone, so its box keeps the room.
                  className="tw:whitespace-nowrap tw:max-sm:whitespace-normal"
                  style={{
                    ...labelCell,
                    whiteSpace: undefined,
                    // Level with the text inside the 36px inputs.
                    padding: `${spacing.md} ${spacing.md} ${spacing.xs} 0`,
                    fontSize: lone ? typography.fontSize.xs : typography.fontSize.sm,
                    color: lone ? colors.text.secondary : undefined,
                  }}
                >
                  {lone ? (
                    words.changedValue
                  ) : (
                    <button
                      type="button"
                      onClick={() => onFocus(member.path)}
                      aria-pressed={focused}
                      // Its colour is a class, as an inline one would override the hover class.
                      className={`tw:cursor-pointer ${focused ? 'tw:text-primary-700' : 'tw:text-text-primary tw:hover:text-primary-700'}`}
                      style={{
                        padding: 0,
                        border: 'none',
                        background: 'transparent',
                        font: 'inherit',
                        textAlign: 'left',
                        fontWeight: focused
                          ? typography.fontWeight.semibold
                          : typography.fontWeight.normal,
                      }}
                    >
                      {member.label}
                    </button>
                  )}
                </th>
                {years.map((year) => {
                  const value = valueAt(member.path, year);
                  const baseline = baselineAt(member.path, year);
                  const changed = !sameValue(value, baseline);
                  const baselineText = formatCurrentLaw(baseline, param.unit ?? null, countryId);
                  return (
                    <td
                      key={year}
                      title={`${words.baseline}: ${baselineText}`}
                      style={{ padding: cellPadding, minWidth: 96, verticalAlign: 'top' }}
                    >
                      <div
                        aria-label={`${member.label}, ${year}`}
                        data-path={member.path}
                        onFocusCapture={() => onFocus(member.path)}
                        // Current-law cells read quieter, so the changes stand out.
                        // A lone box keeps its size; in a row of years (a fixed
                        // layout) it fills its column.
                        className={[
                          changed ? '' : 'tw:[&_input]:text-gray-500',
                          years.length > 1 || wide ? '' : LONE_BOX,
                        ].join(' ')}
                        style={{
                          borderRadius: spacing.radius.container,
                          boxShadow: changed ? `0 0 0 2px ${colors.primary[200]}` : undefined,
                          background: changed ? colors.primary[50] : undefined,
                        }}
                      >
                        {param.unit === 'bool' && wide ? (
                          // A row of years has no room for the boxed "False · True".
                          <div style={{ display: 'flex', alignItems: 'center', height: 36 }}>
                            <YesNoSwitch
                              value={value}
                              label={`${member.label}, ${year}`}
                              onChange={(next) => onChange(member.path, year, next)}
                            />
                          </div>
                        ) : isEditableCurrentLaw(baseline) ? (
                          <ValueInput
                            param={param}
                            value={value}
                            onChange={(next) => onChange(member.path, year, next)}
                          />
                        ) : (
                          <span
                            style={{
                              display: 'block',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              fontSize: typography.fontSize.xs,
                              color: colors.text.secondary,
                            }}
                          >
                            {baselineText}
                          </span>
                        )}
                      </div>
                      {/* The line keeps its room when hidden, so a first change
                          doesn't push the rows below away from the pointer. */}
                      {!lone && (
                        <span
                          aria-hidden={!changed}
                          style={{
                            display: 'block',
                            marginTop: 2,
                            fontSize: typography.fontSize.xs,
                            color: colors.text.tertiary,
                            whiteSpace: 'nowrap',
                            visibility: changed ? undefined : 'hidden',
                          }}
                        >
                          {words.baselineBeside}: {baselineText}
                        </span>
                      )}
                    </td>
                  );
                })}
                {previewYears.map((year) => {
                  const value = valueAt(member.path, year);
                  const changed = !sameValue(value, baselineAt(member.path, year));
                  return [
                    gapBefore(year) ? gapCell(`gap-${year}`) : null,
                    <td
                      key={year}
                      aria-label={`${member.label}, ${year}`}
                      title={`${words.baseline}: ${formatCurrentLaw(baselineAt(member.path, year), param.unit ?? null, countryId)}`}
                      style={{
                        ...previewCell,
                        color: changed ? colors.primary[700] : colors.text.secondary,
                        fontWeight: changed ? typography.fontWeight.medium : undefined,
                      }}
                    >
                      {/* As tall as the box beside it, and its digits where the box's sit. */}
                      <ValueDisplay param={param} value={value} boxed />
                    </td>,
                  ];
                })}
              </tr>
            );
          })}
          {footer && (
            <tr style={{ borderTop: lone ? undefined : `1px solid ${colors.border.light}` }}>
              <th
                scope="row"
                style={{
                  ...labelCell,
                  padding: `${spacing.md} ${spacing.md} ${spacing.xs} 0`,
                  fontSize: lone ? typography.fontSize.xs : typography.fontSize.sm,
                  color: colors.text.secondary,
                }}
              >
                {footer.label}
              </th>
              <td colSpan={spanned} style={{ padding: `${spacing.xs} ${spacing.xs}` }}>
                {footer.content}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/**
 * One year's values for a breakdown with many members (a value per
 * state): a grid of compact cells, named and sorted, with a filter and a
 * switch to show only the changed ones, rather than a table a screen long.
 */
function MemberValueCards({
  members,
  year,
  parameters,
  valueAt,
  baselineAt,
  onChange,
  onFocus,
  lead,
  footer,
}: {
  members: ValueGridMember[];
  year: number;
  parameters: ParameterMetadataCollection;
  valueAt: (path: string, year: number) => any;
  baselineAt: (path: string, year: number) => any;
  onChange: (path: string, year: number, value: any) => void;
  onFocus: (path: string) => void;
  lead?: { label: string; content: React.ReactNode };
  footer?: { label: string; content: React.ReactNode };
}) {
  const words = useDraftListWords();
  // Dates in current law's text, as the page's country writes them.
  const countryId = useCurrentCountry();
  const { shown, toolbar, emptyText, differs } = useNamedMembers(
    members,
    parameters,
    [year],
    valueAt,
    baselineAt
  );

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.md,
        fontFamily: typography.fontFamily.primary,
        fontSize: typography.fontSize.sm,
      }}
    >
      {toolbar(lead)}

      {shown.length === 0 ? (
        <span style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
          {emptyText}
        </span>
      ) : (
        <div className="tw:grid tw:gap-2 tw:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
          {shown.map(({ member, name }) => {
            const param = parameters[member.path];
            const value = valueAt(member.path, year);
            const baseline = baselineAt(member.path, year);
            const changed = differs(member.path, value, baseline);
            const baselineText =
              param.unit === 'bool'
                ? asYes(baseline)
                  ? 'true'
                  : 'false'
                : formatCurrentLaw(baseline, param.unit ?? null, countryId);
            return (
              <div
                key={member.path}
                aria-label={`${name}, ${year}`}
                data-path={member.path}
                title={`${words.baseline}: ${baselineText}`}
                onFocusCapture={() => onFocus(member.path)}
                className={changed ? undefined : 'tw:[&_input]:text-gray-500'}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  gap: 4,
                  minHeight: 48,
                  padding: `${spacing.sm} ${spacing.md}`,
                  borderRadius: spacing.radius.container,
                  border: `1px solid ${changed ? colors.primary[200] : colors.border.light}`,
                  background: changed ? colors.primary[50] : colors.background.primary,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: spacing.sm,
                  }}
                >
                  <span
                    style={{
                      minWidth: 0,
                      lineHeight: 1.3,
                      fontWeight: changed
                        ? typography.fontWeight.medium
                        : typography.fontWeight.normal,
                    }}
                  >
                    {name}
                  </span>
                  <div style={{ flexShrink: 0, maxWidth: 140 }}>
                    {param.unit === 'bool' ? (
                      // A switch and the one word it means: the boxed "False · True"
                      // control is too wide for a cell.
                      <YesNoSwitch
                        value={value}
                        label={name}
                        onChange={(next) => onChange(member.path, year, next)}
                      />
                    ) : isEditableCurrentLaw(baseline) ? (
                      <ValueInput
                        param={param}
                        value={value}
                        onChange={(next) => onChange(member.path, year, next)}
                      />
                    ) : (
                      <span
                        style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}
                      >
                        {baselineText}
                      </span>
                    )}
                  </div>
                </div>
                {changed && (
                  <span style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
                    {words.baseline}: {baselineText}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {footer && (
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}>
          <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            {footer.label}
          </span>
          {footer.content}
        </div>
      )}
    </div>
  );
}
