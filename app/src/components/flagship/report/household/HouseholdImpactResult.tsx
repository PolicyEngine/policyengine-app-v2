import { useContext, useState, type CSSProperties } from 'react';
import HouseholdBreakdowns, {
  HOUSEHOLD_BREAKDOWN_ANALYTICS_NAMES,
  HOUSEHOLD_BREAKDOWN_VIEWS,
  type HouseholdBreakdownSource,
  type HouseholdBreakdownView,
} from '@/components/flagship/report/household/HouseholdBreakdowns';
import HouseholdChangesTable, {
  LineName,
  type DescribeVariable,
} from '@/components/flagship/report/household/HouseholdChangesTable';
import { householdMetrics } from '@/components/flagship/report/household/householdMetrics';
import { effectColor, signedMoney } from '@/components/flagship/report/household/householdMoney';
import { HouseholdOutputTabs } from '@/components/flagship/report/household/householdResultParts';
import ReportHeadlineNumbers from '@/components/flagship/ReportHeadlineNumbers';
import { Text } from '@/components/ui';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { colors, spacing, typography } from '@/designTokens';
import type { CountryId } from '@/libs/countries';
import type { FlagshipHouseholdImpact } from '@/libs/flagship/householdRun';
import { trackHouseholdOutputViewed, type HouseholdOutputTab } from '@/utils/analytics';

/** An amount in the list "What changes": never broken after its sign. */
const LIST_AMOUNT: CSSProperties = { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };

const VIEW_OPTIONS: ReadonlyArray<{ value: 'summary' | HouseholdBreakdownView; label: string }> = [
  { value: 'summary', label: 'Summary' },
  ...HOUSEHOLD_BREAKDOWN_VIEWS,
];

/** Each output tab as analytics names it. */
const VIEW_ANALYTICS_NAMES: Record<'summary' | HouseholdBreakdownView, HouseholdOutputTab> = {
  summary: 'summary',
  ...HOUSEHOLD_BREAKDOWN_ANALYTICS_NAMES,
};

/**
 * A household's result: the change in its net income first, then the
 * largest changes that drive it, then the table of every tax, credit and
 * benefit the reform changes, each once. Given the household run, a
 * switcher above the table also offers the v2 household report's
 * breakdowns of it.
 */
export default function HouseholdImpactResult({
  impact,
  summary,
  breakdowns,
  variationStartedAt,
  onVariationOpen,
  countryId,
  describe,
}: {
  impact: FlagshipHouseholdImpact;
  /** The household the result is for, e.g. "Single · no children · $50,000 earnings · Ohio · 2026". */
  summary: string;
  /** The household run the v2 breakdowns read; without it, only the summary shows. */
  breakdowns?: HouseholdBreakdownSource;
  /** When the household's variation run started, if it has: its bar carries on from there. */
  variationStartedAt?: number;
  /** Called when a variation output opens. */
  onVariationOpen?: () => void;
  /** The household's country: its currency. */
  countryId: CountryId;
  /** A model variable's description, for the tip beside each line. */
  describe?: DescribeVariable;
}) {
  const [view, setView] = useState<'summary' | HouseholdBreakdownView>('summary');
  const { look } = useContext(ReportLookContext);
  const inPicture = look === 'picture';
  // Nobody can open another output in a link's picture.
  const offeredBreakdowns = inPicture ? undefined : breakdowns;
  const { netIncome } = impact;
  const change = Math.round(netIncome.change);

  // The changes that drive the result, largest first: what a reader looks for
  // next. They are the table's own rows, so each has the same name and amount
  // in both, signed by what it does to net income (a tax that rises reads negative).
  const changed = impact.changes
    .filter((line) => Math.round(line.effect) !== 0)
    .sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
  const drivers = changed.slice(0, inPicture ? 3 : 4);
  const moreCount = changed.length - drivers.length;

  return (
    // No frame or title of its own: the household's panel names it, and the
    // result, its tables and its charts take the panel's full width.
    <section
      aria-label="Household impact"
      style={{ display: 'flex', flexDirection: 'column', gap: spacing.lg, minWidth: 0 }}
    >
      {/* The picture's own heading says who the household is. */}
      {!inPicture && (
        <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
          {summary}
        </Text>
      )}

      {/* The headline, then what drives it, so the result reads at a glance. */}
      <ReportHeadlineNumbers
        metrics={householdMetrics(netIncome, countryId, { runsReform: true })}
      />
      {(drivers.length > 0 || !!impact.explanations?.length) && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: spacing.sm,
            padding: spacing.lg,
            borderRadius: spacing.radius.feature,
            border: `1px solid ${colors.border.light}`,
          }}
        >
          <span
            style={{
              fontSize: typography.fontSize.xs,
              fontWeight: typography.fontWeight.medium,
              color: colors.text.secondary,
            }}
          >
            What changes
          </span>
          {impact.explanations?.map((text) => (
            <Text key={text} size="sm">
              {text}
            </Text>
          ))}
          {drivers.map((line) => (
            <div
              key={line.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: spacing.md,
                fontSize: typography.fontSize.sm,
              }}
            >
              <span style={{ color: colors.text.primary }}>
                <LineName line={line} describe={describe} />
              </span>
              <span
                style={{
                  ...LIST_AMOUNT,
                  fontWeight: typography.fontWeight.medium,
                  color: effectColor(line.effect),
                }}
              >
                {signedMoney(line.effect, countryId)}
              </span>
            </div>
          ))}
          {moreCount > 0 &&
            (offeredBreakdowns ? (
              <button
                type="button"
                onClick={() => {
                  trackHouseholdOutputViewed({
                    countryId,
                    tab: VIEW_ANALYTICS_NAMES['net-income'],
                  });
                  setView('net-income');
                }}
                className="tw:cursor-pointer tw:self-start tw:border-0 tw:bg-transparent tw:p-0 tw:underline"
                style={{ fontSize: typography.fontSize.sm, color: colors.primary[700] }}
              >
                and {moreCount} more
              </button>
            ) : (
              <span style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
                and {moreCount} more
              </span>
            ))}
          {!inPicture && changed.length > 1 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: spacing.md,
                paddingTop: spacing.sm,
                borderTop: `1px solid ${colors.border.light}`,
                fontSize: typography.fontSize.sm,
                fontWeight: typography.fontWeight.medium,
              }}
            >
              <span style={{ color: colors.text.primary }}>Net income</span>
              <span style={{ ...LIST_AMOUNT, color: effectColor(change) }}>
                {signedMoney(change, countryId)}
              </span>
            </div>
          )}
        </div>
      )}

      {offeredBreakdowns && (
        // A tab per output: the summary, then the v2 household report's breakdowns.
        <HouseholdOutputTabs
          options={VIEW_OPTIONS}
          selected={view}
          onSelect={(next) => {
            // Sent per tab opened: a click on the open tab sends nothing.
            if (next !== view) {
              trackHouseholdOutputViewed({ countryId, tab: VIEW_ANALYTICS_NAMES[next] });
            }
            setView(next);
          }}
        />
      )}

      {offeredBreakdowns && view !== 'summary' ? (
        <div style={{ minWidth: 0 }}>
          <HouseholdBreakdowns
            view={view}
            source={offeredBreakdowns}
            variationStartedAt={variationStartedAt}
            onVariationOpen={onVariationOpen}
          />
        </div>
      ) : (
        // In a picture, a household's many rows would be too small to read.
        !inPicture && (
          <HouseholdChangesTable
            impact={impact}
            countryId={countryId}
            describe={describe}
            showExplanations={false}
          />
        )
      )}
    </section>
  );
}
