import type { ReactNode } from 'react';
import {
  hasConstituencyImpacts,
  hasLocalAuthorityImpacts,
} from '@/adapters/societyWideOutputNormalizer';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import UKLocalAreaMaps from '@/components/flagship/report/UKLocalAreaMaps';
import UKLocalAreaComputePanel from '@/components/report/UKLocalAreaComputePanel';
import { Button, Stack, Text } from '@/components/ui';
import { useReportCalculationRoutes } from '@/contexts/ReportCalculationRoutesContext';
import { useReportRerun } from '@/contexts/ReportRerunContext';
import { useV2ShownReport } from '@/contexts/V2ShownReportContext';
import { colors, spacing, typography } from '@/designTokens';
import { useLocalAreaBreakdownAreas, useUKLocalAreaOutput } from '@/hooks/useUKLocalAreaOutput';
import { useV2LocalAreaReport } from '@/hooks/useV2LocalAreaReport';

interface UKLocalAreaSectionProps {
  output: SocietyWideReportOutput;
  /** The report's region: `uk` (or empty) or `country/*`. */
  region?: string;
  year: string;
  reformPolicyId?: string;
  baselinePolicyId?: string;
  /**
   * Whether the tab is open now. Its content stays drawn once it has
   * opened; while it is hidden, the detailed-save section searches for and
   * creates nothing, for example when a budget window shows another year.
   */
  open?: boolean;
}

/**
 * A UK report's "Local areas" tab content, drawn only once the tab opens.
 * On the v1 routes the areas come from v1's breakdown request
 * (V1UKLocalAreaSection); on the detailed-save routes, from the shown
 * report's local-area report (V2UKLocalAreaSection).
 */
export default function UKLocalAreaSection(props: UKLocalAreaSectionProps) {
  const routes = useReportCalculationRoutes();
  return routes === 'v2' ? (
    <V2UKLocalAreaSection output={props.output} region={props.region} open={props.open ?? true} />
  ) : (
    <V1UKLocalAreaSection {...props} />
  );
}

/** The bordered box the panel and the notes sit in when there are no maps to draw. */
function SectionPanel({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        padding: spacing.lg,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.container,
        background: colors.background.primary,
      }}
    >
      {children}
    </div>
  );
}

const NOTE_STYLE = {
  margin: 0,
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
} as const;

/**
 * On the v1 routes: a result that holds its area impacts (an older saved
 * report) shows them at once, and a result from a release before .py
 * 6.10.0 shows what it holds as before. A national result without them
 * (.py 6.10.0 on) shows the compute panel; its button sends one breakdown
 * request for the report's region and year, and the maps replace the
 * panel when the run completes, with notes on the areas disclosure control
 * withheld or published as approximate. Nothing is drawn before then: the
 * maps have no results to colour, though the hex map's positions come
 * from the app's own layout files.
 */
function V1UKLocalAreaSection({
  output,
  region,
  year,
  reformPolicyId,
  baselinePolicyId,
}: UKLocalAreaSectionProps) {
  const { canCompute, breakdown, areaOutput, withheld } = useUKLocalAreaOutput(output, {
    reformPolicyId,
    baselinePolicyId,
    region,
    year,
  });

  // A result from an older release reads as before: no breakdown to offer.
  if (!canCompute) {
    return <UKLocalAreaMaps output={output} region={region} />;
  }

  if (areaOutput) {
    // A saved result with one level offers the breakdown for the other.
    return (
      <UKLocalAreaMaps
        output={areaOutput}
        region={region}
        withheld={withheld}
        missingLevelContent={<UKLocalAreaComputePanel breakdown={breakdown} />}
      />
    );
  }

  return (
    <SectionPanel>
      <UKLocalAreaComputePanel breakdown={breakdown} />
    </SectionPanel>
  );
}

/**
 * On the detailed-save routes: a national result that holds both levels
 * (a release that calculates local areas in national results) shows them.
 * Otherwise, while the tab is open, the shown report's local-area report
 * is found or created (useV2LocalAreaReport) and its progress, error with
 * Retry, or maps with the withheld areas show. A national run on an
 * older version with no local-area run on it explains that local areas
 * calculate only on the current version, and offers the page's re-run
 * (ReportRerunContext) of the report and then its local areas. Outside a v2 report page, nothing
 * is searched for, and the result shows what it holds.
 */
function V2UKLocalAreaSection({
  output,
  region,
  open,
}: Pick<UKLocalAreaSectionProps, 'output' | 'region'> & { open: boolean }) {
  const shownReport = useV2ShownReport()?.report ?? null;
  const reportRerun = useReportRerun();
  const holdsBothLevels = hasConstituencyImpacts(output) && hasLocalAuthorityImpacts(output);
  const { breakdown, blocked } = useV2LocalAreaReport({
    national: holdsBothLevels ? null : shownReport,
    enabled: open,
    nationalRerun: reportRerun,
  });
  const { areaOutput, withheld } = useLocalAreaBreakdownAreas(output, breakdown.breakdown, region);

  if (!shownReport || holdsBothLevels) {
    return <UKLocalAreaMaps output={output} region={region} />;
  }

  if (blocked?.reason === 'older_versions') {
    return (
      <SectionPanel>
        <Stack style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
          <Text style={NOTE_STYLE}>
            Local-area impacts are calculated only on the current version of the model, and this
            report’s results come from an earlier version.
            {blocked.rerun ? ' Re-running the report calculates both.' : ''}
          </Text>
          {blocked.rerun && (
            <Button type="button" size="sm" onClick={blocked.rerun}>
              Re-run the report and its local areas
            </Button>
          )}
        </Stack>
      </SectionPanel>
    );
  }

  if (blocked?.reason === 'no_local_area_dataset') {
    return (
      <Stack style={{ gap: spacing.md }}>
        <Text style={NOTE_STYLE}>
          This version of the model calculates local areas within national results, and this
          report’s results hold none.
        </Text>
        <UKLocalAreaMaps output={output} region={region} />
      </Stack>
    );
  }

  if (areaOutput) {
    return (
      <UKLocalAreaMaps
        output={areaOutput}
        region={region}
        withheld={withheld}
        missingLevelContent={
          <UKLocalAreaComputePanel breakdown={breakdown} showStartButton={false} />
        }
      />
    );
  }

  return (
    <SectionPanel>
      <UKLocalAreaComputePanel breakdown={breakdown} showStartButton={false} />
    </SectionPanel>
  );
}
