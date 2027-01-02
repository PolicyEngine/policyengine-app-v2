import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { hasUKLocalAreaImpacts } from '@/adapters/societyWideOutputNormalizer';
import { outputServesLocalAreaBreakdowns } from '@/adapters/ukLocalAreaBreakdownAdapter';
import type { BillChange, BillHouseholdExamples, HouseholdExample } from '@/api/billFeed';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import type { CalibrationPin } from '@/components/flagship/CalibrationMatches';
import PolicyValuesTable, { provisionsColumn } from '@/components/flagship/PolicyValuesTable';
import BudgetWindowCard from '@/components/flagship/report/BudgetWindowCard';
import BudgetWindowSummary from '@/components/flagship/report/BudgetWindowSummary';
import CongressionalDistrictSection from '@/components/flagship/report/CongressionalDistrictSection';
import CurrentLawOverview from '@/components/flagship/report/CurrentLawOverview';
import DistrictImpactCard from '@/components/flagship/report/DistrictImpactCard';
import EconomicImpactCharts from '@/components/flagship/report/EconomicImpactCharts';
import HouseholdExamples from '@/components/flagship/report/household/HouseholdExamples';
import HouseholdImpactSection, {
  HOUSEHOLD_COUNTRIES,
  type HouseholdRequest,
  type ReportHouseholdsSource,
} from '@/components/flagship/report/household/HouseholdImpactSection';
import NoChangeNotice from '@/components/flagship/report/NoChangeNotice';
import ReportCover from '@/components/flagship/report/ReportCover';
import {
  OVERVIEW_SECTION,
  PYTHON_CODE_SECTION,
  ReportRunHistorySection,
  ReportSectionHeading,
  ReportTabList,
  ReportTabPanel,
  RUN_HISTORY_SECTION,
  SETTINGS_SECTION,
  useReportTabs,
} from '@/components/flagship/report/ReportTabs';
import ReportValidation from '@/components/flagship/report/ReportValidation';
import SurveyHouseholdsSection from '@/components/flagship/report/survey-households/SurveyHouseholdsSection';
import UKLocalAreaAutoStart from '@/components/flagship/report/UKLocalAreaAutoStart';
import UKLocalAreaMaps from '@/components/flagship/report/UKLocalAreaMaps';
import UKLocalAreaSection from '@/components/flagship/report/UKLocalAreaSection';
import ReportAdjustPanel from '@/components/flagship/ReportAdjustPanel';
import ReportContents, {
  leadsWithStateRevenue,
  reportMetrics,
  type DistrictsCardCopy,
  type ReportMetric,
} from '@/components/flagship/ReportContents';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import type { ModelTrackRecord } from '@/components/flagship/ValidationPanel';
import { Stack, Tabs, Text } from '@/components/ui';
import {
  congressionalDistrictScope,
  extractStateCode,
} from '@/contexts/congressional-district/utils';
import { CongressionalDistrictDataProvider } from '@/contexts/CongressionalDistrictDataContext';
import { useReportCalculationRoutes } from '@/contexts/ReportCalculationRoutesContext';
import { useV2ShownReport } from '@/contexts/V2ShownReportContext';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { REPORT_OVERVIEW_TAB } from '@/hooks/useReportTabHistory';
import type { CalibrationMatches } from '@/libs/flagship/calibrationMatching';
import { canShowCongressionalDistrictImpactCard } from '@/libs/flagship/districtOutcomes';
import { reportYearLabel } from '@/libs/flagship/draftLabels';
import { householdFromExample } from '@/libs/flagship/householdReport';
import type { ReportBaselineStatus } from '@/libs/flagship/reportBaseline';
import { isRunOutOfDate } from '@/libs/flagship/reportRunVersions';
import type { RunReportBaseline, RunReportProvision } from '@/libs/flagship/runReport';
import { regionKindOf, trackReportTabViewed } from '@/utils/analytics';
import { isUKLocalLevelRegion } from '@/utils/geographyUtils';
import { isSocietyWideReportNoOp } from '@/utils/isSocietyWideReportNoOp';

const SECTIONS = [
  OVERVIEW_SECTION,
  { id: 'economy', label: 'Economic impacts' },
  { id: 'districts', label: 'Districts' },
  { id: 'breakdowns', label: 'Breakdowns' },
  { id: 'household', label: 'Household' },
  { id: 'validation', label: 'Validation' },
];

/** A UK report's districts are its constituencies and local authorities. */
const UK_DISTRICTS_TAB_LABEL = 'Local areas';
const UK_DISTRICTS_HEADING = 'Constituencies and local authorities';
const UK_DISTRICTS_CARD_COPY: DistrictsCardCopy = {
  title: 'Local area impacts',
  action: 'Explore local areas',
  preview: 'Compare income changes across constituencies and local authorities on a map.',
};
/**
 * The card for results without area impacts, which a separate run
 * calculates in the background (UKLocalAreaAutoStart).
 */
const UK_DISTRICTS_COMPUTE_CARD_COPY: DistrictsCardCopy = {
  ...UK_DISTRICTS_CARD_COPY,
  preview:
    'Compare income changes across constituencies and local authorities on a map. They calculate in the background, in a few minutes.',
};
/**
 * The same card on the API v2 routes, where the Local areas tab
 * finds or creates the report's local-area report when it opens, and
 * nothing calculates in the background.
 */
const UK_DISTRICTS_ON_OPEN_CARD_COPY: DistrictsCardCopy = {
  ...UK_DISTRICTS_CARD_COPY,
  preview:
    'Compare income changes across constituencies and local authorities on a map. They calculate when you open the tab, in a few minutes.',
};

/**
 * The card for a nationwide US report's results: its congressional
 * districts come from each state's own run, on request
 * (CongressionalDistrictSection), not from the nationwide result.
 */
const US_DISTRICTS_COMPUTE_CARD_COPY: DistrictsCardCopy = {
  title: 'District impacts',
  action: 'Explore districts',
  preview:
    'Compare income changes across districts on a map. Each state’s districts come from a run on its own data, which takes a few minutes.',
};
/**
 * The same card on the API v2 routes, where the Districts tab asks for
 * each state's report when it opens, and nothing calculates before.
 */
const US_DISTRICTS_ON_OPEN_CARD_COPY: DistrictsCardCopy = {
  ...US_DISTRICTS_COMPUTE_CARD_COPY,
  preview:
    'Compare income changes across districts on a map. Each state’s districts calculate on its own data when you open the tab, in a few minutes.',
};

export interface ReportViewProps {
  /** The report's name: the cover's heading, and the adjust panel's name for it. */
  title: string;
  /** How the reform came about, e.g. "Hand-built"; carried to the adjust panel's runs. */
  sourceNote: string;
  /**
   * Who the report ran on, e.g. "Nationwide" or "California". With it, the
   * cover reads the population and the year under the title: "California · 2026".
   */
  populationLabel?: string;
  /** A budget window asked for with the run (in Build): its section opens running. */
  budgetWindow?: { startYear: number; windowSize: number };
  provisions: RunReportProvision[];
  currentLawOnly?: boolean;
  /**
   * The values of the report's dynamic (on the API v2 routes), which the
   * Adjust panel's "Model assumptions" control starts from.
   */
  dynamics?: RunReportProvision[];
  /** The report's dynamic is still loading: the Adjust panel waits for it. */
  dynamicsLoading?: boolean;
  /** The report's dynamic could not be read: the Adjust panel can neither recompute nor go to Build. */
  dynamicsUnknown?: boolean;
  /**
   * The overview's list of changes, before and after, when the source
   * wrote them up — a tracked bill's as scored. Without them, the list
   * reads the provisions against today's law.
   */
  changes?: BillChange[];
  /**
   * The results compare with the law before the reform, which today's
   * values already include — an enacted bill scored before it passed.
   */
  priorLawBaseline?: boolean;
  /**
   * The parameters' names and units are still loading. Lists of
   * provisions show placeholders meanwhile, not raw parameter paths.
   */
  provisionsLoading?: boolean;
  /** What the results are compared with, by name; current law when unset. */
  customBaselineLabel?: string | null;
  /** Whether that reform was archived since (ReportCover). */
  customBaselineArchived?: boolean;
  /**
   * What that saved reform changes, against current law: the changes
   * card shows its values in a column of their own, under its name.
   */
  baselineProvisions?: RunReportProvision[];
  /**
   * Whether that baseline's policy is read: until it is, the adjust panel
   * cannot recompute against it.
   */
  baselineStatus?: ReportBaselineStatus;
  /** What the adjust panel's runs compare with; current law when unset. */
  baseline?: RunReportBaseline;
  /**
   * The report's policies set parameters the model no longer has. Its
   * stored results show, but nothing on the page starts a calculation: no
   * household, no local-area breakdown, and no recompute.
   */
  runsBlocked?: boolean;
  /**
   * The reader's own record of the report (their user-report association,
   * or this browser's record), which the adjust panel's Save renames when
   * only the name changed, and "Update existing report" changes. None for
   * someone else's link, a team report or a tracked bill: a change, or a
   * new name, then makes a new report ("Create new report").
   */
  ownRecord?: FlagshipReportRecord | null;
  /**
   * The read of the reader's own record hasn't answered, or failed: in the
   * adjust panel a new name alone waits for it, neither saved nor run.
   */
  ownRecordUnknown?: boolean;
  year: string;
  region?: string;
  reformPolicyId?: string;
  baselinePolicyId?: string;
  /**
   * On API v2, where the Household tab's households are saved and listed:
   * the report's saved report and dynamic. Absent, nothing is saved.
   */
  savedHouseholds?: ReportHouseholdsSource;
  /** Full society-wide results; null while they calculate. */
  output: SocietyWideReportOutput | null;
  /** Headline numbers shown before `output` arrives, e.g. a bill's stored estimates. */
  storedMetrics?: ReportMetric[];
  storedMetricsNote?: ReactNode;
  /** Shown in sections that need the full results while they calculate. */
  pending?: ReactNode;
  /** Shown in economic impacts instead of `pending`, e.g. with stored estimates. */
  economyPending?: ReactNode;
  /** Shown in districts instead of `pending`, e.g. with stored district estimates. */
  districtsPending?: ReactNode;
  /** Content above the overview's section cards, e.g. a bill's summary. */
  overviewLead?: ReactNode;
  /** Above the section tabs: which year the results show, for a budget window. */
  yearSwitcher?: ReactNode;
  /**
   * In place of the sections, e.g. a budget window's all-years view: alone,
   * or, with `pythonCode`, `runHistory` or `settings`, in an Overview tab
   * beside theirs.
   */
  sectionsOverride?: ReactNode;
  /** The cover's year as written, when it differs from `year` (a window's span). */
  coverYear?: string;
  /** Content below the overview's section cards, e.g. data provenance. */
  overviewFooter?: ReactNode;
  /**
   * The shown run's details, after the population and year on the cover's
   * line, each after an interpunct: its .py version and the day it was
   * calculated (runDetailsParts). That line shows only with a
   * populationLabel.
   */
  coverRunDetails?: readonly string[];
  /**
   * Python code that calculates the report (PythonCodeBlock), in a "Python"
   * tab after the other sections and before "Run history", also beside a
   * view in their place (`sectionsOverride`). Without it the report has no
   * such tab, and an address naming it opens the Overview.
   */
  pythonCode?: ReactNode;
  /**
   * The report's runs (ReportRunHistory), in a "Run history" tab after the
   * other sections and before "Report settings". Without it the report has no such tab, and an address
   * naming it opens the Overview.
   */
  runHistory?: ReactNode;
  /**
   * The owner's settings of their saved report, in a "Report settings" tab
   * after every other. Without them (for anyone but the owner) the report
   * has no such tab, and an address naming it opens the Overview.
   */
  settings?: ReactNode;
  /** Between the cover and the sections, e.g. that the results are out of date. */
  notice?: ReactNode;
  /**
   * In the cover's bottom row, under its title and every detail, e.g. a
   * reader's "Save to my reports": in the bottom left corner, as far from
   * the details as from the bottom and left edges. The row is there, at least
   * a small button's height, with or without them. Every `Button` in it is
   * drawn light, for the cover's dark background (ReportCover). Anything
   * else in it styles itself for that background; text outside its
   * buttons, such as a message under a button, should be trimmed to its
   * letters (TRIMMED_TO_LETTERS), as the cover's own is.
   */
  coverActions?: ReactNode;
  calibration: CalibrationMatches | null | undefined;
  calibrationPin?: CalibrationPin;
  trackRecord: ModelTrackRecord;
  /**
   * The report's own external estimates, e.g. a bill's fiscal note.
   * Without them, validation says no external estimate is available.
   */
  externalEstimates?: ReactNode;
  /** A line under the external estimates, e.g. where the bill's estimate came from. */
  externalEstimatesNote?: ReactNode;
  /** A bill's example households, shown on the overview after its headline numbers. */
  householdExamples?: BillHouseholdExamples;
  /**
   * Whether the Household tab can run the reform (a bill already in
   * current law cannot): only then does each example open in the builder.
   */
  householdExamplesOpenable?: boolean;
}

/**
 * The flagship report layout shared by saved reports and tracked bills:
 * reform cover, overview, economic impacts, districts, breakdowns, household view,
 * and validation, with the adjust panel alongside.
 */
export default function ReportView({
  title,
  sourceNote,
  populationLabel,
  budgetWindow,
  provisions,
  currentLawOnly = false,
  dynamics,
  dynamicsLoading = false,
  dynamicsUnknown = false,
  changes,
  priorLawBaseline = false,
  provisionsLoading = false,
  customBaselineLabel,
  customBaselineArchived,
  baselineProvisions,
  baselineStatus,
  baseline,
  runsBlocked = false,
  ownRecord = null,
  ownRecordUnknown = false,
  year,
  region,
  reformPolicyId,
  baselinePolicyId,
  savedHouseholds,
  output,
  storedMetrics,
  storedMetricsNote,
  pending,
  economyPending = pending,
  districtsPending = pending,
  overviewLead,
  yearSwitcher,
  sectionsOverride,
  coverYear,
  overviewFooter,
  coverRunDetails,
  pythonCode,
  runHistory,
  settings,
  notice,
  coverActions,
  calibration,
  calibrationPin,
  trackRecord,
  externalEstimates,
  externalEstimatesNote,
  householdExamples,
  householdExamplesOpenable = true,
}: ReportViewProps) {
  const calculationRoutes = useReportCalculationRoutes();
  // The saved reform the results are compared with, when it changes anything.
  const comparedProvisions =
    customBaselineLabel && baselineProvisions && baselineProvisions.length > 0
      ? baselineProvisions
      : undefined;
  const countryId = useCurrentCountry();
  // On the API v2 routes the Local areas tab finds or creates the
  // report's local-area report when it opens: nothing starts before
  // (UKLocalAreaAutoStart starts nothing on them).
  const localAreasOnOpen = calculationRoutes === 'v2';
  // A national run on older versions gets no local areas or state
  // districts until it is run again, so the card promises none.
  const shownV2Report = useV2ShownReport()?.report;
  const shownRunOutOfDate =
    !!shownV2Report && isRunOutOfDate(shownV2Report.run, shownV2Report.current_versions);
  // A UK report on one constituency or local authority has no maps of
  // them, as in v2: no tab, no overview card.
  const isUK = countryId === 'uk';
  const showDistrictsSection = !currentLawOnly && !(isUK && isUKLocalLevelRegion(region));
  // Whether the report's scope has districts at all, results loaded or not:
  // nationwide or one state. showUSDistricts also needs the run's policies.
  const districtScope = countryId === 'us' && congressionalDistrictScope(region) !== null;
  // Only the US's survey households are ever shown, for the whole country or
  // one state, whose run calculates that state's households alone; and only
  // API v2 answers them: a report saved on API v1 has none.
  const showBreakdownsSection = !currentLawOnly && districtScope && calculationRoutes === 'v2';
  // The state of a state report's households, by its code in capitals, as the district map writes it.
  const breakdownsState =
    congressionalDistrictScope(region) === 'state'
      ? extractStateCode(region)?.toUpperCase()
      : undefined;
  // A view in place of the sections shows as the Overview, which is
  // then the only section beside the Python code, the run history and the settings.
  const sections = [
    ...(sectionsOverride
      ? SECTIONS.filter((section) => section.id === REPORT_OVERVIEW_TAB)
      : SECTIONS.filter(
          ({ id }) =>
            (id !== 'economy' || !currentLawOnly) &&
            (id !== 'districts' || showDistrictsSection) &&
            (id !== 'breakdowns' || showBreakdownsSection)
        ).map((section) =>
          isUK && section.id === 'districts'
            ? { ...section, label: UK_DISTRICTS_TAB_LABEL }
            : section
        )),
    ...(pythonCode ? [PYTHON_CODE_SECTION] : []),
    ...(runHistory ? [RUN_HISTORY_SECTION] : []),
    ...(settings ? [SETTINGS_SECTION] : []),
  ];
  // The open section is in the URL, so Back and Forward move between the
  // sections opened. One this report doesn't have opens the Overview. Each
  // tab opened is sent to analytics, once per opening.
  const reportTabs = useReportTabs(sections, {
    onOpened: (section) =>
      trackReportTabViewed({
        countryId,
        tab: section,
        regionKind: regionKindOf(region, countryId),
      }),
  });
  const { activeTab, selectTab, markTabFocused } = reportTabs;
  // What to bring into view once a section opened from the overview shows.
  // The URL can update after the click's frame, so this waits for the tab.
  const [pendingReveal, setPendingReveal] = useState<{
    tab: string;
    reveal: () => void;
  } | null>(null);
  useEffect(() => {
    if (pendingReveal && pendingReveal.tab === activeTab) {
      setPendingReveal(null);
      pendingReveal.reveal();
    }
  }, [pendingReveal, activeTab]);
  /** The Economic impacts tab, at its Budget window section. */
  function openBudgetWindow() {
    setPendingReveal({
      tab: 'economy',
      reveal: () => {
        // The tab draws its content on first visit: scroll once it is there.
        window.setTimeout(() => {
          document
            .getElementById('budget-window-heading')
            ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }, 60);
      },
    });
    selectTab('economy');
  }

  function openReportSection(section: string) {
    setPendingReveal({
      tab: section,
      reveal: () => {
        requestAnimationFrame(() => {
          const tab = document.querySelector<HTMLButtonElement>(
            '[role="tab"][data-state="active"]'
          );
          tab?.focus();
          tab?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        });
      },
    });
    selectTab(section);
  }

  // A bill's example households open in the household builder, in the
  // report's year, when the Household tab can run them.
  const openableExamples = useMemo(() => {
    const canOpen = householdExamplesOpenable && !runsBlocked && HOUSEHOLD_COUNTRIES.has(countryId);
    return new Map(
      (canOpen ? (householdExamples?.examples ?? []) : []).flatMap((example) => {
        const household = householdFromExample(example.household, {
          countryId,
          exampleYear: householdExamples!.year,
          year,
        });
        return household ? [[example.id, household] as const] : [];
      })
    );
  }, [householdExamples, householdExamplesOpenable, runsBlocked, countryId, year]);
  const openableExampleIds = useMemo(() => new Set(openableExamples.keys()), [openableExamples]);
  // The example household the reader asked for, until the household section opens it.
  const [requestedHousehold, setRequestedHousehold] = useState<HouseholdRequest | null>(null);
  const clearRequestedHousehold = useCallback(() => setRequestedHousehold(null), []);
  function openHouseholdExample(example: HouseholdExample) {
    const household = openableExamples.get(example.id);
    if (!household) {
      return;
    }
    setRequestedHousehold({ id: example.id, name: example.label, household });
    openReportSection('household');
  }

  const showUSDistricts = canShowCongressionalDistrictImpactCard({
    countryId,
    reformPolicyId,
    baselinePolicyId,
    year,
    region,
  });
  const metrics =
    output && !currentLawOnly
      ? reportMetrics(output, countryId, {
          stateRevenue: leadsWithStateRevenue(region, provisions),
        })
      : (storedMetrics ?? []);

  // One heading for the household tab's states that draw one: waiting for
  // the variables, the section itself, and the policies not known yet.
  const householdHeading = <ReportSectionHeading id="household" title="Household" />;
  const tabPanel = (id: string, content: ReactNode) => (
    <ReportTabPanel id={id} tabs={reportTabs}>
      {content}
    </ReportTabPanel>
  );
  // The report's own sections, drawn only when no view is in their place.
  const sectionPanel = (id: string, content: ReactNode) => {
    if (sectionsOverride || !sections.some((section) => section.id === id)) {
      return null;
    }
    if (currentLawOnly && id === REPORT_OVERVIEW_TAB) {
      return tabPanel(
        id,
        <>
          {overviewLead}
          {output && <CurrentLawOverview output={output} countryId={countryId} />}
          {overviewFooter}
        </>
      );
    }
    return tabPanel(id, content);
  };

  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: spacing['2xl'],
          alignItems: 'flex-start',
        }}
      >
        <div style={{ flex: '1 1 640px', minWidth: 0 }}>
          <Stack style={{ width: '100%', minWidth: 0, gap: spacing.xl }}>
            <ReportCover
              title={title}
              customBaselineLabel={customBaselineLabel}
              customBaselineArchived={customBaselineArchived}
              details={
                populationLabel
                  ? [populationLabel, coverYear ?? reportYearLabel(year, countryId)]
                  : undefined
              }
              runDetails={populationLabel ? coverRunDetails : undefined}
              actions={coverActions}
            />

            {notice}

            {yearSwitcher}

            {sectionsOverride && !pythonCode && !runHistory && !settings ? (
              sectionsOverride
            ) : (
              <Tabs value={activeTab} onValueChange={selectTab} style={{ gap: spacing.xl }}>
                <ReportTabList sections={sections} onTabFocus={markTabFocused} />
                {sectionsOverride && tabPanel(REPORT_OVERVIEW_TAB, sectionsOverride)}
                {sectionPanel(
                  'policy',
                  <Stack style={{ gap: spacing.xl }}>
                    {/* Said first, before a page of results that all read "no change". */}
                    {!currentLawOnly && output && isSocietyWideReportNoOp(output) && (
                      <NoChangeNotice
                        year={year}
                        provisions={provisions}
                        baselineLabel={customBaselineLabel}
                      />
                    )}
                    {overviewLead}
                    <PolicyValuesTable
                      title="Policy changes"
                      columns={
                        comparedProvisions
                          ? [
                              {
                                ...provisionsColumn(comparedProvisions, customBaselineLabel!),
                                comparedWith: true,
                              },
                              provisionsColumn(provisions, 'After'),
                            ]
                          : [provisionsColumn(provisions, 'After')]
                      }
                      recorded={
                        comparedProvisions ? [...comparedProvisions, ...provisions] : provisions
                      }
                      billChanges={changes}
                      priorLawBaseline={priorLawBaseline}
                      currentLawHeading={priorLawBaseline ? 'Before the bill' : undefined}
                      status={provisionsLoading ? 'loading' : 'ready'}
                    />
                    <ReportContents
                      metrics={metrics}
                      metricsNote={output ? undefined : storedMetricsNote}
                      districtAvailable={districtScope || isUK}
                      districtsCopy={
                        isUK
                          ? output && !runsBlocked && !hasUKLocalAreaImpacts(output)
                            ? // API v2 results name no .py version: their tab finds or creates the areas.
                              localAreasOnOpen
                              ? shownRunOutOfDate
                                ? UK_DISTRICTS_CARD_COPY
                                : UK_DISTRICTS_ON_OPEN_CARD_COPY
                              : outputServesLocalAreaBreakdowns(output)
                                ? UK_DISTRICTS_COMPUTE_CARD_COPY
                                : UK_DISTRICTS_CARD_COPY
                            : UK_DISTRICTS_CARD_COPY
                          : output &&
                              !runsBlocked &&
                              showUSDistricts &&
                              congressionalDistrictScope(region) === 'nationwide'
                            ? calculationRoutes === 'v1'
                              ? US_DISTRICTS_COMPUTE_CARD_COPY
                              : // On an API v2 report page the tab asks for each state's report when it opens.
                                shownV2Report && !shownRunOutOfDate
                                ? US_DISTRICTS_ON_OPEN_CARD_COPY
                                : undefined
                            : undefined
                      }
                      showDistricts={showDistrictsSection}
                      onOpen={openReportSection}
                    />
                    {householdExamples && (
                      <HouseholdExamples
                        examples={householdExamples}
                        countryId={countryId}
                        year={year}
                        openable={openableExampleIds}
                        onOpen={openHouseholdExample}
                      />
                    )}
                    {/* A window asked for in Build: its progress, then its total, here too. */}
                    {budgetWindow && !yearSwitcher && reformPolicyId && baselinePolicyId && (
                      <BudgetWindowSummary
                        countryId={countryId}
                        reformPolicyId={reformPolicyId}
                        baselinePolicyId={baselinePolicyId}
                        region={region}
                        window={budgetWindow}
                        onOpen={openBudgetWindow}
                      />
                    )}
                    {overviewFooter}
                  </Stack>
                )}
                {/* On the API v1 routes the local-area run starts with the results, not when its tab opens; never when blocked. On the API v2 routes it starts nothing: the Local areas tab finds or creates the local-area report when it opens. */}
                {!sectionsOverride &&
                  output &&
                  isUK &&
                  showDistrictsSection &&
                  !showUSDistricts &&
                  !runsBlocked && (
                    <UKLocalAreaAutoStart
                      output={output}
                      region={region}
                      year={year}
                      reformPolicyId={reformPolicyId}
                      baselinePolicyId={baselinePolicyId}
                    />
                  )}
                {sectionPanel(
                  'economy',
                  <Stack style={{ gap: spacing.md }}>
                    {output ? <EconomicImpactCharts output={output} /> : economyPending}
                    {/* The budget over the report's years, when it scores more than one. */}
                    {budgetWindow && reformPolicyId && baselinePolicyId && (
                      <BudgetWindowCard
                        countryId={countryId}
                        reformPolicyId={reformPolicyId}
                        baselinePolicyId={baselinePolicyId}
                        region={region}
                        window={budgetWindow}
                      />
                    )}
                  </Stack>
                )}
                {showDistrictsSection &&
                  sectionPanel(
                    'districts',
                    <Stack style={{ gap: spacing.md }}>
                      <ReportSectionHeading
                        id="districts"
                        title={isUK ? UK_DISTRICTS_HEADING : 'Districts'}
                      />
                      {!output && districtsPending}
                      {output && showUSDistricts && (
                        <CongressionalDistrictDataProvider
                          reformPolicyId={reformPolicyId ?? ''}
                          baselinePolicyId={baselinePolicyId ?? ''}
                          year={year}
                          region={region}
                        >
                          {/* Blocked, a nationwide report starts no state's run. */}
                          {runsBlocked && congressionalDistrictScope(region) === 'nationwide' ? (
                            <>
                              <Text
                                style={{
                                  fontSize: typography.fontSize.sm,
                                  color: colors.text.secondary,
                                }}
                              >
                                District results cannot be calculated for this report, because it
                                uses parameters the model no longer has. Only results it already
                                holds are shown.
                              </Text>
                              <DistrictImpactCard output={output} />
                            </>
                          ) : (
                            <CongressionalDistrictSection
                              output={output}
                              open={activeTab === 'districts'}
                            />
                          )}
                        </CongressionalDistrictDataProvider>
                      )}
                      {/* Blocked, the maps show what the stored results hold, with no breakdown to run. */}
                      {output &&
                        !showUSDistricts &&
                        isUK &&
                        (runsBlocked ? (
                          <>
                            <Text
                              style={{
                                fontSize: typography.fontSize.sm,
                                color: colors.text.secondary,
                              }}
                            >
                              Local-area results cannot be calculated for this report, because it
                              uses parameters the model no longer has. Only results it already holds
                              are shown.
                            </Text>
                            <UKLocalAreaMaps output={output} region={region} />
                          </>
                        ) : (
                          <UKLocalAreaSection
                            output={output}
                            open={activeTab === 'districts'}
                            region={region}
                            year={year}
                            reformPolicyId={reformPolicyId}
                            baselinePolicyId={baselinePolicyId}
                          />
                        ))}
                      {output && !showUSDistricts && !isUK && (
                        <Text
                          style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}
                        >
                          District-level impacts are not available for this report's scope.
                        </Text>
                      )}
                    </Stack>
                  )}
                {showBreakdownsSection &&
                  sectionPanel(
                    'breakdowns',
                    <SurveyHouseholdsSection
                      open={activeTab === 'breakdowns'}
                      pending={output ? undefined : pending}
                      state={breakdownsState}
                    />
                  )}
                {sectionPanel(
                  'household',
                  <Stack style={{ gap: spacing.md }}>
                    {/* A household runs on the report's own policies, once they exist. */}
                    {runsBlocked ? (
                      <Text
                        style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}
                      >
                        Households cannot be calculated for this report, because it uses parameters
                        the model no longer has.
                      </Text>
                    ) : reformPolicyId && baselinePolicyId ? (
                      // The builder and breakdown read every variable (v2 loads them in the
                      // background). The section draws its own heading once it shows; until
                      // then the gate shows it, above the placeholder or a failure.
                      <V3VariablesGate
                        label="Loading the household builder"
                        heading={householdHeading}
                      >
                        <HouseholdImpactSection
                          currentLawOnly={currentLawOnly}
                          // The section sets its heading's line, with "Compare all" at the right.
                          heading={householdHeading}
                          // New policies, year or region start a new form, with nothing run.
                          key={`${year}:${baselinePolicyId}:${reformPolicyId}:${region ?? ''}`}
                          countryId={countryId}
                          year={year}
                          region={region}
                          baselinePolicyId={baselinePolicyId}
                          reformPolicyId={reformPolicyId}
                          reformPaths={provisions.map((provision) => provision.path)}
                          reformChangesNothing={!!output && isSocietyWideReportNoOp(output)}
                          savedHouseholds={savedHouseholds}
                          requestedHousehold={requestedHousehold}
                          onRequestedHouseholdOpened={clearRequestedHousehold}
                        />
                      </V3VariablesGate>
                    ) : (
                      <>
                        {householdHeading}
                        <Text
                          style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}
                        >
                          A household runs once the full results start.
                        </Text>
                        {requestedHousehold && (
                          <Text
                            style={{
                              fontSize: typography.fontSize.sm,
                              color: colors.text.secondary,
                            }}
                          >
                            “{requestedHousehold.name}” opens in the builder once they do.
                          </Text>
                        )}
                        {pending}
                      </>
                    )}
                  </Stack>
                )}
                {sectionPanel(
                  'validation',
                  <Stack style={{ gap: spacing.md, paddingBottom: spacing['2xl'] }}>
                    <ReportSectionHeading id="validation" title="Validation" />
                    <ReportValidation
                      currentLawOnly={currentLawOnly}
                      countryId={countryId}
                      paths={provisions.map((p) => p.path)}
                      region={region}
                      calibration={calibration}
                      calibrationPin={calibrationPin}
                      trackRecord={trackRecord}
                      externalEstimates={externalEstimates}
                      externalEstimatesNote={externalEstimatesNote}
                      baselineLabel={customBaselineLabel}
                    />
                  </Stack>
                )}
                {pythonCode &&
                  tabPanel(
                    PYTHON_CODE_SECTION.id,
                    <Stack style={{ gap: spacing.md, paddingBottom: spacing['2xl'] }}>
                      <ReportSectionHeading
                        id={PYTHON_CODE_SECTION.id}
                        title={PYTHON_CODE_SECTION.label}
                      />
                      {pythonCode}
                    </Stack>
                  )}
                {runHistory &&
                  tabPanel(
                    RUN_HISTORY_SECTION.id,
                    <ReportRunHistorySection>{runHistory}</ReportRunHistorySection>
                  )}
                {settings &&
                  tabPanel(
                    SETTINGS_SECTION.id,
                    <Stack style={{ gap: spacing.md, paddingBottom: spacing['2xl'] }}>
                      <ReportSectionHeading
                        id={SETTINGS_SECTION.id}
                        title={SETTINGS_SECTION.label}
                      />
                      {settings}
                    </Stack>
                  )}
              </Tabs>
            )}
          </Stack>
        </div>
        <ReportAdjustPanel
          currentLawOnly={currentLawOnly}
          title={title}
          sourceNote={sourceNote}
          provisions={provisions}
          dynamics={dynamics}
          dynamicsUnknown={dynamicsUnknown}
          loading={provisionsLoading || dynamicsLoading}
          region={region}
          year={year}
          baseline={baseline}
          baselineProvisions={baselineProvisions}
          baselineStatus={baselineStatus}
          runsBlocked={runsBlocked}
          budgetWindow={budgetWindow}
          ownRecord={ownRecord}
          ownRecordUnknown={ownRecordUnknown}
        />
      </div>
    </div>
  );
}
