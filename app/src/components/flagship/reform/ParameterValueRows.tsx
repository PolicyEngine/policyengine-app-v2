import { Fragment, useState } from 'react';
import { IconChevronDown, IconX } from '@tabler/icons-react';
import { STATE_NAMES } from '@/api/billFeed';
import IndexedTo, { INDEXED_TO } from '@/components/flagship/IndexedTo';
import { ListText } from '@/components/flagship/ListChangeText';
import { SkeletonLine } from '@/components/flagship/states';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { isEditableCurrentLaw, isUnlimitedValue, sameParameterValue } from '@/libs/draftReform';
import type { NameListWindow } from '@/libs/flagship/nameList';
import type { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import { formatCurrentLaw, isNameList, nameListCount, yesNoText } from '@/utils/parameterValues';
import { useDraftListWords } from './draftListEditor';
import {
  besideBoxWidth,
  besidePairWidth,
  BesideRow,
  CurrentLawNameList,
  ListsSideBySide,
  type BesideLayout,
  type ShownLists,
} from './ListValueInput';
import ValueInput, { asYes, isYesNoValue, NO_LIMIT, ValueDisplay } from './ValueInput';

/** One value: what it is for, current law, the new value and when it applies. */
export interface ParameterValueRow {
  path: string;
  /** Tells one parameter's rows apart, where it has several: a row for each year or period. */
  key?: string;
  /** What the value is for: a parameter, a bracket's field, a group's member, a year or a period. */
  name?: string;
  /** The name's hover text: where the parameter sits in the policy tree. */
  nameTitle?: string;
  /** In place of a name: what sets the value's start or dates, headed by the first heading. */
  control?: React.ReactNode;
  /** The accessible name of the value's input. */
  label: string;
  /** Its metadata; without it the row has no input, only its `summary`. */
  param?: ParameterMetadata;
  value: unknown;
  /** Current law, or the model's default value, on the row's date. */
  baseline: unknown;
  /** Whether an input can set it; by default, whether one can set what current law is. */
  editable?: boolean;
  /** Whether the value is a change; by default, whether it differs from `baseline`. */
  changed?: boolean;
  /** What the change grows with, for a value that is indexed: one index or several. */
  indexedTo?: readonly string[];
  /** "Indexed to" in full, on hover: a growth that starts late or from another year. */
  indexedToTitle?: string;
  /** In place of `indexedTo`'s text: what says and changes what the value is indexed to. */
  indexing?: React.ReactNode;
  /** When the change applies, for a row whose name doesn't say it. */
  effective?: string;
  /** "Effective" in full, on hover, where the text is short for it. */
  effectiveTitle?: string;
  /** The value as text, with no input: a later year of an indexed value. */
  readOnly?: boolean;
  /** In place of the input: a value this row can't edit, in brief. */
  summary?: React.ReactNode;
  onChange?: (value: unknown) => void;
  /** For a list of names: what its checklist gives back, offers and keeps (see ListValueInput). */
  list?: { original?: unknown; names?: readonly string[]; dates?: NameListWindow };
}

/** What a row says of its change beside its value: when it applies, and what it is indexed to. */
export type RowPeriod = Pick<
  ParameterValueRow,
  'effective' | 'effectiveTitle' | 'indexedTo' | 'indexedToTitle' | 'indexing'
>;

/** Rows that belong together: under one name, with one pair of buttons, or both. */
export interface ParameterValueBlock {
  key: string;
  /** What its buttons act on, for their accessible names: "Remove Base amount". */
  label?: string;
  /** A name over its rows: a schedule, a bracket, or a value over several periods. */
  heading?: {
    name: string;
    title?: string;
    /** In "New value"'s column: how many of its values changed, or what changed. */
    summary?: React.ReactNode;
    /** What its changed values grow with: every index they use. */
    indexedTo?: readonly string[];
    indexedToTitle?: string;
    effective?: string;
    effectiveTitle?: string;
  };
  rows: ParameterValueRow[];
  /** It belongs to the block above: a schedule's bracket, or a group's members. */
  indented?: boolean;
  /** Its details show under it. */
  open?: boolean;
  /** Opens and closes its details; a click anywhere on its first row does too. */
  onToggle?: () => void;
  onRemove?: () => void;
  details?: React.ReactNode;
}

interface ParameterValueRowsProps {
  /** The table's accessible name. */
  label: string;
  /** What the first column holds: "Parameter", "Year", "Applies from". */
  firstHeading: string;
  /** The second heading; by default what the editor around the rows calls current law. */
  baselineHeading?: string;
  blocks: ParameterValueBlock[];
  /** What stands once above several values: when they start, their dates, or the years to choose from. */
  above?: React.ReactNode;
  /**
   * `page`: a list of parameters, as wide as its place, each row set in from
   * its sides. `card`: one parameter's values, in columns only as wide as
   * their boxes need, from the left.
   */
  layout?: 'page' | 'card';
  /** A rule under the headings. */
  ruledHeadings?: boolean;
  /** Boxes 44px high, where every other control beside them is. */
  tallBoxes?: boolean;
  /** Past MANY_MEMBERS values, a filter by name and "Changed only". */
  filterable?: boolean;
  /** The value the editor's chart of past values shows; a name chooses it. */
  focusedPath?: string;
  onFocus?: (path: string) => void;
}

/** Past this many members, a group's rows get a filter, and its closed row a summary. */
export const MANY_MEMBERS = 12;

/**
 * The jurisdictions a federal parameter keys by that are not states. Each
 * the model's `state_name` offers has its name there, as Build's
 * "All jurisdictions" menu and the household form show it.
 */
const OTHER_JURISDICTIONS: Record<string, string> = {
  PR: 'Puerto Rico',
  GU: 'Guam',
  VI: 'Virgin Islands',
  AS: 'American Samoa',
  MP: 'Northern Mariana Islands',
  FM: 'Micronesia',
  MH: 'Marshall Islands',
  PW: 'Palau',
  AA: 'Armed Forces Americas (Except Canada)',
  AE: 'Armed Forces Africa/Canada/Europe/Middle East',
  AP: 'Armed Forces Pacific',
};

const lastSegment = (path: string) => path.split('.').pop() ?? '';

/**
 * A member as a reader names it: a state-keyed member by its state's
 * name ("Alaska", not "Ak"), anything else by its own label. States sort
 * first, then the territories and military codes.
 */
function memberName(member: { path: string; label: string }): {
  name: string;
  rank: number | null;
} {
  const key = lastSegment(member.path);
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

/**
 * A large group's members as a reader finds them: a state's by its name,
 * and a group split by jurisdiction sorted by name. Any other group keeps
 * its own order (age bands, brackets), and one of MANY_MEMBERS or fewer
 * its own labels.
 */
export function namedMembers<Member extends { path: string; label: string }>(
  members: Member[]
): Member[] {
  if (members.length <= MANY_MEMBERS) {
    return members;
  }
  const named = members.map((member) => ({ member, ...memberName(member) }));
  const ordered = named.every(({ rank }) => rank !== null)
    ? [...named].sort(
        (first, second) => first.rank! - second.rank! || first.name.localeCompare(second.name)
      )
    : named;
  return ordered.map(({ member, name }) => ({ ...member, label: name }));
}

/** Whether a value is a change: rates allow for float noise, and a yes/no value may be 0 or 1. */
function differs(row: ParameterValueRow): boolean {
  const { value, baseline, param } = row;
  // Null is an amount current law leaves to a formula, neither yes nor no.
  if (value !== null && baseline !== null && isYesNoValue(param, baseline)) {
    return asYes(value) !== asYes(baseline);
  }
  return typeof value === 'number' && typeof baseline === 'number'
    ? Math.abs(value - baseline) >= 1e-9
    : !sameParameterValue(value, baseline);
}

const isChanged = (row: ParameterValueRow) => row.changed ?? differs(row);

/** Its input is a checklist, which stands beside current law's options (see ChecklistRow). */
const hasChecklist = (row: ParameterValueRow) =>
  Boolean(row.param) &&
  !row.summary &&
  !row.readOnly &&
  (isNameList(row.value) || isNameList(row.baseline));

/** The lists whose options a checklist row may show, which set how wide its two boxes are. */
const shownLists = (row: ParameterValueRow): ShownLists => ({
  path: row.path,
  lists: [row.value, row.baseline, row.list?.original],
});

// --- The columns -------------------------------------------------------

interface Columns {
  layout: 'page' | 'card';
  /** Some row says what its value is indexed to. */
  indexed: boolean;
  /** Some row says when it applies, as an indexed one does. */
  effective: boolean;
  /** Some row has buttons. */
  buttons: boolean;
  /** Some row shows a list in its columns, an option a row. */
  lists: boolean;
  /** Some row's box holds a date, which needs more room than a number. */
  dates: boolean;
}

/** The "Indexed to" column on a page, narrower where the names need its room. */
const INDEXED_TO_WIDTH = 'clamp(100px, 12cqw, 130px)';

/**
 * The columns at each width of the rows' own container: below 600px,
 * as on a phone and in the report's panel, a row has two parts, its first
 * column and buttons over current law, the new value and "Effective"; from
 * 600px it is one row of columns.
 */
function columnTemplates({
  layout,
  indexed,
  effective,
  buttons,
  lists,
  dates,
}: Columns): React.CSSProperties {
  const row = (...tracks: (string | false)[]) => tracks.filter(Boolean).join(' ');
  const last = buttons && '52px';
  // Alone after the values, an index has more room than a date does.
  const indexOnly = indexed && !effective;
  const templates = {
    // Current law shows an amount whole. In a card on a phone, which is
    // narrower than a page, "2026 onward" takes two rows of text for that.
    // On a page it does so only where the values need its room, and beside
    // dates sooner. From 390px the lists of the report's panel line up,
    // whatever they hold.
    '--rows-narrow': indexOnly
      ? 'minmax(0, 1fr) minmax(0, 1.2fr) clamp(84px, 27cqw, 120px)'
      : !effective
        ? 'minmax(0, 1fr) minmax(0, 1.2fr)'
        : layout === 'card'
          ? `minmax(0, 1fr) minmax(${dates ? '136px' : '0'}, 1.3fr) clamp(${dates ? '56px' : '66px'}, 18cqw, 90px)`
          : dates
            ? 'minmax(0, 1fr) minmax(136px, 1.25fr) clamp(56px, 100cqw - 304px, 86px)'
            : `minmax(0, 1fr) minmax(0, ${lists ? '1.05fr' : '1.25fr'}) clamp(56px, 100cqw - 270px, 86px)`,
    ...(layout === 'card'
      ? {
          '--rows-medium': row(
            'minmax(0, 1fr)',
            dates ? '140px' : '120px',
            '150px',
            indexOnly ? '120px' : effective && '90px',
            last
          ),
          '--rows-wide': indexOnly
            ? row('220px', '150px', '180px', '160px', last)
            : indexed
              ? row(
                  'minmax(0, 220px)',
                  'minmax(110px, 150px)',
                  'minmax(140px, 180px)',
                  'minmax(90px, 130px)',
                  'minmax(90px, 120px)',
                  last
                )
              : row('220px', '150px', '180px', effective && '160px', last),
        }
      : lists
        ? {
            '--rows-medium': row(
              'minmax(0, 1fr)',
              'minmax(0, 1.1fr)',
              'minmax(136px, 1.2fr)',
              effective && '90px',
              last
            ),
            '--rows-wide': indexed
              ? row('minmax(0, 1fr)', '20%', '22%', INDEXED_TO_WIDTH, '110px', last)
              : row('minmax(0, 1fr)', '24%', '26%', effective && '136px', last),
          }
        : {
            '--rows-medium': row(
              'minmax(0, 1fr)',
              dates ? '140px' : '108px',
              dates ? '150px' : '136px',
              effective && '90px',
              last
            ),
            '--rows-wide': indexed
              ? row(
                  'minmax(0, 1fr)',
                  dates ? '150px' : '130px',
                  '150px',
                  INDEXED_TO_WIDTH,
                  '110px',
                  last
                )
              : row('minmax(0, 1fr)', '150px', '150px', effective && '150px', last),
          }),
  };
  return templates as React.CSSProperties;
}

/**
 * "Indexed to" and "Effective": a column each from 800px. Below that they
 * share one, "Indexed to" above, so the amounts keep their room.
 */
const INDEX_AND_DATES = 'tw:min-w-0 tw:@min-[800px]:contents';

const ROW_GRID =
  'tw:grid tw:gap-x-2 tw:gap-y-1.5 tw:@min-[600px]:gap-x-3 tw:[grid-template-columns:var(--rows-narrow)] tw:@min-[600px]:[grid-template-columns:var(--rows-medium)] tw:@min-[800px]:[grid-template-columns:var(--rows-wide)]';
/** The first column: a narrow row's first part, whole or beside its buttons. */
const WHOLE_FIRST_PART = 'tw:min-w-0 tw:@max-[600px]:col-span-full';
const FIRST_PART_BESIDE_BUTTONS = 'tw:min-w-0 tw:@max-[600px]:col-[1/-2]';
const BUTTONS_CELL =
  'tw:flex tw:items-center tw:justify-end tw:gap-0.5 tw:col-[-2/-1] tw:row-start-1';
/**
 * A card whose first row holds what sets its start or dates: on a narrow card
 * that stands right under its own heading, and the other headings over their
 * boxes. The table is then one grid, in which the headings and the first row
 * place their cells themselves.
 */
const CONTROL_FIRST = {
  table:
    'tw:@max-[600px]:grid tw:@max-[600px]:items-center tw:@max-[600px]:gap-x-2 tw:@max-[600px]:gap-y-1.5 tw:@max-[600px]:[grid-template-columns:var(--rows-narrow)]',
  part: 'tw:@max-[600px]:contents',
  heading: 'tw:@max-[600px]:-order-2',
  control: 'tw:@max-[600px]:-order-1 tw:@max-[600px]:mb-1.5',
  laterRow: 'tw:@max-[600px]:col-span-full',
};
/** A fingertip each on a phone. */
const ROW_BUTTON =
  'tw:inline-flex tw:cursor-pointer tw:items-center tw:justify-center tw:rounded-md tw:bg-transparent tw:p-xs tw:hover:bg-gray-100 tw:max-sm:@max-[600px]:size-10';
/** Every box in a row is as tall as the rest: 36px, 40px on a phone, or `tallBoxes`' 44px. */
const TALL_BOXES =
  'tw:[&_[data-slot=input]]:h-11 tw:[&_[data-slot=date-picker]]:h-11 tw:[&_[data-slot=yes-no]]:h-11 tw:[&_[data-slot=current-law]]:min-h-11';
/** In a page's row, a number's box and its current law keep one size in a wider, list's column. */
const BOX_WIDTH = 'tw:w-full tw:@min-[600px]:max-w-[180px]';

/** A block's names sit in from the name above that they belong to; its boxes keep the columns. */
const INDENT = 20;

const headingText: React.CSSProperties = {
  fontSize: typography.fontSize.xs,
  fontWeight: typography.fontWeight.medium,
  color: colors.text.secondary,
};

/** The headings, arranged as the rows under them are, at every width. */
function Headings({
  columns,
  first,
  baseline,
  values = true,
  ruled,
  controlFirst = false,
}: {
  columns: Columns;
  first: string;
  baseline: string;
  /** Off where every row is a checklist's, whose boxes carry their own headings. */
  values?: boolean;
  ruled: boolean;
  /** The first row's control stands between the first heading and the rest (see CONTROL_FIRST). */
  controlFirst?: boolean;
}) {
  return (
    <div
      role="row"
      className={`${ROW_GRID} tw:items-end ${controlFirst ? CONTROL_FIRST.part : ''}`}
      style={{
        ...columnTemplates(columns),
        padding: columns.layout === 'page' ? `${spacing.sm} ${spacing.lg}` : `0 0 ${spacing.xs}`,
        borderBottom: ruled ? `1px solid ${colors.border.light}` : undefined,
      }}
    >
      <span
        role="columnheader"
        className={`${WHOLE_FIRST_PART} ${controlFirst ? CONTROL_FIRST.heading : ''}`}
        style={headingText}
      >
        {first}
      </span>
      {values && (
        <>
          <span role="columnheader" style={headingText}>
            {baseline}
          </span>
          <span role="columnheader" style={headingText}>
            New value
          </span>
          {columns.indexed && columns.effective ? (
            <div role="presentation" className={INDEX_AND_DATES} style={headingText}>
              {[INDEXED_TO, 'Effective'].map((heading) => (
                <span key={heading} role="columnheader" style={{ display: 'block' }}>
                  {heading}
                </span>
              ))}
            </div>
          ) : (
            (columns.indexed || columns.effective) && (
              <span role="columnheader" style={headingText}>
                {columns.indexed ? INDEXED_TO : 'Effective'}
              </span>
            )
          )}
        </>
      )}
    </div>
  );
}

// --- A row's cells -----------------------------------------------------

/** Current law, or the model's default value, as text in a quiet box. */
function CurrentLawBox({ row, open }: { row: ParameterValueRow; open: boolean }) {
  // Dates in current law's text, as the page's country writes them.
  const countryId = useCurrentCountry();
  const { path, param, baseline } = row;
  const text = isUnlimitedValue(baseline)
    ? NO_LIMIT
    : baseline !== null && baseline !== undefined && isYesNoValue(param, baseline)
      ? yesNoText(asYes(baseline))
      : formatCurrentLaw(baseline, param?.unit ?? null, countryId);
  return (
    <div
      data-slot="current-law"
      className={`tw:flex tw:min-h-9 tw:min-w-0 tw:items-center tw:rounded-md tw:bg-gray-100 tw:px-2 tw:py-1 tw:text-sm tw:text-text-secondary tw:tabular-nums tw:max-sm:min-h-10 tw:@min-[600px]:px-3 ${isNameList(baseline) ? '' : BOX_WIDTH}`}
      style={{ overflowWrap: 'anywhere' }}
    >
      {!isNameList(baseline) ? (
        text
      ) : open ? (
        // The options are in the details under it.
        nameListCount(baseline)
      ) : (
        <ListText path={path} list={baseline} rest="text" />
      )}
    </div>
  );
}

/** The input around which a changed value is tinted; current law's reads quieter. */
function InputBox({
  row,
  beside,
  onFocus,
}: {
  row: ParameterValueRow;
  /** Its checklist stands beside current law's list. */
  beside?: BesideLayout;
  onFocus?: (path: string) => void;
}) {
  const changed = isChanged(row);
  const { path, param, label, value, baseline, list, onChange } = row;
  return (
    <div
      data-path={path}
      onFocusCapture={() => onFocus?.(path)}
      className={`tw:rounded-md ${changed ? '' : 'tw:[&_input]:text-gray-500'} ${beside ? 'tw:max-w-full' : BOX_WIDTH}`}
      style={{
        // A checklist and the tint around a changed one are as wide as current law's list.
        width: beside ? besideBoxWidth(beside) : undefined,
        boxShadow: changed ? `0 0 0 2px ${colors.primary[200]}` : undefined,
        background: changed ? colors.primary[50] : undefined,
      }}
    >
      <ValueInput
        param={param!}
        value={value}
        onChange={(next) => onChange?.(next)}
        ariaLabel={label}
        baseline={baseline}
        original={list?.original}
        listNames={list?.names}
        dates={list?.dates}
        beside={beside}
      />
    </div>
  );
}

/** A row's new value: its input, or what stands in for one. */
function NewValue({ row, onFocus }: { row: ParameterValueRow; onFocus?: (path: string) => void }) {
  const { param, value, baseline, editable, readOnly, summary } = row;
  if (summary) {
    return summary;
  }
  if (readOnly && param) {
    const changed = isChanged(row);
    return (
      // As tall as a box, its digits where a box's sit.
      <ValueDisplay
        param={param}
        value={value}
        boxed
        style={{
          color: changed ? colors.primary[700] : colors.text.secondary,
          fontWeight: changed ? typography.fontWeight.medium : undefined,
        }}
      />
    );
  }
  if (!param || !(editable ?? isEditableCurrentLaw(baseline))) {
    // Numbers, switches, dates and lists of names are what an input sets;
    // any other value came from an older saved reform.
    return (
      <span style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
        Can&apos;t be changed here
      </span>
    );
  }
  return <InputBox row={row} onFocus={onFocus} />;
}

/** A row's "Indexed to" and "Effective", each where some row has one. */
function PeriodCells({
  columns,
  period,
}: {
  columns: Pick<Columns, 'indexed' | 'effective'>;
  period: RowPeriod;
}) {
  const index = columns.indexed && (
    <div role="cell" className="tw:min-w-0">
      <Note title={period.indexedToTitle}>
        {period.indexing ?? <IndexedTo names={period.indexedTo ?? []} />}
      </Note>
    </div>
  );
  const effective = columns.effective && (
    <div role="cell" className="tw:min-w-0">
      <Note title={period.effectiveTitle}>{period.effective}</Note>
    </div>
  );
  if (!index || !effective) {
    return index || effective;
  }
  return (
    <div role="presentation" className={INDEX_AND_DATES}>
      {index}
      {effective}
    </div>
  );
}

/** What a row says beside its value, as text: what it is indexed to, or when it applies. */
function Note({ title, children }: { title?: string; children?: React.ReactNode }) {
  return (
    <span
      title={title}
      style={{
        // A block, so two rows of text stand as close as a name's do.
        display: 'block',
        fontSize: typography.fontSize.sm,
        lineHeight: typography.lineHeight.snug,
        color: colors.text.secondary,
        minWidth: 0,
        // An index's name can hold a word longer than a phone's column.
        overflowWrap: 'anywhere',
      }}
    >
      {children}
    </span>
  );
}

/** A row's name: text, or a button that opens the row or shows the value's past ones. */
function RowName({
  name,
  title,
  over = false,
  block,
  chosen,
  onChoose,
}: {
  name: string;
  title?: string;
  /** It stands over other rows. */
  over?: boolean;
  /** Its block's details open from here. */
  block?: ParameterValueBlock;
  /** The editor's chart shows this value's past ones. */
  chosen?: boolean;
  onChoose?: () => void;
}) {
  const style: React.CSSProperties = {
    fontSize: typography.fontSize.sm,
    fontFamily: typography.fontFamily.primary,
    fontWeight: over ? typography.fontWeight.medium : typography.fontWeight.normal,
    lineHeight: typography.lineHeight.tight,
    textAlign: 'left',
  };
  if (block?.onToggle) {
    return (
      <button
        type="button"
        onClick={block.onToggle}
        aria-expanded={Boolean(block.open)}
        aria-label={`${block.open ? 'Close' : 'Open'} ${name}`}
        title={title}
        className="tw:cursor-pointer tw:border-none tw:bg-transparent tw:p-0 tw:text-text-primary"
        style={style}
      >
        {name}
      </button>
    );
  }
  if (onChoose) {
    return (
      <button
        type="button"
        onClick={onChoose}
        aria-pressed={Boolean(chosen)}
        title={title}
        // Its colour is a class, as an inline one would override the hover class.
        className={`tw:cursor-pointer tw:border-none tw:bg-transparent tw:p-0 ${chosen ? 'tw:text-primary-700' : 'tw:text-text-primary tw:hover:text-primary-700'}`}
        style={chosen ? { ...style, fontWeight: typography.fontWeight.semibold } : style}
      >
        {name}
      </button>
    );
  }
  return (
    <span title={title} className="tw:text-text-primary" style={style}>
      {name}
    </span>
  );
}

/** A block's arrow, where its details open, and its ×. */
function BlockButtons({ block, name }: { block: ParameterValueBlock; name: string }) {
  const { open, onToggle, onRemove } = block;
  return (
    <span role="cell" className={BUTTONS_CELL}>
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={open ? `Hide ${name} details` : `Show ${name} details`}
          className={`${ROW_BUTTON} tw:border-none tw:text-gray-500`}
        >
          <IconChevronDown
            size={16}
            style={{
              transform: open ? 'rotate(180deg)' : undefined,
              transition: 'transform 160ms ease',
            }}
          />
        </button>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${name}`}
          className={`${ROW_BUTTON} tw:border-none tw:text-gray-400 tw:hover:text-gray-700`}
        >
          <IconX size={16} />
        </button>
      )}
    </span>
  );
}

const hasButtons = (block: ParameterValueBlock) => Boolean(block.onToggle || block.onRemove);

// --- A list of names ---------------------------------------------------

/** A box of a checklist's row under its own heading. It may shrink, so it fits a phone's row. */
function HeadedField({
  heading,
  className = '',
  children,
}: {
  heading: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="cell"
      data-list-field
      className={`tw:flex tw:min-w-0 tw:flex-col tw:gap-1 ${className}`}
    >
      <span className="tw:whitespace-nowrap" style={headingText}>
        {heading}
      </span>
      {children}
    </div>
  );
}

/** Several lists' separator: a list's name over a rule as wide as its boxes. */
function ListSeparator({ name, beside }: { name: string; beside: BesideLayout }) {
  return (
    <div
      role="rowheader"
      style={{
        width: besidePairWidth(beside),
        maxWidth: '100%',
        marginBottom: spacing.sm,
        paddingBottom: spacing.xs,
        borderBottom: `1px solid ${colors.border.light}`,
        fontSize: typography.fontSize.sm,
        fontWeight: typography.fontWeight.medium,
        color: colors.text.primary,
      }}
    >
      {name}
    </div>
  );
}

/**
 * A list of names: current law's options beside a checklist of them, or
 * over it where the two don't fit, each under its heading, since neither
 * is as wide as a column. `shown` are all the lists in the table, so every
 * one's boxes are as wide.
 */
function ChecklistRow({
  row,
  first,
  baseline,
  separated,
  shown,
  onFocus,
}: {
  row: ParameterValueRow;
  first: string;
  baseline: string;
  /** Its name leads it over a rule, as one of several lists in a card. */
  separated: boolean;
  shown: ShownLists[];
  onFocus?: (path: string) => void;
}) {
  return (
    <div role="row" className="tw:flex tw:flex-wrap tw:items-start tw:gap-x-4 tw:gap-y-3">
      {row.control && (
        <div role="rowheader" className="tw:flex tw:max-w-full tw:flex-col tw:gap-1 tw:font-normal">
          <span style={headingText}>{first}</span>
          {row.control}
        </div>
      )}
      <ListsSideBySide shown={shown}>
        {(beside) => (
          <>
            {separated && row.name && <ListSeparator name={row.name} beside={beside} />}
            <BesideRow beside={beside}>
              <HeadedField heading={baseline}>
                {isNameList(row.baseline) ? (
                  <CurrentLawNameList
                    path={row.path}
                    list={row.baseline}
                    value={row.value}
                    original={row.list?.original}
                    label={baseline}
                    beside={beside}
                  />
                ) : (
                  // Not a list with no options: the app doesn't know what it holds.
                  <CurrentLawBox row={row} open={false} />
                )}
              </HeadedField>
              <HeadedField heading="New value">
                <InputBox row={row} beside={beside} onFocus={onFocus} />
              </HeadedField>
            </BesideRow>
          </>
        )}
      </ListsSideBySide>
      {/* Not changed yet, it keeps the room its date takes, so a change moves neither box. */}
      {row.effective !== undefined && (
        <HeadedField heading="Effective" className="tw:w-[90px]">
          <Note title={row.effectiveTitle}>{row.effective}</Note>
        </HeadedField>
      )}
    </div>
  );
}

// --- The filter --------------------------------------------------------

/** A large group's rows, by a typed name, theirs or their bracket's, and, optionally, only those changed. */
function useFilteredRows(blocks: ParameterValueBlock[]) {
  const [filter, setFilter] = useState('');
  const [changedOnly, setChangedOnly] = useState(false);
  const query = filter.trim().toLowerCase();
  const rows = blocks.flatMap((block) => block.rows);
  const matches = (row: ParameterValueRow, blockName: string) =>
    !query ||
    [row.name ?? '', lastSegment(row.path).replaceAll('_', ' '), blockName].some((text) =>
      text.toLowerCase().includes(query)
    );
  const shown = blocks.flatMap((block) =>
    block.rows.filter(
      (row) => (!changedOnly || isChanged(row)) && matches(row, block.heading?.name ?? '')
    )
  );
  const controls = (
    <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3">
      <input
        type="search"
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
        placeholder={`Filter ${rows.length} values…`}
        aria-label="Filter the values"
        className="tw:h-9 tw:w-56 tw:max-w-full tw:rounded-md tw:border tw:border-gray-300 tw:bg-white tw:px-3 tw:text-sm tw:outline-none tw:focus:border-primary-500 tw:max-sm:min-h-10"
      />
      <label className="tw:inline-flex tw:cursor-pointer tw:items-center tw:gap-xs tw:text-xs tw:text-text-secondary">
        <input
          type="checkbox"
          checked={changedOnly}
          onChange={(event) => setChangedOnly(event.target.checked)}
        />
        Changed only ({rows.filter(isChanged).length})
      </label>
    </div>
  );
  return {
    shown,
    controls,
    emptyText: changedOnly && !query ? 'No value changed yet.' : 'No value matches.',
  };
}

// --- The rows ----------------------------------------------------------

/**
 * The values a parameter, a group of parameters or a list of them holds:
 * the one layout for setting a value, in Build's table, in its details and
 * in a report's panel, for a reform and for model assumptions. One value
 * is one row: what it is for, current law, the new value, when it applies
 * and its buttons. The rows follow their own container's width, so a
 * panel, a phone and a page share one set of rules, and no width hides a
 * heading or a cell.
 */
export default function ParameterValueRows({
  label,
  firstHeading,
  baselineHeading,
  blocks,
  above,
  layout = 'card',
  ruledHeadings = false,
  tallBoxes = false,
  filterable = false,
  focusedPath,
  onFocus,
}: ParameterValueRowsProps) {
  // The reform's words, or the model assumptions': the editor around it says which.
  const words = useDraftListWords();
  const baseline = baselineHeading ?? words.baseline;
  const everyRow = blocks.flatMap((block) => block.rows);
  // Values, not rows: one value's years are rows too.
  const filters = filterable && new Set(everyRow.map((row) => row.path)).size > MANY_MEMBERS;
  const filtered = useFilteredRows(blocks);
  const shownRows = new Set(filters ? filtered.shown : everyRow);

  const checklists = everyRow.filter(hasChecklist);
  const columns: Columns = {
    layout,
    indexed: blocks.some(
      ({ heading, rows }) =>
        heading?.indexedTo?.length || rows.some((row) => row.indexing || row.indexedTo?.length)
    ),
    // A list of parameters keeps all its columns, whatever its rows say.
    effective:
      layout === 'page' ||
      blocks.some(
        ({ heading, rows }) => heading?.effective || rows.some((row) => row.effective !== undefined)
      ),
    buttons: layout === 'page' || blocks.some(hasButtons),
    lists: everyRow.some((row) => isNameList(row.baseline) && !hasChecklist(row)),
    dates: everyRow.some((row) => row.param?.unit === 'date'),
  };
  // A checklist's boxes carry their own headings; alone in a card, so does what sets its dates.
  const onlyChecklists = everyRow.length > 0 && checklists.length === everyRow.length;
  const headed = !onlyChecklists || layout === 'page';
  const side = layout === 'page' ? spacing.lg : '0px';
  const [firstRow] = blocks[0]?.rows ?? [];
  const controlFirst =
    layout === 'card' &&
    !blocks[0]?.heading &&
    Boolean(firstRow?.control) &&
    !hasChecklist(firstRow);

  const rowPadding = (first: boolean): React.CSSProperties => ({
    padding: `${first ? spacing.sm : spacing.xs} ${side} ${spacing.sm}`,
  });
  const nameIndent = (block: ParameterValueBlock): React.CSSProperties | undefined =>
    block.indented ? { paddingLeft: `${INDENT}px` } : undefined;

  /**
   * A click anywhere on a block's first row opens or closes it — its name,
   * its current law, the space between — except on a control, which keeps
   * its own job: the value's input, the summary, the row's own buttons.
   */
  const toggleOnClick =
    (block: ParameterValueBlock) => (event: React.MouseEvent<HTMLDivElement>) => {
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
      block.onToggle?.();
    };

  /** The row's grid, which a block's first row also opens and closes from. */
  const gridRow = (
    block: ParameterValueBlock,
    {
      first,
      key,
      topAligned = false,
      placed = '',
    }: {
      first: boolean;
      key?: string;
      topAligned?: boolean;
      /** Its place in a narrow card's one grid (see CONTROL_FIRST). */
      placed?: string;
    },
    cells: React.ReactNode
  ) => {
    const toggles = first && Boolean(block.onToggle);
    return (
      // A mouse shortcut: the name and the arrow are the row's keyboard controls.
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
      <div
        key={key}
        role="row"
        className={`${ROW_GRID} ${topAligned ? 'tw:items-start' : 'tw:items-center'} ${
          toggles ? `tw:cursor-pointer ${block.open ? 'tw:bg-gray-50' : 'tw:hover:bg-gray-50'}` : ''
        } ${placed}`}
        onClick={toggles ? toggleOnClick(block) : undefined}
        style={{ ...columnTemplates(columns), ...rowPadding(first) }}
      >
        {cells}
      </div>
    );
  };

  /** A name over a block's rows, with what changed in them and the block's buttons. */
  const headingRow = (block: ParameterValueBlock) => {
    const { name, title, summary, indexedTo, indexedToTitle, effective, effectiveTitle } =
      block.heading!;
    const buttons = hasButtons(block);
    const nameSpan = summary
      ? 'tw:@min-[600px]:col-span-2'
      : buttons
        ? 'tw:@min-[600px]:col-[1/-2]'
        : 'tw:@min-[600px]:col-span-full';
    return gridRow(
      block,
      { first: true },
      <>
        <div
          role="rowheader"
          className={`${buttons ? FIRST_PART_BESIDE_BUTTONS : WHOLE_FIRST_PART} ${nameSpan}`}
          style={nameIndent(block)}
        >
          <RowName name={name} title={title} over block={block} />
        </div>
        {summary && (
          <div
            role="cell"
            // With no date after it, it has the columns after it too.
            className={`tw:min-w-0 ${
              effective
                ? 'tw:@max-[600px]:col-[1/-2]'
                : `tw:@max-[600px]:col-span-full ${columns.effective ? 'tw:@min-[600px]:col-span-2' : ''} ${
                    columns.indexed ? 'tw:@min-[800px]:col-span-3' : ''
                  }`
            }`}
          >
            {summary}
          </div>
        )}
        {effective && (
          <PeriodCells
            columns={columns}
            period={{ indexedTo, indexedToTitle, effective, effectiveTitle }}
          />
        )}
        {buttons && <BlockButtons block={block} name={block.label ?? name} />}
      </>
    );
  };

  const valueRow = (block: ParameterValueBlock, row: ParameterValueRow, first: boolean) => {
    const buttons = first && hasButtons(block);
    // A name chooses whose past values the editor's chart shows, where it has several to show.
    const choosable = Boolean(onFocus) && new Set(everyRow.map(({ path }) => path)).size > 1;
    const name = row.name && (
      <RowName
        name={row.name}
        title={row.nameTitle}
        block={first ? block : undefined}
        chosen={row.path === focusedPath}
        onChoose={choosable ? () => onFocus?.(row.path) : undefined}
      />
    );
    const key = row.key ?? row.path;
    if (hasChecklist(row)) {
      const separated = layout === 'card';
      return (
        <Fragment key={key}>
          {name &&
            !separated &&
            gridRow(
              block,
              { first },
              <>
                <div
                  role="rowheader"
                  className={
                    buttons
                      ? `${FIRST_PART_BESIDE_BUTTONS} tw:@min-[600px]:col-[1/-2]`
                      : `${WHOLE_FIRST_PART} tw:@min-[600px]:col-span-full`
                  }
                  style={nameIndent(block)}
                >
                  {name}
                </div>
                {buttons && <BlockButtons block={block} name={block.label ?? row.name!} />}
              </>
            )}
          <div
            style={{
              ...rowPadding(false),
              ...(block.indented && { paddingLeft: `calc(${side} + ${INDENT}px)` }),
            }}
          >
            <ChecklistRow
              row={row}
              first={firstHeading}
              baseline={baseline}
              separated={separated}
              shown={checklists.map(shownLists)}
              onFocus={onFocus}
            />
          </div>
        </Fragment>
      );
    }
    return gridRow(
      block,
      {
        first,
        key,
        // Beside a list's options a row reads from the top; open and unchanged, it only counts them.
        // So does one beside its dates, but an index is one row of text beside one of boxes.
        topAligned:
          Boolean(row.control && !row.indexing) ||
          ((isNameList(row.value) || isNameList(row.baseline)) && (!block.open || isChanged(row))),
        placed: !controlFirst ? '' : row === firstRow ? CONTROL_FIRST.part : CONTROL_FIRST.laterRow,
      },
      <>
        <div
          role="rowheader"
          className={`tw:font-normal ${buttons ? FIRST_PART_BESIDE_BUTTONS : WHOLE_FIRST_PART} ${
            controlFirst && row === firstRow ? CONTROL_FIRST.control : ''
          }`}
          style={nameIndent(block)}
        >
          {row.control ?? name}
        </div>
        <div role="cell" className="tw:min-w-0">
          <CurrentLawBox row={row} open={Boolean(block.open)} />
        </div>
        <div
          role="cell"
          aria-label={row.readOnly ? row.label : undefined}
          className={`tw:min-w-0 ${row.summary ? '' : 'tw:flex tw:items-center'}`}
        >
          <NewValue row={row} onFocus={onFocus} />
        </div>
        <PeriodCells columns={columns} period={row} />
        {buttons && <BlockButtons block={block} name={block.label ?? row.name ?? row.label} />}
      </>
    );
  };

  return (
    <div
      className={`tw:@container tw:flex tw:flex-col ${tallBoxes ? TALL_BOXES : ''}`}
      style={{ fontFamily: typography.fontFamily.primary, gap: spacing.md }}
    >
      {above}
      {filters && filtered.controls}
      {filters && filtered.shown.length === 0 ? (
        <span style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
          {filtered.emptyText}
        </span>
      ) : (
        <div
          role="table"
          aria-label={label}
          className={controlFirst ? CONTROL_FIRST.table : undefined}
          style={controlFirst ? columnTemplates(columns) : undefined}
        >
          {headed && (
            <Headings
              columns={columns}
              first={firstHeading}
              baseline={baseline}
              values={!onlyChecklists}
              ruled={ruledHeadings}
              controlFirst={controlFirst}
            />
          )}
          {blocks.map((block, index) => {
            const rows = block.rows.filter((row) => shownRows.has(row));
            if (filters && rows.length === 0) {
              return null;
            }
            return (
              <div
                key={block.key}
                role="rowgroup"
                className={controlFirst ? CONTROL_FIRST.part : undefined}
                aria-label={block.heading?.name ?? (rows.length === 1 ? rows[0].name : undefined)}
                style={{
                  borderTop:
                    index > 0 && !(onlyChecklists && layout === 'card')
                      ? `1px solid ${colors.border.light}`
                      : undefined,
                }}
              >
                {block.heading && headingRow(block)}
                {rows.map((row, rowIndex) =>
                  valueRow(block, row, rowIndex === 0 && !block.heading)
                )}
                {block.details && (
                  <div role="row">
                    <div role="cell">{block.details}</div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * The rows while their values load: the same headings and columns, with a
 * placeholder in each cell.
 */
export function ParameterValueRowsSkeleton({
  firstHeading,
  baselineHeading,
  rows,
  layout = 'page',
  ruledHeadings = false,
  tallBoxes = false,
}: Pick<
  ParameterValueRowsProps,
  'firstHeading' | 'baselineHeading' | 'layout' | 'ruledHeadings' | 'tallBoxes'
> & {
  /** How many placeholder rows. */
  rows: number;
}) {
  const words = useDraftListWords();
  const columns: Columns = {
    layout,
    indexed: false,
    effective: true,
    buttons: true,
    lists: false,
    dates: false,
  };
  const boxHeight = tallBoxes ? 44 : 36;
  return (
    <div className="tw:@container" style={{ fontFamily: typography.fontFamily.primary }}>
      <div role="table" aria-busy="true">
        <Headings
          columns={columns}
          first={firstHeading}
          baseline={baselineHeading ?? words.baseline}
          ruled={ruledHeadings}
        />
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            role="row"
            className={`${ROW_GRID} tw:items-center`}
            style={{
              ...columnTemplates(columns),
              padding: `${spacing.sm} ${layout === 'page' ? spacing.lg : '0px'}`,
              borderTop: index > 0 ? `1px solid ${colors.border.light}` : undefined,
            }}
          >
            <div role="cell" className={WHOLE_FIRST_PART}>
              <SkeletonLine width="60%" />
            </div>
            <div role="cell">
              <SkeletonLine height={boxHeight} />
            </div>
            <div role="cell">
              <SkeletonLine height={boxHeight} />
            </div>
            <div role="cell">
              <SkeletonLine width="80%" height={12} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
