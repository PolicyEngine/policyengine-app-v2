import { useContext, type ReactNode } from 'react';
import { IconInfoCircle } from '@tabler/icons-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { colors, spacing, typography } from '@/designTokens';

/** A chart's note on what it shows. A picture, which nobody can open a note in, has none. */
export default function ChartExplanation({
  children,
  compact = false,
}: {
  children: ReactNode;
  compact?: boolean;
}) {
  const { look } = useContext(ReportLookContext);
  if (look === 'picture') {
    return null;
  }
  if (!compact) {
    return <>{children}</>;
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label="About this chart"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: spacing.xs,
            background: 'transparent',
            border: 0,
            padding: 0,
            color: colors.text.secondary,
            fontSize: typography.fontSize.xs,
            cursor: 'help',
          }}
        >
          <IconInfoCircle size={14} /> About this chart
        </button>
      </TooltipTrigger>
      <TooltipContent
        arrow={false}
        sideOffset={4}
        // White with a grey border, as InfoIconButton's explanation is. The note's
        // own pale grey, for a chart opened large, would be too faint in here.
        className="tw:bg-popover tw:text-popover-foreground tw:border tw:py-2 tw:shadow-md tw:[&_*]:text-inherit! tw:[&_*]:text-xs!"
        style={{ maxWidth: '45ch' }}
      >
        {children}
      </TooltipContent>
    </Tooltip>
  );
}
