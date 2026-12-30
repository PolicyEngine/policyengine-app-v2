import { useContext, type ReactNode } from 'react';
import { PolicyEngineWatermark } from '@policyengine/ui-kit/display';
import { RunLoading } from '@/components/flagship/report/RunProgress';
import { ErrorState } from '@/components/flagship/states';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { colors, spacing, typography } from '@/designTokens';
import { CHART_PICTURE_ATTRIBUTE, CHART_PICTURE_FRAME } from '@/libs/flagship/sharedCharts';

/** What a chart has of the picture's height under the title. */
export const PICTURE_CHART_HEIGHT = 310;

/** A link's picture: what the chart is, for whom and when, PolicyEngine's mark, and the chart. */
export function PictureFrame({ title, children }: { title: string; children: ReactNode }) {
  const { heading } = useContext(ReportLookContext);
  return (
    <div
      {...{ [CHART_PICTURE_ATTRIBUTE]: '' }}
      style={{
        boxSizing: 'border-box',
        width: CHART_PICTURE_FRAME.width,
        minHeight: CHART_PICTURE_FRAME.height,
        padding: spacing.xl,
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.md,
        background: colors.white,
        fontFamily: typography.fontFamily.primary,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: spacing.lg,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <h1
            style={{
              margin: 0,
              fontSize: typography.fontSize.xl,
              fontWeight: typography.fontWeight.semibold,
              lineHeight: 1.25,
              color: colors.text.primary,
            }}
          >
            {heading?.title ?? title}
          </h1>
          {heading?.details && (
            <p
              style={{
                margin: 0,
                fontSize: typography.fontSize.sm,
                lineHeight: 1.5,
                color: colors.text.secondary,
              }}
            >
              {heading.details}
            </p>
          )}
        </div>
        <PolicyEngineWatermark styles={{ root: { flexShrink: 0 } }} />
      </div>
      {children}
    </div>
  );
}

/**
 * In place of a chart that a link's picture has none of. While it loads the
 * picture waits for it (`role="status"`); once it has failed, no picture is
 * taken (`role="alert"`).
 */
export function PictureWithoutChart({ title, failed }: { title: string; failed: boolean }) {
  return (
    <PictureFrame title={title}>
      {failed ? (
        <ErrorState compact title="This chart has no results to show" />
      ) : (
        <RunLoading label="Loading the chart" />
      )}
    </PictureFrame>
  );
}
