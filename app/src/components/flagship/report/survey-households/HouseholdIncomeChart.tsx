import { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import type { V2SurveyHouseholds } from '@/api/v2SurveyHouseholds';
import { RunLoading } from '@/components/flagship/report/RunProgress';
import HouseholdCard from '@/components/flagship/report/survey-households/HouseholdCard';
import {
  createNearestHouseholdSearch,
  drawHouseholdCircles,
} from '@/components/flagship/report/survey-households/householdCircles';
import HouseholdLegend from '@/components/flagship/report/survey-households/HouseholdLegend';
import {
  householdCard,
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
import {
  useSwarmLayout,
  type SwarmLayout,
} from '@/components/flagship/report/survey-households/useSwarmLayout';
import { Stack } from '@/components/ui';
import { usePhoneLayout } from '@/contexts/ColumnWidthContext';
import { colors, spacing, typography } from '@/designTokens';
import { formatNumber } from '@/utils/formatters';

/** How far from a circle a mouse, and a finger, still finds it, in pixels. */
const MOUSE_REACH = 12;
const FINGER_REACH = 24;

/** Under the circles: the ticks' labels, in pixels. */
const TICK_ROW_HEIGHT = 24;

/** "−$10k", "$0", "$1M". */
function tickLabel(income: number): string {
  const thousands = Math.abs(income) / 1_000;
  const amount =
    income === 0 ? '$0' : thousands >= 1_000 ? `$${thousands / 1_000}M` : `$${thousands}k`;
  return income < 0 ? `−${amount}` : amount;
}

/** An element's size, kept as it changes; null until the browser has laid it out. */
function useElementSize() {
  const element = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    if (!element.current) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      // A tab that is hidden gives its content no size: the last one stands until it shows again.
      if (width > 0 && height > 0) {
        setSize((last) =>
          last?.width === width && last.height === height ? last : { width, height }
        );
      }
    });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, []);
  return { element, size };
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
 * would overlap, and their height means nothing else. The circles are drawn
 * on a canvas, since tens of thousands of elements are too slow on a phone,
 * and a card shows the household under the pointer or the finger.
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
  const canvas = useRef<HTMLCanvasElement>(null);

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

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!layout || !canvas.current || !context) {
      return;
    }
    const { width, height } = layout.input;
    const pixelRatio = window.devicePixelRatio || 1;
    canvas.current.width = Math.round(width * pixelRatio);
    canvas.current.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    drawHouseholdCircles(context, layout.circles, colours);
  }, [layout, colours]);

  const nearestHousehold = useMemo(
    () => (layout ? createNearestHouseholdSearch(layout.circles) : () => null),
    [layout]
  );
  // A card belongs to the layout it was opened on: once the circles move, it closes.
  const [opened, setOpened] = useState<{ household: number; layout: SwarmLayout } | null>(null);
  const shown = opened && opened.layout === layout ? opened : null;

  const openNearest = (event: { clientX: number; clientY: number }, reach: number) => {
    if (!layout || !canvas.current) {
      return;
    }
    const { left, top } = canvas.current.getBoundingClientRect();
    const household = nearestHousehold(event.clientX - left, event.clientY - top, reach);
    if (household !== shown?.household) {
      setOpened(household === null ? null : { household, layout });
    }
  };
  // A finger opens a card with a tap, and drags the page: only a mouse or a pen opens one by moving.
  const followPointer = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') {
      openNearest(event, MOUSE_REACH);
    }
  };
  // What pressed last: an older browser's click doesn't say what clicked.
  const lastPointerType = useRef('touch');
  const openClicked = (event: MouseEvent) =>
    openNearest(event, lastPointerType.current === 'touch' ? FINGER_REACH : MOUSE_REACH);
  const closeCard = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') {
      setOpened(null);
    }
  };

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
          <canvas
            ref={canvas}
            role="img"
            aria-label={`${formatNumber(households.household_count, 'us')} households by net income ${position} the reform`}
            onPointerDown={(event) => {
              lastPointerType.current = event.pointerType;
            }}
            onPointerMove={followPointer}
            onPointerLeave={closeCard}
            onClick={openClicked}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: layout?.input.width ?? '100%',
              height: layout?.input.height ?? '100%',
            }}
          />
          {!layout && (
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
              <RunLoading label="Drawing households" />
            </div>
          )}
          {shown && layout && (
            <HouseholdCard
              rows={householdCard(households, shown.household)}
              circle={{
                x: layout.circles.x[shown.household],
                y: layout.circles.y[shown.household],
                radius: layout.circles.radius[shown.household],
              }}
              chart={layout.input}
            />
          )}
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
