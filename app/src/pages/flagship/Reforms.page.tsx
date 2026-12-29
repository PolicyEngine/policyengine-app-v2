import { useEffect, useMemo, useRef, useState } from 'react';
import {
  IconChartBar,
  IconExternalLink,
  IconPencil,
  IconPlus,
  IconScale,
  IconSearch,
} from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector, useStore } from 'react-redux';
import { billRunYear, TrackedBill } from '@/api/billFeed';
import { readsV2Report, reportPath, type FlagshipReportRecord } from '@/api/flagshipReportStore';
import { runsCurrentLawAlone } from '@/api/v2Reports';
import { RenameIngredientModal } from '@/components/common/RenameIngredientModal';
import ArchiveConfirmationDialog from '@/components/flagship/ArchiveConfirmationDialog';
import BackToListLink from '@/components/flagship/BackToListLink';
import BillFeedFilters from '@/components/flagship/bills/BillFeedFilters';
import BillStageBadge from '@/components/flagship/bills/BillStageBadge';
import CurrentLawReportsView from '@/components/flagship/CurrentLawReportsView';
import MissingParametersNotice from '@/components/flagship/MissingParametersNotice';
import MissingParametersTransferDialog from '@/components/flagship/MissingParametersTransferDialog';
import PolicyValuesTable, { provisionsColumn } from '@/components/flagship/PolicyValuesTable';
import { CURRENT_LAW_LABEL } from '@/components/flagship/reform/BaselinePicker';
import { LatestReportBadge } from '@/components/flagship/ReformReports';
import ReformRunBox from '@/components/flagship/ReformRunBox';
import SavedDynamicsSection from '@/components/flagship/SavedDynamicsSection';
import SavedItemRow, {
  SavedItemList,
  SavedItemListSkeleton,
} from '@/components/flagship/SavedItemRow';
import SavedReformView from '@/components/flagship/SavedReformView';
import SavedReportTransferDialog from '@/components/flagship/SavedReportTransferDialog';
import {
  CARD_GRID_STYLE,
  CardGridSkeleton,
  EmptyState,
  ErrorState,
} from '@/components/flagship/states';
import StatTile from '@/components/flagship/StatTile';
import TrackerHomeButton from '@/components/flagship/TrackerHomeButton';
import WorkspaceLayout from '@/components/flagship/WorkspaceLayout';
import { Button, Stack, Text, Title } from '@/components/ui';
import { useAppLocation } from '@/contexts/LocationContext';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { useArchiveReport } from '@/hooks/useArchiveReport';
import { billRegion } from '@/hooks/useBillEconomy';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useFlagshipReportStore, useReformStore, useV3SavedWork } from '@/hooks/useFlagshipStores';
import { useSavedReformTransfer } from '@/hooks/useMissingParameterTransfers';
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import { useTrackedBills } from '@/hooks/useTrackedBills';
import { useV2LibraryRerun } from '@/hooks/useV2LibraryRerun';
import { useV2SavedReports } from '@/hooks/useV2Reports';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useEnsureV3Parameters, useLoadV3Parameters } from '@/hooks/useV3Parameters';
import { cn } from '@/lib/utils';
import {
  loadProvisionsIntoDraft,
  provisionsToRun,
  reformToProvisions,
  type ProvisionDetails,
} from '@/libs/draftReform';
import { BillFilters, billPlace, filterBills, NO_BILL_FILTERS } from '@/libs/flagship/billFilters';
import {
  billAlreadyCurrentLaw,
  billReportProvisions,
  billScoresOtherThanWriteUp,
} from '@/libs/flagship/billProvisions';
import { dayLabel } from '@/libs/flagship/draftLabels';
import {
  catalogMissingNamesForRoutes,
  mergedParameterPaths,
  pathsMissingFromModel,
  reformMissingParameters,
} from '@/libs/flagship/missingParameters';
import { parametersWithout } from '@/libs/flagship/missingParameterTransfer';
import {
  dynamicParameterName,
  isDynamicParameter,
  splitDynamicParameters,
} from '@/libs/flagship/modelAssumptionCatalog';
import { readV1Policy, reportMissingParameters } from '@/libs/flagship/policyChecks';
import { createReportLabel } from '@/libs/flagship/reportButtonLabels';
import { withReportGrowthSettings } from '@/libs/flagship/reportGrowthSettings';
import { dynamicsFromPolicy, provisionsFromPolicy } from '@/libs/flagship/reportProvenance';
import { savedReportReformParameters } from '@/libs/flagship/reportReformPolicy';
import { rerunSettings } from '@/libs/flagship/reportRerun';
import { flagshipReportQueryKeys, savedReportGrowthSettings } from '@/libs/flagship/runReport';
import { MAX_STORE_NAME_LENGTH } from '@/libs/flagship/storeText';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { reformParameterNames } from '@/libs/flagship/v3ParameterNames';
import { RootState } from '@/store';
import { Reform, ReformSource } from '@/types/ingredients/Reform';
import { formatBudgetaryImpact } from '@/utils/formatPowers';
import { currencySymbol } from '@/utils/formatters';
import { parameterBreadcrumb } from '@/utils/parameterLabels';
import { getCurrentValue } from '@/utils/parameterValues';

/** How a reform came about: the report's record keeps it; the page doesn't show it. */
const SOURCE_LABELS: Record<ReformSource, string> = {
  manual: 'Hand-built',
  chat: 'From a question',
  bill: 'From a bill',
  tool: 'From a tool',
};

type Tab = 'bills' | 'yours';

/** Bills render in pages of this size; scrolling near the end reveals the next page. */
const BILLS_PAGE_SIZE = 12;

/**
 * The list's filter controls — state and search — at one height and
 * border: the segmented controls' height (h-9), so a filter row lines up.
 */
const filterControl: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: spacing.xs,
  height: 36,
  padding: `0 ${spacing.md}`,
  // The colour is a class on each control, as an inline one would override its hover class.
  borderWidth: 1,
  borderStyle: 'solid',
  borderRadius: spacing.radius.container,
  background: colors.background.primary,
  fontSize: typography.fontSize.sm,
  fontFamily: typography.fontFamily.primary,
  color: colors.text.secondary,
};

/** The year a saved reform's report runs: its first change, or this year once that is past. */
const reformRunYear = (reform: Reform) =>
  billRunYear(reform.parameters.map((parameter) => ({ intervals: parameter.values })));

/** Small-caps muted eyebrow — the one structural label cards carry. */
function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <Text
      style={{
        fontSize: 11,
        textTransform: 'uppercase',
        letterSpacing: '0.08em',
        color: colors.text.secondary,
        fontWeight: typography.fontWeight.semibold,
      }}
    >
      {children}
    </Text>
  );
}

function clamp(lines: number): React.CSSProperties {
  return {
    display: '-webkit-box',
    WebkitLineClamp: lines,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
  };
}

function Card({
  eyebrow,
  badge,
  title,
  body,
  stats,
  linkUrl,
  onClick,
}: {
  eyebrow: string;
  /** Beside the eyebrow, e.g. a bill's stage. */
  badge?: React.ReactNode;
  title: string;
  body: string;
  stats?: React.ReactNode;
  linkUrl?: string;
  onClick: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick();
        }
      }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.xs,
        height: '100%',
        padding: spacing.lg,
        border: `1px solid ${colors.border.light}`,
        borderRadius: 12,
        background: colors.background.primary,
        cursor: 'pointer',
        textAlign: 'left',
        fontFamily: typography.fontFamily.primary,
        transition: 'border-color 120ms, box-shadow 120ms, transform 120ms',
        boxSizing: 'border-box',
      }}
      onMouseEnter={(event) => {
        event.currentTarget.style.borderColor = colors.primary[500];
        event.currentTarget.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.06)';
        event.currentTarget.style.transform = 'translateY(-1px)';
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.borderColor = colors.border.light;
        event.currentTarget.style.boxShadow = 'none';
        event.currentTarget.style.transform = 'none';
      }}
    >
      <Stack style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Eyebrow>{eyebrow}</Eyebrow>
        {badge}
        <div style={{ flex: 1 }} />
        {linkUrl && (
          <a
            href={linkUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="Bill text"
            onClick={(event) => event.stopPropagation()}
            // A fingertip wide on a phone, without moving the card's lines.
            className="tw:max-sm:-my-3 tw:max-sm:-mr-3 tw:max-sm:size-10 tw:max-sm:items-center tw:max-sm:justify-center"
            style={{ display: 'inline-flex', color: colors.text.secondary }}
          >
            <IconExternalLink size={13} />
          </a>
        )}
      </Stack>
      <Text
        style={{
          fontSize: typography.fontSize.base,
          fontWeight: typography.fontWeight.medium,
          color: colors.text.primary,
          lineHeight: 1.35,
          ...clamp(2),
        }}
      >
        {title}
      </Text>
      {body && (
        <Text
          style={{
            fontSize: typography.fontSize.sm,
            color: colors.text.secondary,
            lineHeight: 1.5,
            ...clamp(2),
          }}
        >
          {body}
        </Text>
      )}
      {stats && (
        <div
          style={{
            marginTop: 'auto',
            paddingTop: spacing.sm,
            borderTop: `1px solid ${colors.border.light}`,
            display: 'flex',
            gap: spacing.lg,
            flexWrap: 'wrap',
          }}
        >
          {stats}
        </div>
      )}
    </div>
  );
}

/** One headline number on a card: value in teal, quiet label after. */
function Stat({ value, label }: { value: string; label: string }) {
  return (
    <Text style={{ fontSize: typography.fontSize.sm, whiteSpace: 'nowrap' }}>
      <span style={{ color: colors.primary[700], fontWeight: typography.fontWeight.semibold }}>
        {value}
      </span>{' '}
      <span style={{ color: colors.text.secondary }}>{label}</span>
    </Text>
  );
}

/**
 * Reforms — everything reform-shaped in one calm surface. Two views:
 * Bills (federal and state bills analyzed with the PolicyEngine model,
 * live from the tracker) and Your library (saved reforms). Cards open a
 * focused detail; every detail ends in the same two verbs — view the
 * full impact report, or open as a draft.
 */
export default function ReformsPage() {
  const nav = useAppNavigate();
  const countryId = useCurrentCountry();
  const currency = currencySymbol(countryId);
  const queryClient = useQueryClient();
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const metadataStore = useStore<RootState>();
  const loadParameters = useLoadV3Parameters();
  // On the API v2 routes a reform saved in this browser before dynamics
  // had their own control, or a report's policy from then, can set
  // dynamic parameters: a run takes its policy's changes and passes those
  // apart. (On v1 the category is empty, so nothing is dynamic.)
  const modelAssumptions = useV3ModelAssumptions();
  const isDynamic = (path: string) => isDynamicParameter(modelAssumptions.catalog, path);
  const dynamicsLoading = modelAssumptions.status === 'loading';
  const currentLawPolicyId =
    Number(useSelector((state: RootState) => state.metadata.currentLawId)) || undefined;
  const appLocation = useAppLocation();
  const urlParams = useMemo(() => new URLSearchParams(appLocation.search), [appLocation.search]);

  // The bill tracker follows US bills only; elsewhere the library is all there is.
  const billsAvailable = countryId === 'us';
  const [chosenTab, setTab] = useState<Tab>(() =>
    urlParams.get('filter') === 'yours' ? 'yours' : 'bills'
  );
  const tab: Tab = billsAvailable ? chosenTab : 'yours';
  const [query, setQuery] = useState('');
  const [billFilters, setBillFilters] = useState<BillFilters>(NO_BILL_FILTERS);
  // Deep links (?bill=<id>) open straight into that bill's detail.
  const [selectedId, setSelectedId] = useState<string | null>(() => urlParams.get('bill'));
  // Your library's "Current law" is open. No reform has its place, so it is no reform's ID.
  const [currentLawOpen, setCurrentLawOpen] = useState(false);

  const runReport = useRunFlagshipReport();
  const reformStore = useReformStore();
  const { store: reportStore, isAccount } = useFlagshipReportStore();
  const { scope } = useV3SavedWork();
  // A re-run whose settings could not be read; the run's own errors are runReport's.
  const [rerunError, setRerunError] = useState<string | null>(null);
  // The parameters a report tried for Re-run uses that the model no longer has.
  const [rerunMissingParameters, setRerunMissingParameters] = useState<string[]>([]);
  // A Re-run is checking the report's policies: another click waits for it.
  const [rerunChecking, setRerunChecking] = useState(false);
  // API v2 is being asked to run a saved report again.
  const [rerunStarting, setRerunStarting] = useState(false);
  const rerunV2SavedReport = useV2LibraryRerun();
  const {
    bills,
    isConfigured: billsConfigured,
    isLoading: billsLoading,
    isError: billsError,
    retry: retryBills,
  } = useTrackedBills(countryId);

  const {
    data: reforms,
    isPending,
    isError,
  } = useQuery({
    queryKey: ['reforms', scope, countryId],
    queryFn: () => reformStore.findMine(countryId),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['reforms'] });

  // This session's reports, by the saved reform each came from: a reform
  // is where its reports are found again. An archived report is in no
  // list, and counts for nothing a reform's card says.
  const { data: reports } = useQuery({
    queryKey: flagshipReportQueryKeys.mine(scope, countryId),
    queryFn: () => reportStore.findMine(countryId),
  });
  const archive = useArchiveReport();
  const reportsFor = (reformId: string | undefined) =>
    reformId
      ? (reports ?? []).filter((report) => report.reformId === reformId && !report.archived)
      : [];
  // The reports that name no saved reform, which "Current law" lists: household
  // reports of current law alone, and reports whose saved reform was deleted.
  // A society-wide report of current law alone isn't offered yet, so it is left
  // out. Only its v2 report says it is one, so each is read (while Your library
  // is open), and "Current law" is listed once all are: its count never changes
  // on screen. One that couldn't be read, or that only API v1 holds, stays.
  const namingNoReform = (reports ?? []).filter((report) => !report.reformId && !report.archived);
  const v2Reports = useV2SavedReports(
    countryId,
    tab === 'yours' ? namingNoReform.filter((report) => readsV2Report(report)) : []
  );
  const reportsWithoutReform = namingNoReform.filter((report) => {
    const v2Report = readsV2Report(report) ? v2Reports.reportOf(report) : undefined;
    return !v2Report || v2Report.kind === 'household' || !runsCurrentLawAlone(v2Report);
  });
  const newestOf = (runs: FlagshipReportRecord[]) =>
    runs.length === 0 ? null : runs.reduce((a, b) => (a.createdAt > b.createdAt ? a : b));
  const newestWithoutReform = newestOf(reportsWithoutReform);
  const reportsLine = (latest: FlagshipReportRecord | null) =>
    latest ? `Last run ${dayLabel(new Date(latest.createdAt), countryId)}` : 'No reports yet';
  const latestReportBadge = (latest: FlagshipReportRecord | null) =>
    latest && (latest.apiReportId || readsV2Report(latest)) ? (
      <LatestReportBadge countryId={countryId} report={latest} />
    ) : undefined;

  // Archiving takes a reform out of every list, as if it had never been
  // saved; it changes no report.
  const archiveMutation = useMutation({
    mutationFn: (reformId: string) => reformStore.update(reformId, { archived: true }),
    onSuccess: (_reform, reformId) => {
      // The library drops it at once; the read after it brings the rest.
      queryClient.setQueryData<Reform[]>(['reforms', scope, countryId], (cached) =>
        cached?.map((reform) => (reform.id === reformId ? { ...reform, archived: true } : reform))
      );
      // Close its page, but not another reform's opened since.
      setSelectedId((current) => (current === reformId ? null : current));
      invalidate();
    },
  });
  // The reform the last archive was tried on, which a failure names.
  const [archivingReform, setArchivingReform] = useState<Reform | null>(null);
  const archiveReform = (reform: Reform) => {
    setArchivingReform(reform);
    archiveMutation.mutate(reform.id!);
  };

  // A saved reform is renamed from the library, in the dialog every saved item uses.
  const [renamingReform, setRenamingReform] = useState<Reform | null>(null);
  const renameMutation = useMutation({
    mutationFn: ({ reformId, label }: { reformId: string; label: string }) =>
      reformStore.update(reformId, { label }),
    onSuccess: (_result, { reformId }) => {
      // Another reform's rename may have opened since: it stays open.
      setRenamingReform((current) => (current?.id === reformId ? null : current));
      invalidate();
    },
  });
  const openRename = (reform: Reform) => {
    // An earlier rename's failure belongs to the reform it was tried on.
    renameMutation.reset();
    setRenamingReform(reform);
  };

  const resolveBreadcrumb = (path: string, fallback?: string) =>
    parameterBreadcrumb(path, parameters, fallback);

  /** Whether a bill is law already: its values are scored against the law before it. */
  const billIsLaw = (bill: TrackedBill) =>
    billAlreadyCurrentLaw(bill.provisions, parameters, billRunYear(bill.provisions));

  // Each with its dated values, read against the law in the bill's run year
  // — or, for a bill that is law already, the law the tracker compared it with.
  const billProvisions = (bill: TrackedBill) =>
    billReportProvisions(bill.provisions, parameters, billRunYear(bill.provisions), {
      priorLaw: billIsLaw(bill),
    });

  const provisionDetails: ProvisionDetails = (path) => ({
    breadcrumb: resolveBreadcrumb(path),
    unit: parameters?.[path]?.unit ?? null,
    baselineValue: getCurrentValue(parameters?.[path]?.values),
  });
  const dynamicDetails: ProvisionDetails = (path) => ({
    breadcrumb: dynamicParameterName(modelAssumptions.catalog, path),
    unit: modelAssumptions.catalog.parameters[path]?.unit ?? null,
    baselineValue: getCurrentValue(modelAssumptions.catalog.parameters[path]?.values),
  });

  /** A saved reform of this session's, by its ID. */
  const savedReform = (reformId: string) => reforms?.find((reform) => reform.id === reformId);
  /** A saved reform's name, for the reports compared with it. */
  const savedReformName = (reformId: string) => {
    const reform = savedReform(reformId);
    return reform ? reform.label || 'Untitled reform' : undefined;
  };

  // As on the bill's report: stored parameters that contradict the bill's
  // write-up (UT SB60's reform and baseline are swapped) would score
  // another change, so neither a report nor a draft starts from them.
  const billScoresOtherChange = (bill: TrackedBill) =>
    !billIsLaw(bill) && billScoresOtherThanWriteUp(bill.provisions, bill.changes);

  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (haystack: string) =>
    tokens.every((token) => haystack.toLowerCase().includes(token));

  const billMenusShown = tab === 'bills' && billsConfigured && bills.length > 0;
  const searchedBills = bills.filter((bill) =>
    // The place reads once, as the card names it: "Federal", "Utah".
    matches(`${bill.title} ${billPlace(bill)} ${bill.summary}`)
  );
  const visibleBills = filterBills(searchedBills, billFilters).sort((a, b) =>
    (b.date ?? '').localeCompare(a.date ?? '')
  );
  const clearBillFilters = () => {
    setBillFilters(NO_BILL_FILTERS);
    setQuery('');
  };

  // The live feed can carry hundreds of bills — render a page at a time
  // and reveal the next as the reader approaches the end of the grid.
  const [billsShown, setBillsShown] = useState(BILLS_PAGE_SIZE);
  useEffect(() => {
    setBillsShown(BILLS_PAGE_SIZE);
  }, [tab, query, billFilters, countryId]);
  const pagedBills = visibleBills.slice(0, billsShown);
  const hasMoreBills = visibleBills.length > billsShown;

  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setBillsShown((count) => count + BILLS_PAGE_SIZE);
        }
      },
      { rootMargin: '400px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMoreBills, billsShown]);

  // An archived reform is listed nowhere, and its address opens nothing.
  const listedReforms = (reforms ?? []).filter((reform) => !reform.archived);
  const visibleReforms = listedReforms.filter((reform) =>
    matches(reform.label || 'Untitled reform')
  );
  const currentLawListed = v2Reports.allRead && reportsWithoutReform.length > 0;
  const currentLawShown = currentLawListed && matches(CURRENT_LAW_LABEL);

  const selectedBill = selectedId ? bills.find((bill) => bill.id === selectedId) : null;
  const selectedReform = selectedId
    ? listedReforms.find((reform) => reform.id === selectedId)
    : null;
  // The detail's names and current law: on the v2 routes the store holds
  // only what has been loaded, so the reform's (or bill's) parameters load
  // together when it opens (see useEnsureV3Parameters).
  const viewedNames = useMemo(
    () => [
      ...(selectedReform ? reformParameterNames([selectedReform]) : []),
      ...(selectedBill ? selectedBill.provisions.map((provision) => provision.path) : []),
    ],
    [selectedReform, selectedBill]
  );
  const viewedParameters = useEnsureV3Parameters(viewedNames);
  // On the v2 routes a detail's actions wait for those parameters, and a
  // failed load says so, with a retry. On v1 they come with the whole
  // metadata, which the details never waited for or reported.
  const parametersWaiting = viewedParameters.waiting;
  const parametersFailed = V3_API_ROUTES === 'v2' && viewedParameters.status === 'error';

  // A saved reform whose policy sets parameters the model no longer has
  // offers to transfer the rest to a new policy as it opens, as the old
  // app's policy page did, until "Not now" puts it off for that reform.
  const reformTransfer = useSavedReformTransfer();
  const [reformTransferPutOffFor, setReformTransferPutOffFor] = useState<string | null>(null);
  // A saved report whose Re-run found such parameters offers the same.
  const [reportToTransfer, setReportToTransfer] = useState<{
    report: FlagshipReportRecord;
    missingParameters: string[];
    /** The parameters its reform policy changes, as the Re-run read them. */
    changedPaths: string[];
  } | null>(null);

  const openReform = (reform: Reform) => {
    // A failed archive or re-run belongs to the reform it was tried on. An
    // archive still running is kept, so that its outcome is still said.
    if (!archiveMutation.isPending) {
      archiveMutation.reset();
    }
    setRerunError(null);
    setRerunMissingParameters([]);
    // Opened again, a reform that cannot run offers its transfer again.
    reformTransfer.reset();
    setReformTransferPutOffFor(null);
    setReportToTransfer(null);
    setSelectedId(reform.id!);
  };

  const openBillAsDraft = (bill: TrackedBill) => {
    // The draft runs as the bill's report does: in its first year, on its state.
    loadProvisionsIntoDraft(countryId, billProvisions(bill), {
      label: bill.title,
      year: billRunYear(bill.provisions),
      region: bill.state ? billRegion(bill, countryId) : undefined,
      source: 'bill',
      sourceRef: bill.id,
    });
    // The draft is Build's page now, not a panel beside this one.
    nav.push(`/${countryId}/build`);
  };

  const billStats = (bill: TrackedBill): React.ReactNode => {
    const stats: React.ReactNode[] = [];
    const revenue = bill.impacts?.revenue;
    if (typeof revenue === 'number') {
      const { display, label } = formatBudgetaryImpact(revenue);
      stats.push(
        <Stat
          key="revenue"
          value={`${revenue < 0 ? '\u2212' : '+'}${currency}${display}${label ? ` ${label}` : ''}`}
          label="revenue"
        />
      );
    }
    const poverty = bill.impacts?.povertyPercentChange;
    if (typeof poverty === 'number') {
      stats.push(
        <Stat
          key="poverty"
          value={`${poverty > 0 ? '+' : '\u2212'}${Math.abs(poverty).toFixed(1)}%`}
          label="poverty"
        />
      );
    }
    return stats.length > 0 ? stats : undefined;
  };

  const backLink = (
    <BackToListLink
      onClick={() => {
        setSelectedId(null);
        setCurrentLawOpen(false);
      }}
    >
      All reforms
    </BackToListLink>
  );

  // ---- Detail: a tracked bill ----
  if (selectedBill) {
    const provisions = billProvisions(selectedBill);
    const selectedBillIsLaw = billIsLaw(selectedBill);
    const scoresOtherChange = billScoresOtherChange(selectedBill);
    const impact = selectedBill.impactData;
    const winners = impact?.winnersLosers;
    const betterOff = winners && ((winners.gainMore5Pct ?? 0) + (winners.gainLess5Pct ?? 0)) * 100;
    const worseOff = winners && ((winners.loseMore5Pct ?? 0) + (winners.loseLess5Pct ?? 0)) * 100;
    const poverty = impact?.poverty;
    const revenue = selectedBill.impacts?.revenue ?? impact?.budgetary?.stateRevenueImpact;
    const money = (value: number) => {
      const { display, label } = formatBudgetaryImpact(value);
      return `${value < 0 ? '−' : '+'}${currency}${display}${label ? ` ${label}` : ''}`;
    };
    const hasTiles =
      typeof revenue === 'number' ||
      (typeof poverty?.percentChange === 'number' && poverty.percentChange !== 0) ||
      (typeof betterOff === 'number' && betterOff > 0) ||
      (typeof worseOff === 'number' && worseOff > 0);
    return (
      <WorkspaceLayout>
        <Stack style={{ gap: spacing.lg }}>
          {backLink}
          <Title order={1} style={{ margin: 0 }}>
            {selectedBill.title}
          </Title>
          {selectedBill.summary && (
            <Text
              style={{
                fontSize: typography.fontSize.base,
                color: colors.text.secondary,
                lineHeight: 1.6,
              }}
            >
              {selectedBill.summary}
            </Text>
          )}
          {hasTiles && (
            <Stack style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' }}>
              {typeof revenue === 'number' && (
                <StatTile value={money(revenue)} label="revenue change" />
              )}
              {typeof poverty?.percentChange === 'number' && poverty.percentChange !== 0 && (
                <StatTile
                  value={`${poverty.percentChange > 0 ? '+' : '−'}${Math.abs(poverty.percentChange).toFixed(1)}%`}
                  label="poverty rate change"
                />
              )}
              {typeof betterOff === 'number' && betterOff > 0 && (
                <StatTile value={`${betterOff.toFixed(0)}%`} label="households better off" />
              )}
              {typeof worseOff === 'number' && worseOff > 0 && (
                <StatTile value={`${worseOff.toFixed(0)}%`} label="households worse off" />
              )}
            </Stack>
          )}
          {provisions.length > 0 ? (
            // A bill that is law already was scored against the law before it,
            // so its values read against that law, not today's.
            <PolicyValuesTable
              columns={[provisionsColumn(provisions, 'After')]}
              recorded={provisions}
              priorLawBaseline={selectedBillIsLaw}
              currentLawHeading={selectedBillIsLaw ? 'Before the bill' : undefined}
              status={parametersFailed ? 'error' : parametersWaiting ? 'loading' : 'ready'}
              onRetry={viewedParameters.retry}
            />
          ) : (
            <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
              Parameter mapping for this bill hasn't been published yet — report and draft actions
              unlock when it lands.
            </Text>
          )}
          {scoresOtherChange && (
            <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
              The model parameters the legislative tracker stored for this bill do not match its
              write-up of the changes, so a report or draft from them would score a different
              change.
            </Text>
          )}
          <Stack
            style={{
              flexDirection: 'row',
              gap: spacing.sm,
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            {selectedBill.impactData ? (
              <Button onClick={() => nav.push(`/${countryId}/report/bill/${selectedBill.id}`)}>
                <IconChartBar size={16} />
                View impact report
              </Button>
            ) : (
              <Button
                onClick={() =>
                  // The title says which bill; no place-and-status line under it.
                  runReport.run(
                    selectedBill.title,
                    '',
                    provisions,
                    null,
                    billRunYear(selectedBill.provisions),
                    // A state bill runs on its state, as its own report does.
                    { region: billRegion(selectedBill, countryId) }
                  )
                }
                disabled={
                  runReport.isRunning ||
                  provisions.length === 0 ||
                  scoresOtherChange ||
                  parametersWaiting ||
                  parametersFailed
                }
              >
                <IconChartBar size={16} />
                {createReportLabel(runReport.isRunning)}
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => openBillAsDraft(selectedBill)}
              disabled={
                provisions.length === 0 ||
                scoresOtherChange ||
                parametersWaiting ||
                parametersFailed
              }
            >
              <IconPencil size={16} />
              Open as draft reform
            </Button>
            {selectedBill.legiscanUrl && (
              <a
                href={selectedBill.legiscanUrl}
                target="_blank"
                rel="noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: typography.fontSize.sm,
                  color: colors.text.secondary,
                  fontFamily: typography.fontFamily.primary,
                }}
              >
                LegiScan
                <IconExternalLink size={13} />
              </a>
            )}
            {runReport.error && (
              <Text style={{ fontSize: typography.fontSize.xs, color: colors.error }}>
                {runReport.error}
              </Text>
            )}
          </Stack>
        </Stack>
      </WorkspaceLayout>
    );
  }

  // ---- Detail: one of your reforms (read only: changes are made in Build) ----
  if (selectedReform) {
    const reformName = selectedReform.label || 'Untitled reform';
    // The store starts with no parameters; names and current law need them.
    const metadataReady = viewedParameters.status === 'ready';
    // The reform's policy: a reform saved in this browser before dynamics
    // had their own control can set dynamic parameters, which the report
    // runs apart from its policy, and which no policy model lists.
    const { policy: reformPolicyParameters, dynamics: reformDynamicParameters } =
      splitDynamicParameters(modelAssumptions.catalog, selectedReform.parameters);
    const policyReform: Reform = {
      ...selectedReform,
      parameters: reformPolicyParameters,
      missingParameters: selectedReform.missingParameters?.filter((path) => !isDynamic(path)),
    };
    // What the report would run, as Build runs it (dated changes
    // included); a reform that changes nothing has no report to run.
    // Run in the reform's own year: its first change, or this year once that is past.
    const runYear = reformRunYear(policyReform);
    // Its changes and dynamics as they stand in a year the report simulates.
    const reformProvisionsIn = (year: number) => ({
      provisions: provisionsToRun(
        reformToProvisions(policyReform, provisionDetails),
        year,
        parameters,
        countryId
      ),
      dynamics: provisionsToRun(
        reformToProvisions(
          { ...selectedReform, parameters: reformDynamicParameters },
          dynamicDetails
        ),
        year,
        modelAssumptions.catalog.parameters,
        countryId
      ),
    });
    const { provisions: runProvisions } = reformProvisionsIn(runYear);
    const changesNothing = !selectedReform.parametersUnavailable && runProvisions.length === 0;
    // A reform with a report opens it from its Reports list, so it offers no run of its own.
    const hasReports = reportsFor(selectedReform.id).length > 0;
    // Its policy sets parameters the model no longer has: nothing may run it.
    const missingParameters = reformMissingParameters(policyReform);
    return (
      <WorkspaceLayout>
        <SavedReformView
          lead={backLink}
          name={reformName}
          savedAt={selectedReform.createdAt}
          subject="This reform"
          reformHeading="Your reform"
          changes={{
            read: true,
            parameters: selectedReform.parameters,
            missingParameters,
            unavailable: selectedReform.parametersUnavailable,
            metadataReady,
            metadataFailed: parametersFailed,
            onRetryMetadata: viewedParameters.retry,
          }}
          notes={
            <>
              <MissingParametersTransferDialog
                open={missingParameters.length > 0 && reformTransferPutOffFor !== selectedReform.id}
                onOpenChange={(open) => !open && setReformTransferPutOffFor(selectedReform.id!)}
                subject="reform"
                parameterPaths={missingParameters}
                transferLabel="Transfer to a new policy"
                transferNote="Transferring saves the reform’s other changes as a new policy. It keeps its name and baseline, and the reports already run from it keep their results."
                nothingLeft={
                  parametersWithout(selectedReform.parameters, missingParameters).length === 0
                }
                transferring={reformTransfer.isPending}
                error={reformTransfer.error?.message ?? null}
                onTransfer={() => reformTransfer.mutate(selectedReform)}
              />
              {selectedReform.parametersUnavailable && (
                <Stack role="alert" style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
                  <Text style={{ fontSize: typography.fontSize.sm, color: colors.error }}>
                    This reform's changes could not be loaded, so it cannot be run right now.
                    Nothing about it has changed.
                  </Text>
                  <Button variant="outline" onClick={invalidate}>
                    Try again
                  </Button>
                </Stack>
              )}
            </>
          }
          actions={
            <>
              {/* A reform with a report opens it from its Reports list, so it offers no run of its own. */}
              {!hasReports && (
                <ReformRunBox
                  // Each reform's run starts from its own year.
                  key={selectedReform.id}
                  countryId={countryId}
                  initialYear={runYear}
                  running={runReport.isRunning}
                  onRun={({ year, windowYears, region }) => {
                    // Described as they stand in the year the report simulates.
                    const { provisions, dynamics } = reformProvisionsIn(year);
                    void runReport.run(
                      reformName,
                      SOURCE_LABELS[selectedReform.provenance.source],
                      provisions,
                      // Links the report record to the saved reform it came from.
                      selectedReform.id,
                      year,
                      {
                        region: region || undefined,
                        windowYears: windowYears > 1 ? windowYears : undefined,
                        ...(dynamics.length > 0 ? { dynamics } : {}),
                      }
                    );
                  }}
                  disabled={
                    runReport.isRunning ||
                    // Which of its changes are dynamic parameters is not known yet.
                    dynamicsLoading ||
                    selectedReform.parametersUnavailable ||
                    missingParameters.length > 0 ||
                    changesNothing ||
                    parametersWaiting ||
                    parametersFailed
                  }
                  disabledReason={
                    changesNothing
                      ? 'Adjust at least one value from current law to create a report'
                      : undefined
                  }
                />
              )}
              {changesNothing && !hasReports && (
                <Text
                  style={{
                    margin: 0,
                    fontSize: typography.fontSize.xs,
                    color: colors.text.tertiary,
                  }}
                >
                  Nothing in this reform differs from current law. Adjust at least one value to
                  create a report.
                </Text>
              )}
              {rerunMissingParameters.length > 0 && (
                <MissingParametersNotice
                  subject="This report"
                  parameterPaths={rerunMissingParameters}
                />
              )}
              {reportToTransfer && (
                <SavedReportTransferDialog
                  // A report opened for transfer starts with no earlier transfer's error.
                  key={reportToTransfer.report.id}
                  open
                  onOpenChange={(open) => !open && setReportToTransfer(null)}
                  report={reportToTransfer.report}
                  missingParameters={reportToTransfer.missingParameters}
                  changedPaths={reportToTransfer.changedPaths}
                  keepsLink={isAccount}
                  findReform={savedReform}
                  title={reportToTransfer.report.title || selectedReform.label || 'Untitled reform'}
                  sourceNote={
                    reportToTransfer.report.sourceNote ||
                    SOURCE_LABELS[selectedReform.provenance.source]
                  }
                  onTransferred={() => {
                    setReportToTransfer(null);
                    // The new run sets none of them, so the notice goes with the dialog.
                    setRerunMissingParameters([]);
                  }}
                />
              )}
              {(runReport.error || rerunError) && (
                <Text
                  role="alert"
                  style={{ fontSize: typography.fontSize.sm, color: colors.error }}
                >
                  {runReport.error || rerunError}
                </Text>
              )}
            </>
          }
          // Archive last, at the left, under the reports.
          footer={
            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}>
              <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                <ArchiveConfirmationDialog
                  ingredient="reform"
                  triggerLabel="Archive this reform"
                  disabled={archiveMutation.isPending}
                  onConfirm={() => archiveReform(selectedReform)}
                />
              </div>
              {archiveMutation.isError && archivingReform && (
                <Text
                  role="alert"
                  style={{ fontSize: typography.fontSize.sm, color: colors.error }}
                >
                  {archivingReform.id === selectedReform.id
                    ? 'Could not archive the reform. Try again.'
                    : `“${archivingReform.label || 'Untitled reform'}” could not be archived. Try again.`}
                </Text>
              )}
            </div>
          }
          reports={{
            countryId,
            reports: reportsFor(selectedReform.id),
            // Until the dynamics category loads, a report policy's dynamic
            // parameters would read as parameters the model lacks.
            rerunning: runReport.isRunning || rerunChecking || rerunStarting || dynamicsLoading,
            reformName: savedReformName,
            archive,
            onRerun: async (report) => {
              setRerunError(null);
              setRerunMissingParameters([]);
              // Its own policies, as it ran them: a re-run runs the same
              // changes against the same baseline, whatever the saved reforms
              // say now. An API check that cannot be made leaves the re-run to
              // the parameter list's check of those changes below.
              setRerunChecking(true);
              // The changes it ran are its reform policy's: no saved report
              // keeps a copy of them. Dynamic parameters a policy from before
              // they had their own control sets run apart from it.
              const reformParameters = await savedReportReformParameters(
                queryClient,
                countryId,
                report,
                metadataStore.getState().metadata.parameters
              ).catch(() => null);
              if (!reformParameters) {
                setRerunChecking(false);
                setRerunError('Could not re-run the report. Try again.');
                return;
              }
              const { policy: policyParameters, dynamics: dynamicParameters } =
                splitDynamicParameters(modelAssumptions.catalog, reformParameters);
              const changedPaths = policyParameters.map((parameter) => parameter.name);
              // On the v2 routes the parameter list holds only what has
              // loaded, so the changes' own parameters load first: a name the
              // catalog lacks is then known. A load that fails leaves them
              // unjudged, as an API check that cannot be made does.
              const changesLoaded = Promise.resolve(loadParameters(changedPaths)).catch(
                () => undefined
              );
              // A v2 report's record names no v1 report: its check is the fallback below.
              const reportedMissing = await (
                report.apiReportId
                  ? reportMissingParameters(
                      countryId,
                      report.apiReportId,
                      (policyCountryId, policyId) =>
                        readV1Policy(queryClient, policyCountryId, policyId)
                    )
                  : Promise.reject(new Error('The report names no v1 report'))
              )
                // Without the report, the re-run compares with the saved
                // comparison reform's own policy (see rerunSettings): check
                // that. The saved reform the report came from may have been
                // edited since it ran, so only its parameters the report
                // changes count.
                .catch(() =>
                  mergedParameterPaths(
                    report.baselineReformId
                      ? reformMissingParameters(savedReform(report.baselineReformId))
                      : [],
                    report.reformId
                      ? reformMissingParameters(savedReform(report.reformId)).filter((path) =>
                          changedPaths.includes(path)
                        )
                      : []
                  )
                )
                .then(async (missingFromPolicies) => {
                  await changesLoaded;
                  return missingFromPolicies;
                })
                .finally(() => setRerunChecking(false));
              // It runs the changes the report keeps: one to a parameter the
              // model no longer lists stops it too, whatever the API could say.
              // Read from the store as it is now, after the load above.
              const metadata = metadataStore.getState().metadata;
              const missing = mergedParameterPaths(
                reportedMissing,
                pathsMissingFromModel(
                  changedPaths,
                  metadata.parameters,
                  catalogMissingNamesForRoutes(metadata.v2MissingParameterNames)
                )
              );
              if (missing.length > 0) {
                setRerunMissingParameters(missing);
                // Only a saved item that names a v1 report has one to transfer;
                // a report run on the v2 routes shows the notice alone.
                if (!readsV2Report(report)) {
                  setReportToTransfer({ report, missingParameters: missing, changedPaths });
                }
                return;
              }
              // The same report again: its page follows the new run.
              if (readsV2Report(report)) {
                setRerunStarting(true);
                try {
                  await rerunV2SavedReport(report);
                  nav.push(reportPath(countryId, report));
                } catch {
                  setRerunError('Could not re-run the report. Try again.');
                } finally {
                  setRerunStarting(false);
                }
                return;
              }
              // A saved report that names only a v1 report, on today's model:
              // its reform as it ran, its year, population, budget window and
              // comparison. The new run takes its place in the saved report,
              // which keeps its link.
              const settings = await rerunSettings(countryId, report, {
                savedReform,
                currentLawPolicyId,
              }).catch(() => null);
              if (!settings) {
                setRerunError('Could not re-run the report. Try again.');
                return;
              }
              const { year, ...runSettings } = settings;
              // Described in the year it runs, against the names and current
              // law loaded above, each indexed change with the growth settings
              // the saved report keeps, so the report still keeps them.
              const provisions = withReportGrowthSettings(
                provisionsFromPolicy(
                  { parameters: policyParameters },
                  metadataStore.getState().metadata.parameters,
                  String(year),
                  countryId
                ),
                savedReportGrowthSettings(report)
              );
              const dynamics = dynamicsFromPolicy(
                dynamicParameters,
                modelAssumptions.catalog,
                String(year),
                countryId
              );
              await runReport.run(
                report.title || selectedReform.label || 'Untitled reform',
                report.sourceNote || SOURCE_LABELS[selectedReform.provenance.source],
                provisions,
                report.reformId ?? selectedReform.id,
                year,
                {
                  ...runSettings,
                  ...(dynamics.length > 0 && { dynamics }),
                  savedReportId: report.id,
                }
              );
            },
          }}
        />
      </WorkspaceLayout>
    );
  }

  // ---- Detail: the reports that name no saved reform ----
  if (currentLawOpen) {
    return (
      <WorkspaceLayout>
        <CurrentLawReportsView
          lead={backLink}
          countryId={countryId}
          reports={reportsWithoutReform}
          reformName={savedReformName}
          archive={archive}
        />
      </WorkspaceLayout>
    );
  }

  // ---- The browsing surface ----
  const buildAction = (
    <Button size="sm" onClick={() => nav.push(`/${countryId}/build`)}>
      Build a reform
    </Button>
  );
  return (
    <WorkspaceLayout>
      <Stack style={{ gap: spacing.lg }}>
        <Stack
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: spacing.md,
            // On a narrow screen the actions move under the title.
            flexWrap: 'wrap',
          }}
        >
          <Title order={1} style={{ margin: 0 }}>
            Reforms
          </Title>
          <Stack style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            {countryId === 'us' && <TrackerHomeButton />}
            <Button onClick={() => nav.push(`/${countryId}/build`)}>
              New reform
              <IconPlus size={16} />
            </Button>
          </Stack>
        </Stack>

        <Stack
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, alignItems: 'center' }}
        >
          {(
            [
              ...(billsAvailable ? [{ id: 'bills', label: 'Tracked bills' } as const] : []),
              { id: 'yours', label: 'Your library' },
            ] as const
          ).map((option) => {
            const active = tab === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => {
                  setTab(option.id);
                  setSelectedId(null);
                }}
                aria-pressed={active}
                className="tw:max-sm:min-h-10"
                style={{
                  border: 'none',
                  background: 'none',
                  padding: `0 0 ${spacing.xs}`,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  fontSize: typography.fontSize.base,
                  fontFamily: typography.fontFamily.primary,
                  fontWeight: active
                    ? typography.fontWeight.semibold
                    : typography.fontWeight.normal,
                  color: active ? colors.text.primary : colors.text.secondary,
                  borderBottom: `2px solid ${active ? colors.primary[500] : 'transparent'}`,
                }}
              >
                {option.label}
              </button>
            );
          })}
        </Stack>

        {/* Search first, then the bill filters beside it, on the cards'
            columns: the filters take the last card's column wherever two
            cards fit side by side (612px holds two 300px cards and their
            gap), and a row of their own where one does. The search takes
            the one column left of two, and two from three (924px) on, as
            it does without the filters. */}
        <div className="tw:@container">
          <div style={{ ...CARD_GRID_STYLE, alignItems: 'start' }}>
            <div
              className={cn(
                'tw:min-w-0 tw:border-border-light tw:max-sm:min-h-10',
                billMenusShown ? 'tw:@min-[924px]:col-span-2' : 'tw:@min-[612px]:col-span-2'
              )}
              style={filterControl}
            >
              <IconSearch size={14} color={colors.text.secondary} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search"
                aria-label="Search reforms"
                // 16px on a phone, so the browser does not zoom in to type.
                className="tw:max-sm:-my-px tw:max-sm:h-10 tw:max-sm:text-base!"
                style={{
                  flex: 1,
                  minWidth: 0,
                  border: 'none',
                  outline: 'none',
                  fontSize: typography.fontSize.sm,
                  fontFamily: typography.fontFamily.primary,
                  background: 'transparent',
                }}
              />
            </div>
            {billMenusShown && (
              <div className="tw:col-span-full tw:@min-[612px]:col-[-2/-1]">
                <BillFeedFilters
                  bills={bills}
                  searched={searchedBills}
                  value={billFilters}
                  onChange={setBillFilters}
                  controlStyle={filterControl}
                />
              </div>
            )}
          </div>
        </div>

        {tab === 'yours' && isPending && <SavedItemListSkeleton label="Loading your reforms" />}
        {tab === 'yours' && isError && (
          <ErrorState title="Could not load your reforms" onRetry={invalidate} />
        )}

        {tab === 'bills' && billsLoading && <CardGridSkeleton label="Loading bills" withStats />}
        {tab === 'bills' && billsError && (
          <ErrorState title="Could not load the bill feed" onRetry={retryBills} />
        )}
        {tab === 'bills' && !billsLoading && !billsError && !billsConfigured && (
          <EmptyState
            icon={<IconScale size={22} />}
            title="The bill feed is not configured here."
            action={buildAction}
          />
        )}
        {tab === 'bills' && !billsLoading && !billsError && billsConfigured && (
          <>
            {bills.length === 0 && (
              <EmptyState
                icon={<IconScale size={22} />}
                title="No analyzed bills yet."
                action={buildAction}
              />
            )}
            {bills.length > 0 && visibleBills.length === 0 && (
              <EmptyState
                title="No bills match."
                action={
                  <Button size="sm" variant="outline" onClick={clearBillFilters}>
                    Clear filters
                  </Button>
                }
              />
            )}
          </>
        )}
        {tab === 'bills' && (
          <div style={CARD_GRID_STYLE}>
            {pagedBills.map((bill) => (
              <Card
                key={bill.id}
                eyebrow={billPlace(bill)}
                badge={<BillStageBadge status={bill.status} />}
                title={bill.title}
                body={bill.summary}
                linkUrl={bill.legiscanUrl}
                stats={billStats(bill)}
                // Scored bills go straight to their report — the detail
                // view is the launchpad for bills without one yet.
                onClick={() =>
                  bill.impactData
                    ? nav.push(`/${countryId}/report/bill/${bill.id}`)
                    : setSelectedId(bill.id)
                }
              />
            ))}
          </div>
        )}
        {tab === 'yours' && !isPending && (currentLawShown || visibleReforms.length > 0) && (
          <SavedItemList
            removalFailure={
              archiveMutation.isError && archivingReform
                ? { kind: 'archive', name: archivingReform.label || 'Untitled reform' }
                : null
            }
          >
            {currentLawShown && (
              <SavedItemRow
                name={CURRENT_LAW_LABEL}
                description={`No reform · ${reportsWithoutReform.length} ${reportsWithoutReform.length === 1 ? 'report' : 'reports'} · ${reportsLine(newestWithoutReform)}`}
                badge={latestReportBadge(newestWithoutReform)}
                onOpen={() => setCurrentLawOpen(true)}
              />
            )}
            {visibleReforms.map((reform) => {
              const latest = newestOf(reportsFor(reform.id));
              return (
                <SavedItemRow
                  key={reform.id}
                  name={reform.label || 'Untitled reform'}
                  description={
                    <>
                      <span>
                        {reform.parametersUnavailable
                          ? 'Changes could not be loaded'
                          : reformMissingParameters(reform).length > 0
                            ? 'Uses parameters the model no longer has'
                            : `${reform.parameters.length} provision${reform.parameters.length === 1 ? '' : 's'}`}
                      </span>
                      {' · '}
                      <span>{reportsLine(latest)}</span>
                    </>
                  }
                  badge={latestReportBadge(latest)}
                  onOpen={() => openReform(reform)}
                  onRename={() => openRename(reform)}
                  removal={{
                    kind: 'archive',
                    ingredient: 'reform',
                    onConfirm: () => archiveReform(reform),
                  }}
                  busy={archiveMutation.isPending}
                />
              );
            })}
          </SavedItemList>
        )}
        {/* Saved reforms a search hides are a different empty from none at all.
            "Current law" is no saved reform, so without one the message stays
            under it. */}
        {tab === 'yours' &&
          !isPending &&
          !isError &&
          visibleReforms.length === 0 &&
          (listedReforms.length === 0 && currentLawShown === currentLawListed ? (
            <EmptyState
              icon={<IconScale size={22} />}
              title="No saved reforms yet."
              action={buildAction}
            />
          ) : (
            !currentLawShown && (
              <EmptyState
                title="No reforms match."
                action={
                  <Button size="sm" variant="outline" onClick={() => setQuery('')}>
                    Clear search
                  </Button>
                }
              />
            )
          ))}
        <RenameIngredientModal
          opened={!!renamingReform}
          onClose={() => setRenamingReform(null)}
          currentLabel={renamingReform?.label ?? ''}
          ingredientType="reform"
          maxLength={MAX_STORE_NAME_LENGTH}
          isLoading={renameMutation.isPending}
          submissionError={renameMutation.error?.message ?? null}
          onRename={(label) => {
            if (renamingReform?.id) {
              renameMutation.mutate({ reformId: renamingReform.id, label });
            }
          }}
        />

        {/* Dynamics exist only on API v2, so only there does the library list saved ones. */}
        {tab === 'yours' && V3_API_ROUTES === 'v2' && <SavedDynamicsSection query={query} />}

        {tab === 'bills' && hasMoreBills && (
          <div
            ref={loadMoreRef}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: spacing.sm,
              padding: spacing.md,
            }}
          >
            <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
              Showing {pagedBills.length} of {visibleBills.length} bills
            </Text>
            <Button
              variant="outline"
              onClick={() => setBillsShown((count) => count + BILLS_PAGE_SIZE)}
            >
              Show more
            </Button>
          </div>
        )}
      </Stack>
    </WorkspaceLayout>
  );
}
