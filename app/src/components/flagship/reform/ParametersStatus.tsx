import { IconSearch } from '@tabler/icons-react';
import { ErrorState, SkeletonLine, SkeletonRegion } from '@/components/flagship/states';
import { colors, spacing } from '@/designTokens';
import { useFlagshipMetadataStatus } from '@/hooks/useFlagshipMetadataStatus';
import { groupKeyFromPath } from '@/libs/flagship/parameterGroups';
import { useDraftListWords } from './draftListEditor';
import { ACTIONS_CELL, DraftTableFrame, ROW_GRID, VALUE_CELL, WIDE_ONLY } from './DraftTable';

/** The search bar and its filter row, as placeholders at their own size. */
export function SearchBarSkeleton() {
  return (
    <div>
      <div
        className="tw:border tw:border-border-light tw:shadow-sm"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: spacing.md,
          padding: `${spacing.lg} ${spacing.xl}`,
          borderRadius: spacing.radius.feature,
          background: colors.background.primary,
        }}
      >
        <IconSearch size={20} color={colors.text.tertiary} style={{ flexShrink: 0 }} />
        {/* The input's line box, so the bar is as tall as the real one. */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', height: 24 }}>
          <SkeletonLine width="55%" height={16} />
        </div>
      </div>
      <div style={{ display: 'flex', gap: spacing.sm, marginTop: spacing.sm }}>
        <SkeletonLine width={150} height={30} />
        <SkeletonLine width={140} height={30} />
        <SkeletonLine width={170} height={30} />
      </div>
    </div>
  );
}

/**
 * The reform table, or the model assumptions' (as the editor in context
 * says), with placeholder rows, over the placeholder of its search.
 */
function DraftTableSkeleton({ rows }: { rows: number }) {
  const count = Math.max(1, Math.min(rows, 8));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
      <DraftTableFrame grid={ROW_GRID}>
        {Array.from({ length: count }, (_, index) => (
          <div
            key={index}
            className={ROW_GRID}
            style={{
              padding: `${spacing.sm} ${spacing.lg}`,
              borderTop: index > 0 ? `1px solid ${colors.border.light}` : undefined,
            }}
          >
            <SkeletonLine width="60%" />
            <span className={WIDE_ONLY}>
              <SkeletonLine width="70%" />
            </span>
            <div className={VALUE_CELL}>
              <SkeletonLine height={36} />
            </div>
            <span className={WIDE_ONLY}>
              <SkeletonLine width="80%" height={12} />
            </span>
            <span className={ACTIONS_CELL} />
          </div>
        ))}
      </DraftTableFrame>
      <SearchBarSkeleton />
    </div>
  );
}

/** What Build waits on: its loading state, and how to ask again after a failure. */
export interface ParametersLoader {
  status: 'loading' | 'error' | 'ready';
  retry: () => unknown;
}

/**
 * Build waits on the model's parameters: the add bar has nothing to
 * search and the table cannot group breakdowns until they arrive. While
 * they load, placeholders hold the bar's place (and the table's, for a
 * draft of `paths`, a row per group as the table draws them); if they
 * fail, the error says so and asks for them again. `loader` names what is
 * awaited (on the v2 routes, the search file and the draft's parameters);
 * without one, the model's metadata.
 */
export default function ParametersStatus({
  paths = [],
  loader,
}: {
  paths?: string[];
  loader?: ParametersLoader;
}) {
  const metadata = useFlagshipMetadataStatus();
  const words = useDraftListWords();
  const awaited = loader ?? metadata;
  const rows = new Set(paths.map(groupKeyFromPath)).size;

  if (awaited.status === 'error') {
    return (
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <ErrorState title={words.loadFailed} onRetry={awaited.retry} />
      </div>
    );
  }

  return (
    <SkeletonRegion label="Loading parameters">
      {rows > 0 ? <DraftTableSkeleton rows={rows} /> : <SearchBarSkeleton />}
    </SkeletonRegion>
  );
}
