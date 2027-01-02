import { useMemo, useState } from 'react';
import { IconCalendar, IconExternalLink } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import { useParams } from 'react-router-dom';
import { billRunYear, type TrackedBill } from '@/api/billFeed';
import BillTrackerLink from '@/components/flagship/BillTrackerLink';
import { useCalibrationMatches } from '@/components/flagship/CalibrationMatches';
import BillReportStatus from '@/components/flagship/report/BillReportStatus';
import DistrictImpactCard, {
  type CongressionalMode,
} from '@/components/flagship/report/DistrictImpactCard';
import ReportView from '@/components/flagship/report/ReportView';
import RunProgress from '@/components/flagship/report/RunProgress';
import StoredImpactCharts from '@/components/flagship/report/StoredImpactCharts';
import { ErrorState } from '@/components/flagship/states';
import { BillExternalEstimates, useModelTrackRecord } from '@/components/flagship/ValidationPanel';
import { Button, Stack, Text } from '@/components/ui';
import { getDurationForRegion } from '@/constants/calculationDurations';
import { CongressionalDistrictDataProvider } from '@/contexts/CongressionalDistrictDataContext';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { V2ShownReportContext } from '@/contexts/V2ShownReportContext';
import { colors, spacing, typography } from '@/designTokens';
import { useBillEconomy, type BillEconomy } from '@/hooks/useBillEconomy';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useStoredBillDistricts } from '@/hooks/useStoredBillDistricts';
import { useTrackedBills } from '@/hooks/useTrackedBills';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import { useV3VariablesInBackground } from '@/hooks/useV3Variables';
import { storedBillMetrics } from '@/libs/flagship/billMetrics';
import { approvedReportHref, formatLongDate, introducedLine } from '@/libs/flagship/billOverview';
import {
  billAlreadyCurrentLaw,
  billReportProvisions,
  billScoresOtherThanWriteUp,
} from '@/libs/flagship/billProvisions';
import { findTrackedBill, trackerUrlForBillId } from '@/libs/flagship/billTracker';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { billParameterNames } from '@/libs/flagship/v3ParameterNames';
import { RootState } from '@/store';

interface BillReportPageProps {
  /** Passed by the Next.js route bridge; react-router falls back to params. */
  billId?: string;
}

function Caption({ children }: { children: React.ReactNode }) {
  return (
    <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
      {children}
    </Text>
  );
}

/**
 * The bill's summary, who introduced it and when, its analysis date, bill
 * text, the saved report its review approved, and tracker page. Its
 * validation verdict lives in Validation.
 */
function BillOverviewLead({ bill }: { bill: TrackedBill }) {
  const billTextUrl = bill.billTextUrl ?? bill.sourceUrl ?? bill.legiscanUrl;
  const introduced = introducedLine(bill);
  const approvedReport = approvedReportHref(bill.appReportUrl);
  return (
    <Stack style={{ gap: spacing.sm }}>
      {bill.summary && (
        <Text
          style={{
            fontSize: typography.fontSize.base,
            color: colors.text.secondary,
            lineHeight: 1.6,
          }}
        >
          {bill.summary}
        </Text>
      )}
      {introduced && <Caption>{introduced}</Caption>}
      {(bill.date || billTextUrl || approvedReport || bill.trackerUrl) && (
        <Stack
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}
        >
          {bill.date && (
            <Stack style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <IconCalendar size={13} color={colors.text.secondary} />
              <Caption>Analyzed {formatLongDate(bill.date)}</Caption>
            </Stack>
          )}
          {billTextUrl && (
            <a
              href={billTextUrl}
              target="_blank"
              rel="noreferrer"
              style={{
                color: colors.text.secondary,
                display: 'inline-flex',
                alignItems: 'center',
                gap: spacing.xs,
                fontSize: typography.fontSize.xs,
                fontFamily: typography.fontFamily.primary,
              }}
            >
              Bill text
              <IconExternalLink size={11} aria-hidden />
              <span className="tw:sr-only"> (opens in a new tab)</span>
            </a>
          )}
          {approvedReport && (
            <a
              href={approvedReport}
              title="The saved report this bill's review approved"
              style={{
                color: colors.text.secondary,
                display: 'inline-flex',
                alignItems: 'center',
                gap: spacing.xs,
                fontSize: typography.fontSize.xs,
                fontFamily: typography.fontFamily.primary,
              }}
            >
              Approved report
            </a>
          )}
          {bill.trackerUrl && <BillTrackerLink href={bill.trackerUrl} />}
        </Stack>
      )}
    </Stack>
  );
}

/** Why a bill has, or does not yet have, full results. */
type RunState =
  | 'already-law'
  | 'write-up-mismatch'
  | 'unreadable-provisions'
  | 'no-provisions'
  | 'no-metadata'
  | 'not-started'
  | BillEconomy['status'];

const UNAVAILABLE_COPY: Partial<Record<RunState, { title: string; detail: string }>> = {
  'already-law': {
    title: 'This bill is already current law.',
    detail:
      "Scored against current law it changes nothing, so there are no full results to show. The estimates here are the legislative tracker's, against the law before the bill.",
  },
  'write-up-mismatch': {
    title: 'The full results are not available for this bill.',
    detail:
      "The model parameters the legislative tracker stored for this bill do not match its write-up of the changes, so a run would score a different change. The estimates here are the tracker's.",
  },
  'unreadable-provisions': {
    title: 'The full results cannot be calculated.',
    detail: 'This bill’s changes could not be loaded.',
  },
  'no-provisions': {
    title: 'The full results cannot be calculated.',
    detail: 'None of this bill’s provisions are mapped to model parameters yet.',
  },
};

/** Where a run stands when no household can run on the bill: its examples show, but don't open. */
const NO_HOUSEHOLD_RUN: ReadonlySet<RunState> = new Set<RunState>([
  'already-law',
  'write-up-mismatch',
  'no-provisions',
]);

/** The tracker stores no relative income change by district, so that view is left out. */
const STORED_DISTRICT_MODES: CongressionalMode[] = ['absolute', 'winner-pct', 'loser-pct'];

const STATUS_BOX = {
  gap: spacing.sm,
  padding: spacing.lg,
  border: `1px dashed ${colors.border.light}`,
  borderRadius: 12,
} as const;

/** Where the full run stands, for sections that need its results. */
function FullResultsStatus({
  runState,
  economy,
  onStart,
  onRetryParameters,
}: {
  runState: RunState;
  economy: BillEconomy;
  onStart: () => void;
  /** Asks again for the bill's parameters, after they failed to load. */
  onRetryParameters: () => unknown;
}) {
  const countryId = useCurrentCountry();
  if (runState === 'no-metadata') {
    return (
      <Stack style={STATUS_BOX}>
        <ErrorState compact title="Could not load the parameters" onRetry={onRetryParameters} />
      </Stack>
    );
  }
  const unavailable = UNAVAILABLE_COPY[runState];
  if (unavailable) {
    return (
      <Stack style={STATUS_BOX}>
        <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.primary }}>
          {unavailable.title}
        </Text>
        <Caption>{unavailable.detail}</Caption>
      </Stack>
    );
  }
  if (runState === 'not-started') {
    return (
      <Stack style={{ ...STATUS_BOX, alignItems: 'flex-start' }}>
        <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.primary }}>
          The full results are not loaded.
        </Text>
        {/* Whether they exist is unknown until asked: another reader may have run the bill. */}
        <Caption>
          This page shows the legislative tracker&apos;s stored estimates. The full results score
          the bill with today&apos;s model. If no one has run this bill yet, that takes several
          minutes.
        </Caption>
        <Button size="sm" onClick={onStart}>
          Calculate full results
        </Button>
      </Stack>
    );
  }
  if (runState === 'error') {
    return (
      <Stack style={STATUS_BOX}>
        <ErrorState
          compact
          title="The full results could not be calculated"
          description={economy.message}
          onRetry={economy.retry}
        />
      </Stack>
    );
  }
  // A queue position is worth a line; the strategy's other messages say only "running".
  const queued =
    typeof economy.queuePosition === 'number' && economy.queuePosition > 0
      ? `In queue, position ${economy.queuePosition}`
      : economy.message?.startsWith('In queue')
        ? economy.message.replace(/[.…]+$/, '')
        : undefined;
  return (
    <RunProgress
      title="Calculating the full results"
      progress={economy.progress}
      runStage={economy.runStage}
      detail={queued}
      expectedMs={getDurationForRegion(countryId, economy.region)}
      startedAt={economy.startedAt}
      note="Later visits load from the cache."
      // API v1 says when its run started only with a progress reading, so the
      // bar waits for one; API v2's run says when it was made (startedAt).
      waitsForServerTime={V3_API_ROUTES === 'v1'}
    />
  );
}

const STORED_NOTE: Partial<Record<RunState, string>> = {
  'already-law': 'Estimates from the legislative tracker, against the law before this bill',
  'write-up-mismatch': 'Stored estimates from the legislative tracker · full results unavailable',
  'unreadable-provisions':
    'Stored estimates from the legislative tracker · full results unavailable',
  'no-provisions': 'Stored estimates from the legislative tracker · full results unavailable',
  'no-metadata': 'Stored estimates from the legislative tracker · full results unavailable',
  'not-started': 'Stored estimates from the legislative tracker',
  error: 'Stored estimates from the legislative tracker · full results unavailable',
  pending: 'Stored estimates from the legislative tracker · full results calculating',
};

/**
 * A tracked bill as a flagship report: the same layout as a saved report,
 * opening on the tracker's stored headline numbers. The full society-wide
 * results calculate only when the reader asks — opening the page, or one
 * of its tabs, starts no run — and then fill in every section.
 */
export default function BillReportPage({ billId: propId }: BillReportPageProps) {
  const params = useParams<{ billId: string }>();
  const billId = propId ?? params.billId ?? '';
  // On v2, the variables (provision lists, calibration names) start loading at once.
  useV3VariablesInBackground();
  const countryId = useCurrentCountry();
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const feed = useTrackedBills(countryId);
  const { bills } = feed;
  // The bill whose full run the reader started; another bill starts unrun.
  const [runRequestedFor, setRunRequestedFor] = useState<string | null>(null);
  const runRequested = runRequestedFor === billId;

  // The tracker links here by its bill id; an encoded or upper-case id finds the same bill.
  const bill: TrackedBill | undefined = findTrackedBill(bills, billId);
  // Names and current law for the bill's provisions: with the whole
  // metadata on the v1 routes; on the v2 routes they load together (see
  // useEnsureV3Parameters).
  const billNames = useMemo(() => billParameterNames(bill?.provisions ?? []), [bill]);
  const billParameters = useEnsureV3Parameters(billNames);
  const metadataLoaded = billParameters.status === 'ready';
  const metadataError = billParameters.status === 'error';
  const { data: storedDistricts } = useStoredBillDistricts(bill?.id);

  // A bill from a later year runs, and reads against the law, in its first year.
  const runYear = billRunYear(bill?.provisions ?? []);

  // An enacted bill already matches current law, so a run against current
  // law would score it as no change; keep the tracker's prior-law estimate,
  // and read its changes against the law the tracker compared it with.
  const alreadyCurrentLaw = billAlreadyCurrentLaw(bill?.provisions ?? [], parameters, runYear);
  const provisions = billReportProvisions(bill?.provisions ?? [], parameters, runYear, {
    priorLaw: alreadyCurrentLaw,
  });

  // The Policy changes table shows the tracker's write-up; a run scores the
  // stored parameters. When they disagree (a tracker row with its reform
  // and baseline swapped), a run would contradict the table above it.
  const writeUpMismatch =
    !alreadyCurrentLaw &&
    billScoresOtherThanWriteUp(bill?.provisions ?? [], bill?.changes, parameters);

  const billPaths = provisions.map((p) => p.path);
  const trackRecord = useModelTrackRecord(billPaths, countryId);
  // Only a reader's request starts the run, and it waits for metadata so an
  // enacted bill is recognized before any run starts.
  const economy = useBillEconomy(bill, {
    enabled: runRequested && metadataLoaded && !alreadyCurrentLaw && !writeUpMismatch,
  });
  const runState: RunState = alreadyCurrentLaw
    ? 'already-law'
    : writeUpMismatch
      ? 'write-up-mismatch'
      : bill?.provisionsUnreadable
        ? 'unreadable-provisions'
        : provisions.length === 0
          ? 'no-provisions'
          : metadataError && !metadataLoaded
            ? 'no-metadata'
            : !runRequested
              ? 'not-started'
              : economy.status;
  const startRun = () => setRunRequestedFor(billId);
  // A state bill's data check is against that state's calibration targets.
  const calibration = useCalibrationMatches(
    billPaths,
    bill?.state ? `state/${bill.state.toLowerCase()}` : undefined,
    countryId
  );

  if (!bill) {
    return (
      <BillReportStatus
        isLoading={feed.isLoading}
        isError={feed.isError}
        isConfigured={feed.isConfigured}
        onRetry={feed.retry}
        trackerUrl={billId ? trackerUrlForBillId(billId) : undefined}
      />
    );
  }

  const provenance = bill.provenance;
  const provenanceNote =
    provenance &&
    [
      provenance.modelVersion && `policyengine-us ${provenance.modelVersion}`,
      provenance.dataset &&
        `${provenance.dataset}${provenance.datasetVersion ? ` ${provenance.datasetVersion}` : ''}`,
      provenance.computedAt && `computed ${formatLongDate(provenance.computedAt)}`,
    ]
      .filter(Boolean)
      .join(' · ');

  // On API v2, the report the shown results come from, as the API v2 report
  // pages give theirs: the Districts and Local areas tabs find or create its
  // state and local-area reports from it.
  const shownReport = runState === 'complete' ? economy.report : undefined;

  // Its sections calculate more (the budget window, districts, local areas,
  // households) on the API its policies are on: API v2 policies once
  // V3_API_ROUTES is 'v2'.
  return (
    <ReportCalculationRoutesContext.Provider value={V3_API_ROUTES}>
      <V2ShownReportContext.Provider value={shownReport ? { report: shownReport } : null}>
        <ReportView
          title={bill.title}
          // The title says which bill; no place-and-status line under it.
          sourceNote=""
          provisions={provisions}
          // The changes as scored: once a bill is law, today's values include it.
          changes={bill.changes}
          priorLawBaseline={alreadyCurrentLaw}
          // Until the metadata arrives, provisions have no names or units.
          provisionsLoading={!metadataLoaded && !metadataError}
          year={economy.year}
          region={economy.region}
          reformPolicyId={economy.reformPolicyId}
          baselinePolicyId={economy.baselinePolicyId}
          output={runState === 'complete' ? economy.output : null}
          storedMetrics={storedBillMetrics(bill, countryId)}
          storedMetricsNote={STORED_NOTE[runState]}
          pending={
            <FullResultsStatus
              runState={runState}
              economy={economy}
              onStart={startRun}
              onRetryParameters={billParameters.retry}
            />
          }
          economyPending={
            <Stack style={{ gap: spacing.lg }}>
              <FullResultsStatus
                runState={runState}
                economy={economy}
                onStart={startRun}
                onRetryParameters={billParameters.retry}
              />
              <StoredImpactCharts bill={bill} countryId={countryId} />
            </Stack>
          }
          districtsPending={
            <Stack style={{ gap: spacing.lg }}>
              <FullResultsStatus
                runState={runState}
                economy={economy}
                onStart={startRun}
                onRetryParameters={billParameters.retry}
              />
              {storedDistricts && storedDistricts.length > 0 && (
                // The tracker's districts, until the full results bring their own.
                <CongressionalDistrictDataProvider
                  reformPolicyId=""
                  baselinePolicyId=""
                  year={economy.year}
                  region={economy.region}
                >
                  <DistrictImpactCard districts={storedDistricts} modes={STORED_DISTRICT_MODES} />
                </CongressionalDistrictDataProvider>
              )}
            </Stack>
          }
          overviewLead={<BillOverviewLead bill={bill} />}
          calibration={calibration}
          trackRecord={trackRecord}
          externalEstimates={
            bill.validation && (
              <BillExternalEstimates billId={bill.id} validation={bill.validation} />
            )
          }
          externalEstimatesNote={
            provenanceNote && <Caption>Tracker estimate: {provenanceNote}</Caption>
          }
          householdExamples={bill.householdExamples}
          // A bill no run can score opens no household either.
          householdExamplesOpenable={!NO_HOUSEHOLD_RUN.has(runState)}
        />
      </V2ShownReportContext.Provider>
    </ReportCalculationRoutesContext.Provider>
  );
}
