import { useState } from 'react';
import { IconChevronDown, IconChevronRight } from '@tabler/icons-react';
import {
  hasConstituencyImpacts,
  hasLocalAuthorityImpacts,
} from '@/adapters/societyWideOutputNormalizer';
import { ukLocalAreaBreakdownRequest } from '@/adapters/ukLocalAreaBreakdownAdapter';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import UKLocalAreaComputePanel, {
  UKLocalAreaComputeButton,
} from '@/components/report/UKLocalAreaComputePanel';
import {
  Collapsible,
  CollapsibleContent,
  Group,
  SegmentedControl,
  Stack,
  Text,
} from '@/components/ui';
import { congressionalDistrictScope } from '@/contexts/congressional-district/utils';
import { CongressionalDistrictDataProvider } from '@/contexts/CongressionalDistrictDataContext';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useUKLocalAreaOutput } from '@/hooks/useUKLocalAreaOutput';
import type { Geography } from '@/types/ingredients/Geography';
import type { Report } from '@/types/ingredients/Report';
import type { Simulation } from '@/types/ingredients/Simulation';
import { isUKLocalLevelGeography } from '@/utils/geographyUtils';
import BudgetaryImpactByProgramSubPage from './budgetary-impact/BudgetaryImpactByProgramSubPage';
import { ConstituencySubPage } from './ConstituencySubPage';
import DistributionalImpactWealthAverageSubPage from './distributional-impact/DistributionalImpactWealthAverageSubPage';
import DistributionalImpactWealthRelativeSubPage from './distributional-impact/DistributionalImpactWealthRelativeSubPage';
import WinnersLosersWealthDecileSubPage from './distributional-impact/WinnersLosersWealthDecileSubPage';
import { LocalAuthoritySubPage } from './LocalAuthoritySubPage';
import SocietyWideOverview from './SocietyWideOverview';

interface MigrationSubPageProps {
  output: SocietyWideReportOutput;
  runsBlocked?: boolean;
  report?: Report;
  simulations?: Simulation[];
  geographies?: Geography[];
}

function CollapsibleSection({
  label,
  right,
  defaultOpen = true,
  children,
}: {
  label: string;
  right?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [opened, setOpened] = useState(defaultOpen);
  const ChevronIcon = opened ? IconChevronDown : IconChevronRight;

  return (
    <Collapsible open={opened} onOpenChange={setOpened}>
      <div
        style={{
          paddingTop: spacing['3xl'],
          borderTop: `1px solid ${colors.border.light}`,
        }}
      >
        <Group justify="space-between" align="center">
          <button
            type="button"
            onClick={() => setOpened(!opened)}
            style={{
              all: 'unset',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <Group gap="xs" align="center">
              <ChevronIcon size={14} color={colors.text.secondary} />
              <Text
                size="xs"
                fw={typography.fontWeight.semibold}
                c={colors.text.secondary}
                className="tw:uppercase"
                style={{ letterSpacing: '0.06em' }}
              >
                {label}
              </Text>
            </Group>
          </button>
          {opened && right}
        </Group>
      </div>
      <CollapsibleContent>
        <Stack gap="xl" style={{ paddingTop: spacing.xl }}>
          {children}
        </Stack>
      </CollapsibleContent>
    </Collapsible>
  );
}

type DistributionalMode = 'absolute' | 'relative' | 'intra-decile';

const DISTRIBUTIONAL_MODE_OPTIONS = [
  { label: 'Absolute decile impacts', value: 'absolute' as DistributionalMode },
  { label: 'Relative decile impacts', value: 'relative' as DistributionalMode },
  { label: 'Intra-decile impacts', value: 'intra-decile' as DistributionalMode },
];

export function canShowCongressionalDistrictImpactCard({
  countryId,
  reformPolicyId,
  baselinePolicyId,
  year,
  region,
}: {
  countryId: string;
  reformPolicyId?: string | null;
  baselinePolicyId?: string | null;
  year?: string | null;
  region?: string | null;
}): boolean {
  if (countryId !== 'us' || !reformPolicyId || !baselinePolicyId || !year) {
    return false;
  }
  return congressionalDistrictScope(region) !== null;
}

/**
 * The UK constituency and local authority sections. A result that holds
 * its area impacts (an older saved report), or comes from a release before
 * .py 6.10.0, shows what it holds. One without them (.py 6.10.0 on) puts
 * the compute button in each opened section's header:
 * a click in either sends the report's one breakdown request, both
 * sections show its progress, and both show the maps when it completes.
 */
function UKLocalAreaSections({
  output,
  report,
  simulations,
}: {
  output: SocietyWideReportOutput;
  report?: Report;
  simulations?: Simulation[];
}) {
  const request = ukLocalAreaBreakdownRequest({ report, simulations });
  const { canCompute, breakdown, areaOutput, withheld } = useUKLocalAreaOutput(output, request);
  // Each section decides on its own level: a missing level offers the
  // breakdown when the result's release serves one. Otherwise the section
  // shows its subpage as before.
  const shownOutput = areaOutput ?? output;
  const offerConstituencies = canCompute && !hasConstituencyImpacts(shownOutput);
  const offerLocalAuthorities = canCompute && !hasLocalAuthorityImpacts(shownOutput);
  const computeButton = <UKLocalAreaComputeButton breakdown={breakdown} />;
  const computePanel = <UKLocalAreaComputePanel breakdown={breakdown} showStartButton={false} />;

  return (
    <>
      <CollapsibleSection
        label="Constituency impact"
        defaultOpen={false}
        right={offerConstituencies ? computeButton : undefined}
      >
        {offerConstituencies ? (
          computePanel
        ) : (
          <ConstituencySubPage
            output={shownOutput}
            withheld={withheld?.constituency}
            region={request?.region}
          />
        )}
      </CollapsibleSection>

      <CollapsibleSection
        label="Local authority impact"
        defaultOpen={false}
        right={offerLocalAuthorities ? computeButton : undefined}
      >
        {offerLocalAuthorities ? (
          computePanel
        ) : (
          <LocalAuthoritySubPage
            output={shownOutput}
            withheld={withheld?.local_authority}
            region={request?.region}
          />
        )}
      </CollapsibleSection>
    </>
  );
}

export default function MigrationSubPage({
  output,
  runsBlocked,
  report,
  simulations,
  geographies,
}: MigrationSubPageProps) {
  const countryId = useCurrentCountry();
  const [wealthMode, setWealthMode] = useState<DistributionalMode>('absolute');

  // UK constituency/local authority sections: only for national or country-level reports
  const hasLocalLevelGeography = geographies?.some((g) => isUKLocalLevelGeography(g));
  const showUKGeographySections = countryId === 'uk' && !hasLocalLevelGeography;

  // Congressional district provider props
  const reformPolicyId = simulations?.[1]?.policyId;
  const baselinePolicyId = simulations?.[0]?.policyId;
  const year = report?.year;
  const region = simulations?.[0]?.populationId;
  const canShowCongressional = canShowCongressionalDistrictImpactCard({
    countryId,
    reformPolicyId,
    baselinePolicyId,
    year,
    region,
  });

  const stackChildren = (
    <>
      <SocietyWideOverview output={output} showCongressionalCard={canShowCongressional} />

      {countryId === 'uk' && (
        <CollapsibleSection label="Budgetary impact by program" defaultOpen={false}>
          <BudgetaryImpactByProgramSubPage output={output} />
        </CollapsibleSection>
      )}

      {countryId === 'uk' && (
        <CollapsibleSection
          label="Wealth distributional analysis"
          defaultOpen={false}
          right={
            <SegmentedControl
              value={wealthMode}
              onValueChange={(value) => setWealthMode(value as DistributionalMode)}
              size="xs"
              options={DISTRIBUTIONAL_MODE_OPTIONS}
            />
          }
        >
          {wealthMode === 'absolute' && (
            <DistributionalImpactWealthAverageSubPage output={output} />
          )}
          {wealthMode === 'relative' && (
            <DistributionalImpactWealthRelativeSubPage output={output} />
          )}
          {wealthMode === 'intra-decile' && <WinnersLosersWealthDecileSubPage output={output} />}
        </CollapsibleSection>
      )}

      {showUKGeographySections && (
        <UKLocalAreaSections output={output} report={report} simulations={simulations} />
      )}
    </>
  );

  return (
    <Stack gap="xl">
      {canShowCongressional ? (
        <CongressionalDistrictDataProvider
          reformPolicyId={reformPolicyId ?? ''}
          baselinePolicyId={baselinePolicyId ?? ''}
          year={year ?? ''}
          region={region}
          runsBlocked={runsBlocked}
        >
          {stackChildren}
        </CongressionalDistrictDataProvider>
      ) : (
        stackChildren
      )}
    </Stack>
  );
}
