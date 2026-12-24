import type { ComponentType, ReactNode } from 'react';
import PolicyValuesTable, { provisionsColumn } from '@/components/flagship/PolicyValuesTable';
import { useV2ReportDynamic } from '@/hooks/useV2ReportDynamic';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';

/**
 * The dynamics a report ran with: each value each side set, beside its
 * default. Nothing for a report that ran with none.
 */
export default function ReportDynamics({
  countryId,
  year,
  baselineDynamicId,
  reformDynamicId,
}: {
  countryId: string;
  /** The report's year: each value is the one in force in it. */
  year: string;
  baselineDynamicId?: string | null;
  /** Left out for a report that runs no reform, which has no "Reform" column. */
  reformDynamicId?: string | null;
  /** The card to draw the section in, with its title; without one, the table draws its own. */
  card?: ComponentType<{ title: string; children: ReactNode }>;
}) {
  const { catalog } = useV3ModelAssumptions();
  const baseline = useV2ReportDynamic(countryId, baselineDynamicId, year);
  const reform = useV2ReportDynamic(countryId, reformDynamicId, year);
  const sides = [baseline, reform];
  if (sides.every((side) => side.status === 'none')) {
    return null;
  }
  const failed = sides.filter((side) => side.status === 'error');
  const loading = sides.some((side) => side.status === 'loading');
  return (
    <PolicyValuesTable
      title="Model assumptions"
      parameters={catalog.parameters}
      year={year}
      currentLawHeading="Default value"
      columns={[
        provisionsColumn(baseline.dynamics, 'Baseline'),
        ...(reformDynamicId === undefined ? [] : [provisionsColumn(reform.dynamics, 'Reform')]),
      ]}
      status={failed.length > 0 ? 'error' : loading ? 'loading' : 'ready'}
      onRetry={() => Promise.all(failed.map((side) => side.retry()))}
    />
  );
}
