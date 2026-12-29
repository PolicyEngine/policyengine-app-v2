import { useEffect, useMemo, useRef } from 'react';
import type { V2SurveyHouseholds } from '@/api/v2SurveyHouseholds';
import { clearedCanvas } from '@/components/flagship/report/survey-households/clearedCanvas';
import DrawingHouseholds from '@/components/flagship/report/survey-households/DrawingHouseholds';
import HouseholdCard from '@/components/flagship/report/survey-households/HouseholdCard';
import {
  createNearestHouseholdSearch,
  drawHouseholdCircles,
} from '@/components/flagship/report/survey-households/householdCircles';
import HouseholdRing from '@/components/flagship/report/survey-households/HouseholdRing';
import {
  householdCard,
  type HouseholdColours,
} from '@/components/flagship/report/survey-households/householdValues';
import type { CircleLayout } from '@/components/flagship/report/survey-households/useCircleLayout';
import { useHouseholdCard } from '@/components/flagship/report/survey-households/useHouseholdCard';

interface HouseholdCanvasProps {
  households: V2SurveyHouseholds;
  /** The circles, with the size in pixels of the chart they were laid out for. None until they are. */
  layout: CircleLayout<{ width: number; height: number }> | null;
  colours: HouseholdColours;
  /** What the drawing shows, for a screen reader. */
  label: string;
}

/**
 * The circles of a chart of survey households beside its axis. They are drawn
 * on a canvas, since tens of thousands of elements are too slow on a phone,
 * and a card shows the household under the pointer or the finger. Fills the
 * positioned element it is in.
 */
export default function HouseholdCanvas({
  households,
  layout,
  colours,
  label,
}: HouseholdCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = layout && canvas.current && clearedCanvas(canvas.current, layout.input);
    if (context) {
      drawHouseholdCircles(context, layout.circles, colours);
    }
  }, [layout, colours]);

  const nearestHousehold = useMemo(
    () => (layout ? createNearestHouseholdSearch(layout.circles) : () => null),
    [layout]
  );
  const { household: shown, handlers } = useHouseholdCard(layout, nearestHousehold);
  const shownCircle = layout &&
    shown !== null && {
      x: layout.circles.x[shown],
      y: layout.circles.y[shown],
      radius: layout.circles.radius[shown],
    };

  return (
    <>
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        {...handlers}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: layout?.input.width ?? '100%',
          height: layout?.input.height ?? '100%',
        }}
      />
      {!layout && <DrawingHouseholds />}
      {shown !== null && shownCircle && (
        <>
          <HouseholdRing circle={shownCircle} />
          <HouseholdCard
            rows={householdCard(households, shown)}
            circle={shownCircle}
            chart={layout.input}
          />
        </>
      )}
    </>
  );
}
