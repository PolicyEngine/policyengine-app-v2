/**
 * HouseholdReproducibility - Shows Python code to reproduce household simulation results
 *
 * Ported from policyengine-app v1:
 * https://github.com/PolicyEngine/policyengine-app/blob/main/src/pages/household/output/HouseholdReproducibility.jsx
 */
import { useState } from 'react';
import PythonCodeBlock from '@/components/flagship/report/PythonCodeBlock';
import { Group, Stack, Switch, Text } from '@/components/ui';
import {
  getHouseholdReproducibilityCode,
  getHouseholdReproductionUnavailableReason,
  type HouseholdReproduction,
} from '@/utils/reproducibilityCode';

interface HouseholdReproducibilityProps {
  countryId: string;
  year: string | null;
  simulations: HouseholdReproduction[];
  /** Offers a switch that ends each block with a pandas DataFrame of its results. */
  offerDataFrame?: boolean;
}

export default function HouseholdReproducibility({
  countryId,
  year: reportYear,
  simulations,
  offerDataFrame = false,
}: HouseholdReproducibilityProps) {
  const [earningVariation, setEarningVariation] = useState(false);
  const [includeDataFrame, setIncludeDataFrame] = useState(false);
  const year = reportYear && /^\d{4}$/.test(reportYear) ? Number(reportYear) : null;

  return (
    <Stack className="tw:gap-lg">
      <h2 className="tw:text-2xl tw:font-bold tw:text-gray-900">Reproduce these results</h2>
      <Text>
        When reproduction is available, run each simulation in a separate, fresh Python notebook.
        Each block uses that simulation's household, policy, resolved package versions, and SPM
        settings.
      </Text>
      <Group className="tw:gap-sm tw:items-center">
        <Text className="tw:text-sm">Include earning variation</Text>
        <Switch
          aria-label="Include earning variation"
          checked={earningVariation}
          onCheckedChange={setEarningVariation}
        />
      </Group>
      {offerDataFrame && (
        <Group className="tw:gap-sm tw:items-center">
          <Text className="tw:text-sm">Include a pandas DataFrame</Text>
          <Switch
            aria-label="Include a pandas DataFrame"
            checked={includeDataFrame}
            onCheckedChange={setIncludeDataFrame}
          />
        </Group>
      )}
      {simulations.length === 0 ? <Text>No simulations are available to reproduce.</Text> : null}
      {simulations.map((simulation) => (
        <HouseholdSimulationCode
          key={simulation.role}
          countryId={countryId}
          simulation={simulation}
          year={year}
          earningVariation={earningVariation}
          includeDataFrame={offerDataFrame && includeDataFrame}
        />
      ))}
    </Stack>
  );
}

function HouseholdSimulationCode({
  countryId,
  simulation,
  year,
  earningVariation,
  includeDataFrame,
}: {
  countryId: string;
  simulation: HouseholdReproduction;
  year: number | null;
  earningVariation: boolean;
  includeDataFrame: boolean;
}) {
  const lines = getHouseholdReproducibilityCode(countryId, simulation, year, {
    earningVariation,
    includeDataFrame,
  });
  return (
    <PythonCodeBlock
      countryId={countryId}
      title={simulation.role === 'baseline' ? 'Baseline simulation' : 'Reform simulation'}
      lines={lines}
      unavailableReason={getHouseholdReproductionUnavailableReason(countryId, simulation, year)}
      policyengineVersion={simulation.policyengineVersion}
      countryPackageVersion={simulation.modelVersion}
    />
  );
}
