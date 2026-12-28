import { fireEvent, render, screen } from '@test-utils';
import { createEvent } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useMapZoom, zoomAbout } from '@/components/visualization/useMapZoom';

describe('zoomAbout', () => {
  test('given a zoom about a point then that point stays where it is', () => {
    const view = zoomAbout({ k: 1, x: 0, y: 0 }, 2, 100, 50);

    expect(view).toEqual({ k: 2, x: -100, y: -50 });
    // The point (100, 50) maps to 100 * 2 - 100 = 100 and 50 * 2 - 50 = 50.
  });

  test('given a zoom past the limits then it stops at 0.5 and 20', () => {
    expect(zoomAbout({ k: 1, x: 0, y: 0 }, 100, 0, 0).k).toBe(20);
    expect(zoomAbout({ k: 1, x: 0, y: 0 }, 0.1, 0, 0).k).toBe(0.5);
  });
});

const MAP_CENTER = { x: 100, y: 50 };
const samePlace = (_map: Element, x: number, y: number) => ({ x, y });

/** A map whose own units are the page's pixels, and that shows how far it is zoomed and moved. */
function TestMap({ wheelScrollsPage }: { wheelScrollsPage?: boolean }) {
  const { mapRef, view, handlers } = useMapZoom<HTMLDivElement>({
    center: MAP_CENTER,
    toMapPoint: samePlace,
    unitsPerPixel: () => 1,
    wheelScrollsPage,
  });
  return (
    <div ref={mapRef} role="img" aria-label="Map" {...handlers}>
      {JSON.stringify(view)}
    </div>
  );
}

const map = () => screen.getByRole('img', { name: 'Map' });
const shownView = () => JSON.parse(map().textContent!);

/** Turns the wheel over the map, and answers whether the page would scroll. */
function turnWheel(init: WheelEventInit) {
  const wheel = createEvent.wheel(map(), { deltaY: -100, clientX: 30, clientY: 20, ...init });
  fireEvent(map(), wheel);
  return { pageScrolls: !wheel.defaultPrevented };
}

describe('useMapZoom', () => {
  test('given the wheel over a map then the map zooms, and the page stays', () => {
    render(<TestMap />);

    const { pageScrolls } = turnWheel({});

    expect(shownView().k).toBeGreaterThan(1);
    expect(pageScrolls).toBe(false);
  });

  test('given a map whose wheel scrolls the page then the wheel leaves the map as it is', () => {
    render(<TestMap wheelScrollsPage />);

    const { pageScrolls } = turnWheel({});

    expect(shownView()).toEqual({ k: 1, x: 0, y: 0 });
    expect(pageScrolls).toBe(true);
  });

  test('given a map whose wheel scrolls the page then a trackpad pinch, sent as the wheel with Ctrl, still zooms it', () => {
    render(<TestMap wheelScrollsPage />);

    const { pageScrolls } = turnWheel({ ctrlKey: true, deltaY: -10 });

    expect(shownView().k).toBeGreaterThan(1);
    expect(pageScrolls).toBe(false);
  });
});
