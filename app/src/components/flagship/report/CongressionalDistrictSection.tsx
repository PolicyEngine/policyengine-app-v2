import type { ReactNode } from 'react';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import DistrictImpactCard from '@/components/flagship/report/DistrictImpactCard';
import StateDistrictComputePanel from '@/components/flagship/report/StateDistrictComputePanel';
import { Button, Stack, Text } from '@/components/ui';
import { useReportCalculationRoutes } from '@/contexts/ReportCalculationRoutesContext';
import { colors, spacing, typography } from '@/designTokens';
import { useCongressionalDistrictImpacts } from '@/hooks/useCongressionalDistrictImpacts';

/** The bordered box the panel and the notice sit in. */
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
 * A US report's Districts tab content, inside its
 * CongressionalDistrictDataProvider. A state report maps its own result's
 * districts, as before. A nationwide report maps each state's own report
 * on that state's data, never the districts stored on the nationwide
 * result, and the map appears once a state is in and fills in state by
 * state, with the states still to come not called missing. On the API v1
 * routes the panel looks up each state's saved result and offers Compute
 * for the rest. On an API v2 report page each state's API v2 report is
 * asked for while the tab is `open`, with no Compute; beside a nationwide
 * run on an older version the tab explains that district impacts are
 * calculated only on the current version, and offers the report's owner
 * the page's re-run of the report and then its districts
 * (useCongressionalDistrictImpacts).
 */
export default function CongressionalDistrictSection({
  output,
  open = true,
}: {
  output: SocietyWideReportOutput;
  /**
   * Whether the tab is open now. Its content stays drawn once it has
   * opened; while it is hidden, an API v2 report page asks for no state's
   * report, for example when a budget window shows another year.
   */
  open?: boolean;
}) {
  const routes = useReportCalculationRoutes();
  const { scope, districts, runs, pendingStates, failedStates, blocked } =
    useCongressionalDistrictImpacts(output, { open });

  if (blocked?.reason === 'older_versions') {
    return (
      <SectionPanel>
        <Stack style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
          <Text style={NOTE_STYLE}>
            District impacts are calculated only on the current version of the model, and this
            report’s results come from an earlier version.
            {blocked.rerun ? ' Re-running the report calculates both.' : ''}
          </Text>
          {blocked.rerun && (
            <Button type="button" size="sm" onClick={blocked.rerun}>
              Re-run the report and its districts
            </Button>
          )}
        </Stack>
      </SectionPanel>
    );
  }

  if (scope !== 'nationwide' || !runs) {
    return <DistrictImpactCard output={output} />;
  }

  return (
    <Stack style={{ gap: spacing.md }}>
      {runs.status !== 'complete' && (
        <SectionPanel>
          {/* On the API v2 routes the states are asked for when the tab opens: nothing to start. */}
          <StateDistrictComputePanel runs={runs} showStartButton={routes !== 'v2'} />
        </SectionPanel>
      )}
      {districts && (
        <DistrictImpactCard
          districts={districts}
          pendingStates={pendingStates}
          failedStates={failedStates}
        />
      )}
    </Stack>
  );
}
