import { fireEvent, render, screen, userEvent, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { V2SurveyHouseholds } from '@/api/v2SurveyHouseholds';
import {
  districtCells,
  layoutDistricts,
  type DistrictMap,
} from '@/components/flagship/report/survey-households/districtLayout';
import HouseholdDistrictChart from '@/components/flagship/report/survey-households/HouseholdDistrictChart';
import type { HouseholdColourChoice } from '@/components/flagship/report/survey-households/householdValues';
import { useGeoJSONLoader } from '@/components/visualization/choropleth/useGeoJSONLoader';
import {
  DC_IN_DATASET,
  depthInCell,
  HEX_MAP_PATH,
  hexMapFile,
  hexMapStates,
  STATE_CODES,
  stateHexMapFile,
} from '@/tests/fixtures/components/flagship/report/survey-households/districtMapMocks';
import {
  recordCanvases,
  stubChartSize,
} from '@/tests/fixtures/components/flagship/report/survey-households/householdChartMocks';
import {
  FEW_HOUSEHOLDS,
  fewSurveyHouseholds,
  MONTANA_CODE,
  MONTANA_FIRST_DISTRICT_HOUSEHOLDS,
  montanaSurveyHouseholds,
  NATIONAL_HOUSEHOLD_COUNT,
  nationalSurveyHouseholds,
} from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';
import { stubPointerEvents } from '@/tests/fixtures/components/visualization/pointerEventMocks';

vi.mock('@/components/visualization/choropleth/useGeoJSONLoader');

const HOUSEHOLDS = fewSurveyHouseholds();
const HEX_MAP = hexMapFile();
const MAP = districtCells(HEX_MAP);

/** The chart as wide as a phone's section and a desktop's, in the map's own shape. */
const chartSize = (width: number) => ({ width, height: (width * MAP.height) / MAP.width });
const PHONE_MAP = chartSize(341);
const WIDE_MAP = chartSize(1_188);

const chart = (
  colour: HouseholdColourChoice = 'change',
  households = HOUSEHOLDS,
  highlightedState = 'TX'
) => (
  <HouseholdDistrictChart
    households={households}
    size="households"
    colour={colour}
    highlightedState={highlightedState}
  />
);

/** Where the chart draws a household's circle at a phone's width: zoomed by the buttons, about the map's middle. */
function centreOf(index: number, zoom = 1) {
  const { x, y } = layoutDistricts({
    cells: MAP.cells,
    districts: HOUSEHOLDS.congressional_district_geoid,
    sizes: HOUSEHOLDS.household_weight,
  });
  const pixelsPerUnit = PHONE_MAP.width / MAP.width;
  const [middleX, middleY] = [PHONE_MAP.width / 2, PHONE_MAP.height / 2];
  return {
    clientX: middleX + (x[index] * pixelsPerUnit - middleX) * zoom,
    clientY: middleY + (y[index] * pixelsPerUnit - middleY) * zoom,
  };
}

/** A state report's chart: the state's own cells, by its two-letter code. */
const stateChart = (state: string, households: V2SurveyHouseholds) => (
  <HouseholdDistrictChart
    households={households}
    size="households"
    colour="change"
    highlightedState="TX"
    state={state}
  />
);

/** The tallest a state report's map may be drawn. */
const GREATEST_STATE_CHART_HEIGHT = 720;
/**
 * The height of the band above a state's map that holds its zoom buttons:
 * the buttons' row sits 8 px down, with 4 px of padding around buttons 24 px
 * tall, so it ends 40 px down, where the map starts.
 */
const ZOOM_BUTTONS_BAND = '40px';
/** How far a computed size may differ from an exact one, in pixels. */
const PIXEL_TOLERANCE = 0.01;

/** A state's cells, as the hex map draws them, and its chart as wide as a phone's section in their shape. */
const MONTANA_MAP = districtCells(stateHexMapFile(MONTANA_CODE));
const stateChartSize = (map: DistrictMap, width: number) => ({
  width,
  height: (width * map.height) / map.width,
});

/** Where a state's chart draws a household's circle, at its first view. */
function stateCentreOf(map: DistrictMap, households: V2SurveyHouseholds, index: number) {
  const { x, y } = layoutDistricts({
    cells: map.cells,
    districts: households.congressional_district_geoid,
    sizes: households.household_weight,
  });
  const pixelsPerUnit = PHONE_MAP.width / map.width;
  return { clientX: x[index] * pixelsPerUnit, clientY: y[index] * pixelsPerUnit };
}

/**
 * The box the chart draws its map in, and the frame around it that sets how
 * wide that box may be.
 */
function mapBox() {
  const box = screen.getByRole('img', {
    name: /households by congressional district/,
  }).parentElement!;
  return { box, frame: box.parentElement! };
}

/** The tallest the map's box can be: as wide as its frame may be, in the box's own shape. */
const greatestHeightOf = ({ box, frame }: ReturnType<typeof mapBox>) =>
  parseFloat(frame.style.maxWidth) / parseFloat(box.style.aspectRatio);

/** The row of zoom buttons. */
const zoomButtons = () => screen.getByRole('button', { name: 'Zoom in' }).parentElement!;

/**
 * Whether the browser draws `upper` over `lower`, two absolutely placed
 * elements in one stacking context: by their `zIndex`, and in the order of
 * the page where those are the same.
 */
function isDrawnOver(upper: HTMLElement, lower: HTMLElement): boolean {
  const layer = (element: HTMLElement) => Number(element.style.zIndex) || 0;
  if (layer(upper) !== layer(lower)) {
    return layer(upper) > layer(lower);
  }
  return Boolean(lower.compareDocumentPosition(upper) & Node.DOCUMENT_POSITION_FOLLOWING);
}

/** Whether every circle the canvas drew is inside one of the cells, all of it. */
function everyCircleInside(
  canvas: ReturnType<typeof recordCanvases>,
  cells: DistrictMap['cells']
): boolean {
  return vi
    .mocked(canvas.context.arc)
    .mock.calls.every(
      ([x, y, radius]) => Math.max(...cells.map((cell) => depthInCell(cell, x, y))) >= radius - 0.01
    );
}

const drawing = () => screen.getByRole('img', { name: '7 households by congressional district' });
const card = () => screen.queryByRole('tooltip', { name: 'Household' });
const ring = () => screen.queryByTestId('household-ring');
const label = (state: string) => screen.getByText(state, { ignore: 'title' });

function tap(place: { clientX: number; clientY: number }) {
  fireEvent.pointerDown(drawing(), { pointerType: 'touch', ...place });
  fireEvent.pointerUp(drawing(), { pointerType: 'touch', ...place });
  fireEvent.click(drawing(), place);
}

async function renderPhoneChart() {
  stubPointerEvents();
  stubChartSize(PHONE_MAP);
  const canvas = recordCanvases();
  const view = render(chart());
  await vi.waitFor(() => expect(canvas.circleCount()).toBe(HOUSEHOLDS.household_count));
  return { canvas, ...view };
}

describe('HouseholdDistrictChart', { timeout: 30_000 }, () => {
  beforeEach(() => {
    vi.mocked(useGeoJSONLoader).mockReturnValue({ geoJSON: HEX_MAP, loading: false, error: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test.each([PHONE_MAP, WIDE_MAP])(
    'given the national dataset in a chart $width px wide then it draws one circle for each household',
    async (size) => {
      // Given
      stubChartSize(size);
      const canvas = recordCanvases();

      // When
      render(chart('change', nationalSurveyHouseholds()));

      // Then
      await vi.waitFor(() => expect(canvas.circleCount()).toBe(NATIONAL_HOUSEHOLD_COUNT), {
        timeout: 20_000,
      });
      expect(useGeoJSONLoader).toHaveBeenCalledWith(HEX_MAP_PATH);
    }
  );

  test('given districts without households then their cells are still outlined, and each state has its code', async () => {
    // When
    const { canvas } = await renderPhoneChart();

    // Then
    const outlines = MAP.cells.flatMap(({ rings }) => rings).length;
    const drawings = vi.mocked(canvas.context.stroke).mock.calls.length;
    expect(canvas.context.closePath).toHaveBeenCalledTimes(outlines * drawings);
    for (const state of new Set(MAP.cells.map((cell) => cell.state))) {
      expect(label(state)).toBeInTheDocument();
    }
  });

  test('given a tap near a circle on a phone then its card names the state and district, and a tap far from every circle closes it', async () => {
    // Given
    await renderPhoneChart();
    const { clientX, clientY } = centreOf(FEW_HOUSEHOLDS.losesALot);

    // When
    tap({ clientX: clientX + 10, clientY });

    // Then
    expect(card()).toHaveTextContent('Texas 7');
    expect(card()).toHaveTextContent('−$5,000 (−11.1%)');

    // When: the empty corner under Hawaii
    tap({ clientX: 2, clientY: PHONE_MAP.height - 2 });

    // Then
    expect(card()).not.toBeInTheDocument();
  });

  test('given the dataset’s number for Washington, DC then its household is in DC’s cell', async () => {
    // Given
    stubPointerEvents();
    stubChartSize(PHONE_MAP);
    const canvas = recordCanvases();
    const districts = HOUSEHOLDS.congressional_district_geoid.map((district) =>
      district === 1198 ? 1100 : district
    );
    render(chart('change', { ...HOUSEHOLDS, congressional_district_geoid: districts }));

    // When
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(HOUSEHOLDS.household_count));
    tap(centreOf(FEW_HOUSEHOLDS.losesALittle));

    // Then
    expect(card()).toHaveTextContent('District of Columbia');
  });

  test('given the zoom buttons then the circles and state codes grow about the middle, a tap finds the household where it now is, and Reset view undoes it', async () => {
    // Given
    const user = userEvent.setup();
    const { canvas } = await renderPhoneChart();
    const lastScale = () => vi.mocked(canvas.context.scale).mock.lastCall![0];
    const firstScale = lastScale();
    const texasBefore = label('TX').style.left;

    // When
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));

    // Then
    await vi.waitFor(() => expect(lastScale()).toBeCloseTo(1.5 * firstScale));
    expect(label('TX').style.left).not.toBe(texasBefore);

    // When
    tap(centreOf(FEW_HOUSEHOLDS.losesALot, 1.5));

    // Then
    expect(card()).toHaveTextContent('Texas 7');

    // When
    await user.click(screen.getByRole('button', { name: 'Reset view' }));

    // Then
    await vi.waitFor(() => expect(lastScale()).toBe(firstScale));
    expect(label('TX').style.left).toBe(texasBefore);
  });

  test('given a mouse that drags the map then the circles, codes and map move together, and no card opens on the way or at its end', async () => {
    // Given
    const { canvas } = await renderPhoneChart();
    const from = centreOf(FEW_HOUSEHOLDS.losesALot);
    const to = { clientX: from.clientX + 40, clientY: from.clientY - 25 };
    const mouse = { pointerId: 1, pointerType: 'mouse', buttons: 1 };
    const texasBefore = parseFloat(label('TX').style.left);

    // When
    fireEvent.pointerDown(drawing(), { ...mouse, ...from });
    fireEvent.pointerMove(drawing(), { ...mouse, ...to });

    // Then: at once, so no frame shows the codes and the circles apart
    const [right, down] = vi.mocked(canvas.context.translate).mock.lastCall!;
    expect(right).toBeCloseTo(40);
    expect(down).toBeCloseTo(-25);
    expect(parseFloat(label('TX').style.left)).toBeCloseTo(texasBefore + 40);

    // When: the household's circle, which moved with the map, is still under the mouse
    fireEvent.pointerMove(drawing(), { ...mouse, ...to });

    // Then
    expect(card()).not.toBeInTheDocument();

    // When
    fireEvent.pointerUp(drawing(), { pointerId: 1, pointerType: 'mouse', ...to });
    fireEvent.click(drawing(), to);

    // Then
    expect(card()).not.toBeInTheDocument();

    // When
    fireEvent.pointerMove(drawing(), { pointerId: 1, pointerType: 'mouse', buttons: 0, ...to });

    // Then
    expect(card()).toHaveTextContent('Texas 7');
  });

  test('given a mouse dragged from the map then no text of the page is selected', async () => {
    await renderPhoneChart();
    expect(drawing().style.userSelect).toBe('none');
    // Safari's name for it, which jsdom keeps as React writes it.
    expect(drawing().style).toHaveProperty('WebkitUserSelect', 'none');
  });

  test('given a map zoomed in then only the circles in view are drawn', async () => {
    // Given
    const user = userEvent.setup();
    const { canvas } = await renderPhoneChart();

    // When: zoomed by 1.5 to the fifth, about the map's middle
    for (let press = 0; press < 5; press += 1) {
      await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    }

    // Then: none of the few households is near the middle
    expect(canvas.circleCount()).toBe(0);

    // When
    await user.click(screen.getByRole('button', { name: 'Reset view' }));

    // Then
    expect(canvas.circleCount()).toBe(HOUSEHOLDS.household_count);
  });

  test('given Texas dragged to the middle and zoomed in then its household is the only one drawn', async () => {
    // Given
    const user = userEvent.setup();
    const { canvas } = await renderPhoneChart();
    const mouse = { pointerId: 1, pointerType: 'mouse' };
    const middle = { clientX: PHONE_MAP.width / 2, clientY: PHONE_MAP.height / 2 };
    fireEvent.pointerDown(drawing(), { ...mouse, ...centreOf(FEW_HOUSEHOLDS.losesALot) });
    fireEvent.pointerMove(drawing(), { ...mouse, buttons: 1, ...middle });
    fireEvent.pointerUp(drawing(), { ...mouse, ...middle });

    // When
    for (let press = 0; press < 5; press += 1) {
      await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    }

    // Then
    expect(canvas.circleCount()).toBe(1);
    fireEvent.pointerMove(drawing(), { ...mouse, buttons: 0, ...middle });
    expect(card()).toHaveTextContent('Texas 7');
  });

  test('given a card open when the map zooms then its ring stays around the household’s circle', async () => {
    // Given
    const user = userEvent.setup();
    await renderPhoneChart();
    tap(centreOf(FEW_HOUSEHOLDS.losesALot));

    // When
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));

    // Then
    const { left, top, width } = ring()!.style;
    const { clientX, clientY } = centreOf(FEW_HOUSEHOLDS.losesALot, 1.5);
    expect(parseFloat(left) + parseFloat(width) / 2).toBeCloseTo(clientX);
    expect(parseFloat(top) + parseFloat(width) / 2).toBeCloseTo(clientY);
  });

  test('given a circle partly past the chart’s edge then the part in view opens its card, with a ring that ends at the edge', async () => {
    // Given: Texas's circle, enlarged, with its middle 2 px left of the chart
    const user = userEvent.setup();
    await renderPhoneChart();
    const mouse = { pointerId: 1, pointerType: 'mouse' };
    const middle = { clientX: PHONE_MAP.width / 2, clientY: PHONE_MAP.height / 2 };
    const drag = (from: typeof middle, to: typeof middle) => {
      fireEvent.pointerDown(drawing(), { ...mouse, ...from });
      fireEvent.pointerMove(drawing(), { ...mouse, buttons: 1, ...to });
      fireEvent.pointerUp(drawing(), { ...mouse, ...to });
    };
    drag(centreOf(FEW_HOUSEHOLDS.losesALot), middle);
    for (let press = 0; press < 5; press += 1) {
      await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    }
    drag(middle, { ...middle, clientX: -2 });

    // When
    fireEvent.pointerMove(drawing(), { ...mouse, buttons: 0, clientX: 8, clientY: middle.clientY });

    // Then
    expect(card()).toHaveTextContent('Texas 7');
    expect(parseFloat(ring()!.style.left)).toBeLessThan(0);
    expect(ring()!.parentElement!.style.overflow).toBe('hidden');

    // When: the whole circle leaves the chart
    drag(middle, { ...middle, clientX: middle.clientX - 200 });

    // Then
    expect(card()).not.toBeInTheDocument();
  });

  test('given a finger’s drag that the browser takes over, as to scroll the page, then the map goes back to where it was', async () => {
    // Given
    await renderPhoneChart();
    const finger = { pointerId: 1, pointerType: 'touch', buttons: 1 };
    const texasBefore = label('TX').style.left;
    fireEvent.pointerDown(drawing(), { ...finger, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(drawing(), { ...finger, clientX: 120, clientY: 95 });
    expect(label('TX').style.left).not.toBe(texasBefore);

    // When
    fireEvent.pointerCancel(drawing(), finger);

    // Then
    expect(label('TX').style.left).toBe(texasBefore);
  });

  test('given the map’s file still loading then the zoom buttons wait for it, since there is no middle to zoom about', () => {
    // Given
    stubChartSize(PHONE_MAP);
    vi.mocked(useGeoJSONLoader).mockReturnValue({ geoJSON: null, loading: true, error: null });

    // When
    const { rerender } = render(chart());

    // Then
    expect(screen.getByRole('status', { name: 'Drawing households' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zoom in' })).not.toBeInTheDocument();

    // When
    vi.mocked(useGeoJSONLoader).mockReturnValue({ geoJSON: HEX_MAP, loading: false, error: null });
    rerender(chart('people'));

    // Then
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument();
  });

  test('given a map at its first view then a finger moved up or down scrolls the page, and moves the map once it is zoomed in', async () => {
    // Given
    const user = userEvent.setup();
    await renderPhoneChart();
    // jsdom computes no `touch-action`, so this reads the canvas's own style.
    expect(drawing().style.touchAction).toBe('pan-y');

    // When
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));

    // Then
    expect(drawing().style.touchAction).toBe('none');
  });

  test('given another colour then the circles are drawn again in its colours, with its legend', async () => {
    // Given
    const { canvas, rerender } = await renderPhoneChart();
    expect(canvas.circlesByColour()).toHaveLength(5);

    // When
    rerender(chart('people'));

    // Then
    await vi.waitFor(() =>
      expect(canvas.circlesByColour().map(([, circles]) => circles)).toEqual([2, 1, 1, 1, 2])
    );
    const legend = within(screen.getByRole('list', { name: 'Legend' }));
    expect(legend.getByText('5 or more')).toBeInTheDocument();
    expect(legend.queryByText('Loss more than 5%')).not.toBeInTheDocument();
  });

  test('given colour by state then only the highlighted state’s circles are coloured, and another state’s once it is chosen', async () => {
    // Given
    const { canvas, rerender } = await renderPhoneChart();
    const legend = within(screen.getByRole('list', { name: 'Legend' }));

    // When
    rerender(chart('state', HOUSEHOLDS, 'TX'));

    // Then
    await vi.waitFor(() =>
      expect(canvas.circlesByColour().map(([, circles]) => circles)).toEqual([6, 1])
    );
    expect(legend.getByText('Texas')).toBeInTheDocument();

    // When: a state that none of the households lives in
    rerender(chart('state', HOUSEHOLDS, 'AL'));

    // Then
    await vi.waitFor(() =>
      expect(canvas.circlesByColour().map(([, circles]) => circles)).toEqual([7])
    );
    expect(legend.getByText('Alabama')).toBeInTheDocument();
    expect(legend.getByText('All other households')).toBeInTheDocument();
  });

  test('given a state then only its cells are outlined, across the whole map, and its code is the only one written', async () => {
    // Given
    stubChartSize(stateChartSize(MONTANA_MAP, PHONE_MAP.width));
    const canvas = recordCanvases();

    // When
    render(stateChart(MONTANA_CODE, montanaSurveyHouseholds()));

    // Then
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(7));
    const outlines = MONTANA_MAP.cells.flatMap(({ rings }) => rings).length;
    const drawings = vi.mocked(canvas.context.stroke).mock.calls.length;
    expect(canvas.context.closePath).toHaveBeenCalledTimes(outlines * drawings);
    // The map is as wide as the chart: its cells reach from one side to the other.
    const cornersAcross = vi.mocked(canvas.context.lineTo).mock.calls.map(([x]) => x);
    expect(Math.min(...cornersAcross)).toBeLessThan(MONTANA_MAP.width * 0.02);
    expect(Math.max(...cornersAcross)).toBeGreaterThan(MONTANA_MAP.width * 0.98);
    expect(label(MONTANA_CODE)).toBeInTheDocument();
    for (const otherState of hexMapStates().filter((state) => state !== MONTANA_CODE)) {
      expect(screen.queryByText(otherState, { ignore: 'title' })).not.toBeInTheDocument();
    }
  });

  test('given a state then every circle is inside its cells, and a tap opens the card of the household there', async () => {
    // Given
    stubPointerEvents();
    stubChartSize(stateChartSize(MONTANA_MAP, PHONE_MAP.width));
    const canvas = recordCanvases();
    const households = montanaSurveyHouseholds();
    render(stateChart(MONTANA_CODE, households));
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(households.household_count));

    // Then
    expect(everyCircleInside(canvas, MONTANA_MAP.cells)).toBe(true);

    // When
    tap(stateCentreOf(MONTANA_MAP, households, MONTANA_FIRST_DISTRICT_HOUSEHOLDS[0]));

    // Then
    expect(card()).toHaveTextContent('Montana 1');

    // When
    tap(stateCentreOf(MONTANA_MAP, households, FEW_HOUSEHOLDS.gainsALittle));

    // Then
    expect(card()).toHaveTextContent('Montana 2');
  });

  test('given Washington, DC then the dataset’s number for it is drawn in its one cell', async () => {
    // Given
    const dcMap = districtCells(stateHexMapFile(STATE_CODES.dc));
    stubChartSize(stateChartSize(dcMap, PHONE_MAP.width));
    const canvas = recordCanvases();
    const households = fewSurveyHouseholds({
      congressional_district_geoid: Array.from({ length: 7 }, () => DC_IN_DATASET),
    });

    // When
    render(stateChart(STATE_CODES.dc, households));

    // Then
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(households.household_count));
    expect(dcMap.cells).toHaveLength(1);
    expect(everyCircleInside(canvas, dcMap.cells)).toBe(true);
    expect(label(STATE_CODES.dc)).toBeInTheDocument();
  });

  test.each([
    { state: STATE_CODES.california, shape: 'taller than wide' },
    { state: MONTANA_CODE, shape: 'wider than tall' },
  ])(
    'given a state $shape then its map is at most 720 px tall, in the middle of the section',
    ({ state }) => {
      // Given
      const stateMap = districtCells(stateHexMapFile(state));
      stubChartSize(stateChartSize(stateMap, WIDE_MAP.width));

      // When
      render(
        stateChart(
          state,
          fewSurveyHouseholds({
            congressional_district_geoid: Array.from(
              { length: 7 },
              () => stateMap.cells[0].district
            ),
          })
        )
      );

      // Then
      const { box, frame } = mapBox();
      expect(frame).toHaveStyle({ width: '100%', marginLeft: 'auto', marginRight: 'auto' });
      expect(parseFloat(frame.style.maxWidth)).toBeCloseTo(
        (GREATEST_STATE_CHART_HEIGHT * stateMap.width) / stateMap.height
      );
      expect(parseFloat(box.style.aspectRatio)).toBeCloseTo(stateMap.width / stateMap.height);
      expect(greatestHeightOf({ box, frame })).toBeCloseTo(GREATEST_STATE_CHART_HEIGHT);
    }
  );

  test('given a state whose map’s file is still loading then its map is already at most 720 px tall, in the middle of the section', () => {
    // Given
    stubChartSize(WIDE_MAP);
    vi.mocked(useGeoJSONLoader).mockReturnValue({ geoJSON: null, loading: true, error: null });

    // When
    render(stateChart(STATE_CODES.california, fewSurveyHouseholds()));

    // Then
    const { box, frame } = mapBox();
    expect(greatestHeightOf({ box, frame })).toBeLessThanOrEqual(
      GREATEST_STATE_CHART_HEIGHT + PIXEL_TOLERANCE
    );
    expect(frame).toHaveStyle({ width: '100%', marginLeft: 'auto', marginRight: 'auto' });
  });

  test('given no state then the chart is as wide as the section, however tall that makes it, with the zoom buttons over its top left corner', () => {
    // Given
    stubChartSize(WIDE_MAP);

    // When
    render(chart());

    // Then
    const { box, frame } = mapBox();
    expect(frame.style.maxWidth).toBe('');
    expect(box.style.maxWidth).toBe('');
    expect(box).toContainElement(zoomButtons());
  });

  test('given a state then its zoom buttons sit in a band above its map, outside the map’s box', async () => {
    // Given
    const californiaMap = districtCells(stateHexMapFile(STATE_CODES.california));
    stubChartSize(stateChartSize(californiaMap, PHONE_MAP.width));
    const canvas = recordCanvases();
    const households = fewSurveyHouseholds({
      congressional_district_geoid: Array.from(
        { length: 7 },
        () => californiaMap.cells[0].district
      ),
    });

    // When
    render(stateChart(STATE_CODES.california, households));

    // Then
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(households.household_count));
    const { box, frame } = mapBox();
    expect(box).not.toContainElement(zoomButtons());
    expect(frame).toContainElement(zoomButtons());
    expect(frame).toHaveStyle({ position: 'relative', paddingTop: ZOOM_BUTTONS_BAND });
  });

  test('given a state’s chart on a phone then a household’s card is drawn over the zoom buttons, where it reaches them', async () => {
    // Given
    stubPointerEvents();
    stubChartSize(stateChartSize(MONTANA_MAP, PHONE_MAP.width));
    const canvas = recordCanvases();
    const households = montanaSurveyHouseholds();
    render(stateChart(MONTANA_CODE, households));
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(households.household_count));

    // When
    tap(stateCentreOf(MONTANA_MAP, households, FEW_HOUSEHOLDS.gainsALittle));

    // Then
    expect(card()).toBeInTheDocument();
    expect(isDrawnOver(card()!, zoomButtons())).toBe(true);
  });

  test('given a map file that fails to load then the chart says so', () => {
    // Given
    stubChartSize(PHONE_MAP);
    vi.mocked(useGeoJSONLoader).mockReturnValue({
      geoJSON: null,
      loading: false,
      error: 'Failed to load geo data: 500',
    });

    // When
    render(chart());

    // Then
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the map of districts');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
