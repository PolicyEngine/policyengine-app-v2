import { useMemo } from 'react';
import type { V2SurveyHouseholds } from '@/api/v2SurveyHouseholds';
import HouseholdCanvas from '@/components/flagship/report/survey-households/HouseholdCanvas';
import HouseholdLegend from '@/components/flagship/report/survey-households/HouseholdLegend';
import {
  householdColours,
  householdIncomes,
  householdSizes,
  type HouseholdColourChoice,
  type HouseholdPosition,
  type HouseholdSizeChoice,
} from '@/components/flagship/report/survey-households/householdValues';
import {
  INCOME_TICKS,
  incomePosition,
} from '@/components/flagship/report/survey-households/swarmLayout';
import { useElementSize } from '@/components/flagship/report/survey-households/useElementSize';
import { useSwarmLayout } from '@/components/flagship/report/survey-households/useSwarmLayout';
import { Stack } from '@/components/ui';
import { usePhoneLayout } from '@/contexts/ColumnWidthContext';
import { colors, spacing, typography } from '@/designTokens';
import { formatNumber } from '@/utils/formatters';

/** Under the circles: the ticks' labels, in pixels. */
const TICK_ROW_HEIGHT = 24;

/** "−$10k", "$0", "$1M". */
function tickLabel(income: number): string {
  const thousands = Math.abs(income) / 1_000;
  const amount =
    income === 0 ? '$0' : thousands >= 1_000 ? `$${thousands / 1_000}M` : `$${thousands}k`;
  return income < 0 ? `−${amount}` : amount;
}

interface HouseholdIncomeChartProps {
  households: V2SurveyHouseholds;
  position: HouseholdPosition;
  size: HouseholdSizeChoice;
  colour: HouseholdColourChoice;
  /** The code of the state whose households are coloured, by state. */
  highlightedState: string;
}

/**
 * One circle for each survey household, along its net income, on a scale
 * that widens near zero. Circles stack above and below the axis where they
 * would overlap, and their height means nothing else.
 */
export default function HouseholdIncomeChart({
  households,
  position,
  size,
  colour,
  highlightedState,
}: HouseholdIncomeChartProps) {
  const isPhone = usePhoneLayout();
  const { element: plot, size: plotSize } = useElementSize();

  const incomes = useMemo(() => householdIncomes(households, position), [households, position]);
  const sizes = useMemo(() => householdSizes(households, size), [households, size]);
  const colours = useMemo(
    () => householdColours(households, colour, highlightedState),
    [households, colour, highlightedState]
  );
  const layoutInput = useMemo(
    () => (plotSize ? { incomes, sizes, ...plotSize } : null),
    [incomes, sizes, plotSize]
  );
  const layout = useSwarmLayout(layoutInput);

  return (
    <Stack style={{ gap: spacing.md }}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: 'clamp(360px, 60svh, 720px)',
        }}
      >
        <div ref={plot} style={{ position: 'relative', flex: 1, minHeight: 0 }}>
          {plotSize &&
            INCOME_TICKS.map((income) => (
              <span
                key={income}
                aria-hidden
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: incomePosition(income, plotSize.width),
                  borderLeft: `1px solid ${colors.border.light}`,
                }}
              />
            ))}
          <HouseholdCanvas
            households={households}
            layout={layout}
            colours={colours}
            label={`${formatNumber(households.household_count, 'us')} households by net income ${position} the reform`}
          />
        </div>
        <div style={{ position: 'relative', flex: 'none', height: TICK_ROW_HEIGHT }}>
          {plotSize &&
            INCOME_TICKS.map((income) => (
              <span
                key={income}
                style={{
                  position: 'absolute',
                  bottom: 0,
                  left: incomePosition(income, plotSize.width),
                  transform: 'translateX(-50%)',
                  fontFamily: typography.fontFamily.primary,
                  fontSize: isPhone ? 10 : typography.fontSize.xs,
                  lineHeight: 1.4,
                  color: colors.text.secondary,
                  whiteSpace: 'nowrap',
                }}
              >
                {tickLabel(income)}
              </span>
            ))}
        </div>
      </div>
      <HouseholdLegend classes={colours.classes} />
    </Stack>
  );
}
