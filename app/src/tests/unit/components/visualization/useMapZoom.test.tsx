import { createEvent, fireEvent, render, screen } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useMapZoom, zoomAbout } from '@/components/visualization/useMapZoom';
import { stubPointerEvents } from '@/tests/fixtures/components/visualization/pointerEventMocks';

describe('zoomAbout', () => {
  test('given a zoom about a point then that point stays where it is', () => {
    const view = zoomAbout({ zoom: 1, x: 0, y: 0 }, 2, 100, 50);

    expect(view).toEqual({ zoom: 2, x: -100, y: -50 });
    // The point (100, 50) maps to 100 * 2 - 100 = 100 and 50 * 2 - 50 = 50.
  });

  test('given a zoom past the limits then it stops at 0.5 and 20', () => {
    expect(zoomAbout({ zoom: 1, x: 0, y: 0 }, 100, 0, 0).zoom).toBe(20);
    expect(zoomAbout({ zoom: 1, x: 0, y: 0 }, 0.1, 0, 0).zoom).toBe(0.5);
  });
});

const MAP_CENTER = { x: 100, y: 50 };
const FIRST_VIEW = { zoom: 1, x: 0, y: 0 };
const samePlace = (_map: Element, x: number, y: number) => ({ x, y });

/** A map whose own units are the page's pixels, and that shows how far it is zoomed and moved. */
function TestMap({ letsPageScroll }: { letsPageScroll?: boolean }) {
  const { mapRef, view, handlers, zoomTo, touchAction } = useMapZoom<HTMLDivElement>({
    center: MAP_CENTER,
    toMapPoint: samePlace,
    unitsPerPixel: () => 1,
    letsPageScroll,
  });
  return (
    <>
      <div ref={mapRef} role="img" aria-label="Map" data-touch-action={touchAction} {...handlers}>
        {JSON.stringify(view)}
      </div>
      <button type="button" onClick={() => zoomTo(2)}>
        Zoom to 2
      </button>
    </>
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

type Place = [x: number, y: number];

/** One finger's or a mouse's events on the map. */
function pointer(init: { pointerId: number; pointerType: 'mouse' | 'pen' | 'touch' }) {
  const at = ([clientX, clientY]: Place, buttons = 1) => ({ ...init, clientX, clientY, buttons });
  return {
    press: (place: Place) => fireEvent.pointerDown(map(), { ...at(place), button: 0 }),
    move: (place: Place) => fireEvent.pointerMove(map(), at(place)),
    moveUnpressed: (place: Place) => fireEvent.pointerMove(map(), at(place, 0)),
    release: (place: Place) => fireEvent.pointerUp(map(), at(place, 0)),
    takenByPage: () => fireEvent.pointerCancel(map(), init),
  };
}
const finger = (pointerId = 1) => pointer({ pointerId, pointerType: 'touch' });
const mouse = () => pointer({ pointerId: 1, pointerType: 'mouse' });
const pen = () => pointer({ pointerId: 1, pointerType: 'pen' });

describe('useMapZoom', () => {
  beforeEach(stubPointerEvents);

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given the wheel over a map then the map zooms, and the page stays', () => {
    render(<TestMap />);

    const { pageScrolls } = turnWheel({});

    expect(shownView().zoom).toBeGreaterThan(1);
    expect(pageScrolls).toBe(false);
  });

  test('given a map that lets the page scroll then the wheel leaves the map as it is', () => {
    render(<TestMap letsPageScroll />);

    const { pageScrolls } = turnWheel({});

    expect(shownView()).toEqual(FIRST_VIEW);
    expect(pageScrolls).toBe(true);
  });

  test('given a map that lets the page scroll then a trackpad pinch, sent as the wheel with Ctrl, still zooms it', () => {
    render(<TestMap letsPageScroll />);

    const { pageScrolls } = turnWheel({ ctrlKey: true, deltaY: -10 });

    expect(shownView().zoom).toBeGreaterThan(1);
    expect(pageScrolls).toBe(false);
  });

  test('given a map that lets the page scroll then a finger moved up leaves the map as it is, and one moved sideways moves it', () => {
    render(<TestMap letsPageScroll />);
    expect(map()).toHaveAttribute('data-touch-action', 'pan-y');

    const scrolling = finger(1);
    scrolling.press([50, 80]);
    scrolling.move([52, 70]);
    scrolling.move([60, 40]);
    expect(shownView()).toEqual(FIRST_VIEW);
    scrolling.takenByPage();

    const dragging = finger(2);
    dragging.press([50, 80]);
    dragging.move([62, 78]);
    dragging.move([90, 60]);
    expect(shownView()).toEqual({ zoom: 1, x: 40, y: -20 });
  });

  test('given a map that lets the page scroll then a finger that starts a little upward and goes on sideways moves the map', () => {
    render(<TestMap letsPageScroll />);

    const dragging = finger();
    dragging.press([50, 80]);
    dragging.move([52, 75]);
    dragging.move([90, 70]);

    expect(shownView()).toEqual({ zoom: 1, x: 40, y: -10 });
  });

  test('given a map that lets the page scroll then a second finger put down after the first moved up starts a pinch from where both are', () => {
    render(<TestMap letsPageScroll />);

    finger(1).press([50, 90]);
    finger(1).move([50, 80]);
    finger(1).move([50, 50]);
    finger(2).press([70, 50]);
    finger(2).move([90, 50]);

    expect(shownView()).toEqual({ zoom: 2, x: -60, y: -50 });
  });

  test('given a map that lets the page scroll then a mouse dragged up still moves it', () => {
    render(<TestMap letsPageScroll />);

    mouse().press([50, 80]);
    mouse().move([50, 40]);

    expect(shownView()).toEqual({ zoom: 1, x: 0, y: -40 });
  });

  test('given a map that lets the page scroll, zoomed in, then a finger moved up moves the map', () => {
    render(<TestMap letsPageScroll />);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom to 2' }));
    expect(map()).toHaveAttribute('data-touch-action', 'none');
    const { y } = shownView();

    const dragging = finger();
    dragging.press([50, 80]);
    dragging.move([50, 40]);

    expect(shownView().y).toBe(y - 40);
  });

  test('given a drag that the browser ends to scroll the page then the map goes back to where it was', () => {
    render(<TestMap />);

    const scrolling = finger();
    scrolling.press([50, 80]);
    scrolling.move([50, 60]);
    expect(shownView()).toEqual({ zoom: 1, x: 0, y: -20 });
    scrolling.takenByPage();

    expect(shownView()).toEqual(FIRST_VIEW);
  });

  test('given one of two fingers that the browser takes over then the other goes on moving the map from where the pinch began', () => {
    render(<TestMap />);

    finger(1).press([40, 50]);
    finger(2).press([60, 50]);
    finger(2).move([80, 50]);
    finger(2).takenByPage();
    expect(shownView()).toEqual(FIRST_VIEW);
    finger(1).move([50, 70]);

    expect(shownView()).toEqual({ zoom: 1, x: 10, y: 20 });
  });

  test.each([
    ['mouse', mouse],
    ['pen', pen],
  ])(
    'given a %s released outside the map then the map stays where it is when it comes back',
    (_, pointerOf) => {
      render(<TestMap />);

      pointerOf().press([2, 50]);
      pointerOf().moveUnpressed([80, 90]);
      pointerOf().moveUnpressed([120, 20]);

      expect(shownView()).toEqual(FIRST_VIEW);
    }
  );

  test('given two fingers that move apart then the map zooms about the place between them', () => {
    render(<TestMap />);

    finger(1).press([40, 50]);
    finger(2).press([60, 50]);
    finger(1).move([30, 50]);
    finger(2).move([70, 50]);

    expect(shownView()).toEqual({ zoom: 2, x: -50, y: -50 });
  });

  test('given a pinch that ends with one finger still down then that finger moves the zoomed map on from there', () => {
    render(<TestMap />);

    finger(1).press([40, 50]);
    finger(2).press([60, 50]);
    finger(2).move([80, 50]);
    finger(2).release([80, 50]);
    finger(1).move([50, 60]);

    expect(shownView()).toEqual({ zoom: 2, x: -40, y: -40 });
  });
});
