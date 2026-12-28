import { useEffect, useRef, useState, type DOMAttributes } from 'react';
import { MAX_ZOOM, MIN_ZOOM } from './MapZoomControls';

/** Pointer travel, in screen pixels, past which a press is a drag, not a click. */
const DRAG_THRESHOLD = 3;

/** How far a map is zoomed and moved, in its own units: translate(x, y) scale(zoom). */
export interface MapView {
  zoom: number;
  x: number;
  y: number;
}

const INITIAL_VIEW: MapView = { zoom: 1, x: 0, y: 0 };

/** A place on a map, in its own units. */
export interface MapPoint {
  x: number;
  y: number;
}

function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/** `view` zoomed to `zoom`, keeping the map's point (fixedX, fixedY) where it is on screen. */
export function zoomAbout(view: MapView, zoom: number, fixedX: number, fixedY: number): MapView {
  const nextZoom = clampZoom(zoom);
  const ratio = nextZoom / view.zoom;
  return {
    zoom: nextZoom,
    x: fixedX - (fixedX - view.x) * ratio,
    y: fixedY - (fixedY - view.y) * ratio,
  };
}

/** What the map's element listens to. */
type MapHandlers<MapElement extends Element> = Pick<
  DOMAttributes<MapElement>,
  'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel' | 'onClickCapture'
>;

interface MapZoomOptions<MapElement extends Element> {
  /** Without it the map stays at its first view. */
  enabled?: boolean;
  /** What the buttons zoom about: the middle of the map's area. */
  center: MapPoint;
  /**
   * A place on the page in the map's units, or null where the browser cannot
   * say (e.g. jsdom). The same function until the map changes size.
   */
  toMapPoint: (map: MapElement, clientX: number, clientY: number) => MapPoint | null;
  /** The map's units in one screen pixel. */
  unitsPerPixel: (map: MapElement) => number;
  /**
   * For a map as wide as its page, where a reader scrolling past it would
   * otherwise be held on it. The wheel scrolls the page, and only a trackpad's
   * pinch zooms. Until the map is zoomed in, so does a finger that moves up
   * or down, and one that moves sideways moves the map.
   */
  letsPageScroll?: boolean;
}

/**
 * Zoom and pan for a map drawn by the app itself: its buttons, the wheel and
 * a pinch zoom it, a drag moves it, and a press that moves no further than a
 * few pixels stays a click, so an area can still be selected while zoomed.
 */
export function useMapZoom<MapElement extends Element>({
  enabled = true,
  center: { x: centerX, y: centerY },
  toMapPoint,
  unitsPerPixel,
  letsPageScroll = false,
}: MapZoomOptions<MapElement>) {
  const mapRef = useRef<MapElement>(null);
  const [view, setView] = useState<MapView>(INITIAL_VIEW);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    startView: MapView;
    start: { x: number; y: number };
    startDistance?: number;
    dragging: boolean;
  } | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    const map = mapRef.current;
    if (!enabled || !map) {
      return;
    }
    // A native listener, so the page does not scroll while the map zooms.
    const onWheel = (event: WheelEvent) => {
      // Browsers report a trackpad's pinch as the wheel with Ctrl.
      if (letsPageScroll && !event.ctrlKey) {
        return;
      }
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 0.05 : event.deltaMode ? 1 : 0.002;
      const factor = 2 ** (-event.deltaY * unit * (event.ctrlKey ? 10 : 1));
      const at = toMapPoint(map, event.clientX, event.clientY) ?? { x: centerX, y: centerY };
      setView((current) => zoomAbout(current, current.zoom * factor, at.x, at.y));
    };
    // React types a generic Element's listeners by name; the wheel's is a WheelEvent.
    map.addEventListener('wheel', onWheel as EventListener, { passive: false });
    return () => map.removeEventListener('wheel', onWheel as EventListener);
  }, [enabled, centerX, centerY, toMapPoint, letsPageScroll]);

  const zoomTo = (zoom: number) => setView((current) => zoomAbout(current, zoom, centerX, centerY));
  const reset = () => setView(INITIAL_VIEW);

  if (!enabled) {
    const noHandlers: MapHandlers<MapElement> = {};
    return { mapRef, view: INITIAL_VIEW, handlers: noHandlers, zoomTo, reset, touchAction: 'auto' };
  }

  /** Whether a finger that moves up or down scrolls the page now, and leaves the map. */
  const fingerScrollsPage = letsPageScroll && view.zoom <= 1;

  const beginGesture = (startView = view) => {
    const points = [...pointers.current.values()];
    if (points.length >= 2) {
      const [first, second] = points;
      gesture.current = {
        startView,
        start: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
        startDistance: Math.hypot(first.x - second.x, first.y - second.y) || 1,
        dragging: true,
      };
    } else if (points.length === 1) {
      gesture.current = { startView, start: points[0], dragging: false };
    } else {
      gesture.current = null;
    }
  };

  const handlers: MapHandlers<MapElement> = {
    onPointerDown: (event) => {
      if (event.button !== 0) {
        return;
      }
      suppressClick.current = false;
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      beginGesture();
    },
    onPointerMove: (event) => {
      const map = mapRef.current;
      const current = gesture.current;
      if (!map || !current || !pointers.current.has(event.pointerId)) {
        return;
      }
      // A mouse or a pen released outside the map, before its drag began, was not seen to be.
      if ((event.pointerType === 'mouse' || event.pointerType === 'pen') && event.buttons === 0) {
        pointers.current.delete(event.pointerId);
        beginGesture();
        return;
      }
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const points = [...pointers.current.values()];
      if (points.length >= 2 && current.startDistance) {
        const [first, second] = points;
        const distance = Math.hypot(first.x - second.x, first.y - second.y);
        const at = toMapPoint(map, current.start.x, current.start.y) ?? {
          x: centerX,
          y: centerY,
        };
        setView(
          zoomAbout(
            current.startView,
            (current.startView.zoom * distance) / current.startDistance,
            at.x,
            at.y
          )
        );
        return;
      }
      const movedRight = event.clientX - current.start.x;
      const movedDown = event.clientY - current.start.y;
      if (!current.dragging && Math.hypot(movedRight, movedDown) <= DRAG_THRESHOLD) {
        return;
      }
      if (
        !current.dragging &&
        fingerScrollsPage &&
        event.pointerType === 'touch' &&
        Math.abs(movedDown) > Math.abs(movedRight)
      ) {
        // The browser cancels the gesture if it does scroll; until then it can still turn sideways.
        return;
      }
      if (!current.dragging) {
        current.dragging = true;
        // The pointer can already be gone (e.g. a synthetic or cancelled
        // pointer); the drag then still works without capture.
        try {
          map.setPointerCapture?.(event.pointerId);
        } catch {
          // No active pointer to capture.
        }
      }
      const unit = unitsPerPixel(map);
      setView({
        ...current.startView,
        x: current.startView.x + movedRight * unit,
        y: current.startView.y + movedDown * unit,
      });
    },
    onPointerUp: (event) => {
      if (gesture.current?.dragging) {
        suppressClick.current = true;
      }
      pointers.current.delete(event.pointerId);
      beginGesture();
    },
    // The browser took this pointer over, as to scroll the page: its gesture was not for the
    // map, which goes back to where the gesture began. A finger still down goes on from there.
    onPointerCancel: (event) => {
      const startView = gesture.current?.startView ?? view;
      setView(startView);
      pointers.current.delete(event.pointerId);
      beginGesture(startView);
    },
    // A drag ends in a click; it must not select what is under it.
    onClickCapture: (event) => {
      if (suppressClick.current) {
        suppressClick.current = false;
        event.stopPropagation();
      }
    },
  };

  return {
    mapRef,
    view,
    handlers,
    zoomTo,
    reset,
    /** The map element's `touch-action`: what the browser itself does with a finger on it. */
    touchAction: fingerScrollsPage ? 'pan-y' : 'none',
  };
}
