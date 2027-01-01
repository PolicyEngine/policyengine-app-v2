import { useState } from 'react';
import { IconClipboard, IconClipboardCheck, IconCode, IconExternalLink } from '@tabler/icons-react';
import type { PolicyEngineBundle } from '@/api/societyWideCalculation';
import {
  Button,
  Group,
  Stack,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { trackPythonCodeCopied } from '@/utils/analytics';
import { releaseText } from '@/utils/executionBundle';
import { getColabLink } from '@/utils/reproducibilityCode';

export interface PythonCodeBlockProps {
  countryId: string;
  /** The block's heading, which also names its section. */
  title: string;
  /** The code's rows; none when the code can't be written, and `unavailableReason` says why. */
  lines: readonly string[];
  /** Why there is no code, shown in place of it. */
  unavailableReason: string | null;
  /** The .py version the code pins, if any, which the card names. */
  policyengineVersion?: string | null;
  policyengineBundle?: PolicyEngineBundle;
  modelVersion?: string | null;
  /** The dataset the code selects; left out for a household, whose calculation uses none. */
  datasetName?: string | null;
}

/**
 * The most height the code shows before it scrolls: 400 px of rows between
 * its top and bottom padding.
 */
const CODE_MAX_HEIGHT = `calc(400px + 2 * ${spacing.lg})`;

/**
 * One block of Python code in app v3: its title, the country's notebook
 * link and the .py version the code pins, then the code with a copy button,
 * or the reason there is none. The household report's code and the API v2
 * economy report's Python tab both draw their blocks with it.
 */
export default function PythonCodeBlock({
  countryId,
  title,
  lines,
  unavailableReason,
  policyengineVersion,
  policyengineBundle,
  modelVersion,
  datasetName,
}: PythonCodeBlockProps) {
  const release = releaseText(
    {
      ...policyengineBundle,
      model_package: policyengineBundle?.model_package ?? `policyengine-${countryId}`,
      model_version: modelVersion,
      dataset: policyengineBundle?.dataset ?? datasetName,
    },
    { usesDataset: datasetName !== undefined }
  );
  const [copied, setCopied] = useState(false);
  const codeText = lines.join('\n');
  const colabLink = getColabLink(countryId);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      trackPythonCodeCopied();
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy code:', err);
    }
  };

  return (
    <section aria-label={title}>
      <h3 className="tw:text-xl tw:font-bold tw:text-gray-900 tw:mb-md">{title}</h3>

      <Stack className="tw:gap-lg">
        {/* Instructions card */}
        <div
          className="tw:p-lg"
          style={{
            backgroundColor: colors.background.primary,
            borderRadius: spacing.radius.container,
            border: `1px solid ${colors.border.light}`,
          }}
        >
          <Group className="tw:gap-md tw:items-center">
            <div
              className="tw:flex tw:items-center tw:justify-center tw:shrink-0"
              style={{
                width: 36,
                height: 36,
                backgroundColor: colors.gray[100],
                borderRadius: spacing.radius.element,
              }}
            >
              <IconCode size={20} color={colors.gray[600]} stroke={1.5} />
            </div>
            <div className="tw:flex-1">
              {lines.length > 0 ? (
                <Text className="tw:text-sm tw:mb-xs" style={{ color: colors.text.primary }}>
                  Run the code below in a{' '}
                  {colabLink ? (
                    <a
                      href={colabLink}
                      target="_blank"
                      rel="noreferrer"
                      className="tw:text-primary-600 tw:hover:underline tw:text-sm"
                    >
                      Python notebook
                      <IconExternalLink
                        size={12}
                        style={{
                          marginLeft: spacing.xs,
                          verticalAlign: 'middle',
                          display: 'inline',
                        }}
                      />
                    </a>
                  ) : (
                    'Python notebook'
                  )}{' '}
                  to reproduce the results.
                </Text>
              ) : null}
              {policyengineVersion ? (
                <Text className="tw:text-sm tw:mb-xs" style={{ color: colors.text.secondary }}>
                  Formulated with policyengine.py {policyengineVersion}
                </Text>
              ) : null}
              <Text className="tw:text-sm" style={{ color: colors.text.secondary }}>
                {release && `${release}.`}
                {datasetName && !policyengineBundle?.data_version && ' Data release not recorded.'}
                {datasetName &&
                  ' Python selects the dataset by name and does not pin its revision.'}
              </Text>
            </div>
          </Group>
        </div>

        {lines.length === 0 ? (
          <Text role="status">{unavailableReason}</Text>
        ) : (
          <div
            className="tw:overflow-hidden"
            style={{
              backgroundColor: colors.background.primary,
              borderRadius: spacing.radius.container,
              border: `1px solid ${colors.border.light}`,
            }}
          >
            {/* Header with copy button */}
            <Group
              className="tw:justify-between tw:items-center tw:px-lg tw:py-sm"
              style={{
                borderBottom: `1px solid ${colors.border.light}`,
                backgroundColor: colors.gray[50],
              }}
            >
              <Text className="tw:text-sm" style={{ color: colors.text.secondary }}>
                Python
              </Text>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleCopy}
                    aria-label="Copy code to clipboard"
                    className="tw:h-8 tw:w-8"
                  >
                    {copied ? (
                      <IconClipboardCheck size={16} color={colors.primary[600]} />
                    ) : (
                      <IconClipboard size={16} color={colors.text.secondary} />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="left">
                  {copied ? 'Copied!' : 'Copy to clipboard'}
                </TooltipContent>
              </Tooltip>
            </Group>

            {/* Code content. Its padding is inside what scrolls, so a row cut
                off at the bottom runs to the border, and the space below the
                last row matches the space above the first. */}
            <div style={{ backgroundColor: colors.white }}>
              <code
                className="tw:bg-transparent tw:block tw:text-sm tw:font-mono"
                style={{
                  whiteSpace: 'pre',
                  overflow: 'auto',
                  maxHeight: CODE_MAX_HEIGHT,
                  fontSize: typography.fontSize.sm,
                  lineHeight: typography.lineHeight.relaxed,
                  border: 'none',
                  padding: spacing.lg,
                }}
              >
                {codeText}
              </code>
            </div>
          </div>
        )}
      </Stack>
    </section>
  );
}
