import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import {
  IconArrowLeft,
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
import { fetchReportById } from '@/api/report';
import { fetchSimulationById } from '@/api/simulation';
import {
  fetchV2ReportSummary,
  simulationPolicyId,
  V2_CURRENT_LAW_POLICY_ID,
  v2ReportYear,
} from '@/api/v2Reports';
import BillFeedFilters from '@/components/flagship/bills/BillFeedFilters';
import BillStageBadge from '@/components/flagship/bills/BillStageBadge';
import DeleteReformDialog from '@/components/flagship/DeleteReformDialog';
import MissingParametersNotice from '@/components/flagship/MissingParametersNotice';
import MissingParametersTransferDialog from '@/components/flagship/MissingParametersTransferDialog';
import ProvisionList from '@/components/flagship/ProvisionList';
import { parameterBreadcrumb } from '@/components/flagship/ReformParameterTable';
import { LatestReportBadge } from '@/components/flagship/ReformReports';
import SavedDynamicsSection from '@/components/flagship/SavedDynamicsSection';
import SavedReformView from '@/components/flagship/SavedReformView';
import SavedReportTransferDialog from '@/components/flagship/SavedReportTransferDialog';
import {
  CARD_GRID_STYLE,
  CardGridSkeleton,
  EmptyState,
  ErrorState,
  SkeletonLine,
  SkeletonRegion,
} from '@/components/flagship/states';
import StatTile from '@/components/flagship/StatTile';
import TrackerHomeButton from '@/components/flagship/TrackerHomeButton';
import WorkspaceLayout from '@/components/flagship/WorkspaceLayout';
import { Button, Input, Stack, Text, Title } from '@/components/ui';
import { useAppLocation } from '@/contexts/LocationContext';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { billRegion } from '@/hooks/useBillEconomy';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useFlagshipReportStore, useReformStore, useV3SavedWork } from '@/hooks/useFlagshipStores';
import { useSavedReformTransfer } from '@/hooks/useMissingParameterTransfers';
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import { useTrackedBills } from '@/hooks/useTrackedBills';
import { v2ReportQueryKeys } from '@/hooks/useV2Reports';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useEnsureV3Parameters, useLoadV3Parameters } from '@/hooks/useV3Parameters';
import {
  loadProvisionsIntoDraft,
  provisionsToRun,
  reformToProvisions,
  renameDraftReform,
  type ProvisionDetails,
} from '@/libs/draftReform';
import { BillFilters, billPlace, filterBills, NO_BILL_FILTERS } from '@/libs/flagship/billFilters';
import {
  billAlreadyCurrentLaw,
  billReportProvisions,
  billScoresOtherThanWriteUp,
} from '@/libs/flagship/billProvisions';
import { dayLabel } from '@/libs/flagship/draftLabels';
import { latestMatchingReport } from '@/libs/flagship/latestReport';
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
import { dynamicsFromPolicy, provisionsFromPolicy } from '@/libs/flagship/reportProvenance';
import { savedReportReformParameters } from '@/libs/flagship/reportReformPolicy';
import { rerunSettings } from '@/libs/flagship/reportRerun';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';
import { clampStoreText } from '@/libs/flagship/storeText';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { reformParameterNames } from '@/libs/flagship/v3ParameterNames';
import { RootState } from '@/store';
import { Reform, ReformSource } from '@/types/ingredients/Reform';
import { formatBudgetaryImpact } from '@/utils/formatPowers';
import { currencySymbol } from '@/utils/formatters';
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
  border: `1px solid ${colors.border.light}`,
  borderRadius: spacing.radius.container,
  background: colors.background.primary,
  fontSize: typography.fontSize.sm,
  fontFamily: typography.fontFamily.primary,
  color: colors.text.secondary,
};

/** The year a saved reform's report runs: its first change, or this year once that is past. */
const reformRunYear = (reform: Reform) =>
  billRunYear(reform.parameters.map((parameter) => ({ intervals: parameter.values })));

function ReformNameEditor({
  heading,
  name,
  disabled,
  onRename,
}: {
  heading: ReactElement;
  name: string;
  disabled: boolean;
  onRename: (label: string) => void;
}) {
  const [value, setValue] = useState<string | null>(null);

  if (value !== null) {
    return (
      <Input
        autoFocus
        aria-label="Reform name"
        value={value}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => {
          setValue(null);
          const label = clampStoreText(value.trim());
          if (label && label !== name) {
            onRename(label);
          }
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) {
            return;
          }
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            setValue(null);
          }
        }}
      />
    );
  }

  return (
    <div className="tw:flex tw:items-center tw:gap-2">
      {heading}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Rename the reform"
        title="Rename the reform"
        disabled={disabled}
        onClick={() => setValue(name)}
      >
        <IconPencil aria-hidden="true" />
      </Button>
    </div>
  );
}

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
  const {
    bills,
    isConfigured: billsConfigured,
    isLoading: billsLoading,
    isError: billsError,
    retry: retryBills,
  } = useTrackedBills(countryId);

  const reformsKey = ['reforms', scope, countryId] as const;
  const {
    data: reforms,
    isPending,
    isError,
  } = useQuery({
    queryKey: reformsKey,
    queryFn: () => reformStore.findMine(countryId),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['reforms'] });

  const renameMutation = useMutation({
    mutationFn: ({ id, label }: { id: string; label: string; key: typeof reformsKey }) =>
      reformStore.update(id, { label }),
    onSuccess: (saved, { id, label, key }) => {
      queryClient.setQueryData<Reform[]>(key, (cached) =>
        cached?.map((reform) => (reform.id === id ? { ...reform, label } : reform))
      );
      renameDraftReform(id, saved.countryId, label);
      return invalidate();
    },
  });

  // This session's reports, by the saved reform each came from: a reform
  // is where its reports are found again.
  const { data: reports } = useQuery({
    queryKey: flagshipReportQueryKeys.mine(scope, countryId),
    queryFn: () => reportStore.findMine(countryId),
  });
  const reportsFor = (reformId: string | undefined) =>
    reformId ? (reports ?? []).filter((report) => report.reformId === reformId) : [];
  const latestReport = (reformId: string | undefined) => {
    const runs = reportsFor(reformId);
    return runs.length === 0 ? null : runs.reduce((a, b) => (a.createdAt > b.createdAt ? a : b));
  };
  const reportsLine = (reformId: string | undefined) => {
    const latest = latestReport(reformId);
    return latest
      ? `Last run ${dayLabel(new Date(latest.createdAt), countryId)}`
      : 'No reports yet';
  };

  const deleteMutation = useMutation({
    mutationFn: (reformId: string) => reformStore.delete(reformId),
    onSuccess: () => {
      setSelectedId(null);
      invalidate();
    },
  });

  const resolveBreadcrumb = (path: string, fallback?: string) =>
    parameterBreadcrumb(path, parameters, fallback);

  // Each with its dated values, read against the law in the bill's run year
  // — or, for a bill that is law already, the law the tracker compared it with.
  const billProvisions = (bill: TrackedBill) => {
    const year = billRunYear(bill.provisions);
    return billReportProvisions(bill.provisions, parameters, year, {
      priorLaw: billAlreadyCurrentLaw(bill.provisions, parameters, year),
    });
  };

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

  /**
   * The year a report scored. A record saved through the API keeps no year
   * (the report itself carries it), so it is read from the API's record,
   * as the report rows read it; unknown when that fails.
   */
  const reportYear = async (report: FlagshipReportRecord): Promise<string | undefined> => {
    if (report.year) {
      return report.year;
    }
    if (!report.apiReportId) {
      return undefined;
    }
    const apiReportId = report.apiReportId;
    try {
      const apiReport = await queryClient.fetchQuery({
        queryKey: flagshipReportQueryKeys.status(countryId, apiReportId),
        queryFn: () => fetchReportById(countryId, apiReportId),
        staleTime: 60_000,
      });
      return apiReport.year ?? undefined;
    } catch {
      return undefined;
    }
  };
  // The policy a report's baseline simulation ran: current law, or the
  // reform it was compared with, even when its record no longer names it.
  const reportBaselinePolicyId = async (
    report: FlagshipReportRecord
  ): Promise<string | undefined> => {
    const apiReportId = report.apiReportId;
    if (!apiReportId) {
      return undefined;
    }
    try {
      const apiReport = await queryClient.fetchQuery({
        queryKey: flagshipReportQueryKeys.status(countryId, apiReportId),
        queryFn: () => fetchReportById(countryId, apiReportId),
        staleTime: 60_000,
      });
      const simulation = await queryClient.fetchQuery({
        queryKey: flagshipReportQueryKeys.simulation(countryId, apiReport.simulation_1_id),
        queryFn: () => fetchSimulationById(countryId, apiReport.simulation_1_id),
        staleTime: Infinity,
      });
      return simulation.policy_id ? String(simulation.policy_id) : undefined;
    } catch {
      return undefined;
    }
  };

  /**
   * A v2 report's year, whether its baseline ran a policy (current law
   * runs none) and whether its sides ran with a dynamic, from its summary;
   * none is known when it cannot be read.
   */
  const v2ReportStanding = async (
    reportId: string
  ): Promise<{ year?: string; baselineRanReform?: boolean; ranWithDynamic?: boolean }> => {
    try {
      const summary = await queryClient.fetchQuery({
        queryKey: v2ReportQueryKeys.summary(countryId, reportId),
        queryFn: () => fetchV2ReportSummary(countryId, reportId),
        staleTime: 60_000,
      });
      return summary
        ? {
            year: v2ReportYear(summary) === undefined ? undefined : String(v2ReportYear(summary)),
            baselineRanReform:
              simulationPolicyId(summary.baseline_simulation) !== V2_CURRENT_LAW_POLICY_ID,
            ranWithDynamic: !!summary.reform_simulation?.dynamic_id,
          }
        : {};
    } catch {
      return {};
    }
  };

  // As on the bill's report: stored parameters that contradict the bill's
  // write-up (UT SB60's reform and baseline are swapped) would score
  // another change, so neither a report nor a draft starts from them.
  const billScoresOtherChange = (bill: TrackedBill) =>
    !billAlreadyCurrentLaw(bill.provisions, parameters, billRunYear(bill.provisions)) &&
    billScoresOtherThanWriteUp(bill.provisions, bill.changes);

  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (haystack: string) =>
    tokens.every((token) => haystack.toLowerCase().includes(token));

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

  const visibleReforms = (reforms ?? []).filter((reform) =>
    matches(reform.label || 'Untitled reform')
  );

  const selectedBill = selectedId ? bills.find((bill) => bill.id === selectedId) : null;
  const selectedReform = selectedId
    ? (reforms ?? []).find((reform) => reform.id === selectedId)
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
    // A failed delete or re-run belongs to the reform it was tried on.
    deleteMutation.reset();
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
    <button
      type="button"
      onClick={() => setSelectedId(null)}
      className="tw:max-sm:min-h-10"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: spacing.xs,
        border: 'none',
        background: 'none',
        padding: 0,
        cursor: 'pointer',
        fontSize: typography.fontSize.sm,
        fontFamily: typography.fontFamily.primary,
        color: colors.text.secondary,
        alignSelf: 'flex-start',
      }}
    >
      <IconArrowLeft size={14} />
      All reforms
    </button>
  );

  // ---- Detail: a tracked bill ----
  if (selectedBill) {
    const provisions = billProvisions(selectedBill);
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
          {provisions.length > 0 && parametersFailed ? (
            <ErrorState
              compact
              title="Could not load the parameters"
              onRetry={viewedParameters.retry}
            />
          ) : provisions.length > 0 && parametersWaiting ? (
            <SkeletonRegion label="Loading parameters">
              {provisions.map((provision) => (
                <div
                  key={provision.path}
                  style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: spacing.sm }}
                >
                  <SkeletonLine width="60%" />
                  <SkeletonLine width="40%" height={10} />
                </div>
              ))}
            </SkeletonRegion>
          ) : provisions.length > 0 ? (
            // A bill's value in today's law has passed, and was scored against the law
            // before it, so "current law" would mislead; the value reads alone.
            <ProvisionList provisions={provisions} sameValueNote="" />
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
                {runReport.isRunning ? 'Starting report…' : 'Run impact report'}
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

  // ---- Detail: one of your reforms (parameter changes are made in Build) ----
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
    const runProvisions = provisionsToRun(
      reformToProvisions(policyReform, provisionDetails),
      runYear,
      parameters,
      countryId
    );
    const runDynamics = provisionsToRun(
      reformToProvisions(
        { ...selectedReform, parameters: reformDynamicParameters },
        dynamicDetails
      ),
      runYear,
      modelAssumptions.catalog.parameters,
      countryId
    );
    const changesNothing = !selectedReform.parametersUnavailable && runProvisions.length === 0;
    // Its policy sets parameters the model no longer has: nothing may run it.
    const missingParameters = reformMissingParameters(policyReform);
    return (
      <WorkspaceLayout>
        <SavedReformView
          lead={backLink}
          name={reformName}
          wrapTitle={(heading) => (
            <ReformNameEditor
              key={`${scope}:${countryId}:${selectedReform.id}`}
              heading={heading}
              name={selectedReform.label ?? ''}
              disabled={renameMutation.isPending || deleteMutation.isPending}
              onRename={(label) =>
                renameMutation.mutate({ id: selectedReform.id!, label, key: reformsKey })
              }
            />
          )}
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
              {renameMutation.isError && renameMutation.variables?.id === selectedReform.id && (
                <Text
                  role="alert"
                  style={{ fontSize: typography.fontSize.sm, color: colors.error }}
                >
                  Could not rename the reform. Try again.
                </Text>
              )}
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
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: spacing.sm,
                }}
              >
                <Button
                  onClick={async () => {
                    // A report of these values already exists, done or still
                    // computing: open it at its link rather than starting the
                    // wait again. Each report's changes are its reform
                    // policy's, read from the API; one whose policy cannot be
                    // read does not match. A reform that sets dynamic
                    // parameters matches none, and no report that ran with
                    // a dynamic matches: the reform alone ran neither.
                    const reformReports =
                      runDynamics.length > 0
                        ? []
                        : await Promise.all(
                            reportsFor(selectedReform.id).map(async (report) => ({
                              ...report,
                              ...(readsV2Report(report)
                                ? await v2ReportStanding(report.reportId)
                                : {
                                    year: await reportYear(report),
                                    baselinePolicyId: await reportBaselinePolicyId(report),
                                  }),
                              reformParameters: await savedReportReformParameters(
                                queryClient,
                                countryId,
                                report,
                                metadataStore.getState().metadata.parameters
                              ).catch(() => undefined),
                            }))
                          );
                    const latest = latestMatchingReport(
                      policyReform,
                      reformReports,
                      runYear,
                      currentLawPolicyId
                    );
                    if (latest) {
                      nav.push(reportPath(countryId, latest));
                      return;
                    }
                    void runReport.run(
                      reformName,
                      SOURCE_LABELS[selectedReform.provenance.source],
                      runProvisions,
                      // Links the report record to the saved reform it came from.
                      selectedReform.id,
                      runYear,
                      runDynamics.length > 0 ? { dynamics: runDynamics } : undefined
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
                  title={
                    changesNothing
                      ? 'Adjust at least one value from current law to run the report'
                      : undefined
                  }
                >
                  <IconChartBar size={16} />
                  {runReport.isRunning ? 'Starting report…' : 'View full impact report'}
                </Button>
                <DeleteReformDialog
                  name={reformName}
                  reportCount={reportsFor(selectedReform.id).length}
                  disabled={deleteMutation.isPending || renameMutation.isPending}
                  onConfirm={() => deleteMutation.mutate(selectedReform.id!)}
                />
              </div>
              {changesNothing && (
                <Text
                  style={{
                    margin: 0,
                    fontSize: typography.fontSize.xs,
                    color: colors.text.tertiary,
                  }}
                >
                  Nothing in this reform differs from current law. Adjust at least one value to run
                  the report.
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
              {deleteMutation.isError && (
                <Text
                  role="alert"
                  style={{ fontSize: typography.fontSize.sm, color: colors.error }}
                >
                  Could not delete the reform. Try again.
                </Text>
              )}
            </>
          }
          reports={{
            countryId,
            reports: reportsFor(selectedReform.id),
            // Until the dynamics category loads, a report policy's dynamic
            // parameters would read as parameters the model lacks.
            rerunning: runReport.isRunning || rerunChecking || dynamicsLoading,
            reformName: (reformId) => {
              const reform = savedReform(reformId);
              return reform ? reform.label || 'Untitled reform' : undefined;
            },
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
              // The same report on today's model: its reform as it ran, its
              // year, population, budget window and comparison, linked to the
              // same saved reform.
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
              // law loaded above.
              const provisions = provisionsFromPolicy(
                { parameters: policyParameters },
                metadataStore.getState().metadata.parameters,
                String(year),
                countryId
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
                { ...runSettings, ...(dynamics.length > 0 && { dynamics }) }
              );
            },
          }}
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
    <WorkspaceLayout wide>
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

        {/* Search first, then the bill filters beside it. */}
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3">
          <div
            // On a phone the search fills the line.
            className="tw:max-sm:min-h-10 tw:max-sm:min-w-0 tw:max-sm:grow tw:max-sm:basis-[160px]"
            style={{ ...filterControl, width: 220 }}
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
          {tab === 'bills' && billsConfigured && bills.length > 0 && (
            <BillFeedFilters
              bills={bills}
              searched={searchedBills}
              value={billFilters}
              onChange={setBillFilters}
              controlStyle={filterControl}
            />
          )}
        </div>

        {tab === 'yours' && isPending && <CardGridSkeleton label="Loading your reforms" />}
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
        {/* Saved reforms a search hides are a different empty from none at all. */}
        {tab === 'yours' &&
          !isPending &&
          !isError &&
          visibleReforms.length === 0 &&
          ((reforms ?? []).length === 0 ? (
            <EmptyState
              icon={<IconScale size={22} />}
              title="No saved reforms yet."
              action={buildAction}
            />
          ) : (
            <EmptyState
              title="No reforms match."
              action={
                <Button size="sm" variant="outline" onClick={() => setQuery('')}>
                  Clear search
                </Button>
              }
            />
          ))}

        <div style={CARD_GRID_STYLE}>
          {tab === 'bills' &&
            pagedBills.map((bill) => (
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
          {tab === 'yours' &&
            visibleReforms.map((reform) => (
              <Card
                key={reform.id}
                eyebrow={
                  reform.parametersUnavailable
                    ? 'Changes could not be loaded'
                    : reformMissingParameters(reform).length > 0
                      ? 'Uses parameters the model no longer has'
                      : `${reform.parameters.length} provision${reform.parameters.length === 1 ? '' : 's'}`
                }
                badge={(() => {
                  const latest = latestReport(reform.id);
                  return latest?.apiReportId || (latest && readsV2Report(latest)) ? (
                    <LatestReportBadge countryId={countryId} report={latest} />
                  ) : undefined;
                })()}
                title={reform.label || 'Untitled reform'}
                body={reportsLine(reform.id)}
                onClick={() => openReform(reform)}
              />
            ))}
        </div>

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
