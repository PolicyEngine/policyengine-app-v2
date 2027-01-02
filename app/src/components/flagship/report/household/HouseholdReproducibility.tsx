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
  // A household that can't be written as code, such as one with a geography
  // id of 0, throws here, in render: the reason takes the code's place.
  let lines: string[] = [];
  let unavailableReason: string | null;
  try {
    unavailableReason = getHouseholdReproductionUnavailableReason(countryId, simulation, year, {
      earningVariation,
    });
    lines = getHouseholdReproducibilityCode(countryId, simulation, year, {
      earningVariation,
      includeDataFrame,
    });
  } catch (error) {
    unavailableReason = error instanceof Error ? error.message : String(error);
  }
  return (
    <PythonCodeBlock
      countryId={countryId}
      title={simulation.role === 'baseline' ? 'Baseline simulation' : 'Reform simulation'}
      lines={lines}
      unavailableReason={unavailableReason}
      policyengineVersion={simulation.policyengineVersion}
      policyengineBundle={simulation.policyengineBundle}
      modelVersion={simulation.modelVersion}
    />
  );
}
