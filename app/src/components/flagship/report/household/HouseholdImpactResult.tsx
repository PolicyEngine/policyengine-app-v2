import { useContext, useState } from 'react';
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
import type { HouseholdProgrammeChange } from '@/libs/flagship/householdProgrammeChanges';
import type { FlagshipHouseholdImpact, HouseholdLineChange } from '@/libs/flagship/householdRun';
import { trackHouseholdOutputViewed, type HouseholdOutputTab } from '@/utils/analytics';

type HouseholdView = 'summary' | HouseholdBreakdownView;

const VIEW_OPTIONS: ReadonlyArray<{ value: HouseholdView; label: string }> = [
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
 * taxes and benefits that make it up, then the credits and benefits
 * within them that the reform changes. Given the household run, a
 * switcher under the headline also offers the v2 household report's
 * breakdowns of it. Under one policy nothing changes: its net income leads,
 * and the breakdowns follow without the summary of changes.
 */
export default function HouseholdImpactResult({
  impact,
  summary,
  breakdowns,
  programmes,
  variationStartedAt,
  onVariationOpen,
  countryId,
  describe,
  runsReform = true,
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
  /**
   * The programmes the reform changes, from net income's tree, largest
   * first: "What changes" names them. Without them, it names the lines of
   * the summary tables.
   */
  programmes?: HouseholdProgrammeChange[];
  /** False when the household is calculated under one policy alone. */
  runsReform?: boolean;
}) {
  const [view, setView] = useState<HouseholdView>(runsReform ? 'summary' : 'net-income');
  const { look } = useContext(ReportLookContext);
  const inPicture = look === 'picture';
  // Nobody can open another output in a link's picture.
  const offeredBreakdowns = inPicture ? undefined : breakdowns;
  const { netIncome, components, programs } = impact;
  const change = Math.round(netIncome.change);

  // The changes that drive the result, largest first: what a reader looks for
  // next. Each programme that changes, signed by what it does to net income
  // (a tax that rises reads negative); else the summary's lines.
  const changed: { id: string; line: HouseholdLineChange; amount: number; effect: number }[] =
    programmes && programmes.length > 0
      ? programmes
          .filter((programme) => Math.round(programme.effect) !== 0)
          .map((programme) => ({
            id: programme.variable,
            line: {
              id: programme.variable,
              label: programme.label,
              variable: programme.variable,
              baseline: 0,
              reform: programme.change,
              change: programme.change,
              effect: programme.effect,
            },
            amount: programme.effect,
            effect: programme.effect,
          }))
      : [...programs, ...components]
          .filter((line) => Math.round(line.change) !== 0)
          .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
          .filter(
            (line, index, all) => all.findIndex((other) => other.label === line.label) === index
          )
          .map((line) => ({ id: line.id, line, amount: line.change, effect: line.effect }));
  const shownCount = programmes && programmes.length > 0 ? 4 : 3;
  const drivers = changed.slice(0, shownCount);
  const moreCount = changed.length - drivers.length;

  return (
    // No frame or title of its own: the household's panel names it, and the
    // result, its tables and its charts take the panel's full width.
    <section
      aria-label={runsReform ? 'Household impact' : 'Household net income'}
      style={{ display: 'flex', flexDirection: 'column', gap: spacing.lg, minWidth: 0 }}
    >
      {/* The picture's own heading says who the household is. */}
      {!inPicture && (
        <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
          {summary}
        </Text>
      )}

      {/* The headline, then what drives it, so the result reads at a glance. */}
      <ReportHeadlineNumbers metrics={householdMetrics(netIncome, countryId, { runsReform })} />
      {drivers.length > 0 && (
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
          {drivers.map(({ id: key, line, amount, effect }) => (
            <div
              key={key}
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
                  fontVariantNumeric: 'tabular-nums',
                  fontWeight: typography.fontWeight.medium,
                  color: effectColor(effect),
                }}
              >
                {signedMoney(amount, countryId)}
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
          {programmes && changed.length > 1 && (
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
              <span style={{ fontVariantNumeric: 'tabular-nums', color: effectColor(change) }}>
                {signedMoney(change, countryId)}
              </span>
            </div>
          )}
        </div>
      )}

      {offeredBreakdowns && (
        // A tab per output: the summary, then the v2 household report's breakdowns.
        <HouseholdOutputTabs
          options={runsReform ? VIEW_OPTIONS : HOUSEHOLD_BREAKDOWN_VIEWS}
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
        !inPicture &&
        runsReform && (
          <HouseholdChangesTable impact={impact} countryId={countryId} describe={describe} />
        )
      )}
    </section>
  );
}
