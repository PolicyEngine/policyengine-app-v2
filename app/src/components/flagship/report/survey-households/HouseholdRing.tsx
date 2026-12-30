import { colors } from '@/designTokens';

/** Between a circle's edge and the ring that marks it, in pixels. */
const RING_GAP = 3;

/** The circle that a card is of, in pixels from its chart's top left corner. */
export interface MarkedCircle {
  x: number;
  y: number;
  radius: number;
}

/** The ring around the circle of the household whose card is open. */
export default function HouseholdRing({ circle }: { circle: MarkedCircle }) {
  const ringRadius = circle.radius + RING_GAP;
  return (
    <div
      aria-hidden
      data-testid="household-ring"
      style={{
        position: 'absolute',
        left: circle.x - ringRadius,
        top: circle.y - ringRadius,
        width: 2 * ringRadius,
        height: 2 * ringRadius,
        border: `2px solid ${colors.black}`,
        borderRadius: '50%',
        boxShadow: `0 0 0 1px ${colors.white}`,
        pointerEvents: 'none',
      }}
    />
  );
}
