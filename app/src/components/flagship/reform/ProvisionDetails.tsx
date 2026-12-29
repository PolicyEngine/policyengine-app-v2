import { useRef, useState } from 'react';
import { IconArrowBackUp, IconChartLine, IconPlus } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import DisclosureButton from '@/components/flagship/DisclosureButton';
import ListChangeText from '@/components/flagship/ListChangeText';
import { ChangesCard } from '@/components/flagship/reform/ChangesCard';
import ValueChoices from '@/components/flagship/ValueChoices';
import {
  Button,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { FOREVER } from '@/constants';
import { colors, spacing, typography } from '@/designTokens';
import {
  currentLawForYear,
  draftListOf,
  DraftProvision,
  DraftReform,
  draftYear,
  provisionChanged,
  provisionFromSearchEntry,
  provisionIntervals,
  provisionValueInYear,
  provisionVariesOverTime,
  sameParameterValue,
  setDraftProvisionIntervals,
  yearReadDate,
} from '@/libs/draftReform';
import { indexedPeriod, onwardLabel, periodLabel } from '@/libs/flagship/draftLabels';
import {
  applyNameListChange,
  listsFromYear,
  nameListChange,
  nameListChangeBreaksLock,
  nameListChangeFits,
  nameListChangeStartYear,
  nameListOriginAt,
  nameListOriginNames,
} from '@/libs/flagship/nameList';
import { humanizeSegment, ParameterGroup } from '@/libs/flagship/parameterGroups';
import {
  alreadyGrows,
  canGrow,
  defaultGrowth,
  Growth,
  growthOf,
  growthOptions,
  growthRounding,
  growthTiming,
  Indexing,
  sameIndexing,
  seriesYears,
  setValueFromYear,
} from '@/libs/flagship/uprating';
import { getDateRange, getTaxYears } from '@/libs/metadataUtils';
import { ValueInterval, ValueIntervalCollection } from '@/types/subIngredients/valueInterval';
import { displayValue, formatValue, getCurrentValue, isNameList } from '@/utils/parameterValues';
import CustomDatesEditor, { type EditedMember } from './CustomDatesEditor';
import { DRAFT_LIST_WORDS, useDraftListEditor } from './draftListEditor';
import { groupBlocks } from './groupBlocks';
import GrowthControl from './GrowthControl';
import ParameterValueRows, {
  type ParameterValueBlock,
  type ParameterValueRow,
  type RowPeriod,
} from './ParameterValueRows';
import PastValuesChart from './PastValuesChart';

interface ProvisionDetailsProps {
  draft: DraftReform;
  /** The parameter, or the breakdown it belongs to. */
  path: string;
  group: ParameterGroup | null;
  /** The member to start on — the one just picked. */
  focusPath?: string;
}

type EditMode = 'one' | 'indexed' | 'byYear' | 'dates';

/**
 * The ways to set a value, in the order people reach for them. One value
 * holds from its year on; indexed, it grows with an index — offered for
 * money amounts only.
 */
const EDIT_MODES: Array<{ label: string; value: EditMode }> = [
  { label: 'New value', value: 'one' },
  { label: 'By year', value: 'byYear' },
  { label: 'Custom dates', value: 'dates' },
  { label: 'Indexed', value: 'indexed' },
];

/** Columns the by-year grid opens with, and adds at a time; the last runs on from its year. */
const YEAR_COLUMNS = 5;

/** Later years one value previews before the model's last. */
const PREVIEW_YEARS = 4;

const isYearStart = (date: string) => date.endsWith('-01-01');
const isYearEnd = (date: string) => date.endsWith('-12-31') || date === FOREVER;

/** Whether the grid can show a provision: every change runs whole years. */
function fitsGrid(provision: DraftProvision | undefined): boolean {
  return (provision?.intervals ?? []).every(
    (interval) => isYearStart(interval.startDate) && isYearEnd(interval.endDate)
  );
}

/**
 * A reform row opened up, in the order the work goes: set the new value
 * — one value, year by year, or over custom dates — then, below, what
 * the parameter is and how it has moved. A breakdown sets all its
 * members at once.
 */
export default function ProvisionDetails({ draft, path, group, focusPath }: ProvisionDetailsProps) {
  // The reform's changes, or the run's model assumptions: the editor around the row says which.
  const editor = useDraftListEditor();
  const assumption = editor.noun === 'assumption';
  // An assumption's past and planned values read as assumptions over time.
  const words = DRAFT_LIST_WORDS[editor.noun];
  const historyName = words.history;
  const { parameters } = editor;
  const { entriesByPath } = editor.catalog;
  const { minDate, maxDate } = useSelector(getDateRange);
  const taxYears = useSelector(getTaxYears);
  const year = draftYear(draft);

  const provisionFor = (memberPath: string) =>
    draftListOf(draft, editor.list).find((provision) => provision.path === memberPath);
  // Each member carries the lists it came into the draft with, which its
  // checklists give back (see DraftProvision.listOrigin).
  const members: EditedMember[] = (
    group?.members ?? [
      {
        path,
        label: humanizeSegment(parameters?.[path]?.label ?? path.split('.').pop() ?? path),
      },
    ]
  ).map((member) => {
    const origin = provisionFor(member.path)?.listOrigin;
    return origin
      ? {
          ...member,
          listOrigin: {
            names: nameListOriginNames(origin),
            at: (memberYear: number) =>
              nameListOriginAt(origin, yearReadDate(memberYear, draft.countryId)),
            on: (date: string) => nameListOriginAt(origin, date),
          },
        }
      : member;
  });

  const [focusedPath, setFocusedPath] = useState(focusPath ?? path);
  const [historyOpen, setHistoryOpen] = useState(false);
  // A list of names edits as a checklist, too tall for a row of years, and
  // has no history a chart can draw.
  const nameList = members.some((member) =>
    isNameList(getCurrentValue(parameters?.[member.path]?.values))
  );
  // The members the draft already grows as current law does. A stored policy
  // can grow a value so where current law sets fewer years than Build asks
  // for before it offers that.
  const [grownAsCurrentLaw] = useState(
    () =>
      new Set(
        members
          .filter((member) => provisionFor(member.path)?.growth === 'current_law')
          .map((member) => member.path)
      )
  );
  // Open on the way the reform already sets it: a value that grows,
  // dates the grid can't show, a schedule — else one value, or indexed
  // where that is the amount's default (current law indexes it).
  const [mode, setMode] = useState<EditMode>(() => {
    const provisions = members.map((member) => provisionFor(member.path));
    if (provisions.some((provision) => provision?.growth && provision.growth !== 'fixed')) {
      return 'indexed';
    }
    // A list changed from one year on holds a list for each list current
    // law takes then (see listsFromYear), but is still one value: when
    // every changed member changes from the same year. Members changed from
    // different years show on their dates, which one year's checklist can't.
    if (nameList && provisions.some((provision) => provision && provisionChanged(provision))) {
      const startYears = members.flatMap((member) => {
        const provision = provisionFor(member.path);
        return provision && provisionChanged(provision)
          ? [
              nameListChangeStartYear(
                provisionIntervals(provision),
                parameters?.[member.path]?.values,
                (at) => yearReadDate(at, draft.countryId),
                provision.baselineValue
              ),
            ]
          : [];
      });
      if (startYears.every((startYear) => startYear !== null)) {
        return new Set(startYears).size === 1 ? 'one' : 'dates';
      }
    }
    if (!provisions.every(fitsGrid)) {
      return 'dates';
    }
    if (provisions.some((provision) => provisionVariesOverTime(provision ?? {}))) {
      return nameList ? 'dates' : 'byYear';
    }
    return 'one';
  });
  // Where the draft already starts its values, earliest first.
  const startYears = members
    .map((member) => provisionFor(member.path)?.intervals?.[0]?.startDate)
    .filter((start): start is string => !!start)
    .map((start) => Number(start.slice(0, 4)))
    .sort((a, b) => a - b);
  // The year a new or indexed value starts: where the draft already
  // starts it, else the report year. The years before keep current law.
  const [fromYear, setFromYear] = useState(() => startYears[0] ?? year);
  // How each changed value moved when Indexed was last left, which choosing it again brings back.
  const [earlierIndexing, setEarlierIndexing] = useState<Record<string, Indexing>>({});
  // The year whose rows show, where several values choose one; the first until then.
  const [chosenYear, setChosenYear] = useState<number | null>(null);
  // A value picked in search is typed in at once. An indexed group's later
  // years are text, so the pick shows the year whose values have boxes.
  const [pickedPath, setPickedPath] = useState(focusPath);
  if (pickedPath !== focusPath) {
    setPickedPath(focusPath);
    if (focusPath && mode === 'indexed') {
      setChosenYear(null);
    }
  }
  // Its year control, which scrolls sideways where it is wider than its place.
  const yearControlScroller = useRef<HTMLDivElement>(null);
  // How many years the by-year grid shows: at least the default, and
  // enough to reach the latest year the draft already sets.
  const [yearSpan, setYearSpan] = useState(() => {
    const latestStart = Math.max(
      ...members.flatMap((member) =>
        (provisionFor(member.path)?.intervals ?? []).map((interval) =>
          Number(interval.startDate.slice(0, 4))
        )
      ),
      year
    );
    return Math.max(YEAR_COLUMNS, latestStart - year + 1);
  });

  if (!parameters) {
    return null;
  }

  // Null is an amount current law leaves to a formula; undefined, no value.
  const baselineAt = (memberPath: string, at: number) =>
    currentLawForYear(parameters[memberPath]?.values, at, draft.countryId);
  const baselineOn = (memberPath: string, date: string) => {
    const values = parameters[memberPath]?.values;
    return (values ? new ValueIntervalCollection(values).getValueAtDate(date) : null) ?? null;
  };
  const valueOn = (memberPath: string, date: string) => {
    const provision = provisionFor(memberPath);
    if (!provision || !provisionChanged(provision)) {
      return baselineOn(memberPath, date);
    }
    const reform = new ValueIntervalCollection(parameters[memberPath]?.values ?? {});
    provisionIntervals(provision).forEach((interval) => reform.addInterval(interval));
    return reform.getValueAtDate(date) ?? baselineOn(memberPath, date);
  };
  const valueAt = (memberPath: string, at: number) => {
    const provision = provisionFor(memberPath);
    if (!provision || !provisionChanged(provision)) {
      return baselineAt(memberPath, at);
    }
    return provisionValueInYear(provision, at, draft.countryId) ?? baselineAt(memberPath, at);
  };

  /** The provision to write to — the draft's own, or a new one from the search entry. */
  const baseProvision = (memberPath: string): Omit<DraftProvision, 'intervals'> | null => {
    const existing = provisionFor(memberPath);
    if (existing) {
      return existing;
    }
    const entry = entriesByPath.get(memberPath);
    return entry ? provisionFromSearchEntry(entry, parameters[memberPath]?.values) : null;
  };
  const writeIntervals = (memberPath: string, intervals: ValueInterval[]) => {
    const base = baseProvision(memberPath);
    if (base) {
      setDraftProvisionIntervals(
        draft.countryId,
        base,
        intervals,
        undefined,
        undefined,
        editor.list
      );
    }
  };
  /**
   * A checklist's list, written from `from` to `to` as `listsFromYear`
   * says: the names it unticks from current law (`baseline`, the list it
   * shows) come out of each list current law takes on those dates.
   */
  const writeList = (
    memberPath: string,
    ticked: string[],
    from: string,
    to: string,
    baseline: unknown
  ) => {
    const provision = provisionFor(memberPath);
    writeIntervals(
      memberPath,
      listsFromYear({
        intervals: provision && provisionChanged(provision) ? provisionIntervals(provision) : [],
        values: parameters[memberPath]?.values,
        baseline,
        ticked,
        from,
        to,
      })
    );
  };
  const addInterval = (memberPath: string, interval: ValueInterval) => {
    const provision = provisionFor(memberPath);
    const collection = new ValueIntervalCollection(
      provision && provisionChanged(provision) ? provisionIntervals(provision) : []
    );
    collection.addInterval(interval);
    writeIntervals(memberPath, collection.getIntervals());
  };

  const lastYear = Number(maxDate.slice(0, 4));
  // Added years stop at the model's last year; the first five always show.
  const shownYears = Math.max(YEAR_COLUMNS, Math.min(yearSpan, lastYear - year + 1));
  const moreYears = mode === 'byYear' && year + shownYears - 1 < lastYear;
  const moreYearsLabel = `Add ${Math.min(YEAR_COLUMNS, lastYear - (year + shownYears - 1))} years`;
  const addYears = () => {
    setYearSpan(shownYears + YEAR_COLUMNS);
    // The years added join the year control's end: it scrolls there, so a
    // phone's control, narrower than its years, shows them.
    window.requestAnimationFrame(() => {
      const scroller = yearControlScroller.current;
      scroller?.scrollTo?.({ left: scroller.scrollWidth, behavior: 'smooth' });
    });
  };
  const years =
    mode === 'byYear' ? Array.from({ length: shownYears }, (_, i) => year + i) : [fromYear];
  // A member grows only if it is money, and as current law only if current
  // law does, or the draft already had it so.
  const memberGrowth = (memberPath: string, choice: Growth): Growth => {
    const param = parameters[memberPath];
    if (!canGrow(param)) {
      return 'fixed';
    }
    const canGrowAsCurrentLaw = alreadyGrows(param) || grownAsCurrentLaw.has(memberPath);
    return choice === 'current_law' && !canGrowAsCurrentLaw ? 'fixed' : choice;
  };
  const isChanged = (memberPath: string) => {
    const provision = provisionFor(memberPath);
    return provision ? provisionChanged(provision) : false;
  };
  /** How a value moves now: as the draft says, else as current law moves it. */
  const indexingOf = (memberPath: string): Indexing => {
    const param = parameters[memberPath];
    const provision = provisionFor(memberPath);
    const amount = valueAt(memberPath, fromYear);
    return {
      growth: isChanged(memberPath) ? growthOf(provision, param) : defaultGrowth(param),
      timing: growthTiming(fromYear, {
        start: provision?.growthStart,
        base: provision?.growthBase,
      }),
      rounding: growthRounding(
        { roundTo: provision?.growthRoundTo, round: provision?.growthRound },
        param,
        typeof amount === 'number' ? amount : undefined
      ),
    };
  };
  // "None" is the New value mode, for a parameter with one value; of several, one can hold.
  const several = members.filter((member) => canGrow(parameters[member.path])).length > 1;
  /** The ways to index a value: current law's rate, where current law indexes it, and the indexes. */
  const indexOptions = (memberPath: string, growth?: Growth) =>
    growthOptions(draft.countryId, [parameters[memberPath]], parameters, growth).filter(
      (option) => several || option.value !== 'fixed'
    );
  /** What Indexed starts a value with: as current law indexes it, else the first index offered. */
  const startingGrowth = (memberPath: string): Growth =>
    indexOptions(memberPath).find((option) => option.value !== 'fixed')?.value ?? 'fixed';
  const canIndex = members.some((member) => startingGrowth(member.path) !== 'fixed');
  /** Whether a value has an amount an index can move: not a rate, nor one without a limit. */
  const hasAmount = (memberPath: string) =>
    canGrow(parameters[memberPath]) && Number.isFinite(valueAt(memberPath, fromYear));
  const setOneValue = (
    memberPath: string,
    value: any,
    indexing: Indexing,
    from: number = fromYear,
    /** Drop the provision's dates first, so the years before `from` keep current law. */
    fresh = false
  ) => {
    const current = provisionFor(memberPath) ?? baseProvision(memberPath);
    if (!current) {
      return;
    }
    const provision = fresh
      ? { ...current, value: current.baselineValue, intervals: undefined }
      : current;
    setValueFromYear({
      countryId: draft.countryId,
      provision,
      year: from,
      value,
      ...indexing,
      growth: memberGrowth(memberPath, indexing.growth),
      param: parameters[memberPath],
      parameters,
      lastYear,
      list: editor.list,
    });
  };
  /** How an amount typed into a value's box moves: as its row says, and by default indexed in Indexed. */
  const indexingWhenSet = (memberPath: string): Indexing => {
    const indexing = indexingOf(memberPath);
    if (mode !== 'indexed') {
      return { ...indexing, growth: 'fixed' };
    }
    return isChanged(memberPath) ? indexing : { ...indexing, growth: startingGrowth(memberPath) };
  };
  /** Indexes one value, or every value, as the pop-up says: indexing an amount is itself a change. */
  const changeIndexing = (memberPath: string, next: Indexing, toAll: boolean) => {
    members
      .filter((member) => (toAll ? hasAmount(member.path) : member.path === memberPath))
      .forEach((member) => {
        const indexing = { ...next, growth: memberGrowth(member.path, next.growth) };
        // One that already moves so keeps what it has: current law, or years set by
        // hand, which only "None" for all values replaces with one amount.
        const provision = provisionFor(member.path);
        const heldWithAll =
          toAll && indexing.growth === 'fixed' && provision && provisionVariesOverTime(provision);
        if (heldWithAll || !sameIndexing(indexing, indexingOf(member.path))) {
          setOneValue(member.path, valueAt(member.path, fromYear), indexing);
        }
      });
  };
  const changeMode = (next: EditMode) => {
    if (next === 'indexed' && mode !== 'indexed') {
      // Choosing Indexed indexes the draft's amounts at once, so their later years show it.
      members.forEach(({ path: memberPath }) => {
        if (!provisionFor(memberPath) || !hasAmount(memberPath)) {
          return;
        }
        const now = indexingOf(memberPath);
        const indexing =
          isChanged(memberPath) && now.growth !== 'fixed'
            ? now
            : (earlierIndexing[memberPath] ?? { ...now, growth: startingGrowth(memberPath) });
        // One that said "None" in Indexed still does: held, or its years set by hand.
        if (indexing.growth !== 'fixed') {
          setOneValue(memberPath, valueAt(memberPath, fromYear), indexing);
        }
      });
    }
    if (next !== 'indexed' && mode === 'indexed') {
      setEarlierIndexing(
        Object.fromEntries(
          members
            .filter((member) => isChanged(member.path))
            .map((member) => [member.path, indexingOf(member.path)])
        )
      );
    }
    if (next === 'one' && mode === 'indexed') {
      // Back to one value: an edited amount holds from its year; one never
      // edited returns to current law rather than freezing there. One that
      // doesn't grow ("None", or its years set by hand) stays as it is.
      members.forEach((member) => {
        const provision = provisionFor(member.path);
        const { growth } = indexingOf(member.path);
        if (!provision || !canGrow(parameters[member.path]) || growth === 'fixed') {
          return;
        }
        const value = valueAt(member.path, fromYear);
        if (sameParameterValue(value, baselineAt(member.path, fromYear))) {
          setDraftProvisionIntervals(
            draft.countryId,
            provision,
            [],
            undefined,
            undefined,
            editor.list
          );
        } else {
          setOneValue(member.path, value, { ...indexingOf(member.path), growth: 'fixed' });
        }
      });
    }
    setMode(next);
  };
  // A new value can start in any year the model scores, before the report
  // year or after it; the years before it keep current law. An earlier
  // start matters to a budget window that opens before the report year.
  const firstYear = Math.min(
    year,
    startYears[0] ?? year,
    ...taxYears.map((taxYear) => Number(taxYear.value)).filter(Number.isFinite)
  );
  // A list's change at "Applies from": the names it removes from current
  // law then, and adds (see listsFromYear). Only a list that is one such
  // change from a year on: another (one list kept to 2100, as the earlier
  // editor wrote it) moves as its list, as a number does.
  const isChangeFromYear = (memberPath: string, provision: DraftProvision) =>
    nameListChangeStartYear(
      provisionIntervals(provision),
      parameters[memberPath]?.values,
      (at) => yearReadDate(at, draft.countryId),
      provision.baselineValue
    ) !== null;
  const listChanges = members.flatMap((member) => {
    const provision = provisionFor(member.path);
    const value = valueAt(member.path, fromYear);
    return provision &&
      provisionChanged(provision) &&
      isNameList(value) &&
      isChangeFromYear(member.path, provision)
      ? [
          {
            path: member.path,
            change: nameListChange(baselineAt(member.path, fromYear), value),
          },
        ]
      : [];
  });
  // A year where the same change to a list would break a lock isn't
  // offered, nor one whose current law lacks a name it removes (or holds
  // one it adds): its checklist couldn't show the change, which would be lost.
  const fromOptions = Array.from(
    { length: Math.max(Math.min(lastYear, year + 10) - firstYear + 1, 1) },
    (_, i) => firstYear + i
  ).filter(
    (option) =>
      option === fromYear ||
      !listChanges.some(({ path: memberPath, change }) => {
        const baseline = baselineAt(memberPath, option);
        return (
          !isNameList(baseline) ||
          !nameListChangeFits(baseline, change) ||
          nameListChangeBreaksLock(parameters[memberPath], change, {
            from: `${option}-01-01`,
            to: FOREVER,
          })
        );
      })
  );
  const changeFromYear = (next: number) => {
    members.forEach((member) => {
      const provision = provisionFor(member.path);
      const listChange = listChanges.find((candidate) => candidate.path === member.path);
      if (listChange) {
        // The same names removed and added, from the new year: never the
        // old year's list, which would undo later changes in the law.
        const baseline = baselineAt(member.path, next);
        writeIntervals(
          member.path,
          isNameList(baseline)
            ? listsFromYear({
                intervals: [],
                values: parameters[member.path]?.values,
                baseline,
                ticked: applyNameListChange(baseline, listChange.change),
                from: `${next}-01-01`,
                to: FOREVER,
              })
            : []
        );
      } else if (provision && provisionChanged(provision)) {
        setOneValue(
          member.path,
          valueAt(member.path, fromYear),
          // Indexing, if any, starts the year after the value does.
          { ...indexingWhenSet(member.path), timing: growthTiming(next) },
          next,
          true
        );
      }
    });
    setEarlierIndexing((earlier) =>
      Object.fromEntries(
        Object.entries(earlier).map(([memberPath, indexing]) => [
          memberPath,
          { ...indexing, timing: growthTiming(next) },
        ])
      )
    );
    setFromYear(next);
  };
  const appliesFrom = (
    <Select value={String(fromYear)} onValueChange={(next) => changeFromYear(Number(next))}>
      <SelectTrigger
        aria-label="Applies from"
        // As tall as the value boxes beside and below it.
        size="default"
        className="tw:w-auto tw:cursor-pointer tw:bg-white tw:hover:border-primary-500"
        style={{ fontFamily: typography.fontFamily.primary }}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {fromOptions.map((option) => (
          <SelectItem key={option} value={String(option)} className="tw:cursor-pointer">
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  /** What a value is indexed to, as the link in its row that changes it. */
  const indexingLink = ({ path: memberPath }: EditedMember, valueName: string) => {
    if (mode !== 'indexed' || !hasAmount(memberPath)) {
      return undefined;
    }
    const param = parameters[memberPath];
    const indexing = indexingOf(memberPath);
    return (
      <GrowthControl
        year={fromYear}
        lastYear={lastYear}
        valueName={valueName}
        indexing={indexing}
        options={indexOptions(memberPath, indexing.growth)}
        seriesYearsFor={(growth) => seriesYears(growth, param, parameters)}
        amountText={formatValue(valueAt(memberPath, fromYear), param?.unit ?? null)}
        currency={String(param?.unit).includes('GBP') ? '£' : '$'}
        several={several}
        onChange={(next, toAll) => changeIndexing(memberPath, next, toAll)}
      />
    );
  };
  // Over several values, the start stands once, above their rows.
  const startAbove = (
    // Not a label: a label spans the row, so a click anywhere on it
    // would open the year list. The list names itself.
    <div style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}>
      <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
        Applies from
      </span>
      {appliesFrom}
    </div>
  );
  // What a growth makes of the value: the next years, and the last the model runs to.
  const previewYears =
    mode === 'indexed' && canIndex
      ? [
          ...Array.from({ length: PREVIEW_YEARS }, (_, i) => fromYear + 1 + i).filter(
            (at) => at <= lastYear
          ),
          ...(lastYear > fromYear + PREVIEW_YEARS ? [lastYear] : []),
        ]
      : [];

  // Several values show one of these years at a time.
  const yearChoices = [...years, ...previewYears];
  const shownYear =
    chosenYear !== null && yearChoices.includes(chosenYear) ? chosenYear : yearChoices[0];

  const onCellChange = (memberPath: string, at: number, value: any) => {
    if (isNameList(value) && (mode === 'one' || mode === 'indexed')) {
      // A checklist's change runs from its year on, as listsFromYear writes it.
      writeList(memberPath, value, `${at}-01-01`, FOREVER, baselineAt(memberPath, at));
      return;
    }
    if (mode === 'one' || mode === 'indexed') {
      setOneValue(memberPath, value, indexingWhenSet(memberPath));
      return;
    }
    const lastColumn = at === years[years.length - 1];
    addInterval(memberPath, {
      startDate: `${at}-01-01`,
      endDate: mode !== 'byYear' || lastColumn ? FOREVER : `${at}-12-31`,
      value,
    });
  };

  /** When the change in effect on a date applies and what it is indexed to, as Build's table says them; empty without one. */
  const effectiveOn = (memberPath: string, date: string): RowPeriod => {
    const provision = provisionFor(memberPath);
    const intervals = provision && provisionChanged(provision) ? provisionIntervals(provision) : [];
    const interval = intervals.find(
      ({ startDate, endDate }) => startDate <= date && date <= endDate
    );
    if (!provision || !interval) {
      return { effective: '' };
    }
    const indexed = indexedPeriod(provision, intervals, draft.countryId, parameters);
    if (indexed) {
      const { when, ...indexedTo } = indexed;
      return { effective: when, ...indexedTo };
    }
    // A list changed from one year on holds a list for each one current law takes then.
    const listStart = nameListChangeStartYear(
      intervals,
      parameters[memberPath]?.values,
      (at) => yearReadDate(at, draft.countryId),
      provision.baselineValue
    );
    return {
      effective:
        listStart === null
          ? periodLabel(interval, draft.countryId)
          : onwardLabel(`${listStart}-01-01`),
    };
  };

  /** A value in a year, beside current law then. */
  const valueRow = (
    member: (typeof members)[number],
    at: number,
    row?: Partial<ParameterValueRow>
  ): ParameterValueRow => ({
    path: member.path,
    label: `${member.label}, ${at}`,
    param: parameters[member.path],
    value: valueAt(member.path, at),
    baseline: baselineAt(member.path, at),
    onChange: (next) => onCellChange(member.path, at, next),
    list: {
      original: member.listOrigin?.at(at),
      names: member.listOrigin?.names,
      // A list's change runs from its year on (see listsFromYear).
      dates: { from: `${at}-01-01`, to: FOREVER },
    },
    ...row,
  });
  /** Every value of the group in a year, each with when its change applies. */
  const groupRows = (
    at: number,
    { readOnly = false }: { readOnly?: boolean } = {}
  ): ParameterValueBlock[] =>
    group
      ? groupBlocks(group, parameters, ({ path: memberPath, name, boxName }) => {
          const member = members.find((candidate) => candidate.path === memberPath)!;
          return {
            ...valueRow(member, at, {
              // Another year's rows are its own, so a box never keeps what was typed for this one.
              key: `${memberPath} ${at}`,
              name,
              label: `${boxName}, ${at}`,
              readOnly,
            }),
            ...effectiveOn(memberPath, yearReadDate(at, draft.countryId)),
            indexing: indexingLink(member, boxName),
          };
        })
      : [];

  /** A year as its row or its place in the year control says it: the last runs on. */
  const yearName = (at: number, index: number, all: readonly number[]) =>
    index === all.length - 1 ? `${at}+` : String(at);
  // Several values show one year at a time: the years stand once, above
  // their rows. More years are a button of their own, after the control:
  // not one of its years, so moving along the years never adds any. The
  // years it adds join the control. On a phone the shell makes the options
  // 48px tall, and the button with them.
  const yearControl = (
    <div className="tw:flex tw:max-w-full tw:flex-wrap tw:items-center" style={{ gap: spacing.sm }}>
      <div ref={yearControlScroller} className="tw:max-w-full tw:overflow-x-auto">
        <div
          role="group"
          aria-label="Years shown"
          className="tw:inline-flex tw:h-7 tw:items-center tw:rounded-lg tw:bg-muted tw:max-sm:h-12"
        >
          <SegmentedControl
            animated
            value={String(shownYear)}
            onValueChange={(value) => setChosenYear(Number(value))}
            options={yearChoices.map((at, index) => ({
              label: yearName(at, index, yearChoices),
              value: String(at),
            }))}
            size="xs"
            className="tw:[&>button]:bg-transparent"
          />
        </div>
      </div>
      {moreYears && (
        <Button
          variant="secondary"
          size="sm"
          onClick={addYears}
          className="tw:h-7 tw:text-xs tw:max-sm:h-12"
        >
          <IconPlus size={12} aria-hidden />
          {moreYearsLabel}
        </Button>
      )}
    </div>
  );

  const focused = parameters[focusedPath] ? focusedPath : path;
  const focusedParam = parameters[focused];
  const focusedProvision = provisionFor(focused);
  const focusedIntervals =
    focusedProvision && provisionChanged(focusedProvision)
      ? provisionIntervals(focusedProvision)
      : [];
  const memberLabel = members.find((member) => member.path === focused)?.label ?? '';
  const chartLabel = group ? `${group.label} · ${memberLabel.toLowerCase()}` : members[0].label;
  const anyChanged = members.some((member) => isChanged(member.path));

  const baseValues = new ValueIntervalCollection(focusedParam?.values ?? {});
  const reformValues = new ValueIntervalCollection(baseValues);
  focusedIntervals.forEach((interval) => reformValues.addInterval(interval));

  // Every member's changes, each named when the row is a breakdown.
  const modifiedMembers = members.flatMap((member) => {
    const provision = provisionFor(member.path);
    if (!provision || !provisionChanged(provision)) {
      return [];
    }
    const memberUnit = parameters[member.path]?.unit ?? null;
    return [
      {
        paramName: member.path,
        label: member.label,
        changes: provisionIntervals(provision).map((interval, index) => {
          const period = periodLabel(interval, draft.countryId);
          return {
            index,
            period: group ? `${member.label}: ${period}` : period,
            value: isNameList(interval.value) ? (
              // What it removes and adds, as "New value" says it.
              <ListChangeText
                lists={[
                  {
                    path: member.path,
                    intervals: [interval],
                    baselineValue: provision.baselineValue,
                  },
                ]}
              />
            ) : (
              displayValue(interval.value, memberUnit, draft.countryId)
            ),
          };
        }),
      },
    ];
  });

  const sectionLabel: React.CSSProperties = {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: colors.text.primary,
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.lg,
        fontFamily: typography.fontFamily.primary,
      }}
    >
      {/* 1. Set the new value */}
      <section
        aria-label="New value"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: spacing.md,
          padding: spacing.md,
          border: `1px solid ${colors.border.light}`,
          borderRadius: spacing.radius.container,
          background: colors.background.primary,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: spacing.sm,
          }}
        >
          <span style={sectionLabel}>Value</span>
          {/* All four just fit a phone's card; on a narrower one they scroll sideways. */}
          <div className="tw:max-w-full tw:overflow-x-auto">
            <SegmentedControl
              animated
              value={mode}
              onValueChange={(value) => {
                changeMode(value as EditMode);
                // Each way of setting the values starts at its own first year.
                setChosenYear(null);
              }}
              options={EDIT_MODES.filter(
                (option) =>
                  (option.value !== 'indexed' || canIndex) &&
                  (option.value !== 'byYear' || !nameList)
              )}
              size="xs"
              // Unstyled buttons default to white here, so the idle options
              // read as chosen too.
              className="tw:[&>button]:bg-transparent tw:max-sm:gap-0.5 tw:max-sm:[&>button]:px-1.5"
            />
          </div>
        </div>

        {/* A new mode fades in rather than snapping. */}
        <div key={mode} className="tw:motion-safe:fade-in-soft">
          {mode === 'dates' ? (
            <CustomDatesEditor
              members={members}
              parameters={parameters}
              defaultStart={`${year}-01-01`}
              minDate={minDate}
              maxDate={maxDate}
              valueOn={valueOn}
              baselineOn={baselineOn}
              effectiveOn={effectiveOn}
              onAdd={(startDate, endDate, values) =>
                Object.entries(values).forEach(([memberPath, value]) =>
                  isNameList(value)
                    ? writeList(
                        memberPath,
                        value,
                        startDate,
                        endDate,
                        baselineOn(memberPath, startDate)
                      )
                    : addInterval(memberPath, { startDate, endDate, value })
                )
              }
              focusedPath={focused}
              onFocus={setFocusedPath}
              group={group}
            />
          ) : mode === 'byYear' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
              <ParameterValueRows
                label={group?.label ?? members[0].label}
                firstHeading={group ? words.item : 'Year'}
                above={group && yearControl}
                filterable
                blocks={
                  group
                    ? groupRows(shownYear)
                    : [
                        {
                          key: path,
                          rows: years.map((at, index) =>
                            valueRow(members[0], at, {
                              key: String(at),
                              name: yearName(at, index, years),
                            })
                          ),
                        },
                      ]
                }
                focusedPath={focused}
                onFocus={setFocusedPath}
              />
              {moreYears && !group && (
                <div>
                  <Button variant="secondary" size="sm" onClick={addYears}>
                    <IconPlus size={14} />
                    {moreYearsLabel}
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <ParameterValueRows
              label={group?.label ?? members[0].label}
              firstHeading={group ? words.item : 'Applies from'}
              above={
                group && (
                  <>
                    {startAbove}
                    {previewYears.length > 0 && yearControl}
                  </>
                )
              }
              filterable
              blocks={
                group
                  ? groupRows(shownYear, { readOnly: shownYear !== fromYear })
                  : [
                      {
                        key: path,
                        rows: [
                          valueRow(members[0], fromYear, {
                            control: appliesFrom,
                            indexing: indexingLink(members[0], members[0].label),
                          }),
                          ...previewYears.map((at, index) =>
                            valueRow(members[0], at, {
                              key: String(at),
                              name: yearName(at, index, previewYears),
                              readOnly: true,
                            })
                          ),
                        ],
                      },
                    ]
              }
              focusedPath={focused}
              onFocus={setFocusedPath}
            />
          )}
        </div>

        {anyChanged && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEarlierIndexing({});
                members
                  .filter((member) => provisionFor(member.path))
                  .forEach((member) => writeIntervals(member.path, []));
              }}
            >
              <IconArrowBackUp />
              {words.reset}
            </Button>
          </div>
        )}
      </section>

      {mode === 'dates' && modifiedMembers.length > 0 && (
        <ChangesCard
          modifiedParams={modifiedMembers}
          onRemoveChange={(memberPath, index) => {
            const provision = provisionFor(memberPath);
            if (provision) {
              const kept = provisionIntervals(provision).filter((_, i) => i !== index);
              writeIntervals(memberPath, kept);
              if (kept.length === 0) {
                // Back at current law, its index goes with its last change.
                setEarlierIndexing((earlier) =>
                  Object.fromEntries(
                    Object.entries(earlier).filter(([earlierPath]) => earlierPath !== memberPath)
                  )
                );
              }
            }
          }}
        />
      )}

      {/* 2. How it has moved */}
      {focusedParam && !nameList && (
        <section
          aria-label={historyName.charAt(0).toUpperCase() + historyName.slice(1)}
          style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}
        >
          <DisclosureButton
            open={historyOpen}
            onToggle={() => setHistoryOpen((open) => !open)}
            icon={<IconChartLine />}
          >
            {historyName}
          </DisclosureButton>
          {historyOpen && group && (
            // Every member's history is a click away, not only the one in focus.
            <ValueChoices
              label={assumption ? 'Assumptions over time for' : 'Historic values of'}
              choices={members}
              chosen={focused}
              onChoose={setFocusedPath}
            />
          )}
          {historyOpen && focusedParam && (
            <PastValuesChart
              // The chart reads the label, which for a breakdown member is
              // its raw segment ("SINGLE").
              param={{ ...focusedParam, label: chartLabel }}
              baseValues={baseValues}
              reformValues={focusedIntervals.length > 0 ? reformValues : undefined}
              reformLabel={
                (assumption ? draft.savedDynamic?.label : draft.label) || words.changedValue
              }
              baselineLabel={words.baseline}
            />
          )}
        </section>
      )}
    </div>
  );
}
