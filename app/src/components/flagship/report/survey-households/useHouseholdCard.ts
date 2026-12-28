import { useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import type { NearestHouseholdSearch } from '@/components/flagship/report/survey-households/householdCircles';

/** How far from a circle a mouse, and a finger, still finds it, in pixels. */
const MOUSE_REACH = 12;
const FINGER_REACH = 24;

/**
 * Which household's card a chart shows, with what opens and closes it: a
 * mouse or a pen over a circle, and a click or a tap near one. A card belongs
 * to the layout it was opened on: once the circles are laid out again, it
 * closes. `nearestHousehold` searches in pixels from the canvas's corner.
 */
export function useHouseholdCard<Layout>(
  layout: Layout | null,
  nearestHousehold: NearestHouseholdSearch
) {
  const [opened, setOpened] = useState<{ household: number; layout: Layout } | null>(null);
  const household = opened && opened.layout === layout ? opened.household : null;

  const openNearest = (event: MouseEvent<HTMLCanvasElement>, reach: number) => {
    if (!layout) {
      return;
    }
    const { left, top } = event.currentTarget.getBoundingClientRect();
    const nearest = nearestHousehold(event.clientX - left, event.clientY - top, reach);
    if (nearest !== household) {
      setOpened(nearest === null ? null : { household: nearest, layout });
    }
  };
  // What pressed last: an older browser's click doesn't say what clicked.
  const lastPointerType = useRef('touch');

  return {
    household,
    handlers: {
      onPointerDown: (event: PointerEvent<HTMLCanvasElement>) => {
        lastPointerType.current = event.pointerType;
      },
      // A finger opens a card with a tap, and drags the page: only a mouse or a pen opens one by moving.
      onPointerMove: (event: PointerEvent<HTMLCanvasElement>) => {
        if (event.pointerType !== 'touch') {
          openNearest(event, MOUSE_REACH);
        }
      },
      onPointerLeave: (event: PointerEvent<HTMLCanvasElement>) => {
        if (event.pointerType !== 'touch') {
          setOpened(null);
        }
      },
      onClick: (event: MouseEvent<HTMLCanvasElement>) =>
        openNearest(event, lastPointerType.current === 'touch' ? FINGER_REACH : MOUSE_REACH),
    },
  };
}
