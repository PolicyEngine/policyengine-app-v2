import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { IconHome, IconPencil, IconPlus, IconTable, IconTrash } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import {
  ApiReportHouseholdStore,
  defaultHouseholdName,
  ReportHouseholdCopyNotRemovedError,
  type OwnedReportHousehold,
  type ReportHousehold,
  type ReportHouseholdStore,
} from '@/api/reportHouseholdStore';
import type { ApiStoreContext } from '@/api/v2Associations';
import { V2HouseholdReportFailedError } from '@/api/v2HouseholdReports';
import { fetchV2Household } from '@/api/v2Households';
import { rerunV2HouseholdReport } from '@/api/v2ReportRuns';
import CopyHouseholdIntoYearDialog from '@/components/flagship/household/CopyHouseholdIntoYearDialog';
import HouseholdBuilderPanel from '@/components/flagship/household/HouseholdBuilderPanel';
import {
  HouseholdVariationKeeper,
  type HouseholdBreakdownSource,
  type HouseholdVariationSource,
} from '@/components/flagship/report/household/HouseholdBreakdowns';
import HouseholdComparison from '@/components/flagship/report/household/HouseholdComparison';
import HouseholdImpactResult from '@/components/flagship/report/household/HouseholdImpactResult';
import { money } from '@/components/flagship/report/household/householdMoney';
import { commonHouseholdInputs } from '@/components/flagship/report/household/householdPickerInputs';
import {
  HouseholdRunFailure,
  HouseholdRunProgress,
} from '@/components/flagship/report/household/householdRunParts';
import HouseholdSwitcher, {
  COMPARE_ALL,
  type HouseholdSelection,
  type HouseholdStatus,
} from '@/components/flagship/report/household/HouseholdSwitcher';
import SaveFailureNotice, {
  notSavedMessage,
} from '@/components/flagship/report/household/SaveFailureNotice';
import { ErrorState } from '@/components/flagship/states';
import { Button, SegmentedControl, Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import {
  useFlagshipHouseholdPolicies,
  useRequestedHouseholdRun,
  useSaveCalculatedHousehold,
  type PlaceRequestedHouseholdReport,
} from '@/hooks/useFlagshipHousehold';
import { useReportHouseholdList } from '@/hooks/useReportHouseholds';
import { useHouseholdReportListsChanged } from '@/hooks/useReportsIncludingHousehold';
import { useInvalidateEverySavedHousehold } from '@/hooks/useSavedHouseholds';
import { useV2ReportClient } from '@/hooks/useV2Reports';
import type { CountryId } from '@/libs/countries';
import { describeHousehold, householdEarnings } from '@/libs/flagship/householdDescription';
import { newV3Household } from '@/libs/flagship/householdReport';
import { suggestedHouseholdInputs } from '@/libs/flagship/householdSuggestions';
import { householdTabVariables } from '@/libs/flagship/householdTabVariables';
import { describesAHousehold } from '@/libs/flagship/householdVariableGroups';
import { explainHouseholdChanges } from '@/libs/flagship/netIncomeTree';
import {
  hasParameterDependencies,
  loadParameterDependencies,
} from '@/libs/flagship/parameterDependencies';
import type { HouseholdRunMoves } from '@/libs/flagship/reportHouseholdRunMoves';
import type { V2HouseholdReportRun } from '@/libs/flagship/v2HouseholdRun';
import { v2StoredHouseholdKeys } from '@/libs/queryKeys';
import type { Household } from '@/models/Household';
import type { V1HouseholdCreateEnvelope } from '@/models/household/v1Types';
import { householdFromV2Item } from '@/models/household/v2DocumentCodec';
import type { RootState } from '@/store';
import type { HouseholdCalculationData } from '@/types/calculation/household';
import type { AssociationCountryId } from '@/types/v2User';
import {
  householdErrorCategory,
  trackHouseholdAdded,
  trackHouseholdCalculated,
  trackHouseholdCalculationRetried,
  trackHouseholdPickerOpened,
  trackHouseholdRemoved,
  trackHouseholdVariableAdded,
} from '@/utils/analytics';
import { HouseholdValidation } from '@/utils/HouseholdValidation';
import type { PartPolicies } from '@/utils/householdValues';
import { getNormalizedVariableMetadata } from '@/utils/variableMetadata';
import { getInputVariables } from '@/utils/VariableResolver';

/** The countries whose results, inputs and currency the section knows. */
export const HOUSEHOLD_COUNTRIES: ReadonlySet<string> = new Set(['us', 'uk']);

/** What the builder sets for each person it adds: not an input the reader chose. */
const ADDED_PERSON_DEFAULTS = new Set(['age', 'is_tax_unit_dependent']);

/**
 * How many inputs differ from a new household's, for analytics: a count
 * only, never a name or a value. A person the reader added comes with an
 * age (and, in the US, a dependent flag) and the new household's own
 * defaults, such as no earnings: those are not counted.
 */
export function nonDefaultInputCount(
  household: Household,
  countryId: CountryId,
  year: string,
  region?: string
): number {
  const keyOf = (scope: string, name: string, value: unknown) =>
    `${scope}|${name}|${JSON.stringify(value)}`;
  const starter = newV3Household(countryId, year, region);
  const starterPeople = new Set(starter.personNames);
  const starterKeys = new Set([
    ...starter.personNames.flatMap((person) =>
      starter
        .getPersonVariableEntries(person)
        .map((variable) => keyOf(person, variable.name, variable.value))
    ),
    ...starter
      .getConfiguredGroupsWithVariables()
      .flatMap((group) =>
        group.variables.map((variable) =>
          keyOf(`${group.entityName}/${group.groupName}`, variable.name, variable.value)
        )
      ),
  ]);
  // What any person starts with: the new household's first person's inputs.
  const personDefaults = new Set(
    starter
      .getPersonVariableEntries(starter.personNames[0] ?? '')
      .map((variable) => keyOf('person', variable.name, variable.value))
  );
  const people = household.personNames.flatMap((person) =>
    household
      .getPersonVariableEntries(person)
      .filter((variable) =>
        starterPeople.has(person)
          ? !starterKeys.has(keyOf(person, variable.name, variable.value))
          : !ADDED_PERSON_DEFAULTS.has(variable.name) &&
            !personDefaults.has(keyOf('person', variable.name, variable.value))
      )
  );
  const groups = household
    .getConfiguredGroupsWithVariables()
    .flatMap((group) =>
      group.variables.filter(
        (variable) =>
          !starterKeys.has(
            keyOf(`${group.entityName}/${group.groupName}`, variable.name, variable.value)
          )
      )
    );
  return people.length + groups.length;
}

/**
 * A household to open in the section, from outside it: a bill's example
 * household, from the report's overview. Each request is a new object.
 */
export interface HouseholdRequest {
  /** Which household: asked for again, the one already added opens. */
  id: string;
  /** Its name in the section, e.g. "Single parent with two children, earning $35,000". */
  name: string;
  /** Its inputs, in the report's year. */
  household: Household;
}

interface HouseholdImpactSectionProps {
  currentLawOnly?: boolean;
  countryId: string;
  /** The report's year: the households run in it. */
  year: string;
  /** The report's population. */
  region?: string;
  baselinePolicyId: string;
  reformPolicyId: string;
  /** The parameters the reform changes: the household inputs they read lead the variable search. */
  reformPaths?: string[];
  /** The report found the reform changes nothing in its year: no input is suggested. */
  reformChangesNothing?: boolean;
  /** The section's heading: "Compare all" sits at its right, wrapping under it on a phone. */
  heading?: ReactNode;
  /** A household to open, added with its inputs (or opened, if added before). */
  requestedHousehold?: HouseholdRequest | null;
  /** The requested household is open: the request is done with. */
  onRequestedHouseholdOpened?: () => void;
  /** On API v2, the saved report the households are saved on and listed from; absent, nothing is saved. */
  savedHouseholds?: ReportHouseholdsSource;
}

/**
 * A saved household picked to add: its user-household association's ID
 * and name, and what the picker says adding it in the tab's year needs.
 * The picker fills it, since the tab imports none of the saved household
 * modules (`ReportHouseholdsSource.SavedHouseholdPicker`).
 */
export interface PickedSavedHousehold {
  id: string;
  label: string | null;
  /** The name the picker showed for it: "Untitled household" without a label. */
  displayName: string;
  /**
   * Calculating it in the tab's year needs a copy moved into that year
   * (`householdMatchesReportYear`, the rule API v2 applies), which the
   * owner confirms before it is added.
   */
  needsCopyIntoYear: boolean;
  /** The year it is set up for; null when it names none. */
  householdYear: string | null;
}

/** The saved household picker the tab shows to add one: `SavedHouseholdPicker`. */
export type SavedHouseholdPickerComponent = ComponentType<{
  countryId: AssociationCountryId;
  /**
   * The year the tab shows. Saved households of every year are offered;
   * one API v2 can't copy into it is listed but cannot be chosen.
   */
  year: string;
  onSelect: (saved: PickedSavedHousehold) => void;
}>;

/**
 * Where the Household tab's households are saved and listed, on API v2
 * (V3_API_ROUTES): the economy report's saved report. Without its owner's
 * account, the tab's households are calculated and nothing is saved.
 */
export interface ReportHouseholdsSource {
  /** The dynamic both sides of each household report run with: the economy report's; none for the model's defaults. */
  dynamicId?: string | null;
  /**
   * The owner's saved report in their account: each household is saved to
   * it at its first calculation, and the tab lists them when it opens.
   */
  owner?: { account: ApiStoreContext; userReportId: string };
  /**
   * For anyone else holding the saved report's link: the households its
   * owner saved on it, which they can open, change and calculate. Nothing
   * they change is saved.
   */
  shared?: ReportHousehold[];
  /**
   * Set while the page can't yet tell whether the reader owns the saved
   * report: `checking` while their saved report is read, `unknown` when it
   * could not be read (`retry` reads it again). The tab waits, since an
   * owner's households would otherwise be calculated as a reader's, not
   * saved, and dropped once the owner's list is read.
   */
  ownerCheck?: { state: 'checking' } | { state: 'unknown'; retry: () => void };
  /**
   * The picker for "View impacts on a saved household", which the owner uses to add one
   * of their saved households. API v2's economy report page gives it.
   * Without it the tab offers none.
   */
  SavedHouseholdPicker?: SavedHouseholdPickerComponent;
  /**
   * The runs re-runs of the report moved the owner's households to, by
   * household report ID: saved as their current runs, or, for a saved
   * report whose owner chooses its current run, held unsaved while the
   * page shows the economy run from the same re-run. Each household on the
   * tab showing, or opening, a run a move replaced reads the run it moved
   * to; the tab keeps everything else, households not saved yet included.
   */
  movedRuns?: Readonly<HouseholdRunMoves>;
}

/** The run a household report's links moved to, when `runId` is one a move replaced. */
const movedRunOf = (
  movedRuns: ReportHouseholdsSource['movedRuns'],
  reportId: string,
  runId: string | null | undefined
): string | undefined => {
  const move = movedRuns?.[reportId];
  return move && runId && move.from.includes(runId) ? move.to : undefined;
};

/** A household on the tab: built here, or saved or listed on the report. */
interface TabHousehold {
  key: number;
  name: string;
  /**
   * The household as saved on the report (the owner's, with its saved
   * household) or listed on its shared link; absent for one built here and
   * not saved yet, or not saved at all.
   */
  entry?: ReportHousehold | OwnedReportHousehold;
  /** Which requested household it is (a bill's example household), when it was opened on request. */
  requestId?: string;
  /** The inputs a household opened on request starts from. */
  initialHousehold?: Household;
}

const isOwned = (entry: TabHousehold['entry']): entry is OwnedReportHousehold =>
  !!entry && 'savedHouseholdId' in entry;

/** The heading's line: the heading, and an action at its right that wraps under it when narrow. */
function HeadingRow({ heading, action }: { heading?: ReactNode; action?: ReactNode }) {
  if (!heading && !action) {
    return null;
  }
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: spacing.sm,
      }}
    >
      {heading}
      {action}
    </div>
  );
}

/**
 * The household inputs the reform's parameters read, nearest first, from
 * the country's own traced map; none until the map loads, or when it
 * traces none of them, or for a country without a traced map. Only inputs
 * a reader describes a household with are suggested, as the builder's
 * search lists only those.
 */
function useSuggestedInputs(paths: string[], countryId: string): string[] {
  const metadata = useSelector((state: RootState) => state.metadata);
  const inputs = useMemo(
    () =>
      new Set(
        getInputVariables(metadata)
          .filter((variable) => describesAHousehold(variable, countryId))
          .map((variable) => variable.name)
      ),
    [metadata, countryId]
  );
  const preferred = useMemo(
    () => new Set(commonHouseholdInputs(countryId).map((input) => input.name)),
    [countryId]
  );
  const pathsKey = hasParameterDependencies(countryId) ? paths.join('\n') : '';
  const [suggested, setSuggested] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    if (!pathsKey || inputs.size === 0) {
      setSuggested([]);
      return;
    }
    loadParameterDependencies(countryId)
      .then((map) => {
        if (!cancelled) {
          setSuggested(
            suggestedHouseholdInputs(pathsKey.split('\n'), map, inputs, countryId, { preferred })
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSuggested([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [pathsKey, inputs, preferred, countryId]);
  return suggested;
}

/**
 * The report's household section: add households, name and describe
 * each, then see how the report's reform changes each one's net income
 * against the report's baseline, in the report's year. A row of tiles
 * switches between the households and a comparison of them all; the
 * panel below shows one household at a time, its results first once it
 * has them. Nothing is filled in for the reader unless they ask for a
 * household from outside the section (a bill's example household), and
 * nothing runs until a household's "Calculate".
 *
 * On a saved report the owner reads in their account, the tab saves its
 * households: each built here becomes a saved household of its own at its
 * first calculation, named with the tab's title, and the owner can add
 * one of their saved households. They are listed when the report opens
 * again, and on its shared link while the owner's report settings show
 * them there (LinkHouseholdsSwitch); Remove takes one off the report.
 */
export default function HouseholdImpactSection(props: HouseholdImpactSectionProps) {
  const { countryId, year, heading, savedHouseholds } = props;
  const account = savedHouseholds?.owner?.account;
  const userReportId = savedHouseholds?.owner?.userReportId ?? null;
  const store = useMemo(
    () => (account && userReportId ? new ApiReportHouseholdStore(account, userReportId) : null),
    [account, userReportId]
  );
  const listing = useReportHouseholdList(store, countryId, userReportId);

  if (!HOUSEHOLD_COUNTRIES.has(countryId)) {
    return (
      <Stack style={{ gap: spacing.md }}>
        <HeadingRow heading={heading} />
        <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
          Household impacts are available for US and UK reports.
        </Text>
      </Stack>
    );
  }

  const ownerCheck = savedHouseholds?.ownerCheck;
  if (ownerCheck) {
    return (
      <Stack style={{ gap: spacing.md }}>
        <HeadingRow heading={heading} />
        {ownerCheck.state === 'unknown' ? (
          <ErrorState
            compact
            title="Could not check whether this saved report is yours"
            description="Its households show once that is known."
            onRetry={ownerCheck.retry}
          />
        ) : (
          <Text
            style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}
          >
            Checking whether this saved report is yours…
          </Text>
        )}
      </Stack>
    );
  }

  // The owner's households are read once, as the tab opens; it keeps its
  // own list from then on.
  if (store && (listing.isError || !listing.isFetchedAfterMount)) {
    return (
      <Stack style={{ gap: spacing.md }}>
        <HeadingRow heading={heading} />
        {listing.isError ? (
          <ErrorState
            compact
            title="Could not load the report's households"
            onRetry={() => void listing.refetch()}
          />
        ) : (
          <Text
            style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}
          >
            Loading the report&apos;s households…
          </Text>
        )}
      </Stack>
    );
  }

  // A budget window lists the households of the year it shows.
  const listed = ((store ? listing.data : savedHouseholds?.shared) ?? []).filter(
    (entry) => String(entry.year) === year
  );
  return <HouseholdTab {...props} store={store} listed={listed} />;
}

/** The tab's households, from those the report lists when it opens. */
function HouseholdTab({
  currentLawOnly,
  countryId,
  year,
  region,
  baselinePolicyId,
  reformPolicyId,
  reformPaths = [],
  reformChangesNothing = false,
  heading,
  savedHouseholds,
  requestedHousehold,
  onRequestedHouseholdOpened,
  store,
  listed,
}: HouseholdImpactSectionProps & {
  /** The owner's saved report's households; null when nothing is saved. */
  store: ReportHouseholdStore | null;
  /** The households saved or listed on the report in the tab's year, as it opened. */
  listed: ReportHousehold[];
}) {
  // A reform that changes nothing in the year makes no input worth suggesting.
  const suggestedVariables = useSuggestedInputs(reformChangesNothing ? [] : reformPaths, countryId);
  const metadata = useSelector((state: RootState) => state.metadata);
  // What each household report calculates: the variables the tab reads.
  const policyIds = useMemo(
    () => (currentLawOnly ? [baselinePolicyId] : [baselinePolicyId, reformPolicyId]),
    [currentLawOnly, baselinePolicyId, reformPolicyId]
  );
  const policyQuery = useFlagshipHouseholdPolicies({
    countryId,
    policyIds,
    enabled: !currentLawOnly,
    forBreakdown: true,
  });
  const partPolicies = useMemo(() => {
    if (policyQuery.isLoading || policyQuery.error) {
      return {};
    }
    return {
      baseline: policyQuery.policies.find(({ id }) => id === baselinePolicyId),
      reform: policyQuery.policies.find(({ id }) => id === reformPolicyId),
    };
  }, [
    policyQuery.isLoading,
    policyQuery.error,
    policyQuery.policies,
    baselinePolicyId,
    reformPolicyId,
  ]);
  const variables = useMemo(
    () => householdTabVariables(countryId, year, metadata, partPolicies),
    [countryId, year, metadata, partPolicies]
  );
  const dynamicId = savedHouseholds?.dynamicId ?? null;
  // A re-run carries the owner's credential, so API v2 records it as theirs.
  const reportClient = useV2ReportClient();
  // Each saved household's page lists the reports it is on
  // (useReportsIncludingHousehold): a saved household added to the report,
  // saved from the tab or taken off it changes those lists.
  const householdReportListsChanged = useHouseholdReportListsChanged();
  // An edit points a saved household at new inputs, and a first save or an
  // edit of a copy saves a new saved household.
  const savedHouseholdsChanged = useInvalidateEverySavedHousehold();
  // Each household by a key of its own, so removing one keeps the others' inputs.
  const [households, setHouseholds] = useState<TabHousehold[]>(() =>
    listed.map((entry, index) => ({
      key: index + 1,
      name: entry.name || defaultHouseholdName(index + 1),
      entry,
    }))
  );
  // The list with every change made to it, rendered or not, for answers
  // handled between renders. Every change goes through changeHouseholds,
  // which applies the same update to it at once and to the state, so an
  // add, save or remove answered before the next render reads what the
  // others changed.
  const currentHouseholds = useRef(households);
  const changeHouseholds = (change: (list: TabHousehold[]) => TabHousehold[]) => {
    currentHouseholds.current = change(currentHouseholds.current);
    setHouseholds(change);
  };
  const nextKey = useRef(listed.length + 1);
  const firstKey = listed.length ? 1 : null;
  const [selected, setSelected] = useState<HouseholdSelection | null>(firstKey);
  const currentSelection = useRef(selected);
  currentSelection.current = selected;
  // The household open before the comparison, which closing the comparison reopens.
  const [lastHousehold, setLastHousehold] = useState<number | null>(firstKey);
  const select = (selection: HouseholdSelection | null) => {
    if (typeof selection === 'number') {
      setLastHousehold(selection);
    }
    setSelected(selection);
  };
  // What each household's tile and the comparison show, as its panel reports it.
  const [statuses, setStatuses] = useState<Record<number, HouseholdStatus>>({});
  const reportStatus = useCallback((key: number, status: HouseholdStatus) => {
    setStatuses((current) =>
      JSON.stringify(current[key]) === JSON.stringify(status)
        ? current
        : { ...current, [key]: status }
    );
  }, []);
  // A change to the saved report that failed: the tab keeps what it shows, and says so.
  const [saveError, setSaveError] = useState<string | null>(null);
  const failedSave = (error: unknown) => setSaveError(notSavedMessage(error));
  // The owner's saved households, offered to add to the report.
  const [picking, setPicking] = useState(false);
  const [addingSaved, setAddingSaved] = useState(false);
  // A saved household set up for another year, picked: the dialog asks
  // whether to add a copy of it moved into the tab's year.
  const [copyOffered, setCopyOffered] = useState<PickedSavedHousehold | null>(null);

  // Counted from the list on screen, outside the updaters: strict mode
  // runs an updater twice, and an event in one would be sent twice.
  const append = (entry?: OwnedReportHousehold, name?: string | null) => {
    const key = nextKey.current;
    nextKey.current += 1;
    trackHouseholdAdded({ countryId, householdCount: currentHouseholds.current.length + 1 });
    changeHouseholds((current) => [
      ...current,
      { key, name: name || defaultHouseholdName(key), ...(entry ? { entry } : {}) },
    ]);
    select(key);
  };
  const add = () => append();
  // Links the saved household to the report in the tab's year, or a copy
  // of it moved into the year once the owner has confirmed one.
  const linkSaved = (saved: PickedSavedHousehold, copyIntoYear: boolean) => {
    if (!store) {
      return;
    }
    setAddingSaved(true);
    setSaveError(null);
    store
      .addSaved({
        savedHouseholdId: saved.id,
        name: saved.label,
        year: Number(year),
        variables,
        copyIntoYear,
      })
      .then((entry) => {
        // A saved household already on the report in this year opens, rather than showing twice.
        const shown = currentHouseholds.current.find(
          (household) => household.entry?.id === entry.id
        );
        if (shown) {
          select(shown.key);
        } else {
          append(entry, entry.name);
        }
      }, failedSave)
      .finally(() => {
        // A failed answer may come after API v2 stored the link.
        householdReportListsChanged();
        setAddingSaved(false);
        setCopyOffered(null);
      });
  };
  // One set up for the tab's year is added at once; for another year, the
  // dialog asks first, and nothing is sent until the owner confirms.
  const addSaved = (saved: PickedSavedHousehold) => {
    if (!store) {
      return;
    }
    setPicking(false);
    if (saved.needsCopyIntoYear) {
      setCopyOffered(saved);
    } else {
      linkSaved(saved, false);
    }
  };
  const removeFromTab = (key: number) => {
    const current = currentHouseholds.current;
    trackHouseholdRemoved({ countryId, householdCount: current.length - 1 });
    const index = current.findIndex((household) => household.key === key);
    changeHouseholds((list) => list.filter((household) => household.key !== key));
    const rest = currentHouseholds.current;
    setStatuses(({ [key]: _removed, ...others }) => others);
    // The neighbour before it opens, or the first one; none when none are left.
    const shown = currentSelection.current;
    if (shown === key || (shown === COMPARE_ALL && rest.length < 2)) {
      select(rest[Math.max(0, index - 1)]?.key ?? null);
    }
  };
  // The owner's saved household leaves the report once API v2 has removed
  // it; the saved household stays. Anything else just leaves the tab.
  const remove = (key: number) => {
    const entry = currentHouseholds.current.find((household) => household.key === key)?.entry;
    if (!store || !isOwned(entry)) {
      removeFromTab(key);
      return;
    }
    setSaveError(null);
    // A failed answer may come after API v2 deleted the link, so the
    // household pages read their reports again either way.
    store
      .remove(entry)
      .then(() => {
        // An edit of a copy, saved while the link was removed, may have put a
        // new link in the copy's place: that leaves the report too.
        const kept = currentHouseholds.current.find((household) => household.key === key)?.entry;
        if (isOwned(kept) && kept.id !== entry.id) {
          store.remove(kept).catch(failedSave).finally(householdReportListsChanged);
        }
        removeFromTab(key);
      }, failedSave)
      .finally(householdReportListsChanged);
  };
  // The tab's title is the saved household's name: the owner's renames it.
  const rename = (key: number, name: string) => {
    const entry = currentHouseholds.current.find((household) => household.key === key)?.entry;
    changeHouseholds((current) =>
      current.map((household) => (household.key === key ? { ...household, name } : household))
    );
    if (store && isOwned(entry)) {
      setSaveError(null);
      store.rename(entry, name).catch(failedSave);
    }
  };
  /**
   * How the owner's household is saved as it runs: at its first
   * calculation, a new saved household added to the report; after an
   * edit, its saved household pointed at the new inputs, or, for a copy
   * from another year, a new saved household in the copy's place. API v2
   * creates or joins its household report either way. Asked again after
   * its run failed, the household's report runs again and the link shows
   * the new run. If a change made elsewhere since the tab read the list
   * has moved the link to another household, nothing is run when the
   * household is a copy or the link has become one: the run's alert asks
   * the owner to reopen the report (ReportHouseholdChangedElsewhereError).
   * A link that is not a copy, moved within its year, is pointed back at
   * the inputs on screen (saveEdit), which undoes an edit made elsewhere in
   * that year. Each link is kept on the tab as soon as it is saved, so
   * asking again never saves the household twice. A household removed or
   * renamed while it was saved as a new link stays removed or renamed.
   */
  const placeFor = (key: number): PlaceRequestedHouseholdReport | undefined =>
    store
      ? async (stored, { rerun, variables: calculated }) => {
          const onTab = () =>
            currentHouseholds.current.find((tabHousehold) => tabHousehold.key === key);
          const keep = (entry: OwnedReportHousehold) =>
            changeHouseholds((current) =>
              current.map((tabHousehold) =>
                tabHousehold.key === key ? { ...tabHousehold, entry } : tabHousehold
              )
            );
          const household = onTab();
          if (!household) {
            throw new Error('This household is no longer on the report.');
          }
          const owned = isOwned(household.entry) ? household.entry : null;
          let saved: OwnedReportHousehold;
          try {
            saved = owned
              ? await store
                  .saveEdit(owned, stored.id, { name: household.name, variables: calculated })
                  .catch((error: unknown) => {
                    if (!(error instanceof ReportHouseholdCopyNotRemovedError)) {
                      throw error;
                    }
                    // The edit is saved and linked: the tab keeps the new link,
                    // and says the copy's link is still on the report.
                    setSaveError(error.message);
                    return error.entry;
                  })
              : await store.addBuilt({
                  householdId: stored.id,
                  name: household.name,
                  year: Number(year),
                  variables: calculated,
                });
          } finally {
            // A save that fails part-way may already have moved the saved
            // household to new inputs, or linked it.
            householdReportListsChanged();
            savedHouseholdsChanged();
          }
          // Its first save, or an edit of a copy saved as a new saved household.
          const newLink = !owned || saved.id !== owned.id;
          const now = onTab();
          if (!now) {
            // Removed while it was saved as a new link: that leaves the report too.
            if (newLink) {
              await store.remove(saved).catch(failedSave).finally(householdReportListsChanged);
            }
            return { reportId: saved.reportId, runId: saved.runId };
          }
          if (newLink && now.name !== household.name) {
            // Renamed while it was saved as a new link: the rename reached
            // only the tab, or, for a copy, the saved household it was
            // copied from, so the new saved household takes the name too.
            store.rename(saved, now.name).catch(failedSave);
          }
          keep(saved);
          // Only a household already on the report has a failed run to run
          // again: a link just saved has a run of its own.
          if (rerun && !newLink) {
            const report = await rerunV2HouseholdReport(
              countryId,
              saved.reportId,
              { variables: calculated },
              reportClient
            );
            if (report.run) {
              saved = await store.setCurrentRun(saved, report.run.id);
              keep(saved);
            }
          }
          return { reportId: saved.reportId, runId: saved.runId };
        }
      : undefined;

  // A requested household (a bill's example household) opens once, in an
  // effect: strict mode runs an effect twice with the same request, which
  // the ref lets through once. Asked for again, the one added before opens.
  const openedRequest = useRef<HouseholdRequest | null>(null);
  useEffect(() => {
    if (!requestedHousehold || openedRequest.current === requestedHousehold) {
      return;
    }
    openedRequest.current = requestedHousehold;
    const added = currentHouseholds.current.find(
      (household) => household.requestId === requestedHousehold.id
    );
    if (added) {
      select(added.key);
    } else {
      const key = nextKey.current;
      nextKey.current += 1;
      trackHouseholdAdded({ countryId, householdCount: currentHouseholds.current.length + 1 });
      changeHouseholds((current) => [
        ...current,
        {
          key,
          name: requestedHousehold.name,
          requestId: requestedHousehold.id,
          initialHousehold: requestedHousehold.household,
        },
      ]);
      select(key);
    }
    onRequestedHouseholdOpened?.();
  }, [requestedHousehold, countryId, onRequestedHouseholdOpened]);

  const Picker = savedHouseholds?.SavedHouseholdPicker;
  const addSavedButton = store && Picker && (
    <Button
      size="sm"
      variant="outline"
      aria-expanded={picking}
      disabled={addingSaved || policyQuery.isLoading}
      onClick={() => setPicking((open) => !open)}
    >
      <IconHome size={16} aria-hidden />
      View impacts on a saved household
    </Button>
  );
  const savedChoice = store && Picker && picking && (
    <SavedHouseholdChoice
      Picker={Picker}
      countryId={countryId as AssociationCountryId}
      year={year}
      onSelect={addSaved}
      onClose={() => setPicking(false)}
    />
  );
  const copyDialog = copyOffered && (
    <CopyHouseholdIntoYearDialog
      open
      householdName={copyOffered.displayName}
      // Null only for a household with no default year and no inputs by
      // year, which app v3 never saves.
      householdYear={copyOffered.householdYear ?? 'another year'}
      reportYear={year}
      isAdding={addingSaved}
      onConfirm={() => linkSaved(copyOffered, true)}
      onCancel={() => setCopyOffered(null)}
    />
  );
  const saveNotice = saveError && <SaveFailureNotice message={saveError} />;

  // A household on its way in: the section waits for it, not offering to add one.
  if (
    households.length === 0 &&
    requestedHousehold &&
    openedRequest.current !== requestedHousehold
  ) {
    return <HeadingRow heading={heading} />;
  }

  if (households.length === 0) {
    return (
      <Stack style={{ gap: spacing.md }}>
        <HeadingRow heading={heading} />
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: spacing.md,
            padding: spacing.lg,
            border: `1px solid ${colors.border.light}`,
            borderRadius: spacing.radius.container,
            background: colors.secondary[50],
          }}
        >
          <Text
            style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}
          >
            {currentLawOnly
              ? 'See the net income of households you describe under current law.'
              : 'See how this reform changes the net income of households that you describe.'}
          </Text>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.sm }}>
            {addSavedButton}
            <Button size="sm" onClick={add}>
              <IconPlus size={16} aria-hidden />
              Set up household
            </Button>
          </div>
        </div>
        {savedChoice}
        {copyDialog}
        {saveNotice}
      </Stack>
    );
  }

  const tiles = households.map((household) => ({
    ...household,
    status: statuses[household.key],
  }));
  const comparing = selected === COMPARE_ALL;
  return (
    <Stack style={{ gap: spacing.md }}>
      <HeadingRow
        heading={heading}
        action={
          (addSavedButton || households.length > 1) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.sm }}>
              {addSavedButton}
              {households.length > 1 && (
                <Button
                  size="sm"
                  variant={comparing ? 'default' : 'outline'}
                  aria-pressed={comparing}
                  onClick={() =>
                    comparing
                      ? select(
                          households.some((household) => household.key === lastHousehold)
                            ? lastHousehold
                            : households[0].key
                        )
                      : select(COMPARE_ALL)
                  }
                >
                  <IconTable size={16} aria-hidden />
                  Compare all ({households.length})
                </Button>
              )}
            </div>
          )
        }
      />
      {savedChoice}
      {copyDialog}
      {saveNotice}
      <HouseholdSwitcher
        currentLawOnly={currentLawOnly}
        households={tiles}
        selected={selected}
        countryId={countryId as CountryId}
        onSelect={select}
        onAdd={add}
      />
      {comparing && (
        <HouseholdComparison
          currentLawOnly={currentLawOnly}
          households={tiles}
          countryId={countryId as CountryId}
          year={year}
          onOpen={select}
        />
      )}
      {/* Every household stays mounted, so a run carries on while another shows. */}
      {households.map((household) => (
        <HouseholdCard
          partPolicies={partPolicies}
          tabVariables={policyQuery.isLoading ? null : variables}
          currentLawOnly={currentLawOnly}
          key={household.key}
          householdKey={household.key}
          label={household.name}
          initialHousehold={household.initialHousehold}
          shown={selected === household.key}
          onRename={(name) => rename(household.key, name)}
          onStatus={reportStatus}
          countryId={countryId as CountryId}
          year={year}
          region={region}
          baselinePolicyId={baselinePolicyId}
          reformPolicyId={reformPolicyId}
          dynamicId={dynamicId}
          entry={household.entry}
          placeReport={placeFor(household.key)}
          saveToAccount={!savedHouseholds?.shared}
          movedRuns={savedHouseholds?.movedRuns}
          suggestedVariables={suggestedVariables}
          householdCount={households.length}
          onRemove={() => remove(household.key)}
        />
      ))}
    </Stack>
  );
}

/**
 * The owner's saved households, to add one to the report. One set up for
 * another year is added as a copy moved into the tab's year, once the
 * owner confirms it in `CopyHouseholdIntoYearDialog`.
 */
function SavedHouseholdChoice({
  Picker,
  countryId,
  year,
  onSelect,
  onClose,
}: {
  Picker: SavedHouseholdPickerComponent;
  countryId: AssociationCountryId;
  /** The year the tab shows: the report's, or the year a budget window shows. */
  year: string;
  onSelect: (saved: PickedSavedHousehold) => void;
  onClose: () => void;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.sm,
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
          gap: spacing.sm,
        }}
      >
        <Text
          style={{
            margin: 0,
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.medium,
            color: colors.text.primary,
          }}
        >
          Choose a saved household
        </Text>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      <Picker countryId={countryId} year={year} onSelect={onSelect} />
    </div>
  );
}

/**
 * The household's name, edited in place: a plain heading until hovered or
 * focused. An emptied name goes back to "Household 2".
 */
function HouseholdNameInput({
  name,
  householdKey,
  onRename,
}: {
  name: string;
  householdKey: number;
  onRename: (name: string) => void;
}) {
  const [draft, setDraft] = useState(name);
  useEffect(() => setDraft(name), [name]);
  const commit = () => {
    const next = draft.trim() || defaultHouseholdName(householdKey);
    setDraft(next);
    if (next !== name) {
      onRename(next);
    }
  };
  return (
    <input
      aria-label="Household name"
      value={draft}
      maxLength={60}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur();
        }
      }}
      className="tw:rounded-md tw:border tw:border-transparent tw:hover:border-gray-200 tw:focus:border-primary-500 tw:focus:outline-none"
      style={{
        minWidth: 0,
        width: '100%',
        maxWidth: 360,
        padding: `2px ${spacing.xs}`,
        marginLeft: `-${spacing.xs}`,
        background: 'transparent',
        fontFamily: typography.fontFamily.primary,
        fontSize: typography.fontSize.lg,
        fontWeight: typography.fontWeight.semibold,
        color: colors.text.primary,
      }}
    />
  );
}

/**
 * One household's panel: its name, then its results or its inputs. The
 * inputs lead until the household first runs; from then on the results
 * do, and the inputs are one switch away.
 */
function HouseholdCard({
  currentLawOnly,
  householdKey,
  label,
  initialHousehold,
  shown,
  onRename,
  onStatus,
  countryId,
  year,
  region,
  baselinePolicyId,
  reformPolicyId,
  partPolicies,
  tabVariables,
  dynamicId,
  entry,
  placeReport,
  saveToAccount,
  movedRuns,
  suggestedVariables,
  householdCount,
  onRemove,
}: {
  householdKey: number;
  /** "Household 2", or the name the reader gave it. */
  label: string;
  /** The inputs it starts from; a new household's when unset. */
  initialHousehold?: Household;
  /** Whether the switcher shows this household; hidden ones keep their runs. */
  shown: boolean;
  onRename: (name: string) => void;
  /** Where the household stands, for its tile and the comparison. */
  onStatus: (key: number, status: HouseholdStatus) => void;
  currentLawOnly?: boolean;
  /** How many households the report has: for analytics. */
  householdCount: number;
  /** The report's country: the household's model, currency and inputs. */
  countryId: CountryId;
  year: string;
  /** The report's population: a UK nation's households start there. */
  region?: string;
  baselinePolicyId: string;
  reformPolicyId: string;
  partPolicies: PartPolicies;
  tabVariables: string[] | null;
  /** On API v2, the dynamic both sides run with: the economy report's. */
  dynamicId?: string | null;
  /**
   * The household as saved on the report, or listed on its shared link.
   * One the report listed when the tab opened opens with its stored inputs
   * and its report's run, read rather than run again.
   */
  entry?: ReportHousehold;
  /** On API v2, how the owner's household is saved as it runs; absent, it is not saved to the report. */
  placeReport?: PlaceRequestedHouseholdReport;
  /**
   * Whether a household calculated here, and not saved to the report, is
   * saved to the reader's own account; not for a reader of a shared link.
   */
  saveToAccount: boolean;
  /**
   * The runs re-runs of the report moved its households to, saved or held
   * unsaved, by household report ID (ReportHouseholdsSource's `movedRuns`).
   */
  movedRuns?: ReportHouseholdsSource['movedRuns'];
  suggestedVariables: string[];
  onRemove: () => void;
}) {
  // The household as the builder edits it: every input the model takes,
  // per person and per household, as in the household builder.
  const metadata = useSelector((state: RootState) => state.metadata);
  const [household, setHousehold] = useState(
    () => initialHousehold ?? newV3Household(countryId, year, region)
  );
  // The household's variation run (Varying earnings, Marginal tax rates):
  // started in the background as soon as its calculation is under way (on
  // API v1 once the household is stored, on API v2 once its household
  // report is created), beside its own run, and held here, as the card stays mounted, so it
  // and its clock carry on while another household or tab is open. A new
  // household run starts a new one; the earlier one is let go.
  const [variationRun, setVariationRun] = useState<
    (HouseholdVariationSource & { startedAt: number }) | null
  >(null);
  const startVariation = useCallback(
    (householdId: string, payload: V1HouseholdCreateEnvelope, report?: V2HouseholdReportRun) =>
      setVariationRun((current) =>
        current?.householdId === householdId && current.report?.runId === report?.runId
          ? current
          : {
              countryId,
              year,
              householdId,
              baselinePolicyId,
              reformPolicyId,
              household: payload.data as unknown as HouseholdCalculationData,
              report,
              startedAt: Date.now(),
            }
      ),
    [countryId, year, baselinePolicyId, reformPolicyId]
  );
  // The run hook sends the household as every v3 household is sent, with
  // its UK claimant and partner roles (householdAsSent), and compares the
  // one on screen in that form, so the roles never make a result read as
  // out of date.
  const { requested, run, running, failed, error, result, request, retry, clearError, shows } =
    useRequestedHouseholdRun({
      tabVariables,
      year,
      baselinePolicyId,
      reformPolicyId,
      onCreated: startVariation,
      dynamicId,
      placeReport,
    });
  // The household the report listed when the tab opened, which opens with
  // its stored inputs. One saved here later keeps the inputs on screen.
  const [opening] = useState(entry);
  const [opened, setOpened] = useState(false);
  const storedEntry = useQuery({
    queryKey: v2StoredHouseholdKeys.byId(countryId, opening?.householdId ?? ''),
    queryFn: () => fetchV2Household(countryId, opening!.householdId),
    enabled: !!opening && !opened,
    staleTime: Infinity,
    retry: false,
  });
  const openingNow = !!opening && !opened && !storedEntry.isError;
  const openFailed = !!opening && !opened && storedEntry.isError;
  // Whether the household can run, as the household builder checks it.
  const validation = useMemo(
    () => HouseholdValidation.isReadyForSimulation(household, countryId, year, metadata),
    [household, countryId, year, metadata]
  );
  // Who a household is, with its earnings, so households that differ
  // only in income read apart.
  const summarize = useCallback(
    (described: Household) => {
      const earnings = householdEarnings(described, year);
      const who = describeHousehold(described, year, countryId, metadata?.variables);
      return earnings > 0 ? `${who} · ${money(earnings, countryId)} earnings` : who;
    },
    [year, countryId, metadata?.variables]
  );
  const summary = useMemo(() => summarize(household), [summarize, household]);
  // The household calculated, as its result names it.
  const requestedSummary = useMemo(
    () => (requested ? summarize(requested.household) : undefined),
    [summarize, requested]
  );
  // A result line's variable as the country model describes it, for its tip.
  const describeVariable = useCallback(
    (name: string) => getNormalizedVariableMetadata(metadata?.variables?.[name]).documentation,
    [metadata?.variables]
  );

  // The run on its way, for analytics: when it started and what it holds
  // (counts only). Cleared once its end is sent, so each run sends once.
  const pendingRun = useRef<{
    startedAt: number;
    peopleCount: number;
    nonDefaultInputs: number;
    sawRunning: boolean;
  } | null>(null);
  // When the run on screen started: its progress card mounts again each time
  // the household is opened, and its clock carries on from here, not from 0.
  const [runStartedAt, setRunStartedAt] = useState<number>();
  const startRun = () => {
    const startedAt = Date.now();
    setRunStartedAt(startedAt);
    pendingRun.current = {
      startedAt,
      peopleCount: household.personCount,
      nonDefaultInputs: nonDefaultInputCount(household, countryId, year, region),
      sawRunning: false,
    };
  };

  // Inputs until the household first runs; its results from then on, and
  // for a household the report lists.
  const [view, setView] = useState<'inputs' | 'results'>(entry ? 'results' : 'inputs');

  // Once its stored household is read, a listed household's inputs fill
  // the builder and its report's run is read.
  const storedData = storedEntry.data;
  useEffect(() => {
    if (!opening || opened || !storedData) {
      return;
    }
    setOpened(true);
    const loaded = householdFromV2Item(storedData);
    setHousehold(loaded);
    setRunStartedAt(Date.now());
    // A re-run of the report may have moved the link since the tab listed it.
    request(loaded, {
      reportId: opening.reportId,
      runId: movedRunOf(movedRuns, opening.reportId, opening.runId) ?? opening.runId,
      householdId: opening.householdId,
    });
  }, [opening, opened, storedData, request, movedRuns]);

  // The household report and run the card shows: its result's, its failed
  // run's, or the one it read.
  const failedReport =
    failed && run.error instanceof V2HouseholdReportFailedError ? run.error.report : undefined;
  const shownReport = failedReport
    ? {
        reportId: failedReport.id,
        runId: failedReport.run?.id ?? null,
        householdId: failedReport.household_id,
      }
    : run.data?.report
      ? { ...run.data.report, householdId: run.data.householdId }
      : requested?.existing;
  // A re-run of the report moved the household report's links from the run
  // the card shows to a new one: the card reads the new run, for the
  // household it calculated, and the builder keeps any change made since.
  // A card opening or running waits until it shows a run, and a run
  // already asked for is not asked for again, whatever run its answer names.
  const movedRunId = shownReport && movedRunOf(movedRuns, shownReport.reportId, shownReport.runId);
  useEffect(() => {
    if (
      !requested ||
      !shownReport ||
      !movedRunId ||
      requested.existing?.runId === movedRunId ||
      openingNow ||
      running
    ) {
      return;
    }
    setRunStartedAt(Date.now());
    request(requested.household, {
      reportId: shownReport.reportId,
      runId: movedRunId,
      householdId: shownReport.householdId,
    });
  }, [requested, shownReport, movedRunId, openingNow, running, request]);

  const calculate = () => {
    if (request(household)) {
      startRun();
    }
    setView('results');
  };

  // The run the v2 breakdowns read.
  const breakdowns = useMemo<HouseholdBreakdownSource | undefined>(
    () =>
      result
        ? {
            countryId,
            year,
            householdId: result.householdId,
            baselinePolicyId,
            reformPolicyId,
            baseline: result.baseline,
            reform: result.reform,
            gains: Math.round(result.netIncome.change) > 0,
            report: result.report,
          }
        : undefined,
    [result, countryId, year, baselinePolicyId, reformPolicyId]
  );
  const resultId = result?.householdId;
  const variationStartedAt =
    variationRun && variationRun.householdId === resultId ? variationRun.startedAt : undefined;
  // A result held from earlier (the same household asked for again) stored
  // nothing new: its variation starts when either output opens.
  const requestedPayload = requested?.payload;
  const resultReport = result?.report;
  const openVariation = useCallback(() => {
    if (resultId && requestedPayload) {
      startVariation(resultId, requestedPayload, resultReport);
    }
  }, [resultId, requestedPayload, resultReport, startVariation]);

  // A calculated household is saved to the user in the background; nothing
  // here shows it. Not one the owner saves on the report, which is saved
  // as it runs, nor one only read from the report, nor a shared link
  // reader's, which is calculated but not saved.
  useSaveCalculatedHousehold({
    countryId,
    household:
      result && requestedSummary && saveToAccount && !placeReport && !requested?.existing
        ? { id: result.householdId, name: requestedSummary }
        : undefined,
  });

  // A run's end, sent once: a failure only after the run was seen running
  // (an earlier failure's error can show for a moment on a retry); a
  // result already held (the same household asked for again) at once.
  const runData = run.data;
  const runError = run.error;
  useEffect(() => {
    const pending = pendingRun.current;
    if (!pending) {
      return;
    }
    if (running) {
      pending.sawRunning = true;
      return;
    }
    const failure = run.isError && pending.sawRunning;
    if (!failure && !(runData && !run.isError)) {
      return;
    }
    pendingRun.current = null;
    trackHouseholdCalculated({
      countryId,
      householdCount,
      peopleCount: pending.peopleCount,
      nonDefaultInputs: pending.nonDefaultInputs,
      durationMs: Date.now() - pending.startedAt,
      success: !failure,
      errorCategory: failure ? householdErrorCategory(runError) : undefined,
    });
  }, [running, runData, runError, run.isError, countryId, householdCount]);

  const tryAgain = () => {
    trackHouseholdCalculationRetried({ countryId });
    if (retry(household, validation.isValid)) {
      startRun();
    }
  };
  // The household on screen, or on its way, is the one in the builder.
  const sameAsShown = shows(household);
  // A result for inputs the reader has since changed.
  const stale = !!result && !sameAsShown;

  const state: HouseholdStatus['state'] =
    running || openingNow ? 'running' : failed || openFailed ? 'failed' : result ? 'done' : 'draft';
  const netIncome = result?.netIncome;
  useEffect(() => {
    onStatus(householdKey, {
      summary,
      state,
      stale,
      netIncome: netIncome && {
        baseline: netIncome.baseline,
        reform: netIncome.reform,
        change: netIncome.change,
      },
    });
  }, [onStatus, householdKey, summary, state, stale, netIncome]);

  // Nothing to run: the inputs are invalid, or already calculated.
  const blocked = !validation.isValid || sameAsShown;
  const calculateBar = (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: spacing.md,
      }}
    >
      {/* Marked unavailable, not disabled: a press on it blurs a field still
          being typed in, which commits the amount and can make the inputs
          new; a browser drops the click of a press that landed on a disabled
          button, so this one stays clickable and checks again on the click. */}
      <Button
        onClick={() => {
          if (!blocked) {
            calculate();
          }
        }}
        disabled={running}
        aria-disabled={blocked || undefined}
        className={blocked ? 'tw:cursor-not-allowed tw:opacity-50' : undefined}
      >
        {result ? 'Calculate again' : 'Calculate'}
      </Button>
      {!validation.isValid && validation.errors[0] ? (
        <span style={{ fontSize: typography.fontSize.sm, color: colors.error }}>
          {validation.errors[0].message}
        </span>
      ) : sameAsShown && !running ? (
        <span style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
          These inputs are calculated.{' '}
          <button
            type="button"
            onClick={() => setView('results')}
            className="tw:cursor-pointer tw:hover:underline"
            style={{
              padding: 0,
              border: 'none',
              background: 'none',
              font: 'inherit',
              color: colors.primary[700],
            }}
          >
            See the results
          </button>
        </span>
      ) : null}
    </div>
  );

  return (
    <section
      aria-label={label}
      hidden={!shown}
      style={{
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.container,
        background: colors.background.primary,
        minWidth: 0,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: spacing.sm,
          padding: `${spacing.sm} ${spacing.sm} ${spacing.sm} ${spacing.lg}`,
          borderBottom: `1px solid ${colors.border.light}`,
        }}
      >
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          <HouseholdNameInput name={label} householdKey={householdKey} onRename={onRename} />
        </div>
        <SegmentedControl
          value={view}
          onValueChange={(next) => setView(next as 'inputs' | 'results')}
          options={[
            { value: 'results', label: 'Results' },
            { value: 'inputs', label: 'Inputs' },
          ]}
        />
        <Button size="sm" variant="ghost" onClick={onRemove} aria-label={`Remove ${label}`}>
          <IconTrash size={14} aria-hidden />
          Remove
        </Button>
      </div>
      {shown && (
        <div style={{ padding: spacing.lg, minWidth: 0 }}>
          {view === 'inputs' ? (
            <Stack style={{ gap: spacing.lg, minWidth: 0 }}>
              <HouseholdBuilderPanel
                household={household}
                countryId={countryId}
                year={year}
                onChange={(next) => {
                  setHousehold(next);
                  clearError();
                }}
                disabled={running || openingNow}
                suggestedVariables={suggestedVariables}
                onVariablePickerOpen={(entity) => trackHouseholdPickerOpened({ countryId, entity })}
                onVariableAdd={({ source, entity }) =>
                  trackHouseholdVariableAdded({ countryId, source, entity })
                }
              />
              {calculateBar}
            </Stack>
          ) : (
            <Stack style={{ gap: spacing.lg, minWidth: 0 }}>
              {!requested && !opening && !failed && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: spacing.md,
                  }}
                >
                  <Text
                    style={{
                      margin: 0,
                      fontSize: typography.fontSize.sm,
                      color: colors.text.secondary,
                    }}
                  >
                    Describe this household, then calculate it to see its results.
                  </Text>
                  <Button size="sm" variant="outline" onClick={() => setView('inputs')}>
                    <IconPencil size={14} aria-hidden />
                    Go to inputs
                  </Button>
                </div>
              )}

              {(running || openingNow) && <HouseholdRunProgress startedAt={runStartedAt} />}

              {openFailed && (
                <HouseholdRunFailure
                  error={storedEntry.error}
                  onRetry={() => void storedEntry.refetch()}
                />
              )}

              {failed && <HouseholdRunFailure error={error} onRetry={tryAgain} />}

              {stale && (
                <div
                  role="status"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: spacing.md,
                    padding: `${spacing.sm} ${spacing.md}`,
                    borderRadius: spacing.radius.element,
                    background: colors.gray[50],
                    fontSize: typography.fontSize.sm,
                    color: colors.text.secondary,
                  }}
                >
                  The inputs changed after this result was calculated.
                  <Button size="sm" onClick={calculate} disabled={!validation.isValid}>
                    Calculate again
                  </Button>
                </div>
              )}

              {currentLawOnly && result && (
                <Text>
                  Annual net income under current law: {money(result.netIncome.baseline, countryId)}
                </Text>
              )}
              {!currentLawOnly && result && requestedSummary && (
                <HouseholdImpactResult
                  impact={explainHouseholdChanges(result, countryId, year, metadata, partPolicies)}
                  countryId={countryId}
                  describe={describeVariable}
                  summary={`${requestedSummary} · ${year}`}
                  breakdowns={breakdowns}
                  variationStartedAt={variationStartedAt}
                  onVariationOpen={openVariation}
                />
              )}
            </Stack>
          )}
        </div>
      )}
      {variationRun && !failed && <HouseholdVariationKeeper source={variationRun} />}
    </section>
  );
}
