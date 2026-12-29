import { useState } from 'react';
import { IconCheck, IconCopy } from '@tabler/icons-react';
import { ErrorState } from '@/components/flagship/states';
import { Button } from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { describeCalculationError } from '@/libs/flagship/calculationError';

/**
 * A failed report, said plainly: what went wrong and what to do — try
 * again, or take the reform back to Build to edit — with the API's
 * reference and raw message kept for whoever debugs it.
 */
export default function ReportCalculationError({
  message,
  messageIsPlain = false,
  onEdit,
  onRetry,
  scope,
  currentLawAlone = false,
}: {
  message?: string | null;
  /**
   * The message is a sentence about the report's own inputs, as a household
   * report's is ('The model has no input named …'): it shows as it is, in
   * place of general advice, with no technical details to unfold.
   */
  messageIsPlain?: boolean;
  /** Where the reform ran: "nationwide", "UK-wide", "for Wales". */
  scope?: string;
  /** The report runs current law alone: the words speak of the report, not of a reform. */
  currentLawAlone?: boolean;
  /** Puts the report's reform back in the draft; absent, Build opens blank. */
  onEdit?: () => void;
  /**
   * Calculates the report again (on an API v2 report page, its re-run),
   * for a failure that trying again may fix. Absent, trying again reloads
   * the page.
   */
  onRetry?: () => unknown;
}) {
  const nav = useAppNavigate();
  const countryId = useCurrentCountry();
  const [copied, setCopied] = useState(false);
  const plainMessage = messageIsPlain ? message : undefined;
  // A plain message is not read as a server's answer, whatever numbers it has.
  const summary = describeCalculationError(plainMessage ? null : message, scope, {
    currentLawAlone,
  });
  const retry = summary.retryable ? (onRetry ?? (() => window.location.reload())) : undefined;

  const copyReference = async () => {
    if (!summary.reference) {
      return;
    }
    try {
      await navigator.clipboard.writeText(summary.reference);
      setCopied(true);
    } catch {
      // Clipboard access can be refused; the id stays visible to copy by hand.
    }
  };

  return (
    <ErrorState
      title={summary.title}
      description={
        plainMessage ? (
          // It can name a parameter or an input, which has no space to break at.
          <span style={{ overflowWrap: 'anywhere' }}>{plainMessage}</span>
        ) : (
          summary.body
        )
      }
      onRetry={retry}
      actions={
        <Button
          variant={retry ? 'outline' : 'default'}
          onClick={() => {
            onEdit?.();
            nav.push(`/${countryId}/build`);
          }}
        >
          {onEdit ? 'Edit in Build' : 'Back to Build'}
        </Button>
      }
    >
      {summary.reference && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: spacing.sm,
            fontSize: typography.fontSize.xs,
            color: colors.text.tertiary,
          }}
        >
          Reference
          <code
            style={{
              fontFamily: typography.fontFamily.mono,
              color: colors.text.secondary,
              wordBreak: 'break-all',
            }}
          >
            {summary.reference}
          </code>
          <button
            type="button"
            onClick={copyReference}
            aria-label={copied ? 'Reference copied' : 'Copy reference'}
            className="tw:cursor-pointer tw:bg-transparent tw:hover:bg-gray-100"
            style={{
              display: 'inline-flex',
              padding: 2,
              border: 'none',
              borderRadius: spacing.radius.element,
              color: copied ? colors.primary[600] : colors.text.tertiary,
            }}
          >
            {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
          </button>
        </div>
      )}

      {!plainMessage && (
        <details>
          <summary
            className="tw:cursor-pointer"
            style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}
          >
            Technical details
          </summary>
          <pre
            style={{
              margin: `${spacing.sm} 0 0`,
              padding: spacing.sm,
              borderRadius: spacing.radius.element,
              background: colors.gray[50],
              fontSize: typography.fontSize.xs,
              fontFamily: typography.fontFamily.mono,
              color: colors.text.secondary,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {summary.detail}
          </pre>
        </details>
      )}
    </ErrorState>
  );
}
