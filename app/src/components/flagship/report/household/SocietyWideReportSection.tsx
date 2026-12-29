import { useEffect, useRef, useState } from 'react';
import { IconBuildingCommunity, IconChartBar } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { reportLinkPath } from '@/api/flagshipReportStore';
import { ApiReportHouseholdStore } from '@/api/reportHouseholdStore';
import { ApiSavedHouseholdStore } from '@/api/savedHouseholdStore';
import type { ApiStoreContext } from '@/api/v2Associations';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import { runsCurrentLawAlone } from '@/api/v2Reports';
import PopulationPicker from '@/components/flagship/reform/PopulationPicker';
import ReportCard from '@/components/flagship/report/ReportCard';
import { RunLink } from '@/components/flagship/report/RunLink';
import { Button, Text } from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { useReformStore } from '@/hooks/useFlagshipStores';
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import type { CountryId } from '@/libs/countries';
import { UNTITLED_REFORM } from '@/libs/flagship/draftLabels';
import { listedReformId } from '@/libs/flagship/reportCopy';
import {
  provisionParameters,
  type RunReportBaseline,
  type RunReportProvision,
} from '@/libs/flagship/runReport';
import type { RootState } from '@/store';

export interface SocietyWideReportSectionProps {
  countryId: CountryId;
  /** The owner's account, where the new report and the household's link are saved. */
  account: ApiStoreContext;
  /** The household report's title: the new report's, and a new saved household's name. */
  title: string;
  /** The household report's source note, which the new report keeps. */
  sourceNote: string;
  /** The household report's year. */
  year: number;
  /** The household report's two sides and its stored household, as API v2 answers it. */
  report: Pick<V2HouseholdReportItem, 'baseline_simulation' | 'reform_simulation' | 'household_id'>;
  /** What the reform policy changes; null until the report's policies and dynamic have been read. */
  provisions: RunReportProvision[] | null;
  /** A policy of the report, or their parameters, could not be read. */
  provisionsFailed: boolean;
  /** The parameters its policies or its dynamic set that the model no longer has. */
  missingParameters: readonly string[];
  /** The household report's saved reform (a user-policy association), if any. */
  reformId: string | null;
  /** The saved reform the household report is compared with, if any. */
  baselineReformId: string | null;
  /** The compared reform's name, for the new report's labels. */
  baselineLabel: string;
  /** The variables the new report's Household tab reads (householdTabVariables). */
  variables: readonly string[];
}

/**
 * The society-wide report a run made or found: its user-report
 * association's ID, and the run its page path names (`?run=`), if any.
 */
interface ReportLink {
  link: string;
  pathRunId: string | null;
}

/** Where adding the household to the new report stands. */
type HouseholdStep =
  | { status: 'idle' }
  | ({ status: 'adding' } & ReportLink)
  | ({ status: 'failed'; message: string } & ReportLink);

/**
 * Whether a household report offers a society-wide report. One of current
 * law alone does, as one of a reform does. One of another policy alone
 * doesn't, nor when its two sides use different dynamics (Build and a
 * society-wide report from app v3 use one dynamic for both sides), when its
 * reform side runs current law against a saved reform, when a policy it
 * runs can't be read, when its reform changes nothing, or when it sets a
 * parameter the model no longer has, which API v2 refuses to run. The section
 * then isn't shown, with no sentence in its place: app v3's pages carry no
 * explanatory sentences.
 */
export function offersSocietyWideRun({
  report,
  provisions,
  provisionsFailed,
  missingParameters,
}: Pick<
  SocietyWideReportSectionProps,
  'report' | 'provisions' | 'provisionsFailed' | 'missingParameters'
>): boolean {
  if (provisionsFailed || missingParameters.length > 0) {
    return false;
  }
  if (runsCurrentLawAlone(report)) {
    return true;
  }
  const { baseline_simulation: baseline, reform_simulation: reform } = report;
  return Boolean(
    reform &&
    (baseline?.dynamic_id ?? null) === (reform.dynamic_id ?? null) &&
    reform.policy_id &&
    !(provisions && provisions.length === 0)
  );
}

/** An error's message, for the section to show. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The owner's way on from a household report saved in their account to a
 * society-wide report with the same policies, dynamic and year, for the
 * whole country or a place chosen from Build's list. One press runs it
 * (useRunFlagshipReport), or finds the owner's own saved report of the
 * identical report, adds the household to its Household tab, and opens
 * it. A new report goes under the household report's saved reform, or,
 * once that is archived or deleted, under another with its policy
 * (listedReformId). A report of current law alone goes under none.
 * The household goes on the tab as the owner's saved household that
 * names it, or, when they have deleted that, as a new saved household
 * under the report's title. A household already on the report is not
 * added twice. If the household can't be added, the section says so, with
 * Try again and a link to the new report.
 */
export default function SocietyWideReportSection({
  countryId,
  account,
  title,
  sourceNote,
  year,
  report,
  provisions,
  provisionsFailed,
  missingParameters,
  reformId,
  baselineReformId,
  baselineLabel,
  variables,
}: SocietyWideReportSectionProps) {
  const nav = useAppNavigate();
  const queryClient = useQueryClient();
  const reformStore = useReformStore();
  const runReport = useRunFlagshipReport();
  const regions = useSelector((state: RootState) => state.metadata.economyOptions.region);
  const [region, setRegion] = useState('');
  const [step, setStep] = useState<HouseholdStep>({ status: 'idle' });
  // A run can outlast this section: the person may leave the page, or open
  // another of the report's runs. What is left shows only while it is
  // mounted (showStep).
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const showStep = (next: HouseholdStep) => {
    if (mounted.current) {
      setStep(next);
    }
  };

  const offered = offersSocietyWideRun({
    report,
    provisions,
    provisionsFailed,
    missingParameters,
  });
  const adding = step.status === 'adding';
  const busy = runReport.isRunning || adding;

  /**
   * Adds the household to the report's Household tab, then opens the
   * report, if the person is still on the page they pressed on
   * (`pagePath`): once they have left, the household still goes on the
   * report, but the report doesn't open.
   */
  const addHousehold = async (
    { link, pathRunId }: ReportLink,
    pagePath = window.location.pathname
  ) => {
    showStep({ status: 'adding', link, pathRunId });
    try {
      const savedHousehold = await new ApiSavedHouseholdStore(account).findByHousehold(
        report.household_id
      );
      const reportHouseholds = new ApiReportHouseholdStore(account, link);
      if (savedHousehold) {
        await reportHouseholds.addSaved({
          savedHouseholdId: savedHousehold.id,
          name: savedHousehold.label,
          year,
          variables,
        });
      } else {
        await reportHouseholds.addBuilt({
          householdId: report.household_id,
          name: title,
          year,
          variables,
        });
      }
    } catch (error) {
      showStep({ status: 'failed', link, pathRunId, message: messageOf(error) });
      return;
    }
    showStep({ status: 'idle' });
    if (window.location.pathname === pagePath) {
      nav.push(reportLinkPath(countryId, link, pathRunId));
    }
  };

  /** The report's reform as the run sends it: its policy, what it is compared with, and its saved reform. */
  const reformSettings = (reformPolicyId: string, changes: RunReportProvision[]) => {
    const comparedPolicyId = report.baseline_simulation?.policy_id;
    const baseline: RunReportBaseline | undefined = comparedPolicyId
      ? { reformId: baselineReformId, label: baselineLabel, v2PolicyId: comparedPolicyId }
      : undefined;
    return {
      reformPolicies: { v2PolicyId: reformPolicyId },
      baseline,
      reformForNewReport: async () => {
        const listedId = await listedReformId(
          countryId,
          reformId,
          {
            policyId: reformPolicyId,
            parameters: provisionParameters(changes),
            label: title || UNTITLED_REFORM,
          },
          reformStore
        );
        if (listedId !== reformId) {
          void queryClient.invalidateQueries({ queryKey: ['reforms'] });
        }
        return listedId;
      },
    };
  };

  const run = async () => {
    if (!provisions) {
      return;
    }
    const currentLawAlone = runsCurrentLawAlone(report);
    const reformPolicyId = report.reform_simulation?.policy_id;
    // Every other report the section is shown for has a reform
    // (offersSocietyWideRun): without its policy, current law isn't run in its place.
    if (!currentLawAlone && !reformPolicyId) {
      return;
    }
    setStep({ status: 'idle' });
    const pagePath = window.location.pathname;
    let pathRunId: string | null = null;
    const settings = {
      // The same dynamic on both sides, or on the only one (offersSocietyWideRun).
      dynamicId: report.baseline_simulation?.dynamic_id ?? null,
      region: region || undefined,
      reuseExistingUserReport: true,
      open: false,
      onReportLink: (reportLink: Pick<ReportLink, 'pathRunId'>) => {
        pathRunId = reportLink.pathRunId;
      },
    };
    const link = reformPolicyId
      ? await runReport.run(title, sourceNote, provisions, reformId, year, {
          ...settings,
          ...reformSettings(reformPolicyId, provisions),
        })
      : await runReport.run(title, sourceNote, [], null, year, settings);
    if (link) {
      await addHousehold({ link, pathRunId }, pagePath);
    }
  };

  const quietText = { margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary };

  if (!offered) {
    return null;
  }

  return (
    <ReportCard title="Society-wide report" icon={IconBuildingCommunity}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}>
        {/* The card shares its row with two others, so it is too narrow for the choice and the run side by side. */}
        <div className="tw:flex tw:flex-col tw:items-stretch" style={{ gap: spacing.sm }}>
          <PopulationPicker
            value={region}
            onChange={(next) => setRegion(next ?? '')}
            regions={regions}
            countryId={countryId}
          />
          <Button
            // In the narrowest cards its words take two rows.
            className="tw:h-auto tw:min-h-11 tw:w-full tw:whitespace-normal"
            onClick={() => void run()}
            disabled={busy || !provisions}
            title={!provisions ? 'Reading the report' : undefined}
          >
            <IconChartBar size={16} aria-hidden />
            Create society-wide report
          </Button>
        </div>
        {runReport.isRunning && (
          <Text role="status" style={quietText}>
            Creating report…
          </Text>
        )}
        {adding && (
          <Text role="status" style={quietText}>
            Adding this household to the report…
          </Text>
        )}
        {runReport.error && !runReport.isRunning && (
          <Text role="alert" style={{ ...quietText, color: colors.error }}>
            {runReport.error}
          </Text>
        )}
        {step.status === 'failed' && (
          <div role="alert" style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
            <Text style={{ ...quietText, color: colors.error }}>
              The report was made, but this household could not be added to its Household tab:{' '}
              <span style={{ overflowWrap: 'anywhere' }}>{step.message}</span>
            </Text>
            <div className="tw:flex tw:flex-wrap tw:items-center" style={{ gap: spacing.sm }}>
              <Button
                variant="outline"
                onClick={() => void addHousehold({ link: step.link, pathRunId: step.pathRunId })}
              >
                Try again
              </Button>
              <Text style={quietText}>
                <RunLink
                  href={reportLinkPath(countryId, step.link, step.pathRunId)}
                  onOpen={nav.push}
                >
                  Open the report without this household
                </RunLink>
              </Text>
            </div>
          </div>
        )}
      </div>
    </ReportCard>
  );
}
