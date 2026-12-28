import type { ComponentType, ReactNode } from 'react';
import PolicyValuesTable, { provisionsColumn } from '@/components/flagship/PolicyValuesTable';
import { LoadingStatus } from '@/components/flagship/report/household/householdResultParts';
import { ErrorState } from '@/components/flagship/states';
import { useV2ReportDynamic } from '@/hooks/useV2ReportDynamic';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';

const MODEL_ASSUMPTIONS_TITLE = 'Model assumptions';

/**
 * The dynamics a report ran with: each value each side set, beside its
 * default. Nothing for a report that ran with none. With a card, the card
 * holds the title, and this draws in it the table, or a message while the
 * dynamics load, when they can't be read or when they set no values;
 * without one, the table draws its own titled card.
 */
export default function ReportDynamics({
  countryId,
  year,
  baselineDynamicId,
  reformDynamicId,
  card: Card,
  customBaseline,
}: {
  countryId: string;
  /** The report's year: each value is the one in force in it. */
  year: string;
  baselineDynamicId?: string | null;
  /** Left out for a report that runs no reform, which has no "Reform" column. */
  reformDynamicId?: string | null;
  /** The card to draw the section in, with its title; without one, the table draws its own. */
  card?: ComponentType<{ title: string; children: ReactNode }>;
  /**
   * Whether the report's baseline has a policy or a dynamic of its own. When
   * given, the table shows a "Baseline" column exactly when it has, as the
   * report's "Policy" table does; without it, always.
   */
  customBaseline?: boolean;
  /** The baseline's name, as the report's "Policy changes" heads its column. */
  baselineName?: string | null;
}) {
  const modelAssumptions = useV3ModelAssumptions();
  const baseline = useV2ReportDynamic(countryId, baselineDynamicId, year);
  const reform = useV2ReportDynamic(countryId, reformDynamicId, year);
  const sides = [baseline, reform];
  if (sides.every((side) => side.status === 'none')) {
    return null;
  }
  const failed = sides.filter((side) => side.status === 'error');
  const loading = sides.some((side) => side.status === 'loading');
  const retry = () => Promise.all(failed.map((side) => side.retry()));
  const baselineColumn = customBaseline !== false || Boolean(baselineDynamicId);
  const columns = [
    // A baseline with no dynamic sets nothing: its column shows the default values plain.
    ...(baselineColumn
      ? [{ ...provisionsColumn(baseline.dynamics, 'Baseline'), comparedWith: !baselineDynamicId }]
      : []),
    ...(reformDynamicId === undefined ? [] : [provisionsColumn(reform.dynamics, 'Reform')]),
  ];
  if (!Card) {
    return (
      <PolicyValuesTable
        title={MODEL_ASSUMPTIONS_TITLE}
        parameters={modelAssumptions.catalog.parameters}
        year={year}
        currentLawHeading="Default value"
        columns={columns}
        status={failed.length > 0 ? 'error' : loading ? 'loading' : 'ready'}
        onRetry={retry}
      />
    );
  }
  // In a card, each state says what it is, as the household report's
  // Policy card does: loading, a failed read, or no values.
  return (
    <Card title={MODEL_ASSUMPTIONS_TITLE}>
      {failed.length > 0 ? (
        <ErrorState compact title="The report's dynamics could not be loaded" onRetry={retry} />
      ) : loading || modelAssumptions.status === 'loading' ? (
        <LoadingStatus>Loading the report&apos;s dynamics</LoadingStatus>
      ) : (
        <PolicyValuesTable
          label={MODEL_ASSUMPTIONS_TITLE}
          parameters={modelAssumptions.catalog.parameters}
          year={year}
          currentLawHeading="Default value"
          columns={columns}
          emptyText="The report's dynamics set no values"
        />
      )}
    </Card>
  );
}
