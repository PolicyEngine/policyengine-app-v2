import PolicyValuesTable, { provisionsColumn } from '@/components/flagship/PolicyValuesTable';
import { useV2ReportDynamic } from '@/hooks/useV2ReportDynamic';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';

/**
 * The dynamics a report ran with, in the card "Policy changes" has, with
 * its columns named the same way: each value each side sets, beside its
 * default, with a row for each period and its dates. Nothing for a report
 * that ran with none.
 */
export default function ReportDynamics({
  countryId,
  year,
  baselineDynamicId,
  reformDynamicId,
  customBaseline,
  baselineName,
}: {
  countryId: string;
  /** The report's year, which the dynamics are read for. */
  year: string;
  baselineDynamicId?: string | null;
  /** Left out for a report that runs no reform, which has no "After" column. */
  reformDynamicId?: string | null;
  /**
   * Whether the report's baseline has a policy or a dynamic of its own. When
   * given, the table shows the baseline's column exactly when it has, as the
   * report's "Policy changes" table does; without it, always.
   */
  customBaseline?: boolean;
  /**
   * The baseline's name, as the report's "Policy changes" heads its column;
   * "Baseline" without one, as for a baseline with a dynamic and no policy.
   */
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
  const baselineColumn = customBaseline !== false || Boolean(baselineDynamicId);
  const columns = [
    // A baseline with no dynamic sets nothing: its column shows the default values plain.
    ...(baselineColumn
      ? [
          {
            ...provisionsColumn(baseline.dynamics, baselineName || 'Baseline'),
            comparedWith: !baselineDynamicId,
          },
        ]
      : []),
    ...(reformDynamicId === undefined ? [] : [provisionsColumn(reform.dynamics, 'After')]),
  ];
  return (
    <PolicyValuesTable
      title="Model assumptions"
      parameters={modelAssumptions.catalog.parameters}
      currentLawHeading="Default value"
      columns={columns}
      status={failed.length > 0 ? 'error' : loading ? 'loading' : 'ready'}
      onRetry={() => Promise.all(failed.map((side) => side.retry()))}
    />
  );
}
