import { Button } from '@/components/ui';
import { colors, spacing } from '@/designTokens';

/** How far a map zooms in and out, and by how much each press of its buttons. */
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 20;
export const ZOOM_STEP = 1.5;

/**
 * How far below its parent's top the buttons' row ends, in pixels: it sits
 * `spacing.sm` (8 px) down, with `spacing.xs` (4 px) of padding around
 * buttons 24 px tall. A map that leaves its top left corner no room for them
 * puts them in a band this tall above it.
 */
export const MAP_ZOOM_CONTROLS_BOTTOM = 40;

interface MapZoomControlsProps {
  /** How far the map is zoomed now: 1 is its first view. */
  zoom: number;
  /** Called with how far to zoom, within the limits. */
  onZoom: (zoom: number) => void;
  onReset: () => void;
}

/** A map's zoom buttons, over its top left corner: every map in the app has these. */
export function MapZoomControls({ zoom, onZoom, onReset }: MapZoomControlsProps) {
  return (
    <div
      // On a phone the buttons keep their size on wider screens, not the
      // shell's 40px phone minimum.
      className="tw:max-sm:[&_[data-slot=button]]:min-h-0! tw:max-sm:[&_[data-slot=button]]:min-w-0!"
      data-export-exclude
      style={{
        position: 'absolute',
        top: spacing.sm,
        left: spacing.sm,
        zIndex: 1,
        display: 'flex',
        gap: spacing.xs,
        background: colors.background.primary,
        borderRadius: spacing.radius.container,
        padding: spacing.xs,
      }}
    >
      <Button
        variant="outline"
        size="icon-xs"
        aria-label="Zoom in"
        disabled={zoom >= MAX_ZOOM}
        onClick={() => onZoom(Math.min(MAX_ZOOM, zoom * ZOOM_STEP))}
      >
        +
      </Button>
      <Button
        variant="outline"
        size="icon-xs"
        aria-label="Zoom out"
        disabled={zoom <= MIN_ZOOM}
        onClick={() => onZoom(Math.max(MIN_ZOOM, zoom / ZOOM_STEP))}
      >
        −
      </Button>
      <Button variant="outline" size="xs" onClick={onReset}>
        Reset view
      </Button>
    </div>
  );
}
