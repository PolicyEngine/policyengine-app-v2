import { useEffect, useId, useRef, useState } from 'react';
import { IconChartBar } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import { reportLinkPath } from '@/api/flagshipReportStore';
import { ApiReportHouseholdStore } from '@/api/reportHouseholdStore';
import { ApiSavedHouseholdStore } from '@/api/savedHouseholdStore';
import type { ApiStoreContext } from '@/api/v2Associations';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import PopulationPicker from '@/components/flagship/reform/PopulationPicker';
import { RunLink } from '@/components/flagship/report/RunLink';
import { Button, Text } from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import type { CountryId } from '@/libs/countries';
import type { RunReportBaseline, RunReportProvision } from '@/libs/flagship/runReport';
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
  /** What the reform policy changes; null until it has been read. */
  provisions: RunReportProvision[] | null;
  /** The reform policy, or its parameters, could not be read. */
  provisionsFailed: boolean;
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
 * Why a household report offers no society-wide report, or null when it
 * offers one. Build and a society-wide report from app v3 use one dynamic
 * for both sides, and a run needs a reform with values to change.
 */
export function societyWideRunRefusal(
  report: SocietyWideReportSectionProps['report'],
  provisions: RunReportProvision[] | null,
  provisionsFailed: boolean
): string | null {
  const { baseline_simulation: baseline, reform_simulation: reform } = report;
  if (!reform) {
    return 'This report has no reform, so a society-wide report would show no change.';
  }
  if ((baseline?.dynamic_id ?? null) !== (reform.dynamic_id ?? null)) {
    return 'This report’s two sides use different dynamics, and a society-wide report uses one dynamic for both, so it can’t be run from here.';
  }
  if (!reform.policy_id) {
    return 'This report’s reform side runs current law, so it has no reform values to run across a population.';
  }
  if (provisionsFailed) {
    return 'This report’s reform could not be read, so a society-wide report can’t be run from here.';
  }
  if (provisions && provisions.length === 0) {
    return 'This report’s reform changes no values, so a society-wide report would show no change.';
  }
  return null;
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
 * it. The household goes on the tab as the owner's saved household that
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
  reformId,
  baselineReformId,
  baselineLabel,
  variables,
}: SocietyWideReportSectionProps) {
  const titleId = useId();
  const nav = useAppNavigate();
  const runReport = useRunFlagshipReport();
  const regions = useSelector((state: RootState) => state.metadata.economyOptions.region);
  const [region, setRegion] = useState('');
  const [step, setStep] = useState<HouseholdStep>({ status: 'idle' });
  // A run can outlast this section: the page mounts it again when its run
  // history tabs appear, and the person may leave the page. What is left
  // shows only while it is mounted (showStep).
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

  const refusal = societyWideRunRefusal(report, provisions, provisionsFailed);
  const reformSide = report.reform_simulation;
  const comparedPolicyId = report.baseline_simulation?.policy_id ?? null;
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

  const run = async () => {
    if (!provisions || !reformSide?.policy_id) {
      return;
    }
    const baseline: RunReportBaseline | undefined = comparedPolicyId
      ? { reformId: baselineReformId, label: baselineLabel, v2PolicyId: comparedPolicyId }
      : undefined;
    setStep({ status: 'idle' });
    const pagePath = window.location.pathname;
    let pathRunId: string | null = null;
    const link = await runReport.run(title, sourceNote, provisions, reformId, year, {
      reformPolicies: { v2PolicyId: reformSide.policy_id },
      baseline,
      dynamicId: reformSide.dynamic_id ?? null,
      region: region || undefined,
      reuseExistingUserReport: true,
      open: false,
      onReportLink: (reportLink) => {
        pathRunId = reportLink.pathRunId;
      },
    });
    if (link) {
      await addHousehold({ link, pathRunId }, pagePath);
    }
  };

  const quietText = { margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary };

  return (
    <section
      aria-labelledby={titleId}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.sm,
        padding: spacing.lg,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.container,
        background: colors.white,
      }}
    >
      <Text
        id={titleId}
        style={{
          margin: 0,
          fontSize: typography.fontSize.base,
          fontWeight: typography.fontWeight.semibold,
        }}
      >
        Society-wide report
      </Text>
      {refusal ? (
        <Text style={quietText}>{refusal}</Text>
      ) : (
        <>
          <Text style={quietText}>
            See this reform’s impact across a population, with the same policies, dynamic and year.
            This household goes on the new report’s Household tab.
          </Text>
          {/* On a phone the choice and the run each take a row, as in Build. */}
          <div
            className="tw:flex tw:flex-wrap tw:items-center tw:max-sm:flex-col tw:max-sm:items-stretch"
            style={{ gap: spacing.sm }}
          >
            <PopulationPicker
              value={region}
              onChange={(next) => setRegion(next ?? '')}
              regions={regions}
              countryId={countryId}
            />
            <Button
              className="tw:h-11 tw:max-sm:w-full"
              onClick={() => void run()}
              disabled={busy || !provisions}
              title={!provisions ? 'Reading the reform’s values' : undefined}
            >
              <IconChartBar size={16} aria-hidden />
              Run a society-wide report
            </Button>
          </div>
          {runReport.isRunning && (
            <Text role="status" style={quietText}>
              Starting the report…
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
        </>
      )}
    </section>
  );
}
